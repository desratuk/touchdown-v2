const { once } = require('node:events')
const WebSocket = require('ws')

// Protocol: https://developer.x-plane.com/article/x-plane-web-api/ (v2, X-Plane 12.1.4+)
// Names and units: https://developer.x-plane.com/datarefs/
// Axes: https://developer.x-plane.com/article/screencoordinates/ (x points right, z points to the tail)
const AIRCRAFT = 'sim/aircraft/view/acf_relative_path'
const refs = {
  altitude: 'sim/cockpit2/gauges/indicators/altitude_ft_pilot',
  airspeed: 'sim/cockpit2/gauges/indicators/airspeed_kts_pilot',
  heading: 'sim/flightmodel/position/mag_psi',
  verticalSpeed: 'sim/cockpit2/gauges/indicators/vvi_fpm_pilot',
  gear: 'sim/flightmodel2/gear/deploy_ratio',
  gearType: 'sim/aircraft/parts/acf_gear_type',
  // Where each leg is attached, in metres. This stays the same as the gear moves.
  gearX: 'sim/aircraft/parts/acf_gear_xnodef',
  gearZ: 'sim/aircraft/parts/acf_gear_znodef',
  gearHandle: 'sim/cockpit2/controls/gear_handle_down',
  flaps: 'sim/cockpit2/controls/flap_system_deploy_ratio',
  autopilot: 'sim/cockpit2/autopilot/servos_on',
  landingLights: 'sim/cockpit2/switches/landing_lights_on',
  navLights: 'sim/cockpit2/switches/navigation_lights_on',
  com1: 'sim/cockpit2/radios/actuators/com1_frequency_hz_833',
  com1Standby: 'sim/cockpit2/radios/actuators/com1_standby_frequency_hz_833',
  // X-Plane 12.2 replaced the parking brake ratio and added aircraft that hold pressure with a valve.
  brake: 'sim/cockpit2/controls/wheel_brake_ratio',
  oldBrake: 'sim/cockpit2/controls/parking_brake_ratio',
  brakeTrap: 'sim/aircraft/gear/acf_park_brake_trap',
  brakeValve: 'sim/cockpit2/controls/park_brake_valve',
  engines: 'sim/aircraft/engine/acf_num_engines',
  engineSpeed: 'sim/cockpit2/engine/indicators/engine_speed_rpm',
  headingBug: 'sim/cockpit2/autopilot/heading_dial_deg_mag_pilot',
  name: 'sim/aircraft/view/acf_ui_name',
  description: 'sim/aircraft/view/acf_descrip',
  icao: 'sim/aircraft/view/acf_ICAO',
}
// The first name this X-Plane version has is used. "standy" is X-Plane's spelling.
const commands = {
  gearDown: ['sim/flight_controls/landing_gear_down'],
  gearUp: ['sim/flight_controls/landing_gear_up'],
  flapsUp: ['sim/flight_controls/flaps_up'],
  flapsDown: ['sim/flight_controls/flaps_down'],
  autopilotToggle: ['sim/autopilot/servos_toggle'],
  landingLightsToggle: ['sim/lights/landing_lights_toggle'],
  parkingBrakeToggle: ['sim/flight_controls/park_brake_toggle', 'sim/flight_controls/brakes_toggle_max'],
  com1Swap: ['sim/radios/com1_standy_flip'],
  headingDown: ['sim/autopilot/heading_down'],
  headingUp: ['sim/autopilot/heading_up'],
}

// Text arrives as base64 of a fixed-size buffer that ends at the first zero byte.
function text(data) {
  if (typeof data !== 'string') return ''
  const [value] = Buffer.from(data, 'base64').toString().split('\0')
  return value
    .slice(0, 128)
    .replace(/[\p{C}\s\uFFFD]+/gu, ' ')
    .trim()
}

// Sorts legs by position because X-Plane does not document what each index means. Legs near the
// centreline are not left or right. One is a nose leg only when it is well ahead of the side legs,
// which rules out a tailwheel or the main wheel of a glider with wheels on its wingtips.
function locate(legs) {
  const wide = Math.max(...legs.map(({ x }) => Math.abs(x)))
  const left = legs.filter(({ x }) => x < -wide / 4)
  const right = legs.filter(({ x }) => x > wide / 4)
  const known = legs.every(({ x, z }) => Number.isFinite(x) && Number.isFinite(z))
  if (!known || !left.length || !right.length) return { nose: [], left: [], right: [] }
  const front = Math.min(...[...left, ...right].map(({ z }) => z)) - wide / 2
  return { nose: legs.filter(({ x, z }) => Math.abs(x) <= wide / 4 && z < front), left, right }
}

