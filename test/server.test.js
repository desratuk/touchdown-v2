const { test } = require('node:test')
const assert = require('node:assert/strict')
const { once } = require('node:events')
const WebSocket = require('ws')
const broadcast = require('../server')

const TARGET = 42
const LIMIT = 2000

const control = (id, type, keys = [], altKeys = []) => ({
  id,
  type,
  label: id,
  x: 0,
  y: 0,
  w: 64,
  h: 64,
  color: '#ffffff',
  icon: '',
  keys,
  altKeys,
  image: '',
})

// Panels 1 to 5, each with a main page (hold1..hold5 on Digit1..Digit5) and an empty second page.
// Panel 1 also has every other control type.
function makeProfile() {
  const panels = [1, 2, 3, 4, 5].map((n) => ({
    id: `panel${n}`,
    name: `Panel ${n}`,
    width: 800,
    height: 600,
    background: '#000000',
    pages: [
      { id: `main${n}`, name: 'Main', controls: [control(`hold${n}`, 'hold', [`Digit${n}`])] },
      { id: `other${n}`, name: 'Other', controls: [] },
    ],
  }))
  panels[0].pages[0].controls.push(
    control('gear', 'toggle', ['KeyG'], ['KeyH']),
    control('rock', 'rocker', ['Minus'], ['Equal']),
    control('text', 'label', ['KeyL']),
    control('pic', 'image', ['KeyP']),
  )
  return { id: 'profile', name: 'Profile', panels }
}

async function start(t, target = TARGET, options = {}) {
  const host = { front: TARGET, keys: [], devices: [] }
  const native = {
    foreground: () => host.front,
    send: (target, key, down) => {
      assert.equal(target, TARGET)
      host.keys.push((down ? '+' : '-') + key)
    },
  }
  host.server = await broadcast({
    profile: makeProfile(),
    ...options,
    address: '127.0.0.1',
    target,
    native,
    update: (devices) => (host.devices = devices.map((d) => ({ ...d }))),
  })
  const url = new URL(host.server.url)
  host.origin = url.origin
  host.token = new URLSearchParams(url.hash.slice(1)).get('token')
  const sockets = []
  t.after(() => {
    sockets.forEach((ws) => ws.terminate())
    host.server.close()
  })
  host.socket = (options = { origin: host.origin }) => {
    const ws = new WebSocket(`ws://${url.host}/ws`, options)
    ws.on('error', () => {})
    sockets.push(ws)
    return ws
  }
  host.join = async (n, deviceKey) => {
    const ws = host.socket()
    const device = {
      ws,
      messages: [],
      send: (message) => ws.send(JSON.stringify(message)),
      view: (panelId, pageId) => device.send({ type: 'view', panelId, pageId }),
      down: (id, side = '') => device.send({ type: 'down', id, side }),
      up: (id, side = '') => device.send({ type: 'up', id, side }),
      // Frames are handled in order, so the pong means the server has handled all earlier messages.
      settle: async () => {
        ws.ping()
        await once(ws, 'pong', { signal: AbortSignal.timeout(LIMIT) })
      },
      errors: () => device.messages.filter((m) => m.type === 'error'),
      active: () => device.messages.findLast((m) => m.active).active,
    }
    ws.on('message', (raw) => device.messages.push(JSON.parse(raw)))
    await once(ws, 'open', { signal: AbortSignal.timeout(LIMIT) })
    device.send({ type: 'join', token: host.token, deviceKey })
    if (n) device.view(`panel${n}`, `main${n}`)
    await device.settle()
    assert.equal(device.messages[0].type, 'ready')
    return device
  }
  host.joinFive = async () => {
    const devices = []
    for (const n of [1, 2, 3, 4, 5]) devices.push(await host.join(n))
    return devices
  }
  return host
}

