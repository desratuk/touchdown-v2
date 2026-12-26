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
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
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
