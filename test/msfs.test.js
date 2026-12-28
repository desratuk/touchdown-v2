const { test } = require('node:test')
const assert = require('node:assert/strict')
const net = require('node:net')
const os = require('node:os')
const fs = require('node:fs')
const path = require('node:path')
const connect = require('../telemetry/msfs')

// The real node-simconnect library talks to this fake simulator over a local socket.
// Packets to the simulator: size, protocol, 0xf0000000 | type, id, body.
// Packets from the simulator: size, protocol, type, body.
const OPEN = 0x01,
  MAP = 0x04,
  TRANSMIT = 0x05,
  DEFINE = 0x0c,
  REQUEST = 0x0e,
  SUBSCRIBE = 0x17
const text = (body, at) => body.toString('latin1', at, body.indexOf(0, at))
const ints = (...list) => {
  const buffer = Buffer.alloc(list.length * 4)
  list.forEach((n, i) => buffer.writeUInt32LE(n, i * 4))
  return buffer
}

const flight = {
  'INDICATED ALTITUDE': 5500.5,
  'AIRSPEED INDICATED': 121.5,
  'PLANE HEADING DEGREES MAGNETIC': 271.25,
  'VERTICAL SPEED': -640,
  'GEAR TOTAL PCT EXTENDED': 42,
  'GEAR HANDLE POSITION': 1,
  'IS GEAR RETRACTABLE': 1,
  'TRAILING EDGE FLAPS LEFT PERCENT': 0.25,
  'FLAPS AVAILABLE': 1,
  'AUTOPILOT MASTER': 1,
  'AUTOPILOT AVAILABLE': 1,
  'BRAKE PARKING POSITION': 0,
  'LIGHT LANDING': 1,
  'LIGHT NAV': 0,
  'COM ACTIVE FREQUENCY:1': 124.85000000001,
  'COM STANDBY FREQUENCY:1': 118.005,
  'COM AVAILABLE:1': 1,
  'FUEL TOTAL QUANTITY': 100,
  'FUEL TOTAL CAPACITY': 200,
  'GEAR CENTER POSITION': 1,
  'GEAR LEFT POSITION': 0.5,
  'GEAR RIGHT POSITION': 0.25,
  'GENERAL ENG RPM:1': 2350.5,
  'NUMBER OF ENGINES': 1,
  'AUTOPILOT HEADING LOCK DIR': 90,
  TITLE: 'Baron G58 Asobo',
}
const sample = {
  altitude: 5500.5,
  airspeed: 121.5,
  heading: 271.25,
  verticalSpeed: -640,
  gear: 42,
  gearHandle: 1,
  flaps: 25,
  autopilot: 1,
  parkingBrake: 0,
  landingLights: 1,
  navLights: 0,
  com1: 124.85,
  com1Standby: 118.005,
  fuel: 50,
  fuelLitres: 100,
  gearNose: 100,
  gearLeft: 50,
  gearRight: 25,
  engineRpm: 2350.5,
  headingBug: 90,
  aircraft: 'Baron G58 Asobo',
}

async function until(check) {
  const end = Date.now() + 2000
  while (!check()) {
    if (Date.now() > end) throw Error('Timed out waiting for ' + check)
    await new Promise((resolve) => setTimeout(resolve, 2))
  }
}
const pause = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms))

