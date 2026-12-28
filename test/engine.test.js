const test = require('node:test')
const assert = require('node:assert/strict')
const Engine = require('../engine.js')

const PID = 42
const control = (id, type, keys = [], altKeys = []) => ({
  id,
  type,
  keys,
  altKeys,
})
const profile = {
  panels: [
    {
      pages: [
        {
          controls: [
            control('gear', 'button', ['Control', 'KeyG']),
            control('map', 'button', ['Control', 'KeyM']),
            control('fire', 'hold', ['Control', 'Space']),
            control('lights', 'toggle', ['KeyL']),
            control('hook', 'toggle', ['KeyH'], ['Shift', 'KeyH']),
            control('text', 'label'),
          ],
        },
      ],
    },
    {
      pages: [{ controls: [control('zoom', 'rocker', ['Minus'], ['Equal'])] }],
    },
  ],
}

function setup(t, options = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const s = { sent: [], states: [], errors: [], front: PID, fail: () => false }
  s.native = {
    foreground: () => s.front,
    send(target, key, down) {
      assert.equal(target, PID)
      if (s.fail(key, down)) throw Error('blocked')
      s.sent.push((down ? '+' : '-') + key)
    },
  }
  s.engine = new Engine({
    profile,
    target: PID,
    native: s.native,
    onState: (ids) => s.states.push(ids),
    onError: (client, message) => s.errors.push([client, message]),
    ...options,
  })
  // One ms at a time so timers created inside callbacks also run.
  s.wait = (ms) => {
    for (let i = 0; i < ms; i++) t.mock.timers.tick(1)
  }
  s.take = () => s.sent.splice(0).join(' ')
  t.after(() => s.engine.close())
  return s
}
const a = { name: 'a' },
  b = { name: 'b' }

test('button sends one short pulse even while the finger stays down', (t) => {
  const s = setup(t)
  s.engine.down(a, 'gear', '')
  assert.equal(s.take(), '+Control +KeyG')
  assert.deepEqual(s.engine.active(), ['gear'])
  s.wait(1000)
  assert.equal(s.take(), '-KeyG -Control')
  s.engine.up(a, 'gear', '')
  assert.deepEqual(s.states, [['gear'], []])
})

test('a quick tap still gets a full pulse', (t) => {
  const s = setup(t)
  s.engine.down(a, 'gear', '')
  s.engine.up(a, 'gear', '')
  s.wait(40)
  assert.equal(s.take(), '+Control +KeyG')
  s.wait(20)
  assert.equal(s.take(), '-KeyG -Control')
})

test('simultaneous taps play in order without mixing chords', (t) => {
  const s = setup(t)
  s.engine.down(a, 'gear', '')
  s.engine.down(b, 'map', '')
  s.engine.down(b, 'gear', '')
  s.wait(400)
  assert.equal(
    s.take(),
    '+Control +KeyG -KeyG -Control +Control +KeyM -KeyM -Control +Control +KeyG -KeyG -Control',
  )
})

test('hold keeps keys down until up and ignores a duplicate down', (t) => {
  const s = setup(t)
  s.engine.down(a, 'fire', '')
  s.engine.down(a, 'fire', '')
  s.wait(3000)
  assert.equal(s.take(), '+Control +Space')
  s.engine.up(a, 'fire', '')
  assert.equal(s.take(), '-Space -Control')
})

test('two clients share one hold until the last one lets go', (t) => {
  const s = setup(t)
  s.engine.down(a, 'fire', '')
  s.engine.down(b, 'fire', '')
  s.engine.up(a, 'fire', '')
  assert.equal(s.take(), '+Control +Space')
  assert.deepEqual(s.engine.active(), ['fire'])
  s.engine.up(b, 'fire', '')
  assert.equal(s.take(), '-Space -Control')
  assert.deepEqual(s.states, [['fire'], []])
})

