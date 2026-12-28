// Names and units from Microsoft's SDK. All of these are documented for both MSFS 2020 and 2024.
// https://docs.flightsimulator.com/html/Programming_Tools/SimVars/Simulation_Variables.htm
// https://docs.flightsimulator.com/html/Programming_Tools/SimVars/Simulation_Variable_Units.htm
const variables = {
  altitude: ['INDICATED ALTITUDE', 'feet'],
  airspeed: ['AIRSPEED INDICATED', 'knots'],
  heading: ['PLANE HEADING DEGREES MAGNETIC', 'degrees'],
  verticalSpeed: ['VERTICAL SPEED', 'feet/minute'],
  gear: ['GEAR TOTAL PCT EXTENDED', 'percent'],
  gearHandle: ['GEAR HANDLE POSITION', 'percent over 100'],
  hasGear: ['IS GEAR RETRACTABLE', 'bool'],
  flaps: ['TRAILING EDGE FLAPS LEFT PERCENT', 'percent over 100'],
  hasFlaps: ['FLAPS AVAILABLE', 'bool'],
  autopilot: ['AUTOPILOT MASTER', 'bool'],
  hasAutopilot: ['AUTOPILOT AVAILABLE', 'bool'],
  parkingBrake: ['BRAKE PARKING POSITION', 'bool'],
  landingLights: ['LIGHT LANDING', 'bool'],
  navLights: ['LIGHT NAV', 'bool'],
  com1: ['COM ACTIVE FREQUENCY:1', 'MHz'],
  com1Standby: ['COM STANDBY FREQUENCY:1', 'MHz'],
  hasCom1: ['COM AVAILABLE:1', 'bool'],
  fuel: ['FUEL TOTAL QUANTITY', 'liters'],
  fuelCapacity: ['FUEL TOTAL CAPACITY', 'liters'],
  gearNose: ['GEAR CENTER POSITION', 'percent over 100'],
  gearLeft: ['GEAR LEFT POSITION', 'percent over 100'],
  gearRight: ['GEAR RIGHT POSITION', 'percent over 100'],
  engineRpm: ['GENERAL ENG RPM:1', 'rpm'],
  engines: ['NUMBER OF ENGINES', 'number'],
  headingBug: ['AUTOPILOT HEADING LOCK DIR', 'degrees'],
  // The title from aircraft.cfg. The only string, and last so that it cannot affect the numbers.
  aircraft: ['TITLE', null],
}
// https://docs.flightsimulator.com/html/Programming_Tools/Event_IDs/Event_IDs.htm
const commands = {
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
const keys = Object.keys(variables),
  names = Object.keys(commands)

const PIPE = '\\\\.\\pipe\\Microsoft Flight Simulator\\SimConnect'
const USER = 0, // the user's aircraft
  DATA = 1, // id of both the data definition and the request
  RUNNING = 1, // event ids: the flight started or stopped, then one for each command
  COMMAND = 2,
  HIGHEST = 1, // event priority
  SKIP = 5, // frames between samples, about 10 samples a second at 60 fps
  ENTRY = 12, // bytes in a tagged value: uint32 id, float64 value
  TITLE = 128 // bytes in the aircraft title, padded with zeros

// Anything missing or invalid ends up undefined or NaN and is left out of the sample.
function normalize(raw) {
  // Microsoft only guarantees that false is 0. True can be 1 or -1.
  const flag = (value) => (Number.isFinite(value) ? +(value !== 0) : NaN)
  const percent = (value) => Math.min(100, Math.max(0, value))
  const degrees = (value) => ((value % 360) + 360) % 360
  const mhz = (value) => (value >= 118 && value < 137 ? Math.round(value * 1000) / 1000 : NaN)
  const litres = raw.fuel >= 0 ? raw.fuel : NaN
  const values = {
    altitude: raw.altitude,
    airspeed: raw.airspeed,
    heading: degrees(raw.heading),
    verticalSpeed: raw.verticalSpeed,
    gear: raw.hasGear === 0 ? NaN : percent(raw.gear),
    gearHandle: raw.hasGear === 0 ? NaN : flag(Math.round(raw.gearHandle)),
    flaps: raw.hasFlaps === 0 ? NaN : percent(raw.flaps * 100),
    autopilot: raw.hasAutopilot === 0 ? NaN : flag(raw.autopilot),
    parkingBrake: flag(raw.parkingBrake),
    landingLights: flag(raw.landingLights),
    navLights: flag(raw.navLights),
    com1: raw.hasCom1 === 0 ? NaN : mhz(raw.com1),
    com1Standby: raw.hasCom1 === 0 ? NaN : mhz(raw.com1Standby),
    fuel: raw.fuelCapacity > 0 ? percent((litres / raw.fuelCapacity) * 100) : NaN,
    fuelLitres: litres,
    gearNose: raw.hasGear === 0 ? NaN : percent(raw.gearNose * 100),
    gearLeft: raw.hasGear === 0 ? NaN : percent(raw.gearLeft * 100),
    gearRight: raw.hasGear === 0 ? NaN : percent(raw.gearRight * 100),
    engineRpm: raw.engines === 0 ? NaN : Math.max(0, raw.engineRpm),
    headingBug: degrees(raw.headingBug),
    aircraft: raw.aircraft?.trim(),
  }
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) =>
      typeof value === 'string' ? value : Number.isFinite(value),
    ),
  )
}