class FakeSim {
  constructor(address) {
    Object.assign(this, { address, answers: true, running: 1, connections: 0, packets: [], refuse: [] })
  }
  start() {
    this.server = net.createServer((socket) => {
      this.socket = socket
      this.connections++
      this.packets = []
      let data = Buffer.alloc(0)
      socket.on('error', () => {})
      socket.on('data', (chunk) => {
        data = Buffer.concat([data, chunk])
        while (data.length >= 4 && data.length >= data.readUInt32LE(0)) {
          const size = data.readUInt32LE(0)
          this.receive({
            type: data.readUInt32LE(8) - 0xf0000000,
            id: data.readUInt32LE(12),
            body: Buffer.from(data.subarray(16, size)),
          })
          data = data.subarray(size)
        }
      })
    })
    return new Promise((resolve) => this.server.listen(this.address, resolve))
  }
  stop() {
    this.socket?.destroy()
    return new Promise((resolve) => (this.server?.listening ? this.server.close(resolve) : resolve()))
  }
  receive(packet) {
    this.packets.push(packet)
    if (packet.type === OPEN && this.answers) this.send(2, Buffer.alloc(256), Buffer.alloc(40))
    if (packet.type === SUBSCRIBE) this.sim(this.running)
    if ([MAP, DEFINE].includes(packet.type) && this.refuse.includes(text(packet.body, 4)))
      this.send(1, ints(7, packet.id, 0)) // name unrecognized
  }
  send(type, ...parts) {
    const body = Buffer.concat(parts)
    this.socket.write(Buffer.concat([ints(body.length + 12, 5, type), body]))
  }
  of(type) {
    return this.packets.filter((packet) => packet.type === type).map((packet) => packet.body)
  }
  sim(running) {
    this.send(4, ints(0xffffffff, this.of(SUBSCRIBE)[0].readUInt32LE(0), running))
  }
  // Values are looked up by the names the client asked for and tagged with the ids it chose.
  sample(changes = {}, request = this.of(REQUEST)[0].readUInt32LE(0)) {
    const values = { ...flight, ...changes }
    const entries = this.of(DEFINE)
      .filter((body) => !this.refuse.includes(text(body, 4)))
      .map((body) => [body.readUInt32LE(524), values[text(body, 4)]])
      .filter(([, value]) => value !== undefined)
    this.raw(entries, request)
  }
  raw(entries, request = 1) {
    const data = entries.map(([id, value]) => {
      const string = typeof value === 'string'
      const entry = Buffer.alloc(string ? 132 : 12) // strings are always 128 bytes
      entry.writeUInt32LE(id)
      if (string) entry.write(value, 4, 'latin1')
      else entry.writeDoubleLE(value, 4)
      return entry
    })
    this.send(8, ints(request, 1, 1, 2, 1, 1, entries.length), ...data)
  }
}

function setup(t, options) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'msfs-'))
  const address =
    process.platform === 'win32' ? '\\\\.\\pipe\\' + path.basename(dir) : path.join(dir, 'simconnect')
  const sim = new FakeSim(address)
  const log = { samples: [], states: [] }
  const feed = () =>
    (log.feed = connect({
      publish: (values) => log.samples.push(values),
      status: (state, detail) => log.states.push([state, detail]),
      platform: 'win32',
      pipe: address,
      retry: 20,
      ...options,
    }))
  t.after(async () => {
    log.feed?.close()
    await sim.stop()
    fs.rmSync(dir, { recursive: true, force: true })
  })
  return { sim, log, feed }
}

async function flying(t, options) {
  const context = setup(t, options)
  await context.sim.start()
  const feed = context.feed()
  await until(() => context.sim.of(REQUEST).length)
  context.sim.sample()
  await until(() => context.log.samples.length)
  return { ...context, feed }
}

