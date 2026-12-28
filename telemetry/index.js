const Dashboard = require('../ui/dashboard')

const adapters = {
  xplane: () => require('./xplane'),
  msfs: () => require('./msfs'),
  iracing: () => require('./iracing'),
  simhub: () => require('./simhub'),
}

// A single subscription serves every device. Only the desktop selects the adapter.
// Adapters can publish faster than the display refresh. Keep the latest complete sample.
function connect({ source, profile, direct, provider, staleMs = 4000 }) {
  const game = profile.source || 'none'
  const demo = source === 'demo' ? Dashboard.simulation(game) : null
  const started = performance.now()
  let values = {},
    info = { state: 'connecting', detail: 'Connecting…' },
    adapter,
    closed = false
  let lastSample = null
  const stale = () => lastSample !== null && performance.now() - lastSample > staleMs
  function status(state, detail) {
    if (closed) return
    info = { state, detail }
    if (state !== 'connected') {
      values = {}
      lastSample = null
    }
  }
  function publish(sample) {
    if (closed) return
    const next = {}
    for (const [key, value] of Object.entries(sample)) {
      if (
        key === 'aircraft' &&
        ['xplane', 'msfs'].includes(source) &&
        typeof value === 'string' &&
        value.trim()
      )
        next.aircraft = value.trim().slice(0, 128)
      if (Number.isFinite(value) && Dashboard.fields[key]?.sources?.includes(source)) next[key] = value
    }
    values = next
    lastSample = Object.keys(next).length ? performance.now() : null
  }
  if (demo) {
    status('connected', 'Simulation · No output to games')
  } else if (source === 'none') {
    status('connected', 'Keyboard only')
  } else {
    if (game !== source || !Object.hasOwn(adapters, source))
      throw Error('Choose a valid game for this profile.')
    const start = provider || adapters[source]()
    adapter = start({ publish, status })
  }

  function read() {
    if (closed) return {}
    if (demo) return demo.read((performance.now() - started) / 1000)
    return stale() || info.state !== 'connected' ? {} : values
  }
  function command(name) {
    if (
      closed ||
      !Object.hasOwn(Dashboard.commands, name) ||
      !Dashboard.commands[name].sources.includes(game)
    )
      throw Error('This simulator action is unavailable for this profile.')
    if (demo) return demo.command(name)
    if (!direct || !adapter?.command) throw Error('Direct simulator actions are off for this broadcast.')
    if (!Object.values(read()).some(Number.isFinite) || info.state !== 'connected')
      throw Error('Waiting for live simulator data.')
    return adapter.command(name)
  }
  return {
    read,
    command,
    get info() {
      if (adapter && info.state === 'connected' && lastSample === null)
        return { ...info, state: 'connecting' }
      return stale()
        ? { state: 'disconnected', detail: 'Game data stopped. Waiting for a fresh reading.' }
        : info
    },
    simulate(control, side) {
      demo?.shortcut(control, side)
    },
    close() {
      closed = true
      adapter?.close()
    },
  }
}
module.exports = connect