test('a tap does not release a modifier that a hold still uses', (t) => {
  const s = setup(t)
  s.engine.down(a, 'fire', '')
  s.engine.down(b, 'gear', '')
  s.wait(200)
  assert.equal(s.take(), '+Control +Space +KeyG -KeyG')
  s.engine.up(a, 'fire', '')
  assert.equal(s.take(), '-Space -Control')
})

test('toggle pulses on each tap and uses the alternate chord to turn off', (t) => {
  const s = setup(t)
  const tap = (id) => {
    s.engine.down(a, id, '')
    s.engine.up(a, id, '')
    s.wait(100)
    return s.take()
  }
  assert.equal(tap('lights'), '+KeyL -KeyL')
  assert.equal(tap('hook'), '+KeyH -KeyH')
  assert.deepEqual(s.engine.active(), ['lights', 'hook'])
  assert.equal(tap('lights'), '+KeyL -KeyL')
  assert.equal(tap('hook'), '+Shift +KeyH -KeyH -Shift')
  assert.deepEqual(s.states, [['lights'], ['lights', 'hook'], ['hook'], []])
})

test('rocker taps each side once', (t) => {
  const s = setup(t)
  for (const side of ['minus', 'plus']) {
    s.engine.down(a, 'zoom', side)
    s.wait(100)
    s.engine.up(a, 'zoom', side)
  }
  s.wait(1000)
  assert.equal(s.take(), '+Minus -Minus +Equal -Equal')
})

test('rocker repeats on a long hold and stops on up', (t) => {
  const s = setup(t)
  s.engine.down(a, 'zoom', 'plus')
  s.wait(399)
  assert.equal(s.take(), '+Equal -Equal')
  s.wait(300)
  assert.equal(s.take(), '+Equal -Equal +Equal -Equal +Equal -Equal')
  s.engine.up(a, 'zoom', 'plus')
  s.wait(1000)
  assert.equal(s.take(), '')
})

test('nothing is sent while another app is in front', (t) => {
  const s = setup(t)
  s.front = 7
  for (const id of ['gear', 'fire', 'lights', 'zoom']) s.engine.down(a, id, '')
  s.wait(1000)
  assert.equal(s.take(), '')
  assert.deepEqual(s.engine.active(), [])
  assert.equal(s.errors.length, 4)
})

test('losing focus releases holds, stops repeats and tells each client once', (t) => {
  const s = setup(t)
  s.engine.down(a, 'fire', '')
  s.engine.down(b, 'zoom', 'plus')
  s.wait(200)
  s.take()
  s.front = 7
  s.wait(1000)
  assert.equal(s.take(), '-Space -Control')
  assert.deepEqual(s.engine.active(), [])
  assert.deepEqual(
    s.errors.map((e) => e[0]),
    [a, b],
  )
  s.front = PID
  s.wait(1000)
  s.engine.up(a, 'fire', '')
  assert.equal(s.take(), '')
})

test('release drops only that client, including its waiting taps', (t) => {
  const s = setup(t)
  s.engine.down(a, 'fire', '')
  s.engine.down(b, 'lights', '')
  s.engine.down(a, 'gear', '')
  s.engine.down(a, 'zoom', 'plus')
  s.engine.release(a)
  s.wait(1000)
  assert.equal(s.take(), '+Control +Space +KeyL -Space -Control -KeyL')
  assert.deepEqual(s.engine.active(), ['lights'])
})

test('close releases every key and ignores later input', (t) => {
  const s = setup(t)
  s.engine.down(a, 'fire', '')
  s.engine.down(b, 'lights', '')
  s.engine.close()
  assert.equal(s.take(), '+Control +Space +KeyL -KeyL -Space -Control')
  assert.deepEqual(s.states.at(-1), [])
  s.engine.down(a, 'gear', '')
  s.wait(1000)
  assert.equal(s.take(), '')
})

test('a failed press undoes the partial chord and leaves a toggle off', (t) => {
  const s = setup(t)
  s.fail = (key) => key === 'KeyG' || key === 'KeyL'
  s.engine.down(a, 'gear', '')
  s.engine.down(a, 'lights', '')
  s.engine.up(a, 'gear', '')
  assert.equal(s.take(), '+Control -Control')
  assert.deepEqual(s.errors, [
    [a, 'blocked'],
    [a, 'blocked'],
  ])
  assert.deepEqual(s.engine.active(), [])
})