test('registers documented variables, units and events', async (t) => {
  const { sim, log } = await flying(t)
  const defined = sim.of(DEFINE)
  assert.deepEqual(
    defined.map((body) => [text(body, 4), text(body, 260)]),
    [
      ['INDICATED ALTITUDE', 'feet'],
      ['AIRSPEED INDICATED', 'knots'],
      ['PLANE HEADING DEGREES MAGNETIC', 'degrees'],
      ['VERTICAL SPEED', 'feet/minute'],
      ['GEAR TOTAL PCT EXTENDED', 'percent'],
      ['GEAR HANDLE POSITION', 'percent over 100'],
      ['IS GEAR RETRACTABLE', 'bool'],
      ['TRAILING EDGE FLAPS LEFT PERCENT', 'percent over 100'],
      ['FLAPS AVAILABLE', 'bool'],
      ['AUTOPILOT MASTER', 'bool'],
      ['AUTOPILOT AVAILABLE', 'bool'],
      ['BRAKE PARKING POSITION', 'bool'],
      ['LIGHT LANDING', 'bool'],
      ['LIGHT NAV', 'bool'],
      ['COM ACTIVE FREQUENCY:1', 'MHz'],
      ['COM STANDBY FREQUENCY:1', 'MHz'],
      ['COM AVAILABLE:1', 'bool'],
      ['FUEL TOTAL QUANTITY', 'liters'],
      ['FUEL TOTAL CAPACITY', 'liters'],
      ['GEAR CENTER POSITION', 'percent over 100'],
      ['GEAR LEFT POSITION', 'percent over 100'],
      ['GEAR RIGHT POSITION', 'percent over 100'],
      ['GENERAL ENG RPM:1', 'rpm'],
      ['NUMBER OF ENGINES', 'number'],
      ['AUTOPILOT HEADING LOCK DIR', 'degrees'],
      ['TITLE', ''],
    ],
  )
  for (const [i, body] of defined.entries()) {
    assert.equal(body.readUInt32LE(0), 1)
    assert.equal(body.readUInt32LE(516), text(body, 4) === 'TITLE' ? 8 : 4) // string128 or float64
    assert.equal(body.readFloatLE(520), 0)
    assert.equal(body.readUInt32LE(524), i) // unique tag
  }
  assert.deepEqual(
    sim.of(MAP).map((body) => text(body, 4)),
    [
      'GEAR_DOWN',
      'GEAR_UP',
      'FLAPS_DECR',
      'FLAPS_INCR',
      'AP_MASTER',
      'LANDING_LIGHTS_TOGGLE',
      'PARKING_BRAKES',
      'COM_STBY_RADIO_SWAP',
      'HEADING_BUG_DEC',
      'HEADING_BUG_INC',
    ],
  )
  assert.deepEqual(
    sim.of(SUBSCRIBE).map((body) => text(body, 4)),
    ['Sim'],
  )
  // Request, definition, user aircraft, every visual frame, tagged, origin, interval, no limit.
  assert.deepEqual(sim.of(REQUEST), [ints(1, 1, 0, 2, 2, 0, 5, 0)])
  assert.equal(sim.of(TRANSMIT).length, 0)
  assert.deepEqual(log.samples, [sample])
  assert.deepEqual(
    log.states.map(([state]) => state),
    ['connecting', 'connecting', 'connected'],
  )
})

test('normalizes values', async (t) => {
  const { sim, log } = await flying(t)
  const next = async (changes) => {
    const count = log.samples.length
    sim.sample(changes)
    await until(() => log.samples.length > count)
    return log.samples.at(-1)
  }
  const odd = await next({
    'PLANE HEADING DEGREES MAGNETIC': -90,
    'AUTOPILOT MASTER': -1,
    'GEAR HANDLE POSITION': 0,
    'GEAR TOTAL PCT EXTENDED': 100.0001,
    'TRAILING EDGE FLAPS LEFT PERCENT': -0.001,
    'FUEL TOTAL QUANTITY': 0,
    'GEAR CENTER POSITION': 1.0001,
    'GEAR LEFT POSITION': -0.0001,
    'GENERAL ENG RPM:1': -0.2,
    'AUTOPILOT HEADING LOCK DIR': 360,
    TITLE: ' Baron G58 ',
  })
  assert.deepEqual(odd, {
    ...sample,
    heading: 270,
    gearHandle: 0,
    gear: 100,
    flaps: 0,
    fuel: 0,
    fuelLitres: 0,
    gearLeft: 0,
    engineRpm: 0,
    headingBug: 0,
    aircraft: 'Baron G58',
  })
  assert.equal((await next({ 'PLANE HEADING DEGREES MAGNETIC': 360 })).heading, 0)
})

test('leaves out missing, invalid and unsupported values', async (t) => {
  const { sim, log } = await flying(t)
  sim.sample({
    'INDICATED ALTITUDE': NaN,
    'AIRSPEED INDICATED': Infinity,
    'VERTICAL SPEED': undefined,
    'LIGHT NAV': undefined,
    'IS GEAR RETRACTABLE': 0,
    'FLAPS AVAILABLE': 0,
    'AUTOPILOT AVAILABLE': 0,
    'COM ACTIVE FREQUENCY:1': 0,
    'COM STANDBY FREQUENCY:1': 243,
    'FUEL TOTAL CAPACITY': 0,
    'NUMBER OF ENGINES': 0,
    'AUTOPILOT HEADING LOCK DIR': NaN,
    TITLE: '',
  })
  await until(() => log.samples.length === 2)
  assert.deepEqual(log.samples[1], { heading: 271.25, parkingBrake: 0, landingLights: 1, fuelLitres: 100 })
  sim.sample({ 'COM AVAILABLE:1': 0, 'FUEL TOTAL QUANTITY': -1 })
  await until(() => log.samples.length === 3)
  const { com1, com1Standby, fuel, fuelLitres, ...rest } = sample
  assert.deepEqual(log.samples[2], rest)
})

