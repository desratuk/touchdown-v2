// The editor, host and touch display use the same field names, units and rule semantics.
;(() => {
  const sources = {
    none: 'Keyboard only',
    xplane: 'X-Plane 12',
    msfs: 'Microsoft Flight Simulator',
    iracing: 'iRacing',
    simhub: 'SimHub',
  }
  const flight = ['xplane', 'msfs']
  const racing = ['iracing', 'simhub']
  const fuelSources = ['msfs', ...racing]
  const info = (label, unit, min, max, sources, decimals = 0) => ({
    label,
    unit,
    min,
    max,
    sources,
    decimals,
  })
  const flag = (label, sources = flight) => info(label, '', 0, 1, sources)
  const fields = {
    altitude: info('Altitude', 'ft', 0, 12000, flight),
    airspeed: info('Indicated airspeed', 'kt', 0, 240, flight),
    heading: info('Magnetic heading', '°', 0, 360, flight),
    headingBug: info('Selected heading', '°', 0, 360, flight),
    engineRpm: info('Engine 1 speed', 'rpm', 0, 3200, flight),
    verticalSpeed: info('Vertical speed', 'ft/min', -2000, 2000, flight),
    gear: info('Gear extension', '%', 0, 100, flight),
    gearNose: info('Nose gear extension', '%', 0, 100, flight),
    gearLeft: info('Left gear extension', '%', 0, 100, flight),
    gearRight: info('Right gear extension', '%', 0, 100, flight),
    gearHandle: flag('Gear handle down'),
    flaps: info('Flaps', '%', 0, 100, flight),
    autopilot: flag('Autopilot'),
    parkingBrake: flag('Parking brake'),
    landingLights: flag('Landing lights'),
    navLights: flag('Navigation lights'),
    com1: info('COM 1 active', 'MHz', 118, 137, flight, 3),
    com1Standby: info('COM 1 standby', 'MHz', 118, 137, flight, 3),
    speed: info('Speed', 'km/h', 0, 320, racing),
    rpm: info('Engine speed', 'rpm', 0, 9000, racing),
    driveGear: info('Current gear', '', -1, 8, racing),
    lap: info('Lap', '', 0, 100, racing),
    position: info('Race position', '', 1, 40, racing),
    inPit: flag('On pit road', racing),
    brakeBias: info('Brake bias', '%', 0, 100, racing, 1),
    throttle: info('Throttle', '%', 0, 100, racing),
    brake: info('Brake', '%', 0, 100, racing),
    pitFuel: info('Requested fuel', 'L', 0, 120, ['iracing'], 1),
    pitLF: flag('Change left front', ['iracing']),
    pitRF: flag('Change right front', ['iracing']),
    pitLR: flag('Change left rear', ['iracing']),
    pitRR: flag('Change right rear', ['iracing']),
    fuel: info('Fuel remaining', '%', 0, 100, fuelSources),
    fuelLitres: info('Fuel quantity', 'L', 0, 200, fuelSources, 1),
  }
  const commands = Object.fromEntries(
    Object.entries({
      gearDown: 'Lower gear',
      gearUp: 'Raise gear',
      flapsUp: 'Retract flaps one step',
      flapsDown: 'Extend flaps one step',
      autopilotToggle: 'Toggle autopilot',
      landingLightsToggle: 'Toggle landing lights',
      parkingBrakeToggle: 'Toggle parking brake',
      com1Swap: 'Swap COM 1 frequencies',
      headingDown: 'Decrease selected heading',
      headingUp: 'Increase selected heading',
    }).map(([id, label]) => [id, { label, sources: flight }]),
  )
  const type = (label, icon, hint) => ({ label, icon, hint })
  const types = {
    button: type('Button', 'SquareMousePointer', 'Tap once to send an action.'),
    hold: type('Hold', 'Hand', 'Hold down a shortcut until you lift your finger.'),
    toggle: type('Toggle', 'ToggleRight', 'Switch on and off. Link to a field for confirmed state.'),
    rocker: type('Rocker', 'ArrowLeftRight', 'Press either side. Hold to repeat.'),
    rotary: type('Rotary', 'Disc3', 'Tap to step or drag to adjust a value.'),
    slider: type(
      'Slider',
      'SlidersVertical',
      'Drag or tap to send steps. Link a field for the actual position.',
    ),
    switch: type('Switch', 'GitCommitHorizontal', 'Select one of three positions.'),
    guarded: type('Guarded', 'ShieldCheck', 'Press and hold to confirm a single action.'),
    gauge: type('Gauge', 'Gauge', 'Show a live reading on an analogue dial.'),
    readout: type('Readout', 'Binary', 'Display a precision digital reading.'),
    lamp: type('Lamp', 'Lightbulb', 'Light an indicator from a live value or a rule.'),
    timer: type('Timer', 'Timer', 'Start, pause and reset a shared stopwatch.'),
    label: type('Label', 'Type', 'Add a heading or instructions.'),
    image: type('Image', 'Image', 'Place your own panel artwork.'),
  }
  function bindings(type) {
    const key = (name, title, placeholder = 'Click to record') => [name, title, placeholder]
    switch (type) {
      case 'button':
      case 'hold':
      case 'guarded':
        return [key('keys', 'Shortcut')]
      case 'toggle':
        return [key('keys', 'Turning on'), key('altKeys', 'Turning off', 'Same as turning on')]
      case 'switch':
        return [key('keys', 'Left'), key('centerKeys', 'Centre'), key('altKeys', 'Right')]
      case 'rocker':
      case 'rotary':
      case 'slider':
        return [key('keys', 'Minus side'), key('altKeys', 'Plus side')]
      default:
        return []
    }
  }
  function matches(rule, values) {
    const reading = values?.[rule?.field]
    if (rule?.field === 'aircraft')
      return (
        typeof reading === 'string' &&
        typeof rule.value === 'string' &&
        !!rule.value.trim() &&
        reading.toLowerCase().includes(rule.value.trim().toLowerCase())
      )
    if (!Number.isFinite(reading) || !Number.isFinite(rule?.value)) return false
    switch (rule.op) {
      case '<':
        return reading < rule.value
      case '<=':
        return reading <= rule.value
      case '=':
        return reading === rule.value
      case '>=':
        return reading >= rule.value
      case '>':
        return reading > rule.value
      case '!=':
        return reading !== rule.value
      default:
        return false
    }
  }
  function pageFor(panel, previous, next) {
    return panel.rules?.find((rule) => matches(rule, next) && !matches(rule, previous))?.pageId ?? null
  }
  const extensionFields = ['gear', 'gearNose', 'gearLeft', 'gearRight']
  function lampRule({ type, threshold }) {
    return type === 'lamp' && threshold?.effect !== 'hide' ? threshold : undefined
  }
  function feedback(control, values) {
    const reading = values?.[control.field]
    if (!Number.isFinite(reading)) return null
    return extensionFields.includes(control.field) ? reading >= 99 : reading > 0
  }
  function format(field, value, decimals) {
    if (!Number.isFinite(value)) return '—'
    if (field === 'driveGear') {
      if (value === -1) return 'R'
      if (value === 0) return 'N'
    }
    return value.toFixed(decimals ?? fields[field]?.decimals ?? 0)
  }
  // Only used by Preview and Simulation. Live adapters never substitute example data.
  function demo(seconds = 0, source = 'none') {
    const wave = Math.sin(seconds / 6)
    const pit = seconds % 60 >= 50
    const speed = pit ? 65 : 178 + 80 * Math.sin(seconds / 3)
    const fuel = 72 - (seconds % 90) * 0.78
    const values = {
      altitude: Math.round(4500 + 950 * wave),
      airspeed: 145 + 18 * Math.cos(seconds / 6),
      heading: (276 + seconds * 1.25) % 360,
      verticalSpeed: 480 * Math.cos(seconds / 6),
      gear: 100,
      gearLeft: 100,
      gearRight: 100,
      gearNose: 100,
      headingBug: 280,
      engineRpm: 2270 + 120 * wave,
      gearHandle: 1,
      flaps: 25,
      autopilot: 1,
      parkingBrake: 0,
      landingLights: 1,
      navLights: 1,
      com1: 124.85,
      com1Standby: 121.7,
      speed,
      rpm: pit ? 3000 : 6100 + 1800 * Math.sin(seconds * 2),
      driveGear: pit ? 2 : Math.floor(speed / 43) + 1,
      lap: Math.floor(seconds / 60) + 7,
      position: 3,
      inPit: Number(pit),
      brakeBias: 56.4,
      throttle: pit ? 16 : Math.max(0, 42 + Math.cos(seconds / 3) * 56),
      brake: pit ? 0 : Math.max(0, -Math.cos(seconds / 3) * 65),
      pitFuel: 28,
      pitLF: 1,
      pitRF: 1,
      pitLR: 0,
      pitRR: 0,
      fuel,
      fuelLitres: fuel * (flight.includes(source) ? 1.9 : 0.72),
    }
    if (source && source !== 'none' && source !== 'demo') {
      for (const key in values) if (!fields[key].sources.includes(source)) delete values[key]
    }
    if (flight.includes(source)) values.aircraft = source === 'xplane' ? 'Cessna 172SP' : 'Airbus A320neo'
    return values
  }
  const example = demo()
  function sample(field) {
    return example[field]
  }
  function simulation(source) {
    const overrides = {}
    let values = demo(0, source)
    function read(seconds) {
      values = demo(seconds, source)
      for (const [key, value] of Object.entries(overrides)) {
        if (Number.isFinite(value) || (key === 'aircraft' && typeof value === 'string')) values[key] = value
        else delete values[key]
      }
      return values
    }
    function command(name) {
      if (!Object.hasOwn(commands, name) || !commands[name].sources.includes(source)) {
        throw Error('This simulator action is unavailable for this profile.')
      }
      const value = (key) => overrides[key] ?? values[key] ?? sample(key)
      switch (name) {
        case 'gearUp':
        case 'gearDown':
          overrides.gearHandle = Number(name === 'gearDown')
          for (const key of extensionFields) overrides[key] = 100 * overrides.gearHandle
          break
        case 'flapsDown':
        case 'flapsUp':
          overrides.flaps = Math.max(0, Math.min(100, value('flaps') + (name === 'flapsDown' ? 25 : -25)))
          break
        case 'com1Swap': {
          const active = value('com1')
          overrides.com1 = value('com1Standby')
          overrides.com1Standby = active
          break
        }
        case 'headingDown':
        case 'headingUp':
          overrides.headingBug =
            (Math.round(value('headingBug')) + (name === 'headingUp' ? 1 : -1) + 360) % 360
          break
        default: {
          const key = name.slice(0, -'Toggle'.length)
          overrides[key] = Number(!value(key))
        }
      }
    }
    function shortcut(control, side) {
      const { field, type } = control
      if (!field || !Number.isFinite(values[field])) return
      const current = overrides[field] ?? values[field]
      if (type === 'toggle')
        overrides[field] = feedback(control, { [field]: current })
          ? 0
          : extensionFields.includes(field)
            ? 100
            : 1
      else if (['rotary', 'slider', 'rocker'].includes(type)) {
        const { min, max } = fields[field]
        overrides[field] = Math.max(min, Math.min(max, current + (side === 'plus' ? 1 : -1)))
      }
    }
    return { read, command, overrides, shortcut }
  }
  const api = {
    simulation,
    extensionFields,
    sources,
    fields,
    commands,
    types,
    bindings,
    matches,
    pageFor,
    lampRule,
    feedback,
    format,
    demo,
    sample,
  }
  if (typeof module !== 'undefined') module.exports = api
  else window.Dashboard = api
})()