async function until(check, what) {
  const end = Date.now() + LIMIT
  while (!check()) {
    assert.ok(Date.now() < end, `timed out waiting for ${what}`)
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
}

const settleAll = (devices) => Promise.all(devices.map((d) => d.settle()))

test('five devices navigate and press independently', async (t) => {
  const host = await start(t)
  const devices = await host.joinFive()
  assert.deepEqual(
    host.devices.map((d) => [d.panelId, d.pageId]),
    [1, 2, 3, 4, 5].map((n) => [`panel${n}`, `main${n}`]),
  )
  assert.equal(new Set(host.devices.map((d) => d.id)).size, 5)

  devices.forEach((d, i) => d.down(`hold${i + 1}`))
  await settleAll(devices)
  assert.deepEqual([...host.keys].sort(), ['+Digit1', '+Digit2', '+Digit3', '+Digit4', '+Digit5'])

  // Navigating releases only that device's key and leaves the others where they were.
  host.keys.length = 0
  devices[2].view('panel3', 'other3')
  await devices[2].settle()
  assert.deepEqual(host.keys, ['-Digit3'])
  assert.deepEqual(
    host.devices.map((d) => d.pageId),
    ['main1', 'main2', 'other3', 'main4', 'main5'],
  )

  // Assigning a panel tells only the chosen device.
  host.server.assign(host.devices[4].id, 'panel1')
  await settleAll(devices)
  assert.deepEqual(
    devices.map((d) => d.messages.filter((m) => m.type === 'panel').map((m) => m.id)),
    [[], [], [], [], ['panel1']],
  )
  assert.deepEqual(host.keys, ['-Digit3', '-Digit5'])
})

test('a toggle is shared by all devices and by late joiners', async (t) => {
  const host = await start(t)
  const devices = await host.joinFive()
  devices[1].view('panel1', 'main1')
  await devices[1].settle()

  devices[0].down('gear')
  devices[0].up('gear')
  await until(() => host.keys.length === 2, 'the on pulse')
  await settleAll(devices)
  for (const d of devices) assert.deepEqual(d.active(), ['gear'])
  const late = await host.join()
  assert.deepEqual(late.messages[0].active, ['gear'])

  // A different device turns it off, which plays the alternate chord.
  devices[1].down('gear')
  devices[1].up('gear')
  await until(() => host.keys.length === 4, 'the off pulse')
  await settleAll([...devices, late])
  for (const d of [...devices, late]) assert.deepEqual(d.active(), [])
  assert.deepEqual(host.keys, ['+KeyG', '-KeyG', '+KeyH', '-KeyH'])
})

test('losing focus releases keys, warns the presser and blocks input', async (t) => {
  const host = await start(t)
  const [holder, idle] = [await host.join(1), await host.join(2)]
  holder.down('hold1')
  await holder.settle()
  assert.deepEqual(host.keys, ['+Digit1'])

  host.front = TARGET + 1
  await until(() => holder.errors().length, 'the focus error')
  await settleAll([holder, idle])
  assert.deepEqual(host.keys, ['+Digit1', '-Digit1'])
  assert.deepEqual(holder.active(), [])
  assert.deepEqual(idle.errors(), [])

  idle.down('hold2')
  await idle.settle()
  assert.equal(idle.errors().length, 1)
  assert.equal(host.keys.length, 2)

  host.front = TARGET
  idle.down('hold2')
  await idle.settle()
  assert.equal(host.keys.at(-1), '+Digit2')
})

test('disconnecting releases only what that device held', async (t) => {
  const host = await start(t)
  const [first, second, other] = [await host.join(1), await host.join(1), await host.join(2)]
  first.down('hold1')
  second.down('hold1')
  other.down('hold2')
  await settleAll([first, second, other])
  assert.deepEqual([...host.keys].sort(), ['+Digit1', '+Digit2'])

  // The second device still holds the same key.
  first.ws.terminate()
  await until(() => host.devices.length === 2, 'the first disconnect')
  assert.equal(host.keys.length, 2)

  second.ws.terminate()
  await until(() => host.devices.length === 1, 'the second disconnect')
  assert.deepEqual(host.keys.slice(2), ['-Digit1'])
  await other.settle()
  assert.deepEqual(other.active(), ['hold2'])

  // Stopping the broadcast releases the rest and drops the socket.
  const closed = once(other.ws, 'close', { signal: AbortSignal.timeout(LIMIT) })
  host.server.close()
  assert.deepEqual(host.keys.slice(2), ['-Digit1', '-Digit2'])
  await closed
})

test('sockets without the token are closed and get nothing', async (t) => {
  const host = await start(t)
  for (const message of [
    { type: 'join', token: 'wrong' },
    { type: 'join' },
    { type: 'down', id: 'hold1', side: '' },
  ]) {
    const ws = host.socket()
    const received = []
    ws.on('message', (raw) => received.push(String(raw)))
    await once(ws, 'open', { signal: AbortSignal.timeout(LIMIT) })
    ws.send(JSON.stringify(message))
    const [code] = await once(ws, 'close', { signal: AbortSignal.timeout(LIMIT) })
    assert.equal(code, 1008)
    assert.deepEqual(received, [])
  }
  assert.deepEqual(host.devices, [])
  assert.deepEqual(host.keys, [])
})

test('wrong or missing origins are refused before the socket opens', async (t) => {
  const host = await start(t)
  const port = new URL(host.origin).port
  for (const origin of ['http://evil.example', `http://localhost:${port}`, undefined]) {
    const ws = host.socket({ origin })
    const [, response] = await once(ws, 'unexpected-response', {
      signal: AbortSignal.timeout(LIMIT),
    })
    response.resume()
    assert.equal(response.statusCode, 401)
  }
  assert.deepEqual(host.devices, [])
})

test('only controls on the current page can send keys', async (t) => {
  const host = await start(t)
  const device = await host.join()
  device.down('hold1') // no page yet
  device.view('panel1', 'main1')
  device.down('hold2') // another panel's page
  device.down('text')
  device.down('pic')
  device.down('rock') // no side
  device.down('rock', 'KeyZ')
  device.down('KeyZ')
  device.down('__proto__')
  device.send({ type: 'down', keys: ['KeyZ'] })
  device.send({ type: 'key', id: 'hold1', key: 'KeyZ' })
  device.view('panel1', 'main2') // page of another panel, ignored
  device.view('nope', 'main1')
  device.down('hold2')
  await device.settle()
  assert.deepEqual(host.keys, [])
  assert.equal(host.devices[0].pageId, 'main1')

  // Keys in a message are ignored: only the configured key is sent.
  device.send({ type: 'down', id: 'hold1', side: '', keys: ['KeyZ'] })
  await device.settle()
  assert.deepEqual(host.keys, ['+Digit1'])

  device.view('panel1', 'other1')
  device.down('hold1') // the page just left
  await device.settle()
  assert.deepEqual(host.keys, ['+Digit1', '-Digit1'])
})

test('malformed or oversized messages drop the socket and release its keys', async (t) => {
  const host = await start(t)
  for (const raw of ['not json', 'null', JSON.stringify({ type: 'x'.repeat(2000) })]) {
    host.keys.length = 0
    const device = await host.join(1)
    device.down('hold1')
    await device.settle()
    const closed = once(device.ws, 'close', { signal: AbortSignal.timeout(LIMIT) })
    device.ws.send(raw)
    await closed
    await until(() => !host.devices.length, 'the disconnect')
    assert.deepEqual(host.keys, ['+Digit1', '-Digit1'])
  }
})

test('simulation reports the configured chord and device without native input', async (t) => {
  const host = await start(t, 0)
  const device = await host.join(1)
  device.down('hold1')
  await device.settle()
  assert.equal(device.messages[0].device, host.devices[0].id)
  assert.deepEqual(device.messages.find((m) => m.type === 'test').keys, ['Digit1'])
  assert.deepEqual(host.devices[0].last.keys, ['Digit1'])
  assert.deepEqual(host.keys, [])
})

test('remote assets and keepalive are served without exposing desktop files', async (t) => {
  const { origin } = await start(t)
  for (const file of [
    '/',
    '/remote.css',
    '/remote.js',
    '/dashboard.js',
    '/panel.css',
    '/panel.js',
    '/lucide.js',
    '/font.woff2',
  ]) {
    const response = await fetch(origin + file)
    assert.equal(response.status, 200)
    assert.ok((await response.arrayBuffer()).byteLength)
  }
  assert.equal((await fetch(origin + '/remote.css', { method: 'HEAD' })).status, 200)
  for (const file of ['/main.js', '/native.js', '/index.html', '/workspace.json'])
    assert.equal((await fetch(origin + file)).status, 404)
})

function aircraft() {
  const profile = makeProfile()
  profile.source = 'xplane'
  const controls = profile.panels[0].pages[0].controls
  Object.assign(
    controls.find((c) => c.id === 'gear'),
    { field: 'gearHandle', command: 'gearDown', altCommand: 'gearUp' },
  )
  controls.push(control('elapsed', 'timer'), control('rpm', 'gauge', ['KeyX']), {
    ...control('lighting', 'switch', ['KeyL'], ['KeyR']),
    centerKeys: ['KeyC'],
  })
  return profile
}
function simulator() {
  const commands = []
  let events,
    closed = false
  return {
    commands,
    get closed() {
      return closed
    },
    provider(callbacks) {
      events = callbacks
      events.status('connected', 'Ready')
      events.publish({ airspeed: 133, gearHandle: 1, gear: 100, lap: 4, fuel: NaN, unknown: 7 })
      return {
        command: (name) => commands.push(name),
        close: () => {
          closed = true
        },
      }
    },
    publish: (data) => events.publish(data),
    lost: () => events.status('disconnected', 'Flight ended'),
  }
}

test('live telemetry goes to every screen, and a direct action needs host permission and fresh data', async (t) => {
  const sim = simulator()
  const host = await start(t, null, {
    source: 'xplane',
    direct: true,
    profile: aircraft(),
    provider: sim.provider,
  })
  const first = await host.join(1)
  const second = await host.join(1)
  for (const d of [first, second]) {
    const ready = d.messages[0]
    assert.equal(ready.simulation, false)
    assert.equal(ready.source, 'xplane')
    assert.deepEqual(ready.frame.values, { airspeed: 133, gearHandle: 1, gear: 100 })
  }
  first.send({ type: 'down', id: 'gear', command: 'com1Swap', side: 'center' })
  first.up('gear')
  await first.settle()
  assert.deepEqual(sim.commands, ['gearUp'])
  assert.deepEqual(host.keys, [])
  assert.equal(host.devices[0].last.command, 'gearUp')
  sim.publish({ gearHandle: 0, gear: 75 })
  await until(
    () => second.messages.some((m) => m.frame?.values.gear === 75 && !m.frame.pending.length),
    'a confirmed update',
  )
  sim.lost()
  await until(() => first.messages.at(-1).feed?.state === 'disconnected', 'data loss')
  assert.deepEqual(first.messages.at(-1).frame.values, {})
  first.down('gear')
  first.down('hold1')
  await first.settle()
  assert.equal(first.errors().length, 2)
  assert.match(first.errors()[1].message, /Keyboard output is off/)
  assert.deepEqual(sim.commands, ['gearUp'])
  host.server.close()
  assert.equal(sim.closed, true)
})
test('display-only mode never sends a command or key, and allows local stopwatches', async (t) => {
  const sim = simulator()
  const host = await start(t, null, { source: 'xplane', profile: aircraft(), provider: sim.provider })
  const d = await host.join(1)
  d.down('gear')
  d.up('gear')
  d.down('hold1')
  d.down('elapsed', 'bad')
  d.down('rpm')
  await d.settle()
  assert.equal(d.errors().length, 2)
  assert.deepEqual(sim.commands, [])
  assert.deepEqual(host.keys, [])
  assert.equal(host.devices[0].last, undefined)
  d.down('elapsed', 'start')
  await d.settle()
  assert.equal(host.devices[0].last.timer, 'Started')
  assert.equal(d.messages.at(-1).frame.timers.elapsed.running, true)
})
test('demo commands respond on every screen without connecting to a game', async (t) => {
  const host = await start(t, null, {
    source: 'demo',
    profile: aircraft(),
    provider: () => assert.fail('unexpected game connection'),
  })
  const [a, b] = [await host.join(1), await host.join(1)]
  a.down('gear')
  a.up('gear')
  await until(() => b.messages.some((m) => m.frame?.values.gear === 0), 'demo gear retraction')
  assert.equal(a.messages.find((m) => m.type === 'test').command, 'gearUp')
  assert.deepEqual(host.keys, [])
  await assert.rejects(start(t, TARGET, { source: 'demo' }), /cannot send input/)
  await assert.rejects(start(t, null, { source: 'demo', direct: true }), /cannot send input/)
  await assert.rejects(start(t, null, { source: 'xplane', profile: makeProfile() }), /data source/)
})
test('switch positions and timer reset are shared, only configured sides operate', async (t) => {
  const host = await start(t, TARGET, { source: 'none', profile: { ...aircraft(), source: 'none' } })
  const d = await host.join(1)
  d.down('lighting', 'center')
  d.up('lighting', 'center')
  d.down('lighting', 'other')
  d.down('elapsed', 'start')
  d.down('rpm')
  await d.settle()
  const late = await host.join(1)
  assert.deepEqual(late.messages[0].frame.positions, { lighting: 'center' })
  assert.ok(late.messages[0].frame.timers.elapsed.running)
  late.down('elapsed', 'reset')
  await late.settle()
  await until(() => host.keys.length === 2, 'centre key release')
  assert.deepEqual(host.keys, ['+KeyC', '-KeyC'])
  assert.deepEqual(d.messages.at(-1).frame.timers, {})
})
test('names, panels and pages survive a new broadcast without retaining session secrets', async (t) => {
  const fs = require('node:fs'),
    os = require('node:os'),
    path = require('node:path')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'touchdown-devices-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const store = require('../devices')
  const file = path.join(dir, 'devices.json')
  const host = await start(t, 0, { preferences: store(file) })
  const d = await host.join(2, 'tablet_1234')
  const tab = await host.join(4, 'tablet_1234')
  const id = d.messages[0].device
  host.server.rename(id, 'Right seat')
  host.server.identify(id)
  await d.settle()
  assert.equal(d.messages.find((m) => m.type === 'named').name, 'Right seat')
  assert.ok(d.messages.some((m) => m.type === 'identify'))
  assert.ok(!tab.messages.some((m) => m.type === 'identify'))
  d.view('panel2', 'other2')
  await d.settle()
  const closed = once(d.ws, 'close')
  host.server.disconnect(id)
  assert.equal((await closed)[0], 1008)
  host.server.close()
  assert.equal(fs.readFileSync(file, 'utf8').includes(host.token), false)
  const restored = await start(t, 0, { preferences: store(file) })
  assert.notEqual(host.token, restored.token)
  const ready = (await restored.join(0, 'tablet_1234')).messages[0]
  assert.equal(ready.deviceName, 'Right seat')
  assert.equal(ready.preferredPanelId, 'panel2')
  assert.equal(ready.preferredPageId, 'other2')
  assert.equal((await restored.join(0, 'different1234')).messages[0].preferredPanelId, undefined)
})