// NaN marks anything missing or invalid and is left out of the sample.
function normalize(read) {
  const number = (key) => (Number.isFinite(read(key)) ? read(key) : NaN)
  const flag = (value) => (Number.isNaN(value) ? value : +(value >= 0.5))
  const percent = (ratio) => Math.min(100, Math.max(0, ratio * 100))
  const degrees = (angle) => ((angle % 360) + 360) % 360
  const mhz = (khz) => (khz > 0 ? Math.round(khz) / 1000 : NaN)
  // X-Plane always lists every gear position. Type 0 means the aircraft has no gear there.
  const types = read('gearType')
  const legs = [read('gear')]
    .flat()
    .map((ratio, i) => ({ ratio, x: read('gearX')?.[i], z: read('gearZ')?.[i] }))
    .filter((_, i) => types?.[i] > 0)
  const extension = (group) =>
    group.every(({ ratio }) => Number.isFinite(ratio))
      ? percent(group.reduce((sum, { ratio }) => sum + ratio, 0) / group.length)
      : NaN
  const { nose, left, right } = locate(legs)
  const brake = Number.isNaN(number('brake')) ? number('oldBrake') : number('brake')
  const values = {
    altitude: number('altitude'),
    airspeed: number('airspeed'),
    heading: degrees(number('heading')),
    headingBug: degrees(number('headingBug')),
    verticalSpeed: number('verticalSpeed'),
    // A zero in the speed list could mean a stopped engine or no engine, so check the count.
    engineRpm: number('engines') > 0 ? read('engineSpeed')?.[0] : NaN,
    gear: extension(legs),
    gearNose: extension(nose),
    gearLeft: extension(left),
    gearRight: extension(right),
    gearHandle: flag(number('gearHandle')),
    flaps: percent(number('flaps')),
    autopilot: flag(number('autopilot')),
    parkingBrake: flag(number('brakeTrap') > 0 ? number('brakeValve') : brake),
    landingLights: flag(number('landingLights')),
    navLights: flag(number('navLights')),
    com1: mhz(number('com1')),
    com1Standby: mhz(number('com1Standby')),
  }
  const aircraft = text(read('name')) || text(read('description')) || text(read('icao'))
  return {
    ...(aircraft && { aircraft }),
    ...Object.fromEntries(Object.entries(values).filter(([, value]) => Number.isFinite(value))),
  }
}

