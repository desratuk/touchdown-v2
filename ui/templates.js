/* Ready-to-remix cockpits, one per simulator.
   Flight controls use simulator commands where they exist. Every Control + Alt chord is a sample:
   assign the same chord to that action in the simulator. The iRacing pit chords expect these macros:
   Left Front #!lf$, Right Front #!rf$, Left Rear #!lr$, Right Rear #!rr$, All Tyres #t$,
   No Tyres #cleartires$, Fuel 5 L #fuel -5l$ and #fuel +5l$, Windscreen #ws$, Fast Repair #fr$,
   Clear All #clear$. Its F keys are the black boxes iRacing documents.
   Shift, low fuel, sink rate and pit speed limits are examples to adjust per vehicle. */
;(() => {
  let count = 0 // never restarts, so adding a template twice cannot repeat an id

  window.cockpitTemplates = () => {
    const stamp = Date.now().toString(36)
    const id = (prefix) => `${prefix}-cockpit-${stamp}-${(count++).toString(36)}`

    const MINT = '#5ce5bc'
    const BLUE = '#6cc4ff'
    const AMBER = '#f5b13d'
    const RED = '#ff5f52'
    const WHITE = '#f3f8fa'
    const TITLE = '#9caab3'
    const INK = '#46525b'

    const control = (type, label, icon, color, extra) => ({
      type,
      label,
      color,
      icon,
      keys: [],
      altKeys: [],
      image: '',
      ...extra,
    })
    const chord = (key) => ['Control', 'Alt', key]
    const key = (name) => ({ keys: chord(name) })
    const pair = (minus, plus) => ({ keys: chord(minus), altKeys: chord(plus) })
    const three = (minus, center, plus) => ({ ...pair(minus, plus), centerKeys: chord(center) })
    const when = (field, op, value, effect = 'flash') => ({ threshold: { field, op, value, effect } })

    const gauge = (label, field, color = MINT, extra) =>
      control('gauge', label, '', color, { field, ...extra })
    const readout = (label, field, color = MINT, extra) =>
      control('readout', label, '', color, { field, ...extra })
    const lamp = (label, field, color = MINT) => control('lamp', label, '', color, { field })
    const warning = (label, color, ...rule) => control('lamp', label, '', color, when(...rule))
    const timer = (label) => control('timer', label, 'timer', BLUE)
    const span = (item, across, down) => ({ item, across, down })

    // Places items in the first free cells of an even grid.
    function grid(x, y, w, h, columns, rows, items) {
      const gap = 12
      const cellW = Math.floor((w - gap * (columns - 1)) / columns)
      const cellH = Math.floor((h - gap * (rows - 1)) / rows)
      const taken = new Set()
      return items.map((entry) => {
        const { item, across, down } = entry.item ? entry : span(entry, 1, 1)
        for (let cell = 0; cell < columns * rows; cell++) {
          const column = cell % columns
          const row = Math.floor(cell / columns)
          const cells = []
          for (let r = 0; r < down; r++) for (let c = 0; c < across; c++) cells.push(cell + r * columns + c)
          if (column + across > columns || row + down > rows || cells.some((i) => taken.has(i))) continue
          cells.forEach((i) => taken.add(i))
          return {
            id: id('control'),
            ...item,
            x: x + column * (cellW + gap),
            y: y + row * (cellH + gap),
            w: cellW * across + gap * (across - 1),
            h: cellH * down + gap * (down - 1),
          }
        }
        throw Error(`No room for ${item.label}`)
      })
    }
    // A titled frame around a grid.
    const bay = (title, x, y, w, h, columns, rows, items) => [
      ...grid(x + 14, y + 42, w - 28, h - 56, columns, rows, items),
      { id: id('frame'), ...control('label', title, '', TITLE), x, y, w, h },
    ]
    const grouped = (controls) => {
      const group = id('group')
      return controls.map((c) => ({ ...c, group }))
    }
    const page = (name, ...parts) => ({ id: id('page'), name, controls: parts.flat() })
    const panel = (name, width, height, look, ...pages) => ({
      id: id('panel'),
      name,
      width,
      height,
      ...look,
      pages,
    })
    const profile = (name, source, ...panels) => ({ id: id('profile'), name, source, panels })

    // Flight controls shared by X-Plane and Microsoft Flight Simulator.
    const gear = control('toggle', 'Gear', 'plane-landing', MINT, {
      command: 'gearDown',
      altCommand: 'gearUp',
      field: 'gearHandle',
    })
    const flapSteps = { command: 'flapsUp', altCommand: 'flapsDown' }
    const flaps = control('slider', 'Flaps', 'chevrons-up-down', MINT, { ...flapSteps, field: 'flaps' })
    const autopilot = control('toggle', 'Autopilot', 'power', MINT, {
      command: 'autopilotToggle',
      field: 'autopilot',
    })
    const landingLights = control('toggle', 'Landing Lights', 'flashlight', BLUE, {
      command: 'landingLightsToggle',
      field: 'landingLights',
    })
    const parkingBrake = control('toggle', 'Parking Brake', 'circle-parking', RED, {
      command: 'parkingBrakeToggle',
      field: 'parkingBrake',
    })
    const navLights = control('toggle', 'Nav Lights', 'navigation', BLUE, {
      ...key('KeyN'),
      field: 'navLights',
    })
    const headingKnob = control('rotary', 'HDG SEL', 'compass', BLUE, {
      field: 'headingBug',
      command: 'headingDown',
      altCommand: 'headingUp',
    })
    const swap = control('button', 'Swap', 'arrow-left-right', AMBER, { command: 'com1Swap' })
    const active = readout('COM 1 Active', 'com1')
    const standby = readout('COM 1 Standby', 'com1Standby', AMBER)
    const tuneMHz = control('rocker', 'Tune MHz', 'radio', AMBER, pair('BracketLeft', 'BracketRight'))
    const tuneKHz = control('rocker', 'Tune kHz', 'radio', AMBER, pair('Comma', 'Period'))
    const talk = control('hold', 'Push to Talk', 'mic', MINT, key('KeyT'))
    const sinkRate = warning('Sink Rate', RED, 'verticalSpeed', '<=', -1500)
    const gearDown = lamp('Gear Down', 'gear')

    const digit = (n) => control('button', String(n), '', WHITE, key(`Numpad${n}`))
    const checksPage = () =>
      page(
        'Engine & gear',
        bay('Engine 1', 16, 16, 566, 472, 1, 1, [gauge('Engine RPM', 'engineRpm')]),
        bay('Undercarriage', 598, 16, 586, 472, 3, 3, [
          span(lamp('Nose', 'gearNose'), 3, 1),
          lamp('Left', 'gearLeft'),
          readout('Extension', 'gear'),
          lamp('Right', 'gearRight'),
          span(gear, 3, 1),
        ]),
        bay('Approach', 16, 504, 1168, 248, 5, 1, [
          readout('Airspeed', 'airspeed'),
          readout('Altitude', 'altitude'),
          sinkRate,
          landingLights,
          parkingBrake,
        ]),
      )
    const numberPad = (x, y, w, h) =>
      grouped(
        bay('Number pad', x, y, w, h, 3, 5, [
          ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(digit),
          control('button', 'Clear', 'delete', RED, key('Backspace')),
          digit(0),
          control('button', 'Point', 'dot', WHITE, key('NumpadDivide')),
          span(control('button', 'Enter', 'corner-down-left', MINT, key('NumpadEnter')), 3, 1),
        ]),
      )
    const radioPage = () =>
      page(
        'Radio',
        bay('COM 1', 16, 16, 700, 360, 3, 2, [active, swap, standby, tuneMHz, tuneKHz, talk]),
        numberPad(732, 16, 452, 736),
        bay('Clock & navigation', 16, 392, 700, 360, 4, 2, [
          span(timer('Leg Time'), 2, 2),
          control('button', 'Ident', 'scan-line', MINT, key('KeyI')),
          control('button', 'Direct To', 'navigation-2', WHITE, key('KeyD')),
          control('button', 'Flight Plan', 'route', WHITE, key('KeyP')),
          control('button', 'Map', 'map', WHITE, key('KeyM')),
        ]),
      )

    const deck = { background: '#12171b', font: 'condensed', theme: 'graphite' }
    const xplane = profile(
      'X-Plane 12',
      'xplane',
      panel(
        'Flight Deck',
        1200,
        768,
        deck,
        page(
          'Fly',
          grid(16, 16, 1168, 64, 6, 1, [
            lamp('Autopilot', 'autopilot'),
            sinkRate,
            lamp('Flaps Out', 'flaps', AMBER),
            lamp('Parking Brake', 'parkingBrake', RED),
            lamp('Landing Lights', 'landingLights', BLUE),
            lamp('Nav Lights', 'navLights', BLUE),
          ]),
          bay('Flight instruments', 16, 96, 1168, 348, 4, 1, [
            gauge('Airspeed', 'airspeed'),
            gauge('Altitude', 'altitude'),
            gauge('Heading', 'heading', BLUE),
            gauge('V/S', 'verticalSpeed', AMBER),
          ]),
          bay('Landing gear', 16, 460, 290, 292, 2, 2, [
            span(gear, 1, 2),
            gearDown,
            readout('Extension', 'gear'),
          ]),
          bay('Flaps', 322, 460, 170, 292, 1, 1, [flaps]),
          bay('Autopilot', 508, 460, 390, 292, 3, 2, [span(autopilot, 1, 2), span(headingKnob, 2, 2)]),
          bay('Lights & brakes', 914, 460, 270, 292, 2, 1, [landingLights, parkingBrake]),
        ),
        radioPage(),
        checksPage(),
        page(
          'Systems',
          bay('Electrical', 16, 16, 576, 360, 3, 2, [
            control('toggle', 'Battery', 'car-battery', AMBER, key('KeyB')),
            control('toggle', 'Alternator', 'zap', AMBER, key('KeyA')),
            control('toggle', 'Avionics', 'monitor', MINT, key('KeyV')),
            control('toggle', 'Fuel Pump', 'droplets', AMBER, key('KeyF')),
            control('toggle', 'Pitot Heat', 'thermometer-sun', AMBER, key('KeyH')),
            navLights,
          ]),
          bay('Selectors & trim', 608, 16, 576, 360, 2, 2, [
            control('switch', 'Fuel L / Both / R', 'fuel', AMBER, three('Digit1', 'Digit2', 'Digit3')),
            control(
              'switch',
              'Magneto L / Both / R',
              'key-round',
              AMBER,
              three('Digit4', 'Digit5', 'Digit6'),
            ),
            control('rocker', 'Pitch Trim', 'move-vertical', WHITE, pair('Digit7', 'Digit8')),
            control('rocker', 'Rudder Trim', 'move-horizontal', WHITE, pair('Digit9', 'Digit0')),
          ]),
          bay('Engine', 16, 392, 776, 360, 4, 1, [
            control('hold', 'Starter', 'fan', AMBER, key('KeyS')),
            control('slider', 'Throttle', 'gauge', WHITE, pair('F1', 'F2')),
            control('slider', 'Propeller', 'fan', BLUE, pair('NumpadSubtract', 'NumpadAdd')),
            control('slider', 'Mixture', 'droplets', RED, pair('F5', 'F6')),
          ]),
          bay('Hold to confirm', 808, 392, 376, 360, 1, 2, [
            control('guarded', 'Fuel Cutoff', 'fuel', RED, { ...key('KeyX'), guardMs: 900 }),
            control('guarded', 'Engine Fire', 'flame', RED, { ...key('KeyE'), guardMs: 1500 }),
          ]),
        ),
      ),
      panel(
        'Approach Phone',
        420,
        800,
        deck,
        page(
          'Approach',
          grid(12, 12, 396, 196, 2, 2, [
            readout('Airspeed', 'airspeed'),
            readout('Altitude', 'altitude'),
            readout('Heading', 'heading', BLUE),
            readout('Vertical Speed', 'verticalSpeed', AMBER),
          ]),
          bay('Configure', 12, 220, 396, 300, 3, 1, [gear, flaps, landingLights]),
          bay('Monitor', 12, 532, 396, 256, 2, 2, [
            gearDown,
            sinkRate,
            lamp('Autopilot', 'autopilot'),
            lamp('Parking Brake', 'parkingBrake', RED),
          ]),
        ),
        page(
          'Radio',
          bay('COM 1', 12, 12, 396, 484, 2, 4, [
            span(active, 2, 1),
            span(swap, 2, 1),
            span(standby, 2, 1),
            tuneMHz,
            tuneKHz,
          ]),
          bay('Clock & voice', 12, 508, 396, 280, 1, 2, [timer('Approach Time'), talk]),
        ),
      ),
    )

    const fuelLow = warning('Low Fuel', RED, 'fuel', '<=', 15)
    const flapsOut = lamp('Flaps Out', 'flaps', AMBER)
    const paper = (controls) => controls.map((c) => (c.type === 'label' ? { ...c, color: INK } : c))
    const kneeboard = panel(
      'Kneeboard',
      768,
      1024,
      { background: '#ded9cc', font: 'inter', theme: 'paper' },
      page(
        'Approach',
        grid(16, 16, 736, 104, 4, 1, [
          readout('Airspeed', 'airspeed'),
          readout('Altitude', 'altitude'),
          readout('Heading', 'heading', BLUE),
          readout('Vertical Speed', 'verticalSpeed', AMBER),
        ]),
        paper(bay('Configure', 16, 136, 736, 420, 4, 1, [gear, flaps, landingLights, parkingBrake])),
        paper(
          bay('Monitor', 16, 572, 736, 436, 2, 3, [
            gearDown,
            flapsOut,
            sinkRate,
            fuelLow,
            autopilot,
            timer('Approach Time'),
          ]),
        ),
      ),
      page(
        'Radio',
        paper(bay('COM 1', 16, 16, 736, 376, 2, 3, [active, standby, span(swap, 2, 1), tuneMHz, tuneKHz])),
        paper(numberPad(16, 408, 736, 600)),
      ),
    )
    const target = (label, icon, minus, plus) => control('rotary', label, icon, BLUE, pair(minus, plus))
    const msfs = profile(
      'Microsoft Flight Simulator',
      'msfs',
      panel(
        'Airliner Deck',
        1200,
        768,
        { background: '#141a21', font: 'inter', theme: 'graphite' },
        page(
          'Autoflight',
          bay('Current values & target knobs', 16, 16, 1168, 356, 5, 3, [
            readout('Airspeed', 'airspeed'),
            readout('Heading', 'heading'),
            lamp('Engaged', 'autopilot'),
            readout('Altitude', 'altitude'),
            readout('Vertical Speed', 'verticalSpeed'),
            span(target('Speed Select', 'gauge', 'Digit1', 'Digit2'), 1, 2),
            span(headingKnob, 1, 2),
            span(autopilot, 1, 2),
            span(target('Altitude Select', 'mountain', 'Digit3', 'Digit4'), 1, 2),
            span(target('V/S Select', 'arrow-up-down', 'Digit5', 'Digit6'), 1, 2),
          ]),
          bay('Landing gear', 16, 388, 300, 364, 2, 2, [
            span(gear, 1, 2),
            gearDown,
            readout('Extension', 'gear'),
          ]),
          bay('Flaps', 332, 388, 340, 364, 2, 2, [
            span(control('rocker', 'Flaps', 'chevrons-up-down', AMBER, flapSteps), 1, 2),
            gauge('Position', 'flaps', AMBER),
            flapsOut,
          ]),
          bay('Lights & brakes', 688, 388, 496, 364, 3, 2, [
            landingLights,
            navLights,
            parkingBrake,
            control('toggle', 'Strobe', 'zap', BLUE, key('KeyS')),
            control('toggle', 'Beacon', 'siren', RED, key('KeyB')),
            control('toggle', 'Taxi', 'spotlight', BLUE, key('KeyX')),
          ]),
        ),
        radioPage(),
        checksPage(),
        page(
          'Systems',
          bay('Fuel', 16, 16, 576, 360, 2, 2, [
            span(gauge('Fuel', 'fuel'), 1, 2),
            readout('On Board', 'fuelLitres'),
            fuelLow,
          ]),
          bay('Engines', 608, 16, 576, 360, 2, 2, [
            control('hold', 'Start 1', 'fan', AMBER, key('F1')),
            control('hold', 'Start 2', 'fan', AMBER, key('F2')),
            control('guarded', 'Cutoff 1', 'octagon-x', RED, { ...key('F11'), guardMs: 1200 }),
            control('guarded', 'Cutoff 2', 'octagon-x', RED, { ...key('F12'), guardMs: 1200 }),
          ]),
          bay('Cabin', 16, 392, 576, 360, 2, 2, [
            control('switch', 'Seat Belts Off / Auto / On', 'armchair', MINT, three('F5', 'F6', 'F7')),
            control('switch', 'Emergency Off / Arm / On', 'siren', RED, three('F8', 'F9', 'F10')),
            control('rocker', 'Cabin Temp', 'thermometer', WHITE, pair('Digit7', 'Digit8')),
            control('rocker', 'Cabin Lights', 'lamp-ceiling', WHITE, pair('Digit9', 'Digit0')),
          ]),
          bay('Ground services', 608, 392, 576, 360, 3, 2, [
            control('button', 'Pushback', 'truck', AMBER, key('KeyU')),
            control('button', 'Jetway', 'door-open', WHITE, key('KeyJ')),
            control('button', 'Ground Power', 'plug-zap', AMBER, key('KeyG')),
            control('button', 'Baggage', 'luggage', WHITE, key('KeyL')),
            control('button', 'Catering', 'utensils', WHITE, key('KeyC')),
            control('button', 'Fuel Truck', 'fuel', AMBER, key('KeyF')),
          ]),
        ),
      ),
      kneeboard,
    )

    // Opens the pit page on pit road and returns to driving afterwards.
    const pitRules = (built) => {
      const [drive, pit] = built.pages
      const rule = (value, { id: pageId }) => ({ field: 'inPit', op: '=', value, pageId })
      return { ...built, rules: [rule(1, pit), rule(0, drive)] }
    }
    const shift = warning('Shift', RED, 'rpm', '>=', 7000)
    const fuelLast = warning('Low Fuel', AMBER, 'fuel', '<=', 12)
    const pitRoad = lamp('Pit Road', 'inPit', BLUE)
    const driveGear = readout('Gear', 'driveGear', WHITE)
    const position = readout('Position', 'position')
    const lap = readout('Lap', 'lap', WHITE)
    const fuelLeft = readout('Fuel Left', 'fuelLitres', AMBER)
    const bias = readout('Brake Bias', 'brakeBias', RED)
    const traction = control('rocker', 'Traction', 'car', MINT, pair('Digit1', 'Digit2'))
    const abs = control('rocker', 'ABS', 'disc-3', MINT, pair('Digit3', 'Digit4'))
    const biasSteps = control('rocker', 'Bias', 'sliders-horizontal', RED, pair('Digit5', 'Digit6'))
    const limiter = control('toggle', 'Pit Limiter', 'gauge', AMBER, key('KeyL'))

    const tyre = (label, name, field) =>
      control('toggle', label, 'circle-dot', AMBER, { ...key(name), field })
    const tyres = () => [
      tyre('Left Front', 'Numpad7', 'pitLF'),
      tyre('Right Front', 'Numpad9', 'pitRF'),
      tyre('Left Rear', 'Numpad1', 'pitLR'),
      tyre('Right Rear', 'Numpad3', 'pitRR'),
      control('button', 'All Tyres', 'circle-check', MINT, key('Numpad5')),
      control('button', 'No Tyres', 'circle-slash', WHITE, key('Numpad0')),
    ]
    const requested = readout('Fuel To Add', 'pitFuel', AMBER)
    const fuelSteps = control('rocker', 'Fuel 5 L', 'fuel', AMBER, pair('Minus', 'Equal'))
    const windscreen = control('button', 'Windscreen', 'sparkles', BLUE, key('KeyW'))
    const blackBox = (label, icon, name) => control('button', label, icon, WHITE, { keys: [name] })
    const night = { background: '#0c0f12', font: 'condensed', theme: 'night' }
    const iracing = profile(
      'iRacing',
      'iracing',
      pitRules(
        panel(
          'Race Engineer',
          1200,
          768,
          night,
          page(
            'Race',
            grid(16, 16, 1168, 64, 3, 1, [shift, fuelLast, pitRoad]),
            bay('Drive', 16, 96, 1168, 348, 4, 3, [
              span(gauge('Engine', 'rpm', RED), 1, 3),
              span(driveGear, 1, 3),
              span(gauge('Speed', 'speed'), 1, 3),
              position,
              lap,
              fuelLeft,
            ]),
            bay('Driver aids', 16, 460, 436, 292, 3, 1, [traction, abs, biasSteps]),
            bay('Stint', 468, 460, 404, 292, 2, 2, [
              span(timer('Stint Time'), 2, 1),
              bias,
              readout('Fuel', 'fuel', AMBER),
            ]),
            bay('Car', 888, 460, 296, 292, 2, 1, [talk, limiter]),
          ),
          page(
            'Pit Stop',
            grouped(bay('Tyres to change', 16, 16, 456, 480, 2, 3, tyres())),
            bay('Fuel', 488, 16, 340, 480, 1, 3, [requested, fuelLeft, fuelSteps]),
            bay('Service', 844, 16, 340, 480, 1, 3, [
              windscreen,
              control('button', 'Fast Repair', 'wrench', AMBER, key('KeyR')),
              control('guarded', 'Clear All', 'circle-x', RED, { ...key('KeyC'), guardMs: 700 }),
            ]),
            bay('Black boxes', 16, 512, 812, 240, 5, 1, [
              blackBox('Relative', 'users', 'F3'),
              blackBox('Fuel', 'fuel', 'F4'),
              blackBox('Tyres', 'circle-dot', 'F5'),
              blackBox('Pit Setup', 'wrench', 'F7'),
              blackBox('In Car', 'sliders-horizontal', 'F8'),
            ]),
            bay('Pit stop', 844, 512, 340, 240, 1, 1, [timer('Stop Time')]),
          ),
        ),
      ),
      pitRules(
        panel(
          'Pit Phone',
          420,
          800,
          night,
          page(
            'Stint',
            grid(12, 12, 396, 252, 1, 1, [gauge('Engine', 'rpm', RED)]),
            grid(12, 276, 396, 196, 2, 2, [driveGear, readout('Speed', 'speed'), position, lap]),
            bay('Fuel & stint', 12, 484, 396, 304, 1, 2, [fuelLeft, timer('Stint Time')]),
          ),
          page(
            'Pit Stop',
            grouped(bay('Tyres to change', 12, 12, 396, 392, 2, 3, tyres())),
            bay('Fuel & service', 12, 416, 396, 372, 1, 3, [requested, fuelSteps, windscreen]),
          ),
        ),
      ),
    )

    const pitSpeed = gauge('Speed', 'speed', AMBER, { min: 0, max: 120 })
    const overLimit = warning('Over 60 km/h', RED, 'speed', '>', 60)
    const menu = (x, y, w, h, columns, rows) =>
      grouped(
        bay('Pit menu', x, y, w, h, columns, rows, [
          control('button', 'Open', 'clipboard-list', MINT, key('KeyO')),
          control('button', 'Up', 'arrow-up', WHITE, key('Numpad8')),
          control('button', 'Down', 'arrow-down', WHITE, key('Numpad2')),
          control('button', 'Less', 'arrow-left', WHITE, key('Numpad4')),
          control('button', 'More', 'arrow-right', WHITE, key('Numpad6')),
          control('button', 'Confirm', 'check', MINT, key('Numpad5')),
        ]),
      )
    const program = (n) =>
      control('button', `Button ${n}`, 'square-dot', n > 8 ? AMBER : MINT, {
        keys: ['Control', 'Shift', `F${n}`],
      })
    const simhub = profile(
      'SimHub Racing',
      'simhub',
      pitRules(
        panel(
          'GT Dash',
          1200,
          768,
          { background: '#0d1013', font: 'mono', theme: 'night' },
          page(
            'Drive',
            bay('Engine', 16, 16, 420, 420, 1, 1, [gauge('RPM', 'rpm', RED)]),
            bay('Speed', 452, 16, 296, 420, 1, 3, [span(driveGear, 1, 2), readout('Speed', 'speed')]),
            bay('Race', 764, 16, 420, 420, 2, 3, [position, lap, fuelLeft, bias, shift, fuelLast]),
            bay('Pedals', 16, 452, 420, 300, 2, 1, [
              gauge('Throttle', 'throttle'),
              gauge('Brake', 'brake', RED),
            ]),
            bay('Car controls', 452, 452, 732, 300, 5, 1, [
              traction,
              abs,
              biasSteps,
              control('rocker', 'Map', 'cpu', AMBER, pair('Digit7', 'Digit8')),
              talk,
            ]),
          ),
          page(
            'Pit Road',
            bay('Pit lane', 16, 16, 576, 420, 2, 2, [span(pitSpeed, 1, 2), overLimit, limiter]),
            bay('Pit stop', 608, 16, 576, 420, 2, 2, [
              span(timer('Stop Time'), 2, 1),
              fuelLeft,
              control('hold', 'Starter', 'power', AMBER, key('KeyS')),
            ]),
            menu(16, 452, 1168, 300, 6, 1),
          ),
          page(
            'Button Box',
            grouped(
              bay(
                'Programmable buttons',
                16,
                16,
                776,
                736,
                4,
                3,
                Array.from({ length: 12 }, (_, i) => program(i + 1)),
              ),
            ),
            bay('Hold to confirm', 808, 16, 376, 360, 1, 2, [
              control('guarded', 'Ignition Off', 'key-round', RED, { ...key('KeyI'), guardMs: 900 }),
              control('guarded', 'Return To Garage', 'warehouse', RED, { ...key('KeyG'), guardMs: 1500 }),
            ]),
            bay('Selectors', 808, 392, 376, 360, 1, 2, [
              control(
                'switch',
                'Wipers Off / Slow / Fast',
                'cloud-rain',
                BLUE,
                three('KeyQ', 'KeyW', 'KeyE'),
              ),
              control('switch', 'Lights Off / Side / Main', 'lightbulb', BLUE, three('KeyZ', 'KeyX', 'KeyC')),
            ]),
          ),
        ),
      ),
      pitRules(
        panel(
          'Endurance Board',
          768,
          1024,
          { background: '#14181c', font: 'condensed', theme: 'graphite' },
          page(
            'Stint',
            grid(16, 16, 736, 200, 3, 1, [position, lap, driveGear]),
            bay('Fuel', 16, 232, 736, 340, 2, 2, [
              span(gauge('Fuel', 'fuel', AMBER), 1, 2),
              fuelLeft,
              fuelLast,
            ]),
            bay('Stint', 16, 588, 736, 420, 2, 2, [span(timer('Stint Time'), 2, 1), talk, biasSteps]),
          ),
          page(
            'Pit Road',
            bay('Pit lane', 16, 16, 736, 400, 2, 2, [span(pitSpeed, 1, 2), overLimit, limiter]),
            menu(16, 432, 736, 360, 3, 2),
            bay('Pit stop', 16, 808, 736, 200, 2, 1, [timer('Stop Time'), fuelLeft]),
          ),
        ),
      ),
    )

    return [xplane, msfs, iracing, simhub]
  }
})()
