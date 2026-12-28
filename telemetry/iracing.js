// Read-only client for the iRacing SDK shared memory. It never writes to iRacing or sends it messages.
// Layout: https://github.com/vipoo/irsdk/blob/master/irsdk_defines.h
// Write markers: https://svappslab.com/iRacing/IRacingTelemetrySDK/irsdk-data-format/
const MAP_NAME = 'Local\\IRSDKMemMapFileName'
const HEADER_SIZE = 112
const VARIABLE_SIZE = 144
const MAX_VARIABLES = 4096
// Size and Buffer method for irsdk_VarType: char, bool, int, bitfield, float, double.
const TYPES = [
  [1, 'readUInt8'],
  [1, 'readUInt8'],
  [4, 'readInt32LE'],
  [4, 'readUInt32LE'],
  [4, 'readFloatLE'],
  [8, 'readDoubleLE'],
]
const VARIABLES = new Set([
  'IsOnTrack',
  'Speed',
  'RPM',
  'Gear',
  'Lap',
  'PlayerCarPosition',
  'OnPitRoad',
  'dcBrakeBias',
  'Throttle',
  'Brake',
  'FuelLevel',
  'FuelLevelPct',
  'PitSvFlags',
  'PitSvFuel',
])
const FUEL_FILL = 0x10

const POLL_MS = 50
const RETRY_MS = 1000
const STALE_POLLS = 40

function windows(koffi) {
  const FILE_MAP_READ = 4
  const FILE_NOT_FOUND = 2
  const ACCESS_DENIED = 5
  const MEM_COMMIT = 0x1000
  const kernel = koffi.load('kernel32.dll')
  const openMapping = kernel.func('OpenFileMappingW', 'void *', ['uint32_t', 'int', 'str16'])
  const mapView = kernel.func('MapViewOfFile', 'void *', [
    'void *',
    'uint32_t',
    'uint32_t',
    'uint32_t',
    'size_t',
  ])
  const unmapView = kernel.func('UnmapViewOfFile', 'int', ['void *'])
  const closeHandle = kernel.func('CloseHandle', 'int', ['void *'])
  const lastError = kernel.func('GetLastError', 'uint32_t', [])
  // MEMORY_BASIC_INFORMATION. Alignment covers PartitionId on 64-bit Windows.
  const Region = koffi.struct({
    BaseAddress: 'void *',
    AllocationBase: 'void *',
    AllocationProtect: 'uint32_t',
    RegionSize: 'size_t',
    State: 'uint32_t',
    Protect: 'uint32_t',
    Type: 'uint32_t',
  })
  const query = kernel.func('VirtualQuery', 'size_t', ['void *', koffi.out(koffi.pointer(Region)), 'size_t'])

  return function open() {
    const mapping = openMapping(FILE_MAP_READ, 0, MAP_NAME)
    if (!mapping) {
      const code = lastError()
      if (code === FILE_NOT_FOUND) return null
      if (code === ACCESS_DENIED)
        throw Error('Windows denied access. Run Touchdown and iRacing with the same permissions.')
      throw Error(`Windows reported error ${code}.`)
    }
    const view = mapView(mapping, FILE_MAP_READ, 0, 0, 0)
    const close = () => {
      if (view) unmapView(view)
      closeHandle(mapping)
    }
    const region = {}
    if (!view || !query(view, region, koffi.sizeof(Region)) || region.State !== MEM_COMMIT) {
      close()
      throw Error('Windows could not open the shared memory.')
    }
    const size = Number(region.RegionSize)
    return {
      close,
      // Copies the bytes. Electron does not allow direct views of external memory.
      read(offset, length) {
        if (offset < 0 || length < 1 || offset + length > size)
          throw Error('The data does not fit its shared memory.')
        return Buffer.from(koffi.decode(view, offset, 'uint8_t', length))
      },
    }
  }
}

function readVariables(memory, { table, count, row, rowSize }) {
  const entries = memory.read(table, count * VARIABLE_SIZE)
  const raw = {}
  for (let at = 0; at < entries.length; at += VARIABLE_SIZE) {
    const name = entries.toString('latin1', at + 16, at + 48).split('\0', 1)[0]
    if (!VARIABLES.has(name)) continue
    const [width, method] = TYPES[entries.readInt32LE(at)] ?? []
    const offset = entries.readInt32LE(at + 4)
    const items = entries.readInt32LE(at + 8)
    if (!width || items !== 1 || offset < 0 || offset + width > rowSize) continue
    raw[name] = memory.read(row + offset, width)[method]()
  }
  return raw
}

