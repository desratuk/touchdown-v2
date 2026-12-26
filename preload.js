const { contextBridge, ipcRenderer } = require('electron')
const api = {}
for (const key of [
  'load',
  'save',
  'exportFile',
  'importFile',
  'setup',
  'start',
  'qr',
  'copy',
  'assign',
  'stop',
])
  api[key] = (arg) => ipcRenderer.invoke(key, arg)
for (const key of ['devices', 'stopped']) api[key] = (fn) => ipcRenderer.on(key, (_, data) => fn(data))
contextBridge.exposeInMainWorld('desktop', api)