module.exports = function connect({
  publish,
  status,
  platform = process.platform,
  pipe = PIPE,
  retry = 3000,
  quiet = 3000,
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

  // One attempt, from opening the pipe until the connection ends. Nothing carries over to the next.
  function attempt() {
    if (platform !== 'win32') return report('error', 'Microsoft Flight Simulator needs Touchdown on Windows')
    const {
      SimConnectConnection,
      Protocol,
      SimConnectDataType,
      SimConnectPeriod,
      DataRequestFlag,
      EventFlag,
    } = require('node-simconnect')
    const sim = new SimConnectConnection('Touchdown', Protocol.KittyHawk) // 2020 and newer
    const packets = new Map(), // packet id -> command it registered
      missing = new Set() // commands this simulator refused
    let ended = false,
      opened = false,
      running = false,
      seen = 0 // time of the last sample, 0 when no values are current

    function clear() {
      if (seen && !closed) publish({})
      seen = 0
    }

    function end(state, detail) {
      if (ended) return
      ended = true
      session = null
      sim.close()
      clear()
      if (closed) return
      timer = setTimeout(attempt, retry)
      report(state, detail)
    }

    // Listeners stay attached after the end, because an error without a listener would crash the app.
    const on = (event, listener) => sim.on(event, (data) => ended || listener(data))

    on('open', () => {
      opened = true
      // With tagged values, a variable the simulator refuses is just absent and cannot shift the others.
      keys.forEach((key, i) => {
        const type = key === 'aircraft' ? SimConnectDataType.STRING128 : SimConnectDataType.FLOAT64
        sim.addToDataDefinition(DATA, ...variables[key], type, 0, i)
      })
      names.forEach((name, i) => packets.set(sim.mapClientEventToSimEvent(COMMAND + i, commands[name]), name))
      sim.subscribeToSystemEvent(RUNNING, 'Sim') // also sends the current state
      sim.requestDataOnSimObject(
        DATA,
        DATA,
        USER,
        SimConnectPeriod.VISUAL_FRAME,
        DataRequestFlag.DATA_REQUEST_FLAG_TAGGED,
        0,
        SKIP,
      )
      report('connecting', 'Waiting for a flight in Microsoft Flight Simulator')
    })

    on('event', ({ clientEventId, data }) => {
      if (clientEventId !== RUNNING) return
      running = data === 1
      if (running) return
      clear()
      report('connecting', 'Waiting for a flight in Microsoft Flight Simulator')
    })

    // Menus and loading screens also produce values, but not from a flight.
    on('simObjectData', ({ requestID, defineCount, data }) => {
      if (requestID !== DATA || !running) return
      const raw = {}
      for (let i = 0; i < defineCount && data.remaining() >= ENTRY; i++) {
        const key = keys[data.readUint32()]
        if (!key) return // damaged, so none of it can be trusted
        if (key === 'aircraft') {
          if (data.remaining() < TITLE) break // cut short, but the numbers before it are complete
          raw.aircraft = data.readString128()
          continue
        }
        const value = data.readFloat64()
        if (Number.isFinite(value)) raw[key] = value
      }
      seen = Date.now()
      report('connected', 'Connected to Microsoft Flight Simulator')
      publish(normalize(raw))
    })

    on('exception', ({ sendId }) => {
      if (packets.has(sendId)) missing.add(packets.get(sendId))
    })
    on('quit', () => end('disconnected', 'Microsoft Flight Simulator has closed'))
    on('close', () => end('disconnected', 'The connection to Microsoft Flight Simulator was lost'))
    on('error', ({ code }) => {
      if (code === 'ENOENT') end('disconnected', 'Microsoft Flight Simulator is not running on this computer')
      else if (code === 'EACCES' || code === 'EPERM')
        end('error', 'Windows blocked the connection. Run Touchdown and the simulator as the same user')
      else if (opened) end('disconnected', 'The connection to Microsoft Flight Simulator was lost')
      else end('disconnected', 'Microsoft Flight Simulator is not responding')
    })

    session = {
      end,
      command(name) {
        if (!seen) throw Error('No flight is running in Microsoft Flight Simulator')
        // Never leave a command waiting in a frozen simulator.
        if (Date.now() - seen > quiet) throw Error('Microsoft Flight Simulator is not responding')
        if (missing.has(name)) throw Error('This simulator does not have that command')
        sim.transmitClientEvent(
          USER,
          COMMAND + names.indexOf(name),
          0,
          HIGHEST,
          EventFlag.EVENT_FLAG_GROUPID_IS_PRIORITY,
        )
      },
    }
    if (!reported) report('connecting', 'Looking for Microsoft Flight Simulator')
    // Without host and port the library looks for a SimConnect.cfg, which can name another computer.
    // The type given here replaces its default of IPv4, so it only opens this local pipe.
    sim.connect({ host: '', port: 0, type: 'pipe', address: pipe })
  }

  timer = setTimeout(attempt)
  return {
    // SimConnect does not acknowledge events. This resolves once the event is sent.
    async command(name) {
      if (!Object.hasOwn(commands, name)) throw Error('Unknown Microsoft Flight Simulator command')
      if (!session) throw Error('Microsoft Flight Simulator is not connected')
      session.command(name)
    },
    close() {
      closed = true
      clearTimeout(timer)
      session?.end()
    },
  }
}