// Returns null when iRacing is not connected, or no tick when it kept overwriting the data.
function readSample(memory) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const before = memory.read(0, HEADER_SIZE)
    if (!(before.readInt32LE(4) & 1)) return null
    const version = before.readInt32LE(0)
    const [count, table, buffers, rowSize] = [24, 28, 32, 36].map((at) => before.readInt32LE(at))
    if (version !== 2) throw Error(`Data format ${version} is not supported.`)
    if (buffers < 1 || buffers > 4 || count < 1 || count > MAX_VARIABLES || table < HEADER_SIZE)
      throw Error('The data header is invalid.')

    let slot = 48
    for (let next = 64; next < 48 + buffers * 16; next += 16)
      if (before.readInt32LE(next) > before.readInt32LE(slot)) slot = next
    const tick = before.readInt32LE(slot)
    const row = before.readInt32LE(slot + 4)
    if (row < HEADER_SIZE || rowSize < 1) throw Error('The data header is invalid.')
    const raw = readVariables(memory, { table, count, row, rowSize })

    const after = memory.read(0, HEADER_SIZE)
    const same = (start, end) => before.subarray(start, end).equals(after.subarray(start, end))
    // The begin marker changes before a write and the tick after it. Older headers leave the marker at 0.
    const begin = after.readInt32LE(slot + 8)
    if (same(0, 8) && same(24, 40) && same(slot, slot + 8) && (begin === tick || begin === 0))
      return { tick, values: normalize(raw) }
  }
  return {}
}

function normalize(raw) {
  // Out of the car, iRacing sends placeholders such as an empty tank and a fully pressed brake.
  if (raw.IsOnTrack !== 1) return {}
  const values = {}
  const add = (field, value, min, max) => {
    if (value >= min && value <= max) values[field] = value
  }
  // The SDK labels these "%" but sends 0 to 1. Allow for floating point overshoot at full travel.
  const percent = (value) => (value > 1 && value < 1.005 ? 100 : value * 100)

  add('speed', raw.Speed * 3.6, 0, 2000)
  add('rpm', raw.RPM, 0, 50000)
  add('driveGear', raw.Gear, -1, 20)
  add('lap', raw.Lap, 0, 1e6)
  // Position is 0 until the car is classified.
  add('position', raw.PlayerCarPosition, 1, 1000)
  add('inPit', raw.OnPitRoad, 0, 1)
  if (raw.dcBrakeBias > 0) add('brakeBias', raw.dcBrakeBias, 0, 100)
  add('throttle', percent(raw.Throttle), 0, 100)
  add('brake', percent(raw.Brake), 0, 100)
  add('fuel', percent(raw.FuelLevelPct), 0, 100)
  add('fuelLitres', raw.FuelLevel, 0, 10000)
  const service = raw.PitSvFlags
  if (service !== undefined) {
    ;['pitLF', 'pitRF', 'pitLR', 'pitRR'].forEach((field, bit) => (values[field] = (service >> bit) & 1))
    // iRacing keeps the last amount when refuelling is not selected.
    add('pitFuel', service & FUEL_FILL ? raw.PitSvFuel : 0, 0, 10000)
  }
  return values
}

module.exports = function connect({ publish, status, platform = process.platform, koffi }) {
  if (platform !== 'win32') {
    status('error', 'iRacing telemetry is only available when Touchdown runs on Windows.')
    return { close() {} }
  }

  let open, memory, tick, timer
  let idle = 0
  let closed = false
  let seen = false
  let published = false
  let last = ''

  const report = (state, detail) => {
    if (closed || last === state + detail) return
    last = state + detail
    status(state, detail)
  }
  // Closing the mapping matters: an open handle keeps iRacing's last data alive after it exits.
  const release = () => {
    memory?.close()
    memory = tick = undefined
    idle = 0
  }
  const lose = () => {
    release()
    if (closed || !published) return
    published = false
    publish({})
  }

  function step() {
    let sample
    try {
      open ??= windows(koffi ?? require('koffi'))
      memory ??= open()
      sample = memory && readSample(memory)
    } catch (error) {
      lose()
      return report('error', `Cannot read iRacing telemetry. ${error.message}`)
    }
    if (sample && (sample.tick === undefined || sample.tick === tick)) {
      if (++idle < STALE_POLLS) return
      sample = null
    }
    if (!sample) {
      lose()
      if (seen) report('disconnected', 'iRacing stopped sending telemetry. Waiting for it to return.')
      else report('connecting', 'Waiting for iRacing. Join a session to start.')
      return
    }
    // The first tick may be left over from an earlier session. Wait until it moves.
    const first = tick === undefined
    tick = sample.tick
    idle = 0
    if (first) return
    seen = true
    if (Object.keys(sample.values).length) report('connected', 'Receiving live data from iRacing.')
    else report('connected', 'Connected to iRacing. Get in the car to see live readings.')
    if (closed) return
    published = true
    publish(sample.values)
  }

  function run() {
    step()
    if (!closed) timer = setTimeout(run, memory ? POLL_MS : RETRY_MS)
  }

  report('connecting', 'Waiting for iRacing. Join a session to start.')
  timer = setTimeout(run)

  return {
    close() {
      closed = true
      clearTimeout(timer)
      release()
    },
  }
}
