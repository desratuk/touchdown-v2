const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const { randomBytes } = require('node:crypto')
const { WebSocketServer } = require('ws')
const Engine = require('./engine')
const connect = require('./telemetry')

const files = new Map([
  ['/', 'ui/remote.html'],
  ...['remote.css', 'remote.js', 'dashboard.js', 'panel.css', 'panel.js'].map((f) => ['/' + f, 'ui/' + f]),
  ['/lucide.js', 'node_modules/lucide/dist/umd/lucide.min.js'],
  ['/font.woff2', 'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'],
])
const types = { '.css': 'text/css', '.js': 'text/javascript', '.html': 'text/html', '.woff2': 'font/woff2' }
async function broadcast({
  profile,
  address,
  target,
  native,
  update,
  source = target ? 'none' : 'demo',
  direct = false,
  port = 0,
  feed = () => {},
  preferences,
  provider,
}) {
  const simulation = source === 'demo'
  if (simulation && (direct || target)) throw Error('Simulation cannot send input.')
  if (!simulation && source !== (profile.source || 'none'))
    throw Error('Check the data source for this profile.')
  if (direct && !['xplane', 'msfs'].includes(source))
    throw Error('Direct commands require a flight simulator.')
  const sides = {
    rocker: ['minus', 'plus'],
    rotary: ['minus', 'plus'],
    slider: ['minus', 'plus'],
    switch: ['minus', 'center', 'plus'],
    timer: ['start', 'reset'],
  }
  const token = randomBytes(24).toString('hex')
  const server = http.createServer((req, res) => {
    const file = files.get(req.url.split('?')[0])
    if (!file || !['GET', 'HEAD'].includes(req.method)) return res.writeHead(404).end()
    res.writeHead(200, {
      'Content-Type': types[path.extname(file)],
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy':
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; frame-ancestors 'none'; base-uri 'none'",
    })
    if (req.method === 'HEAD') return res.end()
    fs.createReadStream(path.join(__dirname, file))
      .on('error', () => res.destroy())
      .pipe(res)
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject).listen(port, address, () => {
      server.off('error', reject)
      resolve()
    })
  })
  let telemetry
  try {
    telemetry = connect({ source, profile, direct, provider })
  } catch (error) {
    server.close()
    throw error
  }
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
  let counter = 0,
    closed = false
  const engine = new Engine({
    profile,
    target,
    native,
    keyboard: simulation || !!target,
    values: telemetry.read,
    command: telemetry.command,
    onState: () => refresh(),
    onAction: (ws, control, side, { keys, command }) => {
      const client = clients.get(ws)
      if (closed || !client) return
      if (simulation && !command) telemetry.simulate(control, side)
      client.last = { label: control.label || control.type, keys, command }
      if (control.type === 'timer')
        client.last.timer =
          side === 'reset' ? 'Reset' : engine.frame().timers[control.id]?.running ? 'Started' : 'Paused'
      if (simulation) send(ws, { type: 'test', ...client.last })
      notify()
    },
    onError: (ws, message) => send(ws, { type: 'error', message }),
  })
  function frame() {
    return { ...engine.frame(), values: telemetry.read() }
  }
  let focus = null
  function refresh(updateDesktop = false) {
    if (closed) return
    const next = frame(),
      info = telemetry.info
    if (updateDesktop) feed({ ...info, source, focus, values: next.values })
    const packet = JSON.stringify({ type: 'frame', frame: next, active: next.active, feed: info })
    for (const ws of clients.keys()) {
      if (ws.readyState === 1 && ws.bufferedAmount < 65536) ws.send(packet)
    }
  }
  // Brief bursts of sensor samples should not build up a queue on slower tablets.
  const display = setInterval(() => refresh(true), source === 'none' ? 500 : 100)
  function remember(ws, client) {
    if (ws.deviceKey)
      preferences?.remember(ws.deviceKey, profile.id, {
        name: ws.customName || '',
        panelId: client.panelId,
        pageId: client.pageId,
      })
  }
  function device(id) {
    for (const [ws, client] of clients) if (client.id === id) return [ws, client]
    throw Error('This device has disconnected.')
  }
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
      if (closed || ws.readyState !== 1) return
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
        const key = msg.deviceKey
        // Tabs in one browser share local storage. Only the first one owns its saved assignment.
        if (
          typeof key === 'string' &&
          /^[a-zA-Z0-9_-]{8,64}$/.test(key) &&
          ![...clients.keys()].some((other) => other.deviceKey === key)
        )
          ws.deviceKey = key
        const saved = ws.deviceKey && preferences?.find(ws.deviceKey, profile.id)
        const preferred = profile.panels.find((p) => p.id === saved?.panelId)
        const preferredPage = preferred?.pages.find((p) => p.id === saved?.pageId)
        const id = ++counter
        ws.customName = saved?.name?.slice(0, 48)
        const name = ws.customName || 'Device ' + id
        clients.set(ws, { id, name, panelId: '', pageId: '' })
        send(ws, {
          type: 'ready',
          profile,
          device: id,
          deviceName: name,
          preferredPanelId: preferred?.id,
          preferredPageId: preferredPage?.id,
          simulation,
          source,
          active: engine.active(),
          frame: frame(),
          feed: telemetry.info,
        })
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
        remember(ws, client)
        notify()
        return
      }
      const c = ws.controls?.get(msg.id)
      if (!c || ['image', 'label', 'lamp', 'gauge', 'readout'].includes(c.type)) return
      const allowed = sides[c.type]
      if (allowed && !allowed.includes(msg.side)) return
      const side = allowed ? msg.side : ''
      if (msg.type === 'down') engine.down(ws, c.id, side)
      if (msg.type === 'up') engine.up(ws, c.id, side)
    })
    ws.resetAt = ws.connected = Date.now()
    ws.resetCount = () => {
      count = 0
      ws.resetAt = Date.now()
    }
  })
  const heartbeat = setInterval(() => {
    if (target) {
      try {
        focus = native.foreground() === target
      } catch {
        focus = false
      }
    }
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
    rename(id, name) {
      const [ws, client] = device(id)
      if (typeof name !== 'string' || !name.trim() || name.length > 48)
        throw Error('Use a name up to 48 characters.')
      ws.customName = client.name = name.trim()
      remember(ws, client)
      notify()
      send(ws, { type: 'named', name: client.name })
    },
    identify(id) {
      send(device(id)[0], { type: 'identify' })
    },
    disconnect(id) {
      const [ws] = device(id)
      engine.release(ws)
      ws.close(1008, 'The host disconnected this device. Scan the link to join again.')
    },
    close() {
      if (closed) return
      closed = true
      clearInterval(display)
      telemetry.close()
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
