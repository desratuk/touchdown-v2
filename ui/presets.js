/* Starter workspace. Key bindings are samples: match them to the game's own settings. */
window.starterWorkspace = () => {
  const stamp = Date.now().toString(36)
  let count = 0
  const id = (prefix) => `${prefix}-${stamp}-${(count++).toString(36)}`

  const MINT = '#5ce5bc'
  const AMBER = '#f5b13d'
  const RED = '#ff5f52'
  const WHITE = '#f3f8fa'
  const TITLE = '#9caab3'

  const chord = (value) => (value ? value.split(' ') : [])
  const control = (type, label, icon, color, keys, altKeys) => ({
    type,
    label,
    color,
    icon,
    keys: chord(keys),
    altKeys: chord(altKeys),
    image: '',
  })
  const button = (label, icon, keys, color = WHITE) => control('button', label, icon, color, keys)
  const hold = (label, icon, keys, color = WHITE) => control('hold', label, icon, color, keys)
  const toggle = (label, icon, keys, color = MINT, off) => control('toggle', label, icon, color, keys, off)
  const rocker = (label, icon, minus, plus, color = WHITE) =>
    control('rocker', label, icon, color, minus, plus)
  const wide = (item, span = 2) => ({ item, span })

  // A titled group with its controls placed on an even grid.
  function bay(title, x, y, w, h, columns, rows, items) {
    const gap = 12
    const pad = 14
    const top = 42
    const cellW = Math.floor((w - pad * 2 - gap * (columns - 1)) / columns)
    const cellH = Math.floor((h - top - pad - gap * (rows - 1)) / rows)
    let cell = 0
    const controls = items.map((entry) => {
      const { item, span } = entry.span ? entry : { item: entry, span: 1 }
      const column = cell % columns
      const row = Math.floor(cell / columns)
      cell += span
      return {
        id: id('control'),
        ...item,
        x: x + pad + column * (cellW + gap),
        y: y + top + row * (cellH + gap),
        w: cellW * span + gap * (span - 1),
        h: cellH,
      }
    })
    const frame = { id: id('group'), ...control('label', title, '', TITLE), x, y, w, h }
    return { frame, controls }
  }

  const page = (name, ...bays) => ({
    id: id('page'),
    name,
    controls: [...bays.flatMap((b) => b.controls), ...bays.map((b) => b.frame)],
  })
  const panel = (name, width, height, ...pages) => ({
    id: id('panel'),
    name,
    width,
    height,
    background: '#15181b',
    pages,
  })
  const profile = (name, ...panels) => ({ id: id('profile'), name, panels })

  const flight = profile(
    'Flight',
    panel(
      'Flight Deck',
      1000,
      640,
      page(
        'Flight',
        bay('Gear & Flaps', 752, 16, 232, 400, 2, 1, [
          toggle('Gear', 'plane-landing', 'KeyG'),
          rocker('Flaps', 'chevrons-up-down', 'F6', 'F7'),
        ]),
        bay('Lights', 16, 16, 304, 400, 2, 3, [
          toggle('Nav', 'navigation', 'Alt KeyN'),
          toggle('Beacon', 'siren', 'Alt KeyH'),
          toggle('Strobe', 'zap', 'KeyO'),
          toggle('Taxi', 'spotlight', 'Alt KeyJ'),
          toggle('Landing', 'flashlight', 'Control KeyL'),
          toggle('Cabin', 'lamp-ceiling', 'KeyL'),
        ]),
        bay('Autopilot', 336, 16, 400, 400, 6, 3, [
          wide(toggle('Master', 'power', 'KeyZ')),
          wide(button('Heading', 'compass', 'Control KeyH', MINT)),
          wide(button('Nav', 'route', 'Control KeyN', MINT)),
          wide(button('Altitude', 'mountain', 'Control KeyZ', MINT)),
          wide(button('Speed', 'gauge', 'Alt KeyR', MINT)),
          wide(button('Approach', 'crosshair', 'Control KeyA', MINT)),
          wide(rocker('Alt Set', 'mountain', 'Control PageDown', 'Control PageUp'), 3),
          wide(rocker('V/S', 'arrow-up-down', 'Control End', 'Control Home'), 3),
        ]),
        bay('Engine', 16, 432, 304, 192, 2, 1, [
          toggle('Engine', 'fan', 'Control KeyE', AMBER, 'Control Shift KeyE'),
          toggle('Pitot Heat', 'thermometer-sun', 'Shift KeyH', AMBER),
        ]),
        bay('Brakes & Spoilers', 336, 432, 400, 192, 3, 1, [
          toggle('Park Brake', 'circle-parking', 'Control NumpadDecimal', RED),
          toggle('Spoilers', 'wind-arrow-up', 'Slash', AMBER),
          hold('Brakes', 'octagon', 'NumpadDecimal', RED),
        ]),
        bay('Sim', 752, 432, 232, 192, 2, 1, [
          button('View', 'switch-camera', 'End'),
          button('Pause', 'pause', 'Escape', AMBER),
        ]),
      ),
      page(
        'Ground',
        bay('Services', 16, 16, 476, 400, 3, 2, [
          button('Pushback', 'truck', 'Shift KeyP', AMBER),
          button('Jetway', 'door-open', 'Control KeyJ'),
          button('Fuel', 'fuel', 'Shift KeyF'),
          button('Ground Power', 'plug-zap', 'Control Shift KeyP', AMBER),
          button('Baggage', 'luggage', 'Control Shift KeyB'),
          button('Doors', 'door-closed', 'Shift KeyE'),
        ]),
        bay('Electrical', 508, 16, 476, 400, 3, 2, [
          toggle('Battery', 'car-battery', 'Alt KeyB', AMBER),
          toggle('Alternator', 'zap', 'Alt KeyA', AMBER),
          toggle('Avionics', 'monitor', 'Alt KeyV'),
          toggle('Fuel Pump', 'droplets', 'Alt KeyP', AMBER),
          toggle('Anti Ice', 'snowflake', 'KeyH'),
          toggle('APU', 'fan', 'Alt KeyU'),
        ]),
        bay('Radio', 16, 432, 968, 192, 4, 1, [
          hold('Push to Talk', 'mic', 'Backquote', MINT),
          button('ATC', 'radio-tower', 'Alt KeyC', MINT),
          rocker('Volume', 'volume-2', 'Alt Minus', 'Alt Equal'),
          button('Checklist', 'clipboard-list', 'Shift KeyC'),
        ]),
      ),
      page(
        'Views',
        bay('Camera', 16, 16, 632, 608, 3, 3, [
          button('Cockpit', 'plane', 'F1', MINT),
          button('External', 'video', 'F2'),
          button('Tower', 'radio-tower', 'F3'),
          button('Panel', 'gauge', 'Control Digit1'),
          button('Overhead', 'sliders-horizontal', 'Control Digit2'),
          button('Pedestal', 'sliders-vertical', 'Control Digit3'),
          button('Left Wing', 'arrow-left', 'Control Digit4'),
          button('Reset', 'rotate-ccw', 'Control Space', AMBER),
          button('Right Wing', 'arrow-right', 'Control Digit5'),
        ]),
        bay('Display', 664, 16, 320, 608, 2, 3, [
          wide(rocker('Zoom', 'search', 'Minus', 'Equal')),
          button('Map', 'map', 'KeyV'),
          button('Nav Log', 'list', 'KeyN'),
          toggle('Hide UI', 'eye-off', 'Alt KeyI'),
          button('Capture', 'camera', 'F12'),
        ]),
      ),
    ),
    panel(
      'Glareshield',
      1200,
      320,
      page(
        'Autopilot',
        bay('Engage', 16, 16, 288, 268, 2, 1, [
          toggle('Master', 'power', 'KeyZ'),
          toggle('Director', 'crosshair', 'Control KeyF'),
        ]),
        bay('Modes', 300, 16, 472, 288, 3, 2, [
          button('Heading', 'compass', 'Control KeyH', MINT),
          button('Nav', 'route', 'Control KeyN', MINT),
          button('Approach', 'plane-landing', 'Control KeyA', MINT),
          button('Altitude', 'mountain', 'Control KeyZ', MINT),
          button('Speed', 'gauge', 'Alt KeyR', MINT),
          button('TOGA', 'plane-takeoff', 'Control Shift KeyG', AMBER),
        ]),
        bay('Targets', 788, 16, 396, 288, 2, 2, [
          rocker('Heading', 'compass', 'Control Delete', 'Control Insert'),
          rocker('Altitude', 'mountain', 'Control PageDown', 'Control PageUp'),
          rocker('Speed', 'gauge', 'Control Shift Delete', 'Control Shift Insert'),
          rocker('V/S', 'arrow-up-down', 'Control End', 'Control Home'),
        ]),
      ),
    ),
    panel(
      'Approach Phone',
      420,
      800,
      page(
        'Approach',
        bay('Configure', 14, 14, 392, 350, 3, 1, [
          toggle('Gear', 'plane-landing', 'KeyG'),
          rocker('Flaps', 'chevrons-up-down', 'F6', 'F7'),
          rocker('Trim', 'move-vertical', 'Numpad7', 'Numpad1'),
        ]),
        bay('Landing', 14, 378, 392, 408, 2, 3, [
          toggle('Lights', 'flashlight', 'Control KeyL'),
          toggle('Spoilers', 'wind-arrow-up', 'Slash', AMBER),
          button('Approach', 'crosshair', 'Control KeyA', MINT),
          button('Go Around', 'plane-takeoff', 'Control Shift KeyG', AMBER),
          wide(hold('Brakes', 'octagon', 'NumpadDecimal', RED)),
        ]),
      ),
      page(
        'Taxi',
        bay('Lights', 14, 14, 392, 270, 2, 2, [
          toggle('Taxi', 'spotlight', 'Alt KeyJ'),
          toggle('Beacon', 'siren', 'Alt KeyH'),
          toggle('Strobe', 'zap', 'KeyO'),
          toggle('Nav', 'navigation', 'Alt KeyN'),
        ]),
        bay('Ground', 14, 298, 392, 488, 2, 3, [
          toggle('Park Brake', 'circle-parking', 'Control NumpadDecimal', RED),
          button('Pushback', 'truck', 'Shift KeyP', AMBER),
          button('ATC', 'radio-tower', 'Alt KeyC', MINT),
          button('Map', 'map', 'KeyV'),
          wide(hold('Push to Talk', 'mic', 'Backquote', MINT)),
        ]),
      ),
    ),
    panel(
      'Radio Stack',
      1000,
      640,
      page(
        'Radios',
        bay('COM 1', 16, 16, 230, 368, 2, 2, [
          rocker('MHz', 'radio', 'Control Shift BracketLeft', 'Control Shift BracketRight', MINT),
          rocker('kHz', 'radio', 'Control BracketLeft', 'Control BracketRight', MINT),
          wide(button('Swap', 'arrow-left-right', 'Control Backslash', AMBER)),
        ]),
        bay('COM 2', 262, 16, 230, 368, 2, 2, [
          rocker('MHz', 'radio', 'Control Shift Comma', 'Control Shift Period', MINT),
          rocker('kHz', 'radio', 'Control Comma', 'Control Period', MINT),
          wide(button('Swap', 'arrow-left-right', 'Control Slash', AMBER)),
        ]),
        bay('NAV 1', 508, 16, 230, 368, 2, 2, [
          rocker('MHz', 'navigation', 'Shift Digit1', 'Shift Digit2'),
          rocker('kHz', 'navigation', 'Shift Digit3', 'Shift Digit4'),
          wide(button('Swap', 'arrow-left-right', 'Shift Digit5', AMBER)),
        ]),
        bay('NAV 2', 754, 16, 230, 368, 2, 2, [
          rocker('MHz', 'navigation', 'Shift Digit6', 'Shift Digit7'),
          rocker('kHz', 'navigation', 'Shift Digit8', 'Shift Digit9'),
          wide(button('Swap', 'arrow-left-right', 'Shift Digit0', AMBER)),
        ]),
        // One rocker per squawk digit, left to right.
        bay('Transponder', 16, 400, 722, 224, 7, 1, [
          rocker('1000s', 'hash', 'Control Shift Digit1', 'Control Shift Digit2'),
          rocker('100s', 'hash', 'Control Shift Digit3', 'Control Shift Digit4'),
          rocker('10s', 'hash', 'Control Shift Digit5', 'Control Shift Digit6'),
          rocker('1s', 'hash', 'Control Shift Digit7', 'Control Shift Digit8'),
          button('Standby', 'power', 'Control Shift KeyS', AMBER),
          button('Mode C', 'radar', 'Control Shift KeyA', MINT),
          button('Ident', 'scan-line', 'Control Shift KeyI', MINT),
        ]),
        bay('Transmit', 754, 400, 230, 224, 2, 1, [
          button('COM 1', 'mic', 'Control Digit6', MINT),
          button('COM 2', 'mic', 'Control Digit7', MINT),
        ]),
      ),
    ),
    panel(
      'Overhead',
      1200,
      640,
      page(
        'Systems',
        bay('Electrical', 16, 16, 376, 296, 3, 2, [
          toggle('Battery', 'car-battery', 'Alt KeyB', AMBER),
          button('Ground Power', 'plug-zap', 'Control Shift KeyP', AMBER),
          toggle('APU', 'fan', 'Alt KeyU'),
          toggle('Gen 1', 'zap', 'Shift KeyG', AMBER),
          toggle('Gen 2', 'zap', 'Shift KeyJ', AMBER),
          toggle('Avionics', 'monitor', 'Alt KeyV'),
        ]),
        bay('Fuel Pumps', 408, 16, 384, 296, 2, 2, [
          toggle('Left', 'droplets', 'Shift KeyL', AMBER),
          toggle('Right', 'droplets', 'Shift KeyR', AMBER),
          toggle('Centre', 'droplets', 'Shift KeyK', AMBER),
          toggle('Crossfeed', 'arrow-left-right', 'Shift KeyX', AMBER),
        ]),
        bay('Air', 808, 16, 376, 296, 3, 2, [
          toggle('Pack 1', 'air-vent', 'Shift KeyA'),
          toggle('Pack 2', 'air-vent', 'Shift KeyS'),
          toggle('APU Bleed', 'wind', 'Shift KeyU'),
          toggle('Bleed 1', 'wind', 'Shift KeyB'),
          toggle('Bleed 2', 'wind', 'Shift KeyN'),
          rocker('Temp', 'thermometer', 'Alt Comma', 'Alt Period'),
        ]),
        bay('Ice & Rain', 16, 328, 376, 296, 2, 2, [
          toggle('Anti Ice', 'snowflake', 'KeyH'),
          toggle('Wing Ice', 'snowflake', 'Shift KeyW'),
          toggle('Pitot Heat', 'thermometer-sun', 'Shift KeyH', AMBER),
          toggle('Wipers', 'cloud-rain', 'Shift KeyY'),
        ]),
        bay('Engine Start', 408, 328, 384, 296, 2, 2, [
          button('APU Start', 'fan', 'Shift KeyT', AMBER),
          toggle('Ignition', 'flame', 'Shift KeyI', AMBER),
          button('Start 1', 'engine', 'Alt Digit1', RED),
          button('Start 2', 'engine', 'Alt Digit2', RED),
        ]),
        bay('Cabin & Lights', 808, 328, 376, 296, 3, 2, [
          toggle('Seat Belts', 'armchair', 'Shift KeyM'),
          toggle('No Smoking', 'cigarette-off', 'Shift KeyO'),
          toggle('Emergency', 'siren', 'Shift KeyZ', RED),
          toggle('Logo', 'lightbulb', 'Shift KeyV'),
          toggle('Wing', 'spotlight', 'Alt KeyW'),
          toggle('Cabin', 'lamp-ceiling', 'KeyL'),
        ]),
      ),
    ),
  )

  const racing = profile(
    'Racing',
    panel(
      'Race Control',
      1000,
      640,
      page(
        'Race',
        bay('Car', 16, 16, 304, 400, 2, 2, [
          toggle('Ignition', 'key-round', 'Shift KeyI', RED),
          hold('Starter', 'engine', 'KeyS', AMBER),
          toggle('Pit Limiter', 'gauge', 'Alt KeyL', AMBER),
          toggle('Lights', 'car-front', 'KeyL'),
        ]),
        bay('Driver Aids', 336, 16, 400, 400, 2, 3, [
          rocker('Traction', 'car', 'Control KeyT', 'Shift KeyT', MINT),
          rocker('ABS', 'disc-3', 'Control KeyA', 'Shift KeyA', MINT),
          rocker('Brake Bias', 'sliders-horizontal', 'Control KeyB', 'Shift KeyB', RED),
          rocker('Engine Map', 'engine', 'Control KeyE', 'Shift KeyE', AMBER),
          rocker('TC Cut', 'activity', 'Control KeyY', 'Shift KeyY', MINT),
          rocker('Look', 'eye', 'Control ArrowLeft', 'Control ArrowRight'),
        ]),
        bay('Signals', 752, 16, 232, 400, 1, 3, [
          hold('Flash', 'zap', 'Shift KeyL', AMBER),
          hold('Radio', 'mic', 'KeyR', MINT),
          toggle('Rain Light', 'cloud-rain', 'Control KeyL', RED),
        ]),
        bay('Information', 16, 432, 720, 192, 5, 1, [
          button('Timing', 'timer', 'F1', MINT),
          button('Standings', 'list-ordered', 'F2', MINT),
          button('Relative', 'users', 'F3', MINT),
          button('Fuel', 'fuel', 'F4', AMBER),
          button('Tyres', 'circle-dot', 'F5', AMBER),
        ]),
        bay('Weather', 752, 432, 232, 192, 2, 1, [
          toggle('Wipers', 'droplets', 'Alt KeyR'),
          button('Pause', 'pause', 'Escape', AMBER),
        ]),
      ),
      page(
        'Pit Stop',
        bay('Service', 16, 16, 632, 400, 3, 2, [
          toggle('Refuel', 'fuel', 'Alt Digit1', AMBER),
          toggle('Tyres', 'circle-dot', 'Alt Digit2', AMBER),
          toggle('Repairs', 'wrench', 'Alt Digit3', AMBER),
          toggle('Windscreen', 'sparkles', 'Alt Digit4'),
          toggle('Swap Driver', 'users', 'Alt Digit5'),
          button('Clear All', 'circle-x', 'Alt Digit0', RED),
        ]),
        bay('Adjust', 664, 16, 320, 400, 1, 2, [
          rocker('Fuel Load', 'fuel', 'Alt Minus', 'Alt Equal', AMBER),
          rocker('Pressure', 'circle-gauge', 'Alt BracketLeft', 'Alt BracketRight'),
        ]),
        bay('Pit Menu', 16, 432, 968, 192, 6, 1, [
          button('Open', 'clipboard-list', 'KeyP', MINT),
          button('Up', 'arrow-up', 'ArrowUp'),
          button('Down', 'arrow-down', 'ArrowDown'),
          button('Less', 'arrow-left', 'ArrowLeft'),
          button('More', 'arrow-right', 'ArrowRight'),
          button('Confirm', 'check', 'Enter', MINT),
        ]),
      ),
    ),
    panel(
      'Button Box',
      420,
      800,
      page(
        'Drive',
        bay('Adjust', 14, 14, 392, 350, 3, 1, [
          rocker('TC', 'car', 'Control KeyT', 'Shift KeyT', MINT),
          rocker('ABS', 'disc-3', 'Control KeyA', 'Shift KeyA', MINT),
          rocker('Bias', 'sliders-horizontal', 'Control KeyB', 'Shift KeyB', RED),
        ]),
        bay('Controls', 14, 378, 392, 408, 2, 3, [
          toggle('Pit Limiter', 'gauge', 'Alt KeyL', AMBER),
          toggle('Wipers', 'droplets', 'Alt KeyR'),
          hold('Flash', 'zap', 'Shift KeyL', AMBER),
          hold('Look Back', 'mirror-rectangular', 'KeyB'),
          wide(hold('Radio', 'mic', 'KeyR', MINT)),
        ]),
      ),
      page(
        'Replay',
        bay('Playback', 14, 14, 392, 380, 2, 2, [
          button('Rewind', 'rewind', 'Shift ArrowLeft'),
          button('Forward', 'fast-forward', 'Shift ArrowRight'),
          wide(button('Play / Pause', 'play', 'Space', MINT)),
        ]),
        bay('Camera', 14, 408, 392, 378, 2, 2, [
          button('Next Car', 'car-front', 'KeyV'),
          button('Camera', 'switch-camera', 'KeyC'),
          wide(button('Save Clip', 'video', 'Alt KeyS', RED)),
        ]),
      ),
    ),
  )

  return { version: 1, profiles: [flight, racing] }
}
