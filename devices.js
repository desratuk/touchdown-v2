const fs = require('node:fs')
const { randomUUID } = require('node:crypto')

// Preferences are kept on the host, separate from exportable dashboards and session links.
module.exports = function devices(file) {
  let list = []
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (Array.isArray(data)) list = data.filter((item) => item && typeof item.name === 'string').slice(-128)
  } catch (error) {
    if (error.code !== 'ENOENT') console.warn('Unable to load remembered tablet layouts.', error.message)
  }
  function find(key, id) {
    return list.find((v) => v.key === key && v.id === id)
  }
  function remember(key, id, { name, panelId, pageId }) {
    const old = find(key, id)
    if (old && old.name === name && old.panelId === panelId && old.pageId === pageId) return
    list = list.filter((v) => v !== old).slice(-127)
    list.push({ key, id, name, panelId, pageId })
    const temp = file + '.' + randomUUID() + '.tmp'
    try {
      fs.writeFileSync(temp, JSON.stringify(list), { mode: 0o600, flag: 'wx' })
      fs.renameSync(temp, file)
    } catch (error) {
      fs.rmSync(temp, { force: true })
      console.warn('Could not save this tablet layout.', error.message)
    }
  }
  return { find, remember }
}
