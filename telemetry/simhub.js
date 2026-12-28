// Read-only client for the third-party SimHub Property Server plugin.
// Protocol: https://github.com/pre-martin/SimHubPropertyServer/blob/main/doc/PropertyServer/PropertyServer.adoc
const net = require('node:net')

const HOST = '127.0.0.1'
const PORT = 18082
const RUNNING = 'dcp.GameRunning'
// The server only sends changes. The clock changes on every update, so it shows that SimHub is still
// sending while the car is parked or the game is paused.
const CLOCK = 'DataCorePlugin.CurrentDateTime'
const PROPERTIES = [
  CLOCK,
  ...[
    'SpeedKmh',
    'Rpms',
    'Gear',
    'CurrentLap',
    'Position',
    'IsInPitLane',
    'BrakeBias',
    'Throttle',
    'Brake',
  ].map((name) => 'dcp.gd.' + name),
  ...['FuelPercent', 'Fuel', 'FuelUnit', 'MaxFuel'].map((name) => 'dcp.gd.' + name),
  RUNNING,
]
const MAX_LINE = 4096

// The server formats numbers with the Windows locale, so the decimal separator can be a comma.
function number(text) {
  return /^-?\d+([.,]\d+)?(E[+-]?\d+)?$/i.test(text ?? '') ? Number(text.replace(',', '.')) : NaN
}

function normalize(raw) {
  const get = (name) => number(raw.get('dcp.gd.' + name))
  const values = {}
  const add = (field, value, min, max) => {
    if (value >= min && value <= max) values[field] = value
  }
  // Allow for floating point overshoot at full travel.
  const percent = (value) => (value > 100 && value < 100.5 ? 100 : value)

  add('speed', get('SpeedKmh'), 0, 2000)
  add('rpm', get('Rpms'), 0, 50000)
  const gear = raw.get('dcp.gd.Gear')
  if (gear === 'R') values.driveGear = -1
  else if (gear === 'N') values.driveGear = 0
  else if (/^[1-9]\d?$/.test(gear ?? '')) values.driveGear = Number(gear)
  add('lap', get('CurrentLap'), 0, 1e6)
  add('position', get('Position'), 1, 1000)
  const pit = get('IsInPitLane')
  if (pit === 0 || pit === 1) values.inPit = pit
  // Games without brake bias report 0.
  if (get('BrakeBias') > 0) add('brakeBias', percent(get('BrakeBias')), 0, 100)
  add('throttle', percent(get('Throttle')), 0, 100)
  add('brake', percent(get('Brake')), 0, 100)
  // Games without fuel data also report 0. Only believe an empty tank when its capacity is known.
  const tank = get('MaxFuel') > 0
  const fuel = percent(get('FuelPercent'))
  if (fuel > 0 || tank) add('fuel', fuel, 0, 100)
  // Fuel follows SimHub's unit setting. "Gallons" does not say US or imperial, so it is not converted.
  if (raw.get('dcp.gd.FuelUnit') === 'Liters' && (get('Fuel') > 0 || tank))
    add('fuelLitres', get('Fuel'), 0, 10000)
  return values
}

module.exports = function connect({
  publish,
  status,
  port = PORT,
  retryMs = 2000,
  staleMs = 2500,
  greetingMs = 3000,
}) {
  let socket, retry, greeting, stale
  let closed = false
  let last = ''
  let published = false

  const report = (state, detail) => {
    if (closed || last === state + detail) return
    last = state + detail
    status(state, detail)
  }
  const clear = () => {
    if (closed || !published) return
    published = false
    publish({})
  }

  function open() {
    const raw = new Map()
    let buffer = ''
    let ready = false
    let failure = ''
    const current = (socket = net.connect({ host: HOST, port }))
    current.setEncoding('utf8')
    const fail = (message) => {
      failure = message
      current.destroy()
    }
    greeting = setTimeout(() => fail('SimHub Property Server did not respond. Retrying.'), greetingMs)

    const read = (line) => {
      if (!ready) {
        if (!line.startsWith('SimHub Property Server'))
          return fail(`Another program is using port ${port}. SimHub Property Server is required.`)
        ready = true
        clearTimeout(greeting)
        current.write(PROPERTIES.map((name) => `subscribe ${name}\r\n`).join(''))
        report('connected', 'Connected to SimHub. Waiting for a game.')
        return
      }
      // Anything else is a ping or an error for a property this SimHub version does not have.
      const match = /^Property (\S+) \S+ (.*)$/.exec(line)
      if (!match || !PROPERTIES.includes(match[1])) return
      if (match[2] === '(null)') raw.delete(match[1])
      else {
        raw.set(match[1], match[2])
        return true
      }
      return match[1] !== CLOCK
    }

    const update = () => {
      clearTimeout(stale)
      if (raw.get(RUNNING) !== 'True') {
        clear()
        return report('connected', 'Connected to SimHub. Waiting for a game.')
      }
      stale = setTimeout(() => {
        clear()
        report('disconnected', 'SimHub stopped sending updates.')
      }, staleMs)
      report('connected', 'Receiving game data from SimHub.')
      published = true
      publish(normalize(raw))
    }

    current.on('data', (chunk) => {
      const lines = (buffer + chunk).split('\n')
      buffer = lines.pop()
      let changed = false
      for (const line of lines) {
        if (closed || current.destroyed) return
        if (read(line.replace(/^\uFEFF|\r$/g, ''))) changed = true
      }
      if (buffer.length > MAX_LINE) return fail('SimHub Property Server sent an invalid response. Retrying.')
      if (changed && !current.destroyed) update()
    })
    current.on('error', () => {})
    current.on('close', () => {
      clearTimeout(greeting)
      clearTimeout(stale)
      if (closed) return
      clear()
      if (failure) report('error', failure)
      else if (ready) report('disconnected', 'Lost the connection to SimHub. Reconnecting.')
      else
        report(
          'disconnected',
          'SimHub Property Server was not found. Start SimHub with the Property Server plugin enabled.',
        )
      if (!closed) retry = setTimeout(open, retryMs)
    })
  }

  report('connecting', 'Looking for SimHub on this computer.')
  open()

  return {
    close() {
      closed = true
      clearTimeout(retry)
      clearTimeout(greeting)
      clearTimeout(stale)
      socket.destroy()
    },
  }
}