test('a failed key release is reported once and retried', (t) => {
  const s = setup(t)
  s.engine.down(a, 'fire', '')
  s.fail = (key, down) => key === 'Space' && !down
  s.engine.up(a, 'fire', '')
  s.wait(500)
  assert.equal(s.take(), '+Control +Space -Control')
  assert.equal(s.errors.length, 1)
  s.fail = () => false
  s.wait(500)
  assert.equal(s.take(), '-Space')
})

test('simulation tracks state without touching native', (t) => {
  const s = setup(t, { target: 0, native: undefined })
  s.engine.down(a, 'fire', '')
  s.engine.down(a, 'lights', '')
  s.wait(500)
  assert.deepEqual(s.engine.active(), ['lights', 'fire'])
  s.engine.up(a, 'fire', '')
  assert.deepEqual(s.engine.active(), ['lights'])
  assert.deepEqual(s.errors, [])
})

test('labels and unknown ids are ignored', (t) => {
  const s = setup(t)
  s.engine.down(a, 'text', '')
  s.engine.down(a, 'nope', '')
  s.engine.up(a, 'nope', '')
  assert.deepEqual(s.states, [])
})

test('stop retries a blocked key release after the OS unlocks', (t) => {
  const s = setup(t)
  s.engine.down(a, 'fire')
  s.fail = (_, down) => !down
  s.engine.close()
  assert.equal(s.take(), '+Control +Space')
  s.fail = () => false
  s.wait(200)
  assert.equal(s.take(), '-Space -Control')
})

const extended = {
  panels: [
    {
      pages: [
        {
          controls: [
            control('gear', 'button', ['KeyG']),
            { ...control('eject', 'guarded', ['KeyE']), guardMs: 600 },
            control('fuel', 'guarded', ['KeyF']),
            control('knob', 'rotary', ['Minus'], ['Equal']),
            control('throttle', 'slider', ['F1'], ['F2']),
            { ...control('flaps', 'switch', ['Digit1'], ['Digit3']), centerKeys: ['Digit2'] },
            control('watch', 'timer'),
            { ...control('empty', 'button'), label: 'Pit lane' },
            control('half', 'rocker', ['Minus']),
            { ...control('bare', 'switch', ['Digit1'], ['Digit3']) },
            { ...control('swap', 'button', ['KeyS']), command: 'com1Swap' },
            { ...control('heading', 'rocker'), command: 'headingDown', altCommand: 'headingUp' },
            { ...control('sustain', 'hold', ['Space']), command: 'flapsDown' },
            { ...control('pilot', 'toggle', ['KeyP']), field: 'autopilot', command: 'autopilotToggle' },
            { ...control('lamps', 'toggle', ['KeyL'], ['KeyK']), field: 'landingLights', label: 'Lights' },
            { ...control('wheels', 'toggle', ['KeyG'], ['KeyH']), field: 'gear' },
            { ...control('plain', 'toggle'), command: 'gearDown', altCommand: 'gearUp' },
            control('dial', 'gauge', ['KeyX']),
            control('digits', 'readout', ['KeyX']),
            control('lamp', 'lamp', ['KeyX']),
          ],
        },
      ],
    },
  ],
}

function setupExtended(t, options = {}) {
  const actions = [],
    commands = [],
    values = {}
  const s = setup(t, {
    profile: extended,
    command: async (name) => void commands.push(name),
    values: () => values,
    onAction: (client, control, side, action) => actions.push([client, control.id, side, action]),
    ...options,
  })
  // Like wait(), but promises settle between the ticks.
  const run = async (ms) => {
    for (let i = 0; i < ms; i++) {
      t.mock.timers.tick(1)
      for (let j = 0; j < 5; j++) await null
    }
  }
  const tap = async (id, side = '') => {
    s.engine.down(a, id, side)
    s.engine.up(a, id, side)
    await run(100)
  }
  return Object.assign(s, { actions, commands, values, run, tap })
}
const keysOnly = (...keys) => ({ keys, command: undefined })
const commandOnly = (command) => ({ keys: [], command })

