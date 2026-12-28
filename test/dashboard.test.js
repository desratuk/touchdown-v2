const { test } = require('node:test')
const assert = require('node:assert/strict')
const dashboard = require('../ui/dashboard')

test('a rule fires when its condition becomes true, then respects manual navigation', () => {
  const panel = {
    rules: [
      { field: 'inPit', op: '=', value: 1, pageId: 'pit' },
      { field: 'fuel', op: '<', value: 10, pageId: 'fuel' },
    ],
  }
  const racing = { inPit: 0, fuel: 30 },
    pit = { inPit: 1, fuel: 30 }
  assert.equal(dashboard.pageFor(panel, racing, pit), 'pit')
  assert.equal(dashboard.pageFor(panel, pit, pit), null)
  assert.equal(dashboard.pageFor(panel, pit, { ...pit, fuel: 5 }), 'fuel')
  assert.equal(dashboard.pageFor(panel, pit, {}), null)
  assert.equal(dashboard.pageFor(panel, null, { inPit: 1, fuel: 5 }), 'pit')
  assert.equal(dashboard.pageFor({}, pit, pit), null)
})
test('missing values never trip alerts or falsely confirm the gear', () => {
  for (const op of ['<', '<=', '>', '>=', '=', '!=']) {
    const rule = { field: 'gear', op, value: 5 }
    for (const gear of [undefined, null, NaN, Infinity, '1'])
      assert.equal(dashboard.matches(rule, { gear }), false)
  }
  assert.equal(dashboard.feedback({ field: 'gear' }, {}), null)
  assert.equal(dashboard.feedback({ field: 'gear' }, { gear: 50 }), false)
  assert.equal(dashboard.feedback({ field: 'gear' }, { gear: 100 }), true)
  assert.equal(dashboard.format('rpm', undefined), '—')
  assert.equal(dashboard.format('com1', 124.85), '124.850')
  assert.equal(dashboard.format('driveGear', -1), 'R')
  assert.equal(dashboard.format('driveGear', 0), 'N')
})
test('simulation has separate state per session and matches the source field catalogue', () => {
  for (const source of ['xplane', 'msfs', 'iracing', 'simhub']) {
    const values = dashboard.demo(10, source)
    for (const [field, descriptor] of Object.entries(dashboard.fields)) {
      assert.equal(Number.isFinite(values[field]), descriptor.sources.includes(source), field)
    }
  }
  const sim = dashboard.simulation('xplane')
  const initial = sim.read(0)
  sim.command('gearUp')
  sim.command('autopilotToggle')
  sim.command('com1Swap')
  sim.command('flapsDown')
  sim.command('flapsDown')
  const changed = sim.read(3)
  assert.equal(changed.gear, 0)
  assert.equal(changed.autopilot, 0)
  assert.equal(changed.com1, initial.com1Standby)
  assert.equal(changed.flaps, 75)
  assert.equal(dashboard.simulation('xplane').read(0).gear, 100)
  assert.throws(() => sim.command('__proto__'))
  assert.throws(() => dashboard.simulation('iracing').command('gearDown'))
  sim.overrides.gear = null
  assert.equal(sim.read(7).gear, undefined)
})

test('loading a matching aircraft selects a page once and leaves manual changes alone', () => {
  const panel = { rules: [{ field: 'aircraft', op: 'contains', value: 'a320', pageId: 'jet' }] }
  const values = { aircraft: 'Airbus A320neo' }
  assert.equal(dashboard.pageFor(panel, {}, values), 'jet')
  assert.equal(dashboard.pageFor(panel, values, values), null)
  assert.equal(dashboard.pageFor(panel, values, {}), null)
  assert.equal(dashboard.pageFor(panel, {}, { aircraft: 'Cessna 172' }), null)
})
test('heading selector is distinct from aircraft heading, gear readings follow individual legs', () => {
  const sim = dashboard.simulation('msfs')
  const before = sim.read(0)
  sim.command('headingUp')
  const next = sim.read(0)
  assert.equal(before.heading, next.heading)
  assert.equal(next.headingBug, before.headingBug + 1)
  for (const field of ['gearLeft', 'gearRight', 'gearNose']) {
    assert.equal(dashboard.feedback({ field }, next), true)
    assert.equal(dashboard.feedback({ field }, { [field]: 80 }), false)
  }
  sim.command('gearUp')
  assert.equal(sim.read(0).gearLeft, 0)
})

test('a lamp uses the visual rule reading for light and flash, and keeps its own reading for hide', () => {
  const lamp = { type: 'lamp', field: 'inPit', threshold: { field: 'fuel', effect: 'flash' } }
  assert.equal(dashboard.lampRule(lamp).field, 'fuel')
  lamp.threshold.effect = 'light'
  assert.equal(dashboard.lampRule(lamp).field, 'fuel')
  assert.equal(dashboard.lampRule({ ...lamp, type: 'toggle' }), undefined)
  lamp.threshold.effect = 'hide'
  assert.equal(dashboard.lampRule(lamp), undefined)
  assert.equal(dashboard.lampRule({ type: 'lamp' }), undefined)
})
