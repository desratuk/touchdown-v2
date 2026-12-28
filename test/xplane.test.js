const { test } = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const { once } = require('node:events')
const { setTimeout: sleep } = require('node:timers/promises')
const { isDeepStrictEqual } = require('node:util')
const { WebSocketServer } = require('ws')
const connect = require('../telemetry/xplane')

const LIMIT = 3000
const indicators = 'sim/cockpit2/gauges/indicators/'
const controls = 'sim/cockpit2/controls/'
const radios = 'sim/cockpit2/radios/actuators/'
const view = 'sim/aircraft/view/'
const parts = 'sim/aircraft/parts/'
const deployed = 'sim/flightmodel2/gear/deploy_ratio'
const rpm = 'sim/cockpit2/engine/indicators/engine_speed_rpm'
const engines = 'sim/aircraft/engine/acf_num_engines'
const headingDial = 'sim/cockpit2/autopilot/heading_dial_deg_mag_pilot'
// X-Plane sends its whole buffer, so anything can follow the first zero byte.
const buffer = (text) => Buffer.from(text + '\0\0old').toString('base64')
const aircraftPath = (name) => buffer(`Aircraft/${name}.acf`)

const cockpit = () => ({
  'sim/aircraft/view/acf_relative_path': aircraftPath('Baron'),
  [indicators + 'altitude_ft_pilot']: 4500.5,
  [indicators + 'airspeed_kts_pilot']: 121.25,
  'sim/flightmodel/position/mag_psi': 271.5,
  [indicators + 'vvi_fpm_pilot']: -500,
  'sim/flightmodel2/gear/deploy_ratio': [1, 0.5, 0.75, 0, 0, 0, 0, 0, 0, 0],
  'sim/aircraft/parts/acf_gear_type': [2, 2, 2, 0, 0, 0, 0, 0, 0, 0],
  [controls + 'gear_handle_down']: 1,
  [controls + 'flap_system_deploy_ratio']: 0.25,
  'sim/cockpit2/autopilot/servos_on': 1,
  'sim/cockpit2/switches/landing_lights_on': 0,
  'sim/cockpit2/switches/navigation_lights_on': 1,
  [radios + 'com1_frequency_hz_833']: 118055,
  [radios + 'com1_standby_frequency_hz_833']: 121500,
  [controls + 'wheel_brake_ratio']: 1,
  [controls + 'parking_brake_ratio']: 0,
  'sim/aircraft/gear/acf_park_brake_trap': 0,
  [controls + 'park_brake_valve']: 0,
  // Right, nose, left. The fourth position is unused but still holds numbers.
  [parts + 'acf_gear_xnodef']: [1.4, 0, -1.4, -9, 0, 0, 0, 0, 0, 0],
  [parts + 'acf_gear_znodef']: [0.3, -2.1, 0.3, -9, 0, 0, 0, 0, 0, 0],
  [engines]: 2,
  [rpm]: [2400.5, 2300, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [headingDial]: 90.5,
  [view + 'acf_ui_name']: buffer('Beechcraft Baron 58'),
  [view + 'acf_descrip']: buffer('Twin piston'),
  [view + 'acf_ICAO']: buffer('BE58'),
})
const sample = {
  aircraft: 'Beechcraft Baron 58',
  altitude: 4500.5,
  airspeed: 121.25,
  heading: 271.5,
  headingBug: 90.5,
  verticalSpeed: -500,
  engineRpm: 2400.5,
  gear: 75,
  gearNose: 50,
  gearLeft: 75,
  gearRight: 100,
  gearHandle: 1,
  flaps: 25,
  autopilot: 1,
  parkingBrake: 1,
  landingLights: 0,
  navLights: 1,
  com1: 118.055,
  com1Standby: 121.5,
}
const commandNames = [
  'sim/flight_controls/landing_gear_down',
  'sim/flight_controls/landing_gear_up',
  'sim/flight_controls/flaps_up',
  'sim/flight_controls/flaps_down',
  'sim/autopilot/servos_toggle',
  'sim/lights/landing_lights_toggle',
  'sim/flight_controls/park_brake_toggle',
  'sim/flight_controls/brakes_toggle_max',
  'sim/radios/com1_standy_flip',
  'sim/autopilot/heading_down',
  'sim/autopilot/heading_up',
]

// Stands in for X-Plane's web server, following the published protocol: IDs per session, a 404 when any
// filtered name is unknown, a full first update and then only changed values.
async function simulator(t, options = {}) {
  const sim = {
    flight: true,
    frozen: false,
    status: 0,
    versions: ['v1', 'v2', 'v3'],
    values: cockpit(),
    commands: commandNames,
    base: 1253033683000,
    requests: [],
    messages: [],
    activated: [],
    sockets: new Set(),
    ...options,
  }
  const list = (kind) => {
    const names = !sim.flight ? [] : kind === 'datarefs' ? Object.keys(sim.values) : sim.commands
    return names.map((name, i) => ({ id: sim.base + i + (kind === 'commands' ? 500 : 0), name }))
  }
  const server = http.createServer((req, res) => {
    sim.requests.push(req.url)
    if (sim.frozen) return
    const reply = (code, body) =>
      res.writeHead(code, { 'Content-Type': 'application/json' }).end(JSON.stringify(body))
    if (sim.status) return reply(sim.status, { error_code: 'forbidden', error_message: '' })
    const url = new URL(req.url, 'http://localhost')
    if (url.pathname === '/api/capabilities' && sim.versions.includes('v2'))
      return reply(200, { api: { versions: sim.versions }, 'x-plane': { version: '12.4.0' } })
    const [, kind, count] = /^\/api\/v2\/(datarefs|commands)(\/count)?$/.exec(url.pathname) ?? []
    if (!kind) return reply(404, { error_code: 'not_found', error_message: '' })
    if (count) return reply(200, { data: list(kind).length })
    const names = url.searchParams.getAll('filter[name]')
    const found = list(kind).filter(({ name }) => names.includes(name))
    if (found.length < names.length) return reply(404, { error_code: 'invalid_name', error_message: '' })
    reply(200, { data: found })
  })
  const wss = new WebSocketServer({ server, path: '/api/v2' })
  wss.on('connection', (ws) => {
    const subscribed = new Map()
    sim.sockets.add(ws)
    ws.on('close', () => sim.sockets.delete(ws))
    ws.push = () => {
      const data = {}
      for (const { id, name } of list('datarefs')) {
        const value = JSON.stringify(sim.values[name])
        if (!subscribed.has(id) || subscribed.get(id) === value) continue
        subscribed.set(id, value)
        data[id] = sim.values[name]
      }
      if (Object.keys(data).length) ws.send(JSON.stringify({ type: 'dataref_update_values', data }))
    }
    ws.on('message', (raw) => {
      const { req_id, type, params } = JSON.parse(raw)
      sim.messages.push({ type, params })
      if (sim.frozen) return
      const result = (extra) => ws.send(JSON.stringify({ req_id, type: 'result', ...extra }))
      if (type === 'command_set_is_active') {
        const [command] = params.commands
        const known = list('commands').find(({ id }) => id === command.id)
        if (sim.refuse || !known)
          return result({ success: false, error_code: 'invalid_command_id', error_message: 'Refused' })
        if (sim.silent) return
        sim.activated.push(known.name)
      }
      if (type === 'dataref_unsubscribe_values') subscribed.clear()
      if (type === 'dataref_subscribe_values')
        for (const { id } of params.datarefs) if (!subscribed.has(id)) subscribed.set(id, null)
      result({ success: true })
      ws.push()
    })
  })
  sim.set = (values) => {
    Object.assign(sim.values, values)
    for (const ws of sim.sockets) ws.push()
  }
  sim.drop = () => sim.sockets.forEach((ws) => ws.terminate())
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  sim.port = server.address().port
  t.after(() => {
    sim.drop()
    server.close()
    server.closeAllConnections()
  })
  return sim
}

function start(t, port, options) {
  const log = { samples: [], states: [], details: [] }
  const feed = connect({
    port,
    retry: 40,
    quiet: 100,
    timeout: 300,
    publish: (values) => log.samples.push(values),
    status: (state, detail) => {
      log.states.push(state)
      log.details.push(detail)
    },
    ...options,
  })
  t.after(() => feed.close())
  return { feed, log }
}

async function until(check, what) {
  const end = Date.now() + LIMIT
  while (!check()) {
    if (Date.now() > end) assert.fail('Timed out waiting for ' + what)
    await sleep(5)
  }
}
const lists = (sim) => sim.messages.filter(({ params }) => params.datarefs?.[1]?.id).length
const connected = (log) => until(() => log.states.at(-1) === 'connected' && log.samples.length, 'a sample')

test('publishes complete normalized samples from one subscription', async (t) => {
  const sim = await simulator(t)
  const { log } = start(t, sim.port)
  await connected(log)
  assert.deepEqual(log.states, ['connecting', 'connected'])
  assert.equal(log.details.at(-1), 'Connected to X-Plane 12.4.0')
  assert.deepEqual(log.samples.at(-1), sample)

  const requests = sim.requests.length
  sim.set({ [radios + 'com1_frequency_hz_833']: 121500, [radios + 'com1_standby_frequency_hz_833']: 118055 })
  await until(() => log.samples.at(-1).com1 === 121.5, 'the new frequency')
  assert.deepEqual(log.samples.at(-1), { ...sample, com1: 121.5, com1Standby: 118.055 })
  assert.equal(sim.requests.length, requests)
  assert.equal(lists(sim), 1)
})

test('leaves out missing and invalid values', async (t) => {
  const values = cockpit()
  delete values[indicators + 'altitude_ft_pilot']
  delete values['sim/aircraft/parts/acf_gear_type']
  values[indicators + 'airspeed_kts_pilot'] = null
  values[radios + 'com1_standby_frequency_hz_833'] = 0
  values[headingDial] = null
  delete values[rpm]
  for (const name of ['acf_ui_name', 'acf_descrip', 'acf_ICAO']) delete values[view + name]
  const sim = await simulator(t, { values })
  const { log } = start(t, sim.port)
  await connected(log)
  const { altitude, airspeed, gear, com1Standby, ...others } = sample
  const { aircraft, headingBug, engineRpm, gearNose, gearLeft, gearRight, ...rest } = others
  assert.deepEqual(log.samples.at(-1), rest)
})

test('names the aircraft without its path or a placeholder', async (t) => {
  const sim = await simulator(t)
  const { log } = start(t, sim.port)
  await connected(log)
  const named = async (values, expected) => {
    sim.set(values)
    await until(() => log.samples.at(-1).aircraft === expected, 'the name ' + expected)
  }
  await named({ [view + 'acf_ui_name']: buffer('') }, 'Twin piston')
  await named({ [view + 'acf_descrip']: buffer(' \t ') }, 'BE58')
  await named({ [view + 'acf_ICAO']: buffer('') }, undefined)
  assert.ok(!('aircraft' in log.samples.at(-1)))
  await named({ [view + 'acf_ui_name']: buffer(' Cessna\r\n\u0007172 ') }, 'Cessna 172')
  await named({ [view + 'acf_ui_name']: buffer('é'.repeat(125)) }, 'é'.repeat(125))
  await named({ [view + 'acf_ui_name']: buffer('A'.repeat(200)) }, 'A'.repeat(128))
})

test('reads the first engine and the selected heading', async (t) => {
  const sim = await simulator(t)
  const { log } = start(t, sim.port)
  await connected(log)
  sim.set({ [rpm]: [0, 2300], [headingDial]: 360 })
  await until(() => log.samples.at(-1).engineRpm === 0, 'the stopped engine')
  assert.equal(log.samples.at(-1).headingBug, 0)
  sim.set({ [engines]: 0 })
  await until(() => !('engineRpm' in log.samples.at(-1)), 'the aircraft without engines')
})

test('sorts gear by position and leaves out what it cannot place', async (t) => {
  const sim = await simulator(t)
  const { log } = start(t, sim.port)
  await connected(log)
  const legs = async (what, list, expected) => {
    const column = (i) => Array.from({ length: 10 }, (_, leg) => list[leg]?.[i] ?? 0)
    sim.set({
      [parts + 'acf_gear_type']: column(0).map((_, leg) => (list[leg] ? 2 : 0)),
      [parts + 'acf_gear_xnodef']: list.map(([x]) => x),
      [parts + 'acf_gear_znodef']: list.map(([, z]) => z),
      [deployed]: column(2),
    })
    const lights = () => {
      const { gearNose, gearLeft, gearRight } = log.samples.at(-1)
      return { gearNose, gearLeft, gearRight }
    }
    const wanted = { gearNose: undefined, gearLeft: undefined, gearRight: undefined, ...expected }
    await until(() => isDeepStrictEqual(lights(), wanted), what)
  }
  // Each leg is x, z and extension. Mains ahead of the centre of gravity are still mains.
  const tail = [0, 5, 1]
  await legs('a tailwheel', [[-1.2, -0.6, 0.25], [1.2, -0.6, 0.5], tail], { gearLeft: 25, gearRight: 50 })
  const nose = [0.3, -5, 0.25]
  await legs('an offset nose leg', [nose, [2.6, 0.8, 1], [-2.6, 0.8, 0]], {
    gearNose: 25,
    gearLeft: 0,
    gearRight: 100,
  })
  const wing = [
    [-5.5, 1, 1],
    [5.5, 1, 1],
  ]
  const body = [
    [-1.9, 4, 0.5],
    [1.9, 4, 1],
  ]
  await legs('four main legs', [[0, -24, 1], ...wing, ...body], {
    gearNose: 100,
    gearLeft: 75,
    gearRight: 100,
  })
  await legs(
    'wingtip wheels',
    [
      [0, -0.2, 0],
      [-8, 0.1, 1],
      [8, 0.1, 1],
    ],
    { gearLeft: 100, gearRight: 100 },
  )
  await legs(
    'wheels in a line',
    [
      [0, -2, 1],
      [0.01, 1, 1],
    ],
    {},
  )
  await legs(
    'a nose leg again',
    [
      [0, -2, 0.5],
      [-1, 1, 0.5],
      [1, 1, 0.5],
    ],
    {
      gearNose: 50,
      gearLeft: 50,
      gearRight: 50,
    },
  )
  await legs(
    'an unknown position',
    [
      [0, null, 0.5],
      [-1, 1, 0.5],
      [1, 1, 0.5],
    ],
    {},
  )
  assert.equal(log.samples.at(-1).gear, 50)
})

test('reads the parking brake on old versions and on aircraft with a brake valve', async (t) => {
  const values = cockpit()
  values['sim/aircraft/gear/acf_park_brake_trap'] = 1
  const valve = await simulator(t, { values })
  const first = start(t, valve.port)
  await connected(first.log)
  assert.equal(first.log.samples.at(-1).parkingBrake, 0)
  valve.set({ [controls + 'park_brake_valve']: 1 })
  await until(() => first.log.samples.at(-1).parkingBrake === 1, 'the closed valve')

  const old = cockpit()
  for (const name of ['wheel_brake_ratio', 'park_brake_valve']) delete old[controls + name]
  delete old['sim/aircraft/gear/acf_park_brake_trap']
  old[controls + 'parking_brake_ratio'] = 1
  const sim = await simulator(t, {
    values: old,
    versions: ['v1', 'v2'],
    commands: commandNames.filter((name) => !name.endsWith('park_brake_toggle')),
  })
  const second = start(t, sim.port)
  await connected(second.log)
  assert.deepEqual(second.log.samples.at(-1), sample)
  await second.feed.command('parkingBrakeToggle')
  assert.deepEqual(sim.activated, ['sim/flight_controls/brakes_toggle_max'])
})

test('sends each allowed command as one press and nothing else', async (t) => {
  const sim = await simulator(t)
  const { feed, log } = start(t, sim.port)
  await assert.rejects(feed.command('gearUp'), /not connected/)
  await connected(log)
  const expected = {
    gearDown: 'sim/flight_controls/landing_gear_down',
    gearUp: 'sim/flight_controls/landing_gear_up',
    flapsUp: 'sim/flight_controls/flaps_up',
    flapsDown: 'sim/flight_controls/flaps_down',
    autopilotToggle: 'sim/autopilot/servos_toggle',
    landingLightsToggle: 'sim/lights/landing_lights_toggle',
    parkingBrakeToggle: 'sim/flight_controls/park_brake_toggle',
    com1Swap: 'sim/radios/com1_standy_flip',
    headingDown: 'sim/autopilot/heading_down',
    headingUp: 'sim/autopilot/heading_up',
  }
  for (const name of Object.keys(expected)) await feed.command(name)
  assert.deepEqual(sim.activated, Object.values(expected))
  const sent = sim.messages.filter(({ type }) => type === 'command_set_is_active')
  assert.equal(sent.length, 10)
  for (const { params } of sent) {
    assert.equal(params.commands.length, 1)
    assert.deepEqual({ ...params.commands[0], id: 0 }, { id: 0, is_active: true, duration: 0 })
  }
  for (const name of ['sim/operation/quit', 'constructor', '', undefined])
    await assert.rejects(feed.command(name), /Unknown/)
  sim.refuse = true
  await assert.rejects(feed.command('gearUp'), /Refused/)
  assert.equal(sim.activated.length, 10)
})

test('rejects a command this X-Plane version does not have', async (t) => {
  const sim = await simulator(t, { commands: commandNames.filter((name) => !name.includes('com1')) })
  const { feed, log } = start(t, sim.port)
  await connected(log)
  await assert.rejects(feed.command('com1Swap'), /does not have/)
  await feed.command('gearDown')
})

test('reports a lost connection, rejects commands and reconnects with new IDs', async (t) => {
  const sim = await simulator(t)
  const { feed, log } = start(t, sim.port, { retry: 150 })
  await connected(log)
  sim.silent = true
  const pending = assert.rejects(feed.command('gearUp'), /lost/)
  await until(() => sim.messages.at(-1).type === 'command_set_is_active', 'the command')
  const count = log.samples.length
  // X-Plane restarts: new session IDs, and one reading no longer exists.
  sim.silent = false
  sim.base += 7000
  delete sim.values[indicators + 'altitude_ft_pilot']
  sim.drop()
  await until(() => log.states.at(-1) === 'disconnected', 'the loss')
  await pending
  await assert.rejects(feed.command('gearUp'), /not connected/)
  assert.equal(log.samples.length, count)
  await until(() => log.samples.length > count, 'the new session')
  const { altitude, ...rest } = sample
  assert.deepEqual(log.samples.at(-1), rest)
  assert.deepEqual(log.states, ['connecting', 'connected', 'disconnected', 'connected'])
  assert.deepEqual(sim.activated, [])
  await feed.command('gearUp')
  assert.deepEqual(sim.activated, ['sim/flight_controls/landing_gear_up'])
})

test('waits for the first flight, then searches again', async (t) => {
  const sim = await simulator(t, { flight: false })
  const { log } = start(t, sim.port)
  await until(() => sim.requests.length > 4, 'more than one look')
  assert.deepEqual(log.states, ['connecting', 'connecting'])
  assert.match(log.details.at(-1), /flight to load/)
  assert.ok(!sim.requests.some((url) => url.includes('filter')))
  assert.equal(sim.sockets.size, 0)
  sim.flight = true
  await connected(log)
  assert.deepEqual(log.samples.at(-1), sample)
})

test('searches again and drops old values when the aircraft changes', async (t) => {
  const sim = await simulator(t)
  const { feed, log } = start(t, sim.port)
  await connected(log)
  const searches = () => sim.requests.filter((url) => url.includes('/datarefs?')).length
  const before = searches()
  sim.set({
    'sim/aircraft/view/acf_relative_path': aircraftPath('Glider'),
    [indicators + 'airspeed_kts_pilot']: 55,
    [view + 'acf_ui_name']: buffer('ASK 21'),
  })
  await until(() => searches() > before, 'another search')
  await until(() => lists(sim) === 2, 'a new list')
  const count = log.samples.length
  await until(() => log.samples.length > count, 'a new sample')
  assert.deepEqual(log.samples.at(-1), { ...sample, aircraft: 'ASK 21', airspeed: 55 })
  assert.ok(sim.messages.some(({ params }) => params.datarefs === 'all'))
  assert.equal(log.states.at(-1), 'connected')
  await feed.command('flapsDown')
})

test('stays connected while paused but not while frozen', async (t) => {
  const sim = await simulator(t)
  const { feed, log } = start(t, sim.port)
  await connected(log)
  const count = log.samples.length
  await until(() => log.samples.length >= count + 2, 'samples while paused')
  assert.deepEqual(log.samples.at(-1), sample)
  assert.equal(log.states.at(-1), 'connected')
  sim.frozen = true
  await sleep(220)
  const sent = sim.messages.length
  await assert.rejects(feed.command('gearUp'), /not responding/)
  assert.equal(sim.messages.length, sent)
  await until(() => log.states.at(-1) === 'disconnected', 'the freeze to be noticed')
  sim.frozen = false
  await until(() => log.states.at(-1) === 'connected', 'recovery')
  assert.deepEqual(sim.activated, [])
})

test('explains old versions, blocked traffic and a closed simulator', async (t) => {
  const old = await simulator(t, { versions: ['v1'] })
  const first = start(t, old.port)
  await until(() => old.requests.length > 2, 'retries')
  assert.deepEqual(first.log.states, ['connecting', 'error'])
  assert.match(first.log.details.at(-1), /12\.1\.4/)

  const blocked = await simulator(t, { status: 403 })
  const second = start(t, blocked.port)
  await until(() => second.log.states.at(-1) === 'error', 'the refusal')
  assert.match(second.log.details.at(-1), /Network settings/)

  const server = http.createServer().listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = server.address()
  await new Promise((resolve) => server.close(resolve))
  const third = start(t, port)
  await until(() => third.log.states.at(-1) === 'disconnected', 'the refused connection')
  assert.match(third.log.details.at(-1), /not running/)
})

test('close stops everything at any stage', async (t) => {
  const sim = await simulator(t)
  const early = start(t, sim.port)
  early.feed.close()
  await sleep(30)
  assert.equal(sim.requests.length, 0)
  assert.deepEqual(early.log.states, [])

  for (const stage of ['capabilities', 'count', '/datarefs?', '/commands?']) {
    sim.requests.length = 0
    const { feed, log } = start(t, sim.port)
    await until(() => sim.requests.some((url) => url.includes(stage)), stage)
    feed.close()
    const states = log.states.length
    const samples = log.samples.length
    // One request may already be on its way.
    await sleep(20)
    const requests = sim.requests.length
    await sleep(100)
    assert.equal(log.states.length, states)
    assert.equal(log.samples.length, samples)
    assert.equal(sim.requests.length, requests)
    assert.equal(sim.sockets.size, 0)
  }

  const { feed, log } = start(t, sim.port)
  await connected(log)
  sim.silent = true
  const pending = assert.rejects(feed.command('gearUp'), /disconnected/)
  feed.close()
  feed.close()
  await pending
  const states = log.states.length
  const samples = log.samples.length
  sim.set({ [indicators + 'altitude_ft_pilot']: 1 })
  await until(() => sim.sockets.size === 0, 'the socket to close')
  await sleep(100)
  assert.equal(log.states.length, states)
  assert.equal(log.samples.length, samples)
  await assert.rejects(feed.command('gearUp'), /not connected/)
})
