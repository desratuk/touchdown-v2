const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  systemPreferences,
  powerSaveBlocker,
  powerMonitor,
  clipboard,
} = require('electron')
const os = require('node:os')
const path = require('node:path')
const fs = require('node:fs')
const qr = require('qrcode')
const workspace = require('./workspace')
const { codes, open } = require('./native')
const broadcast = require('./server')
let host,
  win,
  blocker,
  session = 0
function stop() {
  session++
  if (blocker !== undefined) powerSaveBlocker.stop(blocker)
  blocker = undefined
  host?.close()
  host = null
}
function addresses() {
  return Object.entries(os.networkInterfaces())
    .flatMap(([name, items]) =>
      items.filter((i) => i.family === 'IPv4' && !i.internal).map((i) => ({ name, address: i.address })),
    )
    .concat({ name: 'This computer only', address: '127.0.0.1' })
}
app.whenReady().then(() => {
  const file = path.join(app.getPath('userData'), 'workspace.json')
  const native = ['darwin', 'win32'].includes(process.platform) ? open() : null
  async function apps() {
    return native
      ? (await native.apps())
          .filter((a) => a.pid !== process.pid)
          .sort((a, b) => a.name.localeCompare(b.name))
      : []
  }
  const handlers = {
    load: () => ({ data: fs.existsSync(file) ? workspace.load(file) : null, codes: Object.keys(codes) }),
    save: (data) => workspace.save(file, data),
    async exportFile(data) {
      const { filePath } = await dialog.showSaveDialog(win, {
        defaultPath: 'Touchdown.json',
        filters: [{ name: 'Workspace', extensions: ['json'] }],
      })
      if (filePath) workspace.save(filePath, data)
    },
    async importFile() {
      const { filePaths } = await dialog.showOpenDialog(win, {
        properties: ['openFile'],
        filters: [{ name: 'Workspace', extensions: ['json'] }],
      })
      return filePaths[0] ? workspace.load(filePaths[0]) : null
    },
    setup: async () => ({ addresses: addresses(), apps: await apps() }),
    async start({ profile, address, target }) {
      workspace.validate({ version: 1, profiles: [profile] })
      if (host || !addresses().some((a) => a.address === address))
        throw Error('Check the selected network and try again.')
      const request = ++session
      if (target) {
        if (!(await apps()).some((a) => a.pid === target))
          throw Error('Reopen the target app and refresh the list.')
        if (process.platform === 'darwin' && !systemPreferences.isTrustedAccessibilityClient(true))
          throw Error('Allow Accessibility for Touchdown or Electron in System Settings, then retry.')
      }
      const next = await broadcast({
        profile,
        address,
        target,
        native,
        update: (devices) => win.webContents.send('devices', devices),
      })
      if (session !== request) {
        next.close()
        throw Error('Broadcast cancelled.')
      }
      host = next
      blocker = powerSaveBlocker.start('prevent-app-suspension')
      return host.url
    },
    qr: (url) => qr.toDataURL(url, { margin: 2, width: 260 }),
    copy: (text) => clipboard.writeText(text),
    assign: ({ id, panel }) => host?.assign(id, panel),
    stop,
  }
  for (const [key, fn] of Object.entries(handlers))
    ipcMain.handle(key, (event, arg) => {
      if (event.senderFrame !== win.webContents.mainFrame) throw Error('Unexpected frame')
      return fn(arg)
    })
  win = new BrowserWindow({
    title: 'Touchdown',
    width: 1460,
    height: 920,
    minWidth: 1000,
    minHeight: 680,
    backgroundColor: '#101215',
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true },
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event) => event.preventDefault())
  win.webContents.on('render-process-gone', stop)
  win.webContents.on('did-start-loading', stop)
  win.on('closed', stop)
  for (const event of ['suspend', 'lock-screen'])
    powerMonitor.on(event, () => {
      stop()
      win.webContents.send('stopped')
    })
  win.loadFile(path.join(__dirname, 'ui/index.html'))
})
app.on('window-all-closed', () => app.quit())
app.on('before-quit', stop)
