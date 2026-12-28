const { contextBridge, ipcRenderer } = require('electron')
const api = {}
for (const key of [
  'load',
  'guide',
  'save',
  'exportFile',
  'importFile',
  'setup',
  'start',
  'qr',
  'copy',
  'assign',
  'rename',
  'identify',
  'disconnect',
  'stop',
])
  api[key] = (arg) => ipcRenderer.invoke(key, arg)
for (const key of ['devices', 'stopped', 'feed'])
  api[key] = (fn) => ipcRenderer.on(key, (_, data) => fn(data))
contextBridge.exposeInMainWorld('desktop', api)
