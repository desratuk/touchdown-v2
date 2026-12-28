const { test } = require('node:test')
const assert = require('node:assert/strict')
const connect = require('../telemetry')
const source = 'xplane'
const profile = { source }
test('an idle source shows no data, stale input expires and a new sample recovers without a second status event', async (t) => {
  const sent = []
  let stream
  const link = connect({
    source,
    profile,
    direct: true,
    staleMs: 25,
    provider: (events) => {
      stream = events
      events.status('connected', 'Waiting for a flight.')
      return { command: (key) => sent.push(key), close() {} }
    },
  })
  t.after(() => link.close())
  assert.equal(link.info.state, 'connecting')
  assert.throws(() => link.command('gearUp'))
  stream.publish({ airspeed: 12, aircraft: ' Cessna 172 ', gearHandle: 1, driveGear: 2, rpm: 1400 })
  assert.deepEqual(link.read(), { airspeed: 12, aircraft: 'Cessna 172', gearHandle: 1 })
  assert.equal(link.info.state, 'connected')
  link.command('gearUp')
  await new Promise((resolve) => setTimeout(resolve, 40))
  assert.deepEqual(link.read(), {})
  assert.equal(link.info.state, 'disconnected')
  assert.throws(() => link.command('gearDown'))
  stream.publish({ airspeed: 0 })
  assert.deepEqual(link.read(), { airspeed: 0 })
  assert.equal(link.info.state, 'connected')
  stream.publish({})
  assert.equal(link.info.state, 'connecting')
  assert.throws(() => link.command('gearDown'))
  assert.deepEqual(sent, ['gearUp'])
  link.close()
  stream.publish({ airspeed: 14 })
  assert.deepEqual(link.read(), {})
})
test('simulated linked controls can be tried without a running simulator', () => {
  const link = connect({ source: 'demo', profile })
  assert.equal(link.read().navLights, 1)
  link.simulate({ type: 'toggle', field: 'navLights' })
  assert.equal(link.read().navLights, 0)
  link.simulate({ type: 'slider', field: 'flaps' }, 'plus')
  assert.equal(link.read().flaps, 26)
  link.close()
})
