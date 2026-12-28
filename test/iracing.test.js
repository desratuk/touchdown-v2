const test = require('node:test')
const assert = require('node:assert/strict')
const koffi = require('koffi')
const connect = require('../telemetry/iracing.js')

const TYPES = { bool: 1, int: 2, bitfield: 3, float: 4, double: 5 }
const TABLE = 4096
const ROW_SIZE = 512
const ROWS = [16384, 20480, 24576]
const SIZE = 28672

// Values follow an in-car SDK capture: https://github.com/tariknz/irdashies/tree/main/test-data
const inCar = () => ({
  SessionTime: ['double', 1234.5],
  IsOnTrack: ['bool', 1],
  Speed: ['float', 50],
  RPM: ['float', 6485.25],
  Gear: ['int', 5],
  Lap: ['int', 8],
  PlayerCarPosition: ['int', 38],
  OnPitRoad: ['bool', 0],
  dcBrakeBias: ['float', 57.125],
  Throttle: ['float', 1],
  Brake: ['float', 0.25],
  FuelLevel: ['float', 36.5],
  FuelLevelPct: ['float', 0.375],
  PitSvFlags: ['bitfield', 0b110101],
  PitSvFuel: ['float', 102],
})
const expected = {
  speed: 180,
  rpm: 6485.25,
  driveGear: 5,
  lap: 8,
  position: 38,
  inPit: 0,
  brakeBias: 57.125,
  throttle: 100,
  brake: 25,
  fuel: 37.5,
  fuelLitres: 36.5,
  pitLF: 1,
  pitRF: 0,
  pitLR: 1,
  pitRR: 0,
  pitFuel: 102,
}

function fixture(variables = inCar()) {
  const data = Buffer.alloc(SIZE)
  const names = Object.keys(variables)
  ;[2, 1, 60, 1, 0, 0, names.length, TABLE, ROWS.length, ROW_SIZE].forEach((value, i) =>
    data.writeInt32LE(value, i * 4),
  )
  ROWS.forEach((row, i) => data.writeInt32LE(row, 48 + i * 16 + 4))
  let offset = 0
  const entries = {}
  names.forEach((name, i) => {
    const [type] = variables[name]
    const at = TABLE + i * 144
    data.writeInt32LE(TYPES[type], at)
    data.writeInt32LE(offset, at + 4)
    data.writeInt32LE(1, at + 8)
    data.write(name, at + 16, 'latin1')
    entries[name] = { at, offset, type }
    offset += { bool: 1, double: 8 }[type] ?? 4
  })
  let tick = 100
  return {
    data,
    entries,
    // Fill the next buffer in the ring, as iRacing does on every tick.
    write(changes = {}, next = tick + 1) {
      tick = next
      const slot = 48 + (tick % ROWS.length) * 16
      const row = data.readInt32LE(slot + 4)
      Object.assign(variables, changes)
      data.writeInt32LE(tick, slot + 8)
      for (const name of names) {
        const { offset, type } = entries[name]
        const value = variables[name][1]
        if (type === 'bool') data.writeUInt8(value, row + offset)
        else if (type === 'int') data.writeInt32LE(value, row + offset)
        else if (type === 'bitfield') data.writeUInt32LE(value, row + offset)
        else if (type === 'double') data.writeDoubleLE(value, row + offset)
        else data.writeFloatLE(value, row + offset)
      }
      data.writeInt32LE(tick, slot)
      return slot
    },
  }
}

// Replaces kernel32.dll only. Memory is read from the fixture through the real koffi.
function setup(t, sim = fixture()) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const s = { sim, size: SIZE, error: 2, state: 0x1000, open: 0, views: 0, opened: 0, reads: 0 }
  s.values = []
  s.states = []
  const kernel = {
    OpenFileMappingW(access, inherit, name) {
      assert.deepEqual([access, inherit, name], [4, 0, 'Local\\IRSDKMemMapFileName'])
      if (!s.sim) return null
      s.open++
      s.opened++
      return 7n
    },
    MapViewOfFile(handle, access) {
      assert.deepEqual([handle, access], [7n, 4])
      if (s.noView) return null
      s.views++
      return koffi.address(s.sim.data)
    },
    VirtualQuery(view, region, length) {
      assert.equal(length, koffi.sizeof('void *') === 8 ? 48 : 28)
      Object.assign(region, { RegionSize: s.size, State: s.state })
      return length
    },
    UnmapViewOfFile: () => (s.views--, 1),
    CloseHandle: (handle) => (assert.equal(handle, 7n), s.open--, 1),
    GetLastError: () => s.error,
  }
  const fake = {
    ...koffi,
    load(name) {
      assert.equal(name, 'kernel32.dll')
      return { func: (name) => kernel[name] }
    },
    decode(...args) {
      s.reads++
      const bytes = koffi.decode(...args)
      s.afterRead?.(...args)
      return bytes
    },
  }
  s.start = () => {
    s.feed = connect({
      platform: 'win32',
      koffi: fake,
      publish: (values) => (s.values.push(values), s.onPublish?.()),
      status: (state, detail) => (s.states.push([state, detail]), s.onStatus?.(state)),
    })
    t.after(() => s.feed.close())
    t.mock.timers.tick(1)
    return s
  }
  s.tick = (changes, next) => {
    s.sim.write(changes, next)
    t.mock.timers.tick(50)
    return s.values.at(-1)
  }
  // Mock timers run a rescheduled timer once per tick, so advance one poll at a time.
  s.wait = (ms) => {
    for (let elapsed = 0; elapsed < ms; elapsed += 50) t.mock.timers.tick(50)
  }
  s.now = () => s.states.at(-1)[0]
  return s
}

