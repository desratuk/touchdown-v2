const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const { randomBytes } = require('node:crypto')
const { WebSocketServer } = require('ws')
const Engine = require('./engine')

const files = new Map([
  ['/', 'ui/remote.html'],
  ...['remote.css', 'remote.js', 'panel.css', 'panel.js'].map((f) => ['/' + f, 'ui/' + f]),
  ['/lucide.js', 'node_modules/lucide/dist/umd/lucide.min.js'],
  ['/font.woff2', 'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'],
])
const types = { '.css': 'text/css', '.js': 'text/javascript', '.html': 'text/html', '.woff2': 'font/woff2' }
async function broadcast({ profile, address, target, native, update }) {
  const token = randomBytes(24).toString('hex')
  const server = http.createServer((req, res) => {
    const file = files.get(req.url.split('?')[0])
    if (!file || !['GET', 'HEAD'].includes(req.method)) return res.writeHead(404).end()
    res.writeHead(200, {
      'Content-Type': types[path.extname(file)],
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy':
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'",
    })
    if (req.method === 'HEAD') return res.end()
    fs.createReadStream(path.join(__dirname, file))
      .on('error', () => res.destroy())
      .pipe(res)
  })
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, address, resolve))
  const origin = 'http://' + address + ':' + server.address().port
  const sockets = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 1024,
    verifyClient: ({ origin: o }) => o === origin,
  })
  const clients = new Map()
  const send = (ws, message) => {
    if (ws.readyState === 1) ws.send(JSON.stringify(message))
  }
  const notify = () => update([...clients.values()])
  const engine = new Engine({
    profile,
    target,
    native,
    onState: (active) => {
      for (const ws of clients.keys()) send(ws, { type: 'state', active })
    },
    onError: (ws, message) => send(ws, { type: 'error', message }),
  })
  let counter = 0,
    closed = false
  sockets.on('connection', (ws) => {
    ws.lastSeen = Date.now()
    ws.on('pong', () => (ws.lastSeen = Date.now()))
    ws.on('error', () => ws.terminate())
    ws.on('close', () => {
      if (clients.delete(ws) && !closed) {
        engine.release(ws)
        notify()
      }
    })
    let count = 0
    ws.on('message', (raw) => {
      if (closed) return
      let msg
      try {
        msg = JSON.parse(raw)
      } catch {
        return ws.terminate()
      }
      if (!msg || ++count > 400) return ws.terminate()
      const client = clients.get(ws)
      if (!client) {
        if (msg.type !== 'join' || msg.token !== token) return ws.close(1008)
        clients.set(ws, { id: ++counter, panelId: '', pageId: '' })
        send(ws, { type: 'ready', profile, device: counter, simulation: !target, active: engine.active() })
        notify()
        return
      }
      if (msg.type === 'release') return engine.release(ws)
      if (msg.type === 'view') {
        const panel = profile.panels.find((p) => p.id === msg.panelId)
        const page = panel?.pages.find((p) => p.id === msg.pageId)
        if (!page) return
        engine.release(ws)
        Object.assign(client, { panelId: panel.id, pageId: page.id })
        ws.controls = new Map(page.controls.map((c) => [c.id, c]))
        notify()
        return
      }
      const c = ws.controls?.get(msg.id)
      if (!c || ['image', 'label'].includes(c.type)) return
      const side = c.type === 'rocker' ? msg.side : ''
      if (c.type === 'rocker' && !['minus', 'plus'].includes(side)) return
      if (msg.type === 'down') {
        const alternate =
          side === 'plus' || (c.type === 'toggle' && engine.active().includes(c.id) && c.altKeys.length)
        const keys = alternate ? c.altKeys : c.keys
        client.last = { label: c.label, keys }
        notify()
        if (!keys.length)
          return send(ws, { type: 'error', message: 'No shortcut assigned to ' + (c.label || c.type) })
        if (!target) send(ws, { type: 'test', label: c.label, keys })
        engine.down(ws, c.id, side)
      }
      if (msg.type === 'up') engine.up(ws, c.id, side)
    })
    ws.resetAt = ws.connected = Date.now()
    ws.resetCount = () => {
      count = 0
      ws.resetAt = Date.now()
    }
  })
  const heartbeat = setInterval(() => {
    for (const ws of sockets.clients) {
      if (Date.now() - ws.lastSeen > 1500 || (!clients.has(ws) && Date.now() - ws.connected > 6000)) {
        ws.terminate()
        continue
      }
      if (Date.now() - ws.resetAt >= 3000) ws.resetCount()

      ws.ping()
    }
  }, 500)
  return {
    url: origin + '/#token=' + token,
    assign(device, id) {
      for (const [ws, c] of clients)
        if (c.id === device && profile.panels.some((p) => p.id === id)) {
          engine.release(ws)
          if (c.panelId !== id) ws.controls = null
          send(ws, { type: 'panel', id })
        }
    },
    close() {
      closed = true
      clearInterval(heartbeat)
      engine.close()
      for (const ws of sockets.clients) ws.terminate()
      sockets.close()
      server.close()
      server.closeAllConnections()
    },
  }
}
module.exports = broadcast