test('guarded acts once after its full hold and is active only then', (t) => {
  const s = setupExtended(t)
  s.engine.down(a, 'eject')
  s.wait(599)
  assert.equal(s.take(), '')
  assert.deepEqual(s.engine.frame().active, [])
  assert.deepEqual(s.actions, [])
  s.wait(1)
  assert.equal(s.take(), '+KeyE')
  assert.deepEqual(s.engine.frame().active, ['eject'])
  s.wait(3000)
  assert.equal(s.take(), '-KeyE')
  s.engine.up(a, 'eject')
  assert.deepEqual(s.states, [['eject'], []])
  assert.deepEqual(s.actions, [[a, 'eject', '', keysOnly('KeyE')]])
})

test('guarded waits 900 ms by default and does nothing when let go early', (t) => {
  const s = setupExtended(t)
  s.engine.down(a, 'fuel')
  s.wait(899)
  s.engine.up(a, 'fuel')
  s.wait(3000)
  assert.equal(s.take(), '')
  s.engine.down(a, 'fuel')
  s.wait(900)
  assert.equal(s.take(), '+KeyF')
})

test('release, lost focus and close all cancel a guarded hold', (t) => {
  const s = setupExtended(t)
  s.engine.down(a, 'eject')
  s.wait(300)
  s.engine.release(a)
  s.wait(1000)
  s.engine.down(a, 'eject')
  s.wait(300)
  s.front = 7
  s.wait(200)
  s.front = PID
  s.wait(1000)
  assert.equal(s.errors.length, 1)
  s.engine.down(a, 'eject')
  s.engine.close()
  s.wait(1000)
  assert.equal(s.take(), '')
  assert.deepEqual(s.actions, [])
})

test('rotary and slider step each side and repeat only while held', (t) => {
  const s = setupExtended(t)
  for (const [id, side] of [
    ['knob', 'minus'],
    ['knob', 'plus'],
    ['throttle', 'minus'],
    ['throttle', 'plus'],
  ]) {
    s.engine.down(a, id, side)
    s.engine.up(a, id, side)
    s.wait(100)
  }
  assert.equal(s.take(), '+Minus -Minus +Equal -Equal +F1 -F1 +F2 -F2')
  s.engine.down(a, 'knob', 'plus')
  s.wait(600)
  s.engine.up(a, 'knob', 'plus')
  s.wait(1000)
  assert.equal(s.take(), '+Equal -Equal +Equal -Equal +Equal -Equal')
})

test('a fast swipe leaves only a few steps waiting', (t) => {
  const s = setupExtended(t)
  for (let i = 0; i < 50; i++) {
    s.engine.down(a, 'throttle', 'plus')
    s.engine.up(a, 'throttle', 'plus')
  }
  s.wait(5000)
  assert.equal(s.take().split('+F2').length - 1, 5)
  assert.equal(s.actions.length, 5)
})

test('a repeat that is still waiting is dropped when its finger lifts', (t) => {
  const s = setupExtended(t)
  s.engine.down(a, 'knob', 'plus')
  s.wait(390)
  s.take()
  s.engine.down(b, 'gear')
  s.wait(20)
  s.engine.up(a, 'knob', 'plus')
  s.wait(1000)
  assert.equal(s.take(), '+KeyG -KeyG')
})

test('switch sends the keys of each position and remembers the last one', (t) => {
  const s = setupExtended(t)
  assert.deepEqual(s.engine.frame().positions, {})
  for (const side of ['minus', 'center', 'plus']) {
    s.engine.down(a, 'flaps', side)
    s.engine.up(a, 'flaps', side)
    s.wait(100)
    assert.deepEqual(s.engine.frame().positions, { flaps: side })
  }
  assert.equal(s.take(), '+Digit1 -Digit1 +Digit2 -Digit2 +Digit3 -Digit3')
  s.fail = (key) => key === 'Digit1'
  s.engine.down(a, 'flaps', 'minus')
  assert.deepEqual(s.engine.frame().positions, { flaps: 'plus' })
})