module.exports = function connect({
  publish,
  status,
  port = 8086,
  retry = 3000,
  quiet = 1000,
  timeout = 3000,
}) {
  let closed = false,
    session = null,
    timer,
    reported
  const report = (state, detail) => {
    if (closed || reported === state + detail) return
    reported = state + detail
    status(state, detail)
  }

  // One attempt, from finding X-Plane until the connection ends. Nothing carries over to the next.
  function attempt() {
    const abort = new AbortController()
    const { signal } = abort
    const values = new Map(),
      requests = new Map()
    let ws,
      heartbeat,
      aircraft,
      version = '',
      refIds = new Map(),
      commandIds = new Map(),
      requestId = 0,
      seen = 0,
      live = false,
      searching = false,
      checking = false

    function end(state, detail) {
      if (signal.aborted) return
      abort.abort()
      session = null
      clearInterval(heartbeat)
      ws?.terminate()
      for (const request of requests.values()) {
        clearTimeout(request.expiry)
        request.reject(Error(detail))
      }
      requests.clear()
      if (closed) return
      timer = setTimeout(attempt, retry)
      report(state, detail)
    }

    async function get(path) {
      const response = await fetch(`http://127.0.0.1:${port}/api${path}`, {
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(timeout)]),
      })
      const body = await response.text()
      if (response.status === 403)
        end('error', 'X-Plane is blocking connections. Allow incoming traffic in its Network settings.')
      signal.throwIfAborted()
      if (response.status === 404) return null
      if (!response.ok) throw Error('X-Plane returned ' + response.status)
      return JSON.parse(body)
    }

    // One unknown name can fail a whole lookup, so ask for each name when that happens.
    async function find(kind, names) {
      const query = async (list) =>
        (await get(`/v2/${kind}?fields=id,name&` + list.map((name) => 'filter[name]=' + name).join('&')))
          ?.data
      let found = await query(names)
      if (!found) {
        found = []
        for (const name of names) found.push(...((await query([name])) ?? []))
      }
      return new Map(found.map(({ id, name }) => [name, id]))
    }

    async function search() {
      refIds = await find('datarefs', [...Object.values(refs), AIRCRAFT])
      commandIds = await find('commands', Object.values(commands).flat())
      if (!refIds.size) end('connecting', 'Waiting for a flight to load in X-Plane')
      signal.throwIfAborted()
    }

    const request = (type, params) =>
      new Promise((resolve, reject) => {
        signal.throwIfAborted()
        const id = ++requestId
        const expiry = setTimeout(() => {
          requests.delete(id)
          reject(Error('X-Plane is not responding'))
        }, timeout)
        requests.set(id, { resolve, reject, expiry })
        ws.send(JSON.stringify({ req_id: id, type, params }))
      })
    const subscribe = (ids) => request('dataref_subscribe_values', { datarefs: ids.map((id) => ({ id })) })

    // IDs survive an aircraft change, but look again in case names were missing and take a full new sample.
    async function refresh() {
      searching = true
      await search()
      await request('dataref_unsubscribe_values', { datarefs: 'all' })
      values.clear()
      await subscribe([...refIds.values()])
      searching = false
    }

    function send() {
      if (!signal.aborted && live) publish(normalize((key) => values.get(refIds.get(refs[key]))))
    }

    function receive(data) {
      if (signal.aborted) return
      let message
      try {
        message = JSON.parse(data)
      } catch {
        return
      }
      seen = Date.now()
      if (message?.type === 'result') {
        const pending = requests.get(message.req_id)
        if (!pending) return
        requests.delete(message.req_id)
        clearTimeout(pending.expiry)
        if (message.success) pending.resolve()
        else pending.reject(Error(message.error_message || 'X-Plane refused the request'))
      }
      if (message?.type !== 'dataref_update_values' || !message.data) return
      // Only changed values arrive after the first update.
      for (const [id, value] of Object.entries(message.data)) values.set(Number(id), value)
      live = true
      report('connected', version ? 'Connected to X-Plane ' + version : 'Connected to X-Plane')
      send()
      const path = values.get(refIds.get(AIRCRAFT))
      if (path === undefined || searching) return
      if (aircraft !== undefined && aircraft !== path) refresh().catch(fail)
      aircraft = path
    }

    // Nothing arrives while the simulator is paused. Repeating a subscription is harmless and proves
    // X-Plane still answers, so the last values are still current.
    function check() {
      if (checking || Date.now() - seen < quiet) return
      checking = true
      subscribe([refIds.values().next().value]).then(() => {
        checking = false
        send()
      }, fail)
    }

    function fail(error) {
      const off = error.cause?.code === 'ECONNREFUSED'
      end('disconnected', off ? 'X-Plane is not running on this computer' : 'X-Plane is not responding')
    }

    async function run() {
      const about = await get('/capabilities')
      if (!about?.api?.versions?.includes('v2')) return end('error', 'X-Plane 12.1.4 or newer is needed')
      version = about['x-plane']?.version ?? ''
      // X-Plane has no datarefs until the first flight loads.
      if (!(await get('/v2/datarefs/count'))?.data)
        return end('connecting', 'Waiting for a flight to load in X-Plane')
      await search()
      ws = new WebSocket(`ws://127.0.0.1:${port}/api/v2`, {
        handshakeTimeout: timeout,
        maxPayload: 1 << 20,
        perMessageDeflate: false,
      })
      ws.on('error', () => {})
      ws.on('close', () => end('disconnected', 'The connection to X-Plane was lost'))
      ws.on('message', receive)
      await once(ws, 'open', { signal })
      await subscribe([...refIds.values()])
      signal.throwIfAborted()
      heartbeat = setInterval(check, quiet / 2)
    }

    session = {
      end,
      async command(name) {
        if (!live || ws.readyState !== WebSocket.OPEN) throw Error('X-Plane is not connected')
        // Never leave a command waiting in a frozen simulator.
        if (Date.now() - seen > quiet * 2) throw Error('X-Plane is not responding')
        const id = commands[name].map((command) => commandIds.get(command)).find(Boolean)
        if (!id) throw Error('This version of X-Plane does not have that command')
        // A zero duration is one press and release.
        await request('command_set_is_active', { commands: [{ id, is_active: true, duration: 0 }] })
      },
    }
    if (!reported) report('connecting', 'Looking for X-Plane')
    run().catch(fail)
  }

  timer = setTimeout(attempt)
  return {
    async command(name) {
      if (!Object.hasOwn(commands, name)) throw Error('Unknown X-Plane command')
      if (!session) throw Error('X-Plane is not connected')
      return session.command(name)
    },
    close() {
      closed = true
      clearTimeout(timer)
      session?.end('disconnected', 'X-Plane was disconnected')
    },
  }
}
