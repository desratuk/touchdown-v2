const { test } = require('node:test')
const assert = require('node:assert/strict')
const net = require('node:net')
const { setTimeout: sleep } = require('node:timers/promises')
const connect = require('../telemetry/simhub')

const GREETING = 'SimHub Property Server v1.0.0\r\n'
const CLOCK = 'DataCorePlugin.CurrentDateTime datetime '

async function until(check) {
  const end = Date.now() + 2000
  while (!check()) {
    if (Date.now() > end) assert.fail('Timed out waiting for: ' + check)
    await sleep(5)
  }
}

// Loopback stand-in for the plugin: greets, then records whatever the client sends.
async function serve(t, { greeting = GREETING, port = 0 } = {}) {
  const host = { received: '', count: 0, socket: null }
  const sockets = new Set()
  const server = net.createServer((socket) => {
    host.count++
    host.socket = socket
    host.received = ''
    sockets.add(socket)
    socket.on('error', () => {})
    socket.on('close', () => sockets.delete(socket))
    socket.on('data', (data) => (host.received += data))
    if (greeting) socket.write(greeting)
  })
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve))
  host.port = server.address().port
  host.send = (...lines) => host.socket.write(lines.map((line) => `Property ${line}\r\n`).join(''))
  host.subscribed = () => until(() => host.received.includes('subscribe dcp.GameRunning\r\n'))
  host.stop = () => {
    for (const socket of sockets) socket.destroy()
    return new Promise((resolve) => server.close(resolve))
  }
  t.after(() => host.stop())
  return host
}

function start(t, port, options = {}) {
  const feed = { samples: [], states: [] }
  feed.client = connect({
    port,
    retryMs: 20,
    publish: (values) => feed.samples.push(values),
    status: (state, detail) => feed.states.push([state, detail]),
    ...options,
  })
  feed.state = () => feed.states.at(-1)?.[0]
  t.after(() => feed.client.close())
  return feed
}

async function live(t, lines, options) {
  const host = await serve(t)
  const feed = start(t, host.port, options)
  await host.subscribed()
  host.send(...lines, 'dcp.GameRunning boolean True')
  await until(() => feed.samples.length)
  return { host, feed }
}

test('normalizes a complete sample and only ever subscribes', async (t) => {
  const { host, feed } = await live(t, [
    'dcp.gd.SpeedKmh double 123.5',
    'dcp.gd.Rpms double 7200',
    'dcp.gd.Gear string 4',
    'dcp.gd.CurrentLap integer 3',
    'dcp.gd.Position integer 2',
    'dcp.gd.IsInPitLane integer 1',
    'dcp.gd.BrakeBias double 54.2',
    'dcp.gd.Throttle double 100.0000015',
    'dcp.gd.Brake double 0',
    'dcp.gd.FuelPercent double 50',
    'dcp.gd.Fuel double 40',
    'dcp.gd.FuelUnit string Liters',
    'dcp.gd.MaxFuel double 80',
  ])
  assert.deepEqual(feed.samples.at(-1), {
    speed: 123.5,
    rpm: 7200,
    driveGear: 4,
    lap: 3,
    position: 2,
    inPit: 1,
    brakeBias: 54.2,
    throttle: 100,
    brake: 0,
    fuel: 50,
    fuelLitres: 40,
  })
  assert.equal(feed.state(), 'connected')
  assert.equal(feed.client.command, undefined)
  const sent = host.received.trim().split('\r\n')
  assert.equal(sent.length, 15)
  for (const line of sent) assert.match(line, /^subscribe (dcp|DataCorePlugin)\.[\w.]+$/)
})

test('keeps earlier values when one changes and drops values that become null', async (t) => {
  const { host, feed } = await live(t, ['dcp.gd.SpeedKmh double 80', 'dcp.gd.Gear string R'])
  assert.deepEqual(feed.samples.at(-1), { speed: 80, driveGear: -1 })
  host.send('dcp.gd.Gear string N')
  await until(() => feed.samples.at(-1).driveGear === 0)
  assert.equal(feed.samples.at(-1).speed, 80)
  host.send('dcp.gd.SpeedKmh double (null)')
  await until(() => !('speed' in feed.samples.at(-1)))
  assert.deepEqual(feed.samples.at(-1), { driveGear: 0 })
})

test('reads decimal commas, exponents and lines split across packets', async (t) => {
  const { host, feed } = await live(t, ['dcp.gd.SpeedKmh double 88,25', 'dcp.gd.Brake double 1,5E-05'])
  assert.deepEqual(feed.samples.at(-1), { speed: 88.25, brake: 0.000015 })
  host.socket.write('Property dcp.gd.Rpms dou')
  await sleep(20)
  assert.ok(!('rpm' in feed.samples.at(-1)))
  host.socket.write('ble 6500\r\n')
  await until(() => feed.samples.at(-1).rpm === 6500)
})