test('decodes requested fields in dashboard units', (t) => {
  const s = setup(t).start()
  assert.deepEqual(s.tick(), expected)
  assert.deepEqual(s.states, [
    ['connecting', 'Waiting for iRacing. Join a session to start.'],
    ['connected', 'Receiving live data from iRacing.'],
  ])
  const next = s.tick({ Gear: ['int', -1], PitSvFlags: ['bitfield', 0b001010], OnPitRoad: ['bool', 1] })
  assert.deepEqual(next, {
    ...expected,
    driveGear: -1,
    inPit: 1,
    pitLF: 0,
    pitRF: 1,
    pitLR: 0,
    pitRR: 1,
    // Refuelling is not selected, although iRacing still reports 102 L.
    pitFuel: 0,
  })
  assert.equal(s.states.length, 2)
})

test('reads the newest of the rotating buffers', (t) => {
  const s = setup(t).start()
  for (let lap = 1; lap <= 7; lap++) assert.equal(s.tick({ Lap: ['int', lap] }).lap, lap)
  // A new session can restart the tick counter.
  s.sim.data.fill(0, 48, 52).fill(0, 64, 68).fill(0, 80, 84)
  assert.equal(s.tick({ Lap: ['int', 1] }, 1).lap, 1)
})

test('omits missing, unclassified and out of range values', (t) => {
  const variables = inCar()
  delete variables.dcBrakeBias
  delete variables.PitSvFlags
  const s = setup(t, fixture(variables)).start()
  const values = s.tick({
    PlayerCarPosition: ['int', 0],
    Speed: ['float', NaN],
    RPM: ['float', Infinity],
    FuelLevelPct: ['float', -1],
    Throttle: ['float', 1.0001],
  })
  assert.deepEqual(values, { driveGear: 5, lap: 8, inPit: 0, throttle: 100, brake: 25, fuelLitres: 36.5 })
})

test('hides placeholder readings while the player is out of the car', (t) => {
  const s = setup(t).start()
  assert.deepEqual(s.tick({ IsOnTrack: ['bool', 0] }), {})
  assert.deepEqual(s.states.at(-1), [
    'connected',
    'Connected to iRacing. Get in the car to see live readings.',
  ])
  assert.deepEqual(s.tick({ IsOnTrack: ['bool', 1] }), expected)
})

test('skips variables with an invalid type, count or offset', (t) => {
  const s = setup(t)
  const patch = (name, field, value) => s.sim.data.writeInt32LE(value, s.sim.entries[name].at + field)
  patch('Speed', 0, 6)
  patch('RPM', 0, -1)
  patch('Gear', 8, 0)
  patch('Lap', 8, 64)
  patch('Brake', 4, -4)
  patch('Throttle', 4, ROW_SIZE - 3)
  patch('FuelLevel', 4, 0x7fffffff)
  s.start()
  const values = s.tick()
  for (const field of ['speed', 'rpm', 'driveGear', 'lap', 'brake', 'throttle', 'fuelLitres'])
    assert.equal(field in values, false, field)
  assert.equal(values.fuel, 37.5)
})

for (const [name, offset, value] of [
  ['version', 0, 3],
  ['variable count', 24, 4097],
  ['negative variable count', 24, -1],
  ['variable table past the end', 28, SIZE - 144],
  ['variable table inside the header', 28, 8],
  ['buffer count', 32, 5],
  ['no buffers', 32, 0],
  ['row size', 36, 0],
  ['row inside the header', 48 + 2 * 16 + 4, 64],
  ['negative row', 48 + 2 * 16 + 4, -4096],
  ['row past the end', 48 + 2 * 16 + 4, SIZE - 4],
])
  test(`rejects an invalid ${name} and recovers`, (t) => {
    const s = setup(t)
    s.sim.write()
    const good = s.sim.data.readInt32LE(offset)
    s.sim.data.writeInt32LE(value, offset)
    s.start()
    assert.equal(s.now(), 'error')
    assert.match(s.states.at(-1)[1], /^Cannot read iRacing telemetry\. [A-Z].+\.$/)
    assert.deepEqual([s.open, s.views, s.values.length], [0, 0, 0])
    s.sim.data.writeInt32LE(good, offset)
    s.wait(1000)
    assert.deepEqual(s.tick(), expected)
    assert.equal(s.now(), 'connected')
  })

