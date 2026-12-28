const { test } = require('node:test')
const assert = require('node:assert/strict')
const arrange = require('../ui/arrange')
const items = [
  { x: 20, y: 40, w: 100, h: 60, group: 'a' },
  { x: 160, y: 80, w: 64, h: 48, group: 'a' },
  { x: 280, y: 120, w: 80, h: 100 },
]
const panel = { width: 400, height: 320 }
test('move, resize and align stay in bounds without crushing small controls', () => {
  const copy = structuredClone(items)
  arrange.move(copy, panel, 100, 200)
  assert.deepEqual(arrange.bounds(copy), { x: 60, y: 140, w: 340, h: 180 })
  assert.equal(copy[1].x - copy[0].x, 140)
  arrange.resize(copy, panel, 10, 25)
  for (const c of copy) {
    assert.ok(c.w >= 32 && c.h >= 32 && c.x + c.w <= 400 && c.y + c.h <= 320)
  }
  arrange.align(copy, 'y', 1)
  assert.equal(new Set(copy.map((c) => c.y + c.h)).size, 1)
})
test('distribute by available space, refuse impossible gaps', () => {
  const copy = structuredClone(items)
  assert.ok(arrange.distribute(copy, 'x'))
  assert.equal(copy[1].x, 168)
  assert.equal(arrange.distribute(copy, 'y'), false)
})
test('copies keep groups and automatic page links private to the new panel', () => {
  const original = {
    ...panel,
    id: 'a',
    pages: [
      { id: 'b', controls: items },
      { id: 'c', controls: [] },
    ],
    rules: [{ pageId: 'c' }],
  }
  const clone = arrange.copyPanel(original)
  assert.notEqual(clone.id, original.id)
  assert.notEqual(clone.rules[0].pageId, 'c')
  assert.equal(clone.rules[0].pageId, clone.pages[1].id)
  assert.notEqual(clone.pages[0].controls[0].group, items[0].group)
  assert.equal(clone.pages[0].controls[0].group, clone.pages[0].controls[1].group)
  assert.equal(original.rules[0].pageId, 'c')
})