test('keeps the other readings when new ones are refused', async (t) => {
  const context = setup(t)
  const { sim, log } = context
  sim.refuse = [
    'GEAR CENTER POSITION',
    'GEAR LEFT POSITION',
    'GEAR RIGHT POSITION',
    'GENERAL ENG RPM:1',
    'NUMBER OF ENGINES',
    'AUTOPILOT HEADING LOCK DIR',
    'TITLE',
  ]
  await sim.start()
  const feed = context.feed()
  await until(() => sim.of(REQUEST).length)
  sim.sample()
  await until(() => log.samples.length)
  const { gearNose, gearLeft, gearRight, engineRpm, headingBug, aircraft, ...rest } = sample
  assert.deepEqual(log.samples, [rest])
  assert.equal(log.states.at(-1)[0], 'connected')
  await feed.command('gearUp')
})

test('follows the aircraft and never keeps an old name', async (t) => {
  const { sim, log } = await flying(t)
  const next = async (send) => {
    const count = log.samples.length
    send()
    await until(() => log.samples.length > count)
    return log.samples.at(-1)
  }
  const { aircraft, ...rest } = sample
  const title = 'x'.repeat(128) // fills the field, so nothing ends it
  assert.deepEqual(await next(() => sim.sample({ TITLE: title })), { ...sample, aircraft: title })
  assert.deepEqual(await next(() => sim.sample({ TITLE: '  ' })), rest)
  assert.deepEqual(await next(() => sim.sample({ TITLE: undefined })), rest)
  // A title that is cut short is dropped without losing the numbers before it.
  const id = sim.of(DEFINE).findIndex((body) => text(body, 4) === 'TITLE')
  const altitude = Buffer.alloc(12)
  altitude.writeDoubleLE(3000, 4)
  const short = () =>
    sim.send(8, ints(1, 1, 1, 2, 1, 1, 2), altitude, ints(id), Buffer.from('Baron G58 Asobo'))
  assert.deepEqual(await next(short), { altitude: 3000 })
  assert.deepEqual(await next(() => sim.sim(0)), {})
  sim.sim(1)
  assert.equal((await next(() => sim.sample({ TITLE: 'DA62 Asobo' }))).aircraft, 'DA62 Asobo')
})

test('ignores damaged samples and other requests', async (t) => {
  const { sim, log } = await flying(t)
  sim.raw([
    [0, 9000],
    [999, 1],
  ])
  sim.sample({ 'INDICATED ALTITUDE': 1 }, 7)
  sim.sample({ 'INDICATED ALTITUDE': 2 })
  await until(() => log.samples.length > 1)
  assert.deepEqual(log.samples.slice(1), [{ ...sample, altitude: 2 }])
})

test('sends only listed commands, once each', async (t) => {
  const { sim, feed } = await flying(t)
  const events = new Map(sim.of(MAP).map((body) => [text(body, 4), body.readUInt32LE(0)]))
  assert.equal(new Set(events.values()).size, 10)
  const expected = {
    gearDown: 'GEAR_DOWN',
    gearUp: 'GEAR_UP',
    flapsUp: 'FLAPS_DECR',
    flapsDown: 'FLAPS_INCR',
    autopilotToggle: 'AP_MASTER',
    landingLightsToggle: 'LANDING_LIGHTS_TOGGLE',
    parkingBrakeToggle: 'PARKING_BRAKES',
    com1Swap: 'COM_STBY_RADIO_SWAP',
    headingDown: 'HEADING_BUG_DEC',
    headingUp: 'HEADING_BUG_INC',
  }
  for (const name of Object.keys(expected)) await feed.command(name)
  for (const name of ['GEAR_UP', 'constructor', '', undefined])
    await assert.rejects(feed.command(name), /Unknown/)
  await until(() => sim.of(TRANSMIT).length >= 10)
  await pause()
  // User aircraft, event, no data, highest priority, group id is a priority.
  assert.deepEqual(
    sim.of(TRANSMIT),
    Object.values(expected).map((event) => ints(0, events.get(event), 0, 1, 16)),
  )
})

test('rejects a command the simulator does not have', async (t) => {
  const context = setup(t)
  context.sim.refuse = ['COM_STBY_RADIO_SWAP']
  await context.sim.start()
  const feed = context.feed()
  await until(() => context.sim.of(REQUEST).length)
  context.sim.sample()
  await until(() => context.log.samples.length)
  await assert.rejects(feed.command('com1Swap'), /does not have/)
  await feed.command('gearUp')
})