test('never reads past the mapped size', (t) => {
  const s = setup(t)
  s.size = 64
  s.start()
  assert.equal(s.now(), 'error')
  assert.equal(s.reads, 0)
  assert.deepEqual([s.open, s.views], [0, 0])
})

test('discards samples that iRacing overwrites during the read', (t) => {
  const s = setup(t).start()
  s.tick()
  // Mark the newest buffer as being rewritten once its values are being copied.
  s.afterRead = (view, offset) => {
    if (offset < ROWS[0]) return
    const slot = 48 + ROWS.findIndex((row) => offset < row + ROW_SIZE) * 16
    s.sim.data.writeInt32LE(s.sim.data.readInt32LE(slot) + 3, slot + 8)
  }
  s.tick({ Lap: ['int', 9] })
  assert.equal(s.values.length, 1)
  s.afterRead = null
  assert.equal(s.tick({ Lap: ['int', 10] }).lap, 10)
})

test('supports headers without write markers', (t) => {
  const s = setup(t).start()
  const slot = s.sim.write()
  s.sim.data.writeInt32LE(0, slot + 8)
  s.wait(50)
  assert.deepEqual(s.values, [expected])
})

test('ignores data left over from an earlier session', (t) => {
  const s = setup(t)
  s.sim.write()
  s.start()
  s.wait(10000)
  assert.deepEqual(s.values, [])
  assert.deepEqual(
    s.states.map(([state]) => state),
    ['connecting'],
  )
})

test('clears frozen data, releases the mapping and reconnects', (t) => {
  const s = setup(t).start()
  s.tick()
  s.wait(1900)
  assert.equal(s.now(), 'connected')
  assert.equal(s.values.length, 1)
  s.wait(100)
  assert.equal(s.now(), 'disconnected')
  assert.deepEqual(s.values.at(-1), {})
  assert.deepEqual([s.open, s.views], [0, 0])
  s.wait(10000)
  assert.equal(s.values.length, 2)
  assert.equal(s.states.length, 3)
  s.wait(1000)
  while (!s.open) s.wait(50)
  s.wait(50)
  assert.deepEqual(s.tick(), expected)
  assert.equal(s.now(), 'connected')
})

test('disconnects when iRacing exits and picks up a new session', (t) => {
  const s = setup(t).start()
  s.tick()
  s.sim.data.writeInt32LE(0, 4)
  s.wait(50)
  assert.equal(s.now(), 'disconnected')
  assert.deepEqual(s.values.at(-1), {})
  assert.deepEqual([s.open, s.views], [0, 0])
  s.sim = null
  s.wait(5000)
  assert.equal(s.states.length, 3)
  s.sim = fixture()
  s.wait(1000)
  assert.deepEqual(s.tick(), expected)
})

test('waits for iRacing and reports denied access', (t) => {
  const s = setup(t)
  s.sim = null
  s.start()
  s.wait(3000)
  assert.equal(s.states.length, 1)
  s.error = 5
  s.wait(1000)
  assert.equal(s.now(), 'error')
  assert.match(s.states.at(-1)[1], /same permissions/)
  s.error = 2
  s.wait(1000)
  assert.equal(s.now(), 'connecting')
})

test('releases the handle when mapping fails', (t) => {
  const s = setup(t)
  s.noView = true
  s.start()
  assert.equal(s.now(), 'error')
  assert.deepEqual([s.open, s.views, s.opened], [0, 0, 1])
  s.noView = false
  s.state = 0x2000
  s.wait(1000)
  assert.deepEqual([s.open, s.views, s.opened], [0, 0, 2])
})

test('closes from any point without further callbacks', (t) => {
  const s = setup(t).start()
  s.tick()
  s.feed.close()
  s.feed.close()
  assert.deepEqual([s.open, s.views], [0, 0])
  s.tick()
  s.wait(10000)
  assert.deepEqual([s.values.length, s.states.length, s.opened], [1, 2, 1])

  for (const hook of ['onPublish', 'onStatus']) {
    s.start()
    s[hook] = () => s.feed.close()
    s.tick()
    const count = s.values.length + s.states.length
    s.wait(10000)
    assert.equal(s.values.length + s.states.length, count, hook)
    assert.deepEqual([s.open, s.views], [0, 0], hook)
    s[hook] = null
  }
})

test('can be closed before the first read', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const load = () => assert.fail('must not load Windows libraries')
  connect({ platform: 'win32', koffi: { load }, publish: load, status() {} }).close()
  t.mock.timers.tick(5000)
})

test('reports other systems as unsupported without loading Windows libraries', () => {
  const states = []
  const feed = connect({ platform: 'darwin', publish: assert.fail, status: (...args) => states.push(args) })
  assert.deepEqual(states, [['error', 'iRacing telemetry is only available when Touchdown runs on Windows.']])
  assert.equal(feed.command, undefined)
  feed.close()
})