test('timer starts, pauses, resumes and resets without needing focus', (t) => {
  const s = setupExtended(t)
  const press = (side) => {
    s.engine.down(a, 'watch', side)
    s.engine.up(a, 'watch', side)
  }
  s.front = 7
  press('start')
  s.wait(1500)
  assert.deepEqual(s.engine.frame().timers, { watch: { elapsed: 1500, running: true } })
  assert.equal(s.states.length, 1) // running time alone is not a change
  press('start')
  s.wait(1000)
  assert.deepEqual(s.engine.frame().timers, { watch: { elapsed: 1500, running: false } })
  press('start')
  s.wait(500)
  assert.deepEqual(s.engine.frame().timers, { watch: { elapsed: 2000, running: true } })
  press('reset')
  assert.deepEqual(s.engine.frame().timers, {})
  assert.equal(s.states.length, 4)
  assert.deepEqual(
    s.actions.map(([, id, side, action]) => [id, side, action]),
    ['start', 'start', 'start', 'reset'].map((side) => ['watch', side, keysOnly()]),
  )
  assert.equal(s.take(), '')
  assert.deepEqual(s.errors, [])
})

test('an unbound action reports an error and is not performed', (t) => {
  const s = setupExtended(t)
  s.engine.down(a, 'empty')
  s.engine.down(a, 'half', 'plus')
  s.engine.down(a, 'bare', 'center')
  s.wait(1000)
  assert.deepEqual(s.errors, [
    [a, 'No shortcut assigned to Pit lane'],
    [a, 'No shortcut assigned to rocker'],
    [a, 'No shortcut assigned to switch'],
  ])
  assert.deepEqual(s.engine.active(), [])
  assert.deepEqual(s.actions, [])
})

test('live displays ignore input', (t) => {
  const s = setupExtended(t)
  for (const id of ['dial', 'digits', 'lamp']) s.engine.down(a, id)
  s.wait(100)
  assert.equal(s.take(), '')
  assert.deepEqual(s.errors, [])
})

test('a command replaces the shortcut and is reported once it succeeded', async (t) => {
  let answer
  const s = setupExtended(t, { command: () => new Promise((resolve) => (answer = resolve)) })
  s.engine.down(a, 'swap')
  s.engine.up(a, 'swap')
  await s.run(50)
  assert.deepEqual(s.actions, [])
  answer()
  await s.run(1)
  assert.deepEqual(s.actions, [[a, 'swap', '', commandOnly('com1Swap')]])
  assert.equal(s.take(), '')
})

test('a command never falls back to the shortcut', async (t) => {
  const missing = setupExtended(t, { command: undefined })
  await missing.tap('swap')
  assert.equal(missing.take(), '')
  assert.deepEqual(missing.errors, [[a, 'Simulator commands are not available for button']])
  assert.deepEqual(missing.actions, [])
})

test('a command that throws or rejects reports an error and is not performed', async (t) => {
  let command = () => {
    throw Error('Not connected')
  }
  const s = setupExtended(t, { command: (name) => command(name) })
  await s.tap('swap')
  command = () => Promise.reject(Error('Refused'))
  await s.tap('swap')
  command = () => Promise.reject()
  await s.tap('plain')
  assert.deepEqual(s.errors, [
    [a, 'Not connected'],
    [a, 'Refused'],
    [a, 'The simulator rejected the command'],
  ])
  assert.equal(s.take(), '')
  assert.deepEqual(s.actions, [])
  assert.deepEqual(s.engine.active(), [])
})