test('omits invalid values and zeros that mean unsupported', async (t) => {
  const { host, feed } = await live(t, [
    'dcp.gd.SpeedKmh double NaN',
    'dcp.gd.Rpms double -1',
    'dcp.gd.Gear string ?',
    'dcp.gd.Position integer 0',
    'dcp.gd.IsInPitLane integer 2',
    'dcp.gd.BrakeBias double 0',
    'dcp.gd.Throttle double 140',
    'dcp.gd.FuelPercent double 0',
    'dcp.gd.Fuel double 0',
    'dcp.gd.FuelUnit string Liters',
    'dcp.gd.MaxFuel double 0',
    'dcp.gd.Unrequested double 1',
  ])
  assert.deepEqual(feed.samples.at(-1), {})
  host.send('dcp.gd.MaxFuel double 60')
  await until(() => 'fuel' in feed.samples.at(-1))
  assert.deepEqual(feed.samples.at(-1), { fuel: 0, fuelLitres: 0 })
  host.send('dcp.gd.Fuel double 5', 'dcp.gd.FuelUnit string Gallons')
  await until(() => !('fuelLitres' in feed.samples.at(-1)))
})

test('ignores pings and errors for unknown properties', async (t) => {
  const { host, feed } = await live(t, ['dcp.gd.SpeedKmh double 10'])
  const count = feed.samples.length
  host.socket.write('ping\r\nERR: Property dcp.gd.BrakeBias is unknown\r\n')
  await sleep(30)
  assert.equal(feed.samples.length, count)
  host.send('dcp.gd.SpeedKmh double 11')
  await until(() => feed.samples.at(-1).speed === 11)
})

test('publishes nothing until a game runs and clears when it stops', async (t) => {
  const host = await serve(t)
  const feed = start(t, host.port)
  await host.subscribed()
  host.send('dcp.GameRunning boolean (null)', 'dcp.gd.SpeedKmh double 50')
  await sleep(30)
  assert.deepEqual(feed.samples, [])
  assert.match(feed.states.at(-1)[1], /Waiting for a game/)
  host.send('dcp.GameRunning boolean True')
  await until(() => feed.samples.at(-1)?.speed === 50)
  host.send('dcp.GameRunning boolean False')
  await until(() => /Waiting for a game/.test(feed.states.at(-1)[1]))
  assert.deepEqual(feed.samples.at(-1), {})
})

test('stays live on the clock alone, then clears when SimHub goes silent and recovers', async (t) => {
  const { host, feed } = await live(t, ['dcp.gd.SpeedKmh double 0'], { staleMs: 150 })
  for (let n = 0; n < 6; n++) {
    await sleep(50)
    host.send(CLOCK + n)
  }
  await until(() => feed.samples.length >= 7)
  assert.equal(feed.state(), 'connected')
  assert.deepEqual(feed.samples.at(-1), { speed: 0 })
  await until(() => feed.state() === 'disconnected')
  assert.deepEqual(feed.samples.at(-1), {})
  host.send(CLOCK + 'later')
  await until(() => feed.state() === 'connected')
  assert.deepEqual(feed.samples.at(-1), { speed: 0 })
  assert.equal(host.count, 1)
})

test('clears on connection loss and reconnects without old values', async (t) => {
  const { host, feed } = await live(t, ['dcp.gd.SpeedKmh double 200', 'dcp.gd.Rpms double 9000'])
  await host.stop()
  await until(() => feed.state() === 'disconnected')
  assert.deepEqual(feed.samples.at(-1), {})
  const next = await serve(t, { port: host.port })
  await next.subscribed()
  next.send('dcp.gd.SpeedKmh double 5', 'dcp.GameRunning boolean True')
  await until(() => feed.samples.at(-1).speed === 5)
  assert.deepEqual(feed.samples.at(-1), { speed: 5 })
})

test('waits for SimHub to start', async (t) => {
  const spare = await serve(t)
  await spare.stop()
  const feed = start(t, spare.port)
  assert.equal(feed.state(), 'connecting')
  await until(() => feed.state() === 'disconnected')
  await sleep(60)
  assert.equal(feed.states.length, 2)
  const host = await serve(t, { port: spare.port })
  await host.subscribed()
  assert.equal(feed.state(), 'connected')
})

test('rejects other services, silent servers and endless lines', async (t) => {
  for (const greeting of ['HTTP/1.1 400 Bad Request\r\n', '', 'x'.repeat(5000)]) {
    const host = await serve(t, { greeting })
    const feed = start(t, host.port, { greetingMs: 40 })
    await until(() => feed.state() === 'error' && host.count > 1)
    assert.equal(host.received, '')
    assert.deepEqual(feed.samples, [])
    feed.client.close()
  }
})

test('close is final while connecting, live and waiting to retry', async (t) => {
  const { host, feed } = await live(t, ['dcp.gd.SpeedKmh double 1'])
  const early = start(t, host.port)
  early.client.close()
  feed.client.close()
  const counts = [feed.samples.length, feed.states.length]
  await sleep(80)
  assert.deepEqual([feed.samples.length, feed.states.length], counts)
  assert.equal(early.states.length, 1)
  const connections = host.count
  await host.stop()

  const waiting = start(t, host.port)
  await until(() => waiting.state() === 'disconnected')
  waiting.client.close()
  const next = await serve(t, { port: host.port })
  await sleep(80)
  assert.equal(next.count, 0)
  assert.ok(connections <= 2)
})