test('has no values or commands outside a flight', async (t) => {
  const { sim, log, feed } = setup(t)
  sim.running = 0
  await sim.start()
  const { command } = feed()
  await assert.rejects(command('gearUp'), /not connected/)
  await until(() => sim.of(REQUEST).length)
  sim.sample()
  await pause()
  assert.deepEqual(log.samples, [])
  await assert.rejects(command('gearUp'), /No flight/)

  sim.sim(1)
  sim.sample()
  await until(() => log.samples.length === 1)
  sim.sim(0)
  sim.sample()
  await until(() => log.samples.length === 2)
  await pause()
  assert.deepEqual(log.samples, [sample, {}])
  assert.equal(log.states.at(-1)[0], 'connecting')
  await assert.rejects(command('gearUp'), /No flight/)
  assert.equal(sim.of(TRANSMIT).length, 0)
})

test('rejects commands when samples stop', async (t) => {
  const { sim, log, feed } = await flying(t, { quiet: 30 })
  await pause()
  await assert.rejects(feed.command('gearUp'), /not responding/)
  sim.sample()
  await until(() => log.samples.length === 2)
  await feed.command('gearDown')
  await until(() => sim.of(TRANSMIT).length === 1)
})

test('clears values when the connection is lost and starts again', async (t) => {
  const { sim, log, feed } = await flying(t)
  sim.socket.destroy()
  await until(() => log.states.at(-1)[0] === 'disconnected')
  assert.deepEqual(log.samples, [sample, {}])
  await assert.rejects(feed.command('gearUp'), /not connected/)

  await until(() => sim.connections === 2 && sim.of(REQUEST).length)
  assert.equal(sim.of(DEFINE).length, 26)
  await assert.rejects(feed.command('gearUp'), /No flight/)
  sim.sample({ 'INDICATED ALTITUDE': 10 })
  await until(() => log.samples.length === 3)
  assert.deepEqual(log.samples[2], { ...sample, altitude: 10 })
  assert.equal(log.states.at(-1)[0], 'connected')
  assert.equal(sim.of(TRANSMIT).length, 0)
})

test('waits for the simulator to start and to start again', async (t) => {
  const { sim, log, feed } = setup(t)
  feed()
  await until(() => log.states.length === 2)
  await pause()
  assert.deepEqual(log.states, [
    ['connecting', 'Looking for Microsoft Flight Simulator'],
    ['disconnected', 'Microsoft Flight Simulator is not running on this computer'],
  ])
  await sim.start()
  await until(() => sim.of(REQUEST).length)
  sim.sample()
  await until(() => log.samples.length)
  sim.send(3) // quit
  await until(() => log.states.at(-1)[1] === 'Microsoft Flight Simulator has closed')
  assert.deepEqual(log.samples, [sample, {}])
  await until(() => sim.connections === 2)
})

test('close stops everything, also before the simulator answers', async (t) => {
  const { sim, log, feed } = setup(t)
  sim.answers = false
  await sim.start()
  feed().close()
  await pause()
  assert.equal(sim.connections, 0)
  assert.deepEqual(log.states, [])

  const waiting = feed()
  await until(() => sim.of(OPEN).length)
  let gone = false
  sim.socket.on('close', () => (gone = true))
  waiting.close()
  await until(() => gone)
  await pause()
  assert.equal(sim.connections, 1)
  assert.deepEqual(log.samples, [])
  assert.deepEqual(
    log.states.map(([state]) => state),
    ['connecting'],
  )
  await assert.rejects(waiting.command('gearUp'), /not connected/)
})

test('close during a flight publishes nothing more', async (t) => {
  const { sim, log, feed } = await flying(t)
  const states = log.states.length
  sim.sample()
  feed.close()
  feed.close()
  await pause()
  assert.equal(log.samples.length, 1)
  assert.equal(log.states.length, states)
  assert.equal(sim.connections, 1)
})

test('explains that the simulator needs Windows', async (t) => {
  const { sim, log, feed } = setup(t, { platform: 'darwin' })
  await sim.start()
  const { command } = feed()
  await pause()
  assert.deepEqual(log.states, [['error', 'Microsoft Flight Simulator needs Touchdown on Windows']])
  assert.equal(sim.connections, 0)
  await assert.rejects(command('gearUp'), /not connected/)
})