test('a held command repeats, and stops on up and on the first failure', async (t) => {
  let fail = false
  const names = []
  const s = setupExtended(t, {
    command: async (name) => {
      if (fail) throw Error('Not connected')
      names.push(name)
    },
  })
  s.engine.down(a, 'heading', 'plus')
  await s.run(530)
  assert.deepEqual(names, ['headingUp', 'headingUp', 'headingUp'])
  s.engine.up(a, 'heading', 'plus')
  await s.run(1000)
  assert.equal(names.length, 3)
  s.engine.down(a, 'heading', 'minus')
  await s.run(100)
  fail = true
  await s.run(2000)
  assert.equal(names.length, 4)
  assert.deepEqual(s.errors, [[a, 'Not connected']])
})

test('a simulator that never answers gets one command and the waiting taps are dropped', async (t) => {
  const names = []
  const s = setupExtended(t, {
    command: (name) => {
      names.push(name)
      return new Promise(() => {})
    },
  })
  s.engine.down(a, 'heading', 'plus')
  await s.run(1000)
  s.engine.down(b, 'swap')
  await s.run(5000)
  assert.deepEqual(names, ['headingUp'])
  assert.deepEqual(s.errors, [
    [a, 'The simulator did not respond'],
    [b, 'The simulator did not respond'],
  ])
  await s.tap('gear')
  assert.equal(s.take(), '+KeyG -KeyG')
})

test('commands need the target in front and an answer after close is ignored', async (t) => {
  let answer
  const s = setupExtended(t, { command: () => new Promise((resolve) => (answer = resolve)) })
  s.front = 7
  await s.tap('swap')
  assert.equal(answer, undefined)
  assert.deepEqual(s.errors, [[a, 'The target app is not in front']])
  s.front = PID
  await s.tap('swap')
  s.engine.close()
  answer()
  await s.run(10)
  assert.deepEqual(s.actions, [])
})

test('hold with a command sends it once', async (t) => {
  const s = setupExtended(t)
  s.engine.down(a, 'sustain')
  await s.run(2000)
  assert.deepEqual(s.commands, ['flapsDown'])
  assert.deepEqual(s.engine.active(), ['sustain'])
  s.engine.up(a, 'sustain')
  assert.deepEqual(s.engine.active(), [])
  assert.equal(s.take(), '')
})

test('a toggle without a field alternates its commands', async (t) => {
  const s = setupExtended(t)
  await s.tap('plain')
  assert.deepEqual(s.engine.active(), ['plain'])
  await s.tap('plain')
  assert.deepEqual(s.commands, ['gearDown', 'gearUp'])
  assert.deepEqual(s.engine.active(), [])
})

test('a linked toggle follows telemetry and stays pending until it is confirmed', async (t) => {
  const s = setupExtended(t)
  s.values.landingLights = 1
  await s.tap('lamps')
  assert.equal(s.take(), '+KeyK -KeyK')
  assert.deepEqual(s.engine.frame().pending, ['lamps'])
  assert.deepEqual(s.engine.active(), [])
  await s.tap('lamps')
  assert.equal(s.take(), '')
  assert.deepEqual(s.errors.splice(0), [[a, 'Still waiting for the game to confirm Lights']])
  s.values.landingLights = 0
  await s.run(100)
  assert.deepEqual(s.engine.frame().pending, [])
  assert.equal(s.states.length, 2)
  await s.tap('lamps')
  assert.equal(s.take(), '+KeyL -KeyL')
  assert.deepEqual(s.errors, [])
})

test('a linked toggle with unknown telemetry does nothing but report it', async (t) => {
  const s = setupExtended(t)
  await s.tap('lamps')
  await s.tap('pilot')
  assert.equal(s.take(), '')
  assert.deepEqual(s.commands, [])
  assert.deepEqual(s.errors, [
    [a, 'No live data for Lights'],
    [a, 'No live data for toggle'],
  ])
})

test('an unconfirmed toggle reports once and can be tried again', async (t) => {
  const s = setupExtended(t)
  s.values.autopilot = 0
  await s.tap('pilot')
  await s.run(5000)
  assert.deepEqual(s.engine.frame().pending, [])
  assert.deepEqual(s.errors, [[a, 'The game did not confirm toggle']])
  await s.tap('pilot')
  assert.deepEqual(s.commands, ['autopilotToggle', 'autopilotToggle'])
})

test('a field that is still moving gets more time to confirm, up to a limit', async (t) => {
  const s = setupExtended(t)
  s.values.gear = 0
  await s.tap('wheels')
  for (let i = 0; i < 12; i++) {
    s.values.gear += 8
    await s.run(1000)
  }
  assert.deepEqual(s.engine.frame().pending, ['wheels'])
  s.values.gear = 100
  await s.run(100)
  assert.deepEqual(s.engine.frame().pending, [])
  assert.deepEqual(s.errors, [])
  s.values.gear = 50
  await s.tap('wheels')
  for (let i = 0; i < 31; i++) {
    s.values.gear = 50 + (i % 2)
    await s.run(1000)
  }
  assert.deepEqual(s.engine.frame().pending, [])
  assert.equal(s.errors.length, 1)
})

test('demo performs actions without native input', async (t) => {
  const s = setupExtended(t, { target: null, native: undefined })
  await s.tap('gear')
  await s.tap('flaps', 'center')
  assert.deepEqual(s.actions, [
    [a, 'gear', '', keysOnly('KeyG')],
    [a, 'flaps', 'center', keysOnly('Digit2')],
  ])
  assert.deepEqual(s.errors, [])
})

test('actions that were not performed are not reported', (t) => {
  const s = setupExtended(t)
  s.front = 7
  s.engine.down(a, 'gear')
  s.front = PID
  s.fail = () => true
  s.engine.down(b, 'gear')
  assert.deepEqual(s.actions, [])
  assert.equal(s.errors.length, 2)
})

test('a blocked key is not repeated', (t) => {
  const s = setupExtended(t)
  s.fail = () => true
  s.engine.down(a, 'knob', 'plus')
  s.wait(2000)
  assert.deepEqual(s.errors, [[a, 'blocked']])
})

test('close clears the whole frame', async (t) => {
  const s = setupExtended(t)
  s.values.landingLights = 0
  await s.tap('lamps')
  await s.tap('flaps', 'plus')
  await s.tap('watch', 'start')
  s.engine.close()
  assert.deepEqual(s.engine.frame(), { active: [], positions: {}, pending: [], timers: {} })
})

test('a hide rule releases a hold and cancels a guarded press before it can fire', (t) => {
  const threshold = { field: 'inPit', op: '=', value: 1, effect: 'hide' }
  const controls = [
    { ...control('ptt', 'hold', ['KeyT']), threshold },
    { ...control('reset', 'guarded', ['KeyR']), threshold },
    { ...control('timer', 'timer'), threshold },
  ]
  const s = setupExtended(t, { profile: { panels: [{ pages: [{ controls }] }] } })
  s.values.inPit = 0
  s.engine.down(a, 'ptt')
  s.engine.down(b, 'reset')
  assert.equal(s.take(), '+KeyT')
  s.values.inPit = 1
  s.wait(120)
  assert.equal(s.take(), '-KeyT')
  s.engine.down(a, 'ptt')
  s.engine.down(b, 'timer', 'start')
  s.values.inPit = 0
  s.wait(1000)
  assert.equal(s.take(), '')
  assert.deepEqual(s.engine.active(), [])
  assert.equal(s.actions.length, 1)
  s.engine.down(a, 'ptt')
  assert.equal(s.take(), '+KeyT')
})

test('a tap waiting behind another key is discarded if its control becomes hidden', (t) => {
  const threshold = { field: 'speed', op: '>', value: 0, effect: 'hide' }
  const controls = [
    control('first', 'button', ['KeyA']),
    { ...control('second', 'button', ['KeyB']), threshold },
  ]
  const s = setupExtended(t, { profile: { panels: [{ pages: [{ controls }] }] } })
  s.values.speed = 0
  s.engine.down(a, 'first')
  s.engine.down(a, 'second')
  s.engine.up(a, 'second')
  s.values.speed = 5
  s.wait(200)
  assert.equal(s.take(), '+KeyA -KeyA')
})
