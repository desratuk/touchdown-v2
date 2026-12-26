const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { validate, save, load } = require('../workspace')

const png = 'data:image/png;base64,iVBORw0KGgo='
const control = (extra) => ({
  id: 'control',
  type: 'button',
  label: '',
  x: 0,
  y: 0,
  w: 32,
  h: 32,
  color: '#ffffff',
  icon: '',
  keys: [],
  altKeys: [],
  image: '',
  ...extra,
})
const workspace = (extra) => ({
  version: 1,
  profiles: [
    {
      id: 'profile',
      name: 'Main',
      panels: [
        {
          id: 'panel',
          name: 'Panel',
          width: 800,
          height: 600,
          background: '#101010',
          pages: [{ id: 'page', name: 'Page', controls: [control(extra)] }],
        },
      ],
    },
  ],
})
function folder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'touchdown-'))
  t.after(() => fs.rmSync(dir, { recursive: true }))
  return dir
}

test('returns valid workspaces unchanged', () => {
  const value = workspace()
  assert.equal(validate(value), value)
  for (const type of ['button', 'hold', 'toggle', 'rocker', 'label', 'image']) validate(workspace({ type }))
  for (const type of ['png', 'jpeg', 'webp']) validate(workspace({ image: png.replace('png', type) }))
  validate(
    workspace({ keys: ['Control'], altKeys: ['Shift', 'KeyG'], icon: 'arrow-down-0-1', x: 768, y: 568 }),
  )
})

test('rejects invalid controls with their path', () => {
  for (const [field, value] of [
    ['id', 'has space'],
    ['id', ''],
    ['id', 'a'.repeat(65)],
    ['type', 'slider'],
    ['label', null],
    ['label', 'a'.repeat(201)],
    ['x', -1],
    ['x', 769],
    ['y', 1.5],
    ['w', 31],
    ['h', 601],
    ['color', 'red'],
    ['icon', 'ArrowUp'],
    ['keys', 'KeyG'],
    ['keys', ['Nope']],
    ['keys', ['toString']],
    ['keys', ['KeyG', 'KeyG']],
    ['altKeys', [1]],
    ['image', 'https://example.com/a.png'],
    ['image', 'data:image/svg+xml;base64,AAAA'],
    ['image', 'data:image/png;base64,'],
    ['image', png + '!'],
  ])
    assert.throws(
      () => validate(workspace({ [field]: value })),
      (error) => error.message.includes(`controls[0].${field}`),
      `${field}: ${String(value).slice(0, 40)}`,
    )
})

test('rejects unknown, missing and malformed structure', () => {
  assert.throws(() => validate(null), /must be an object/)
  assert.throws(() => validate({ version: 2, profiles: [] }), /version must be 1/)
  assert.throws(() => validate({ version: 1, profiles: [] }), /at least one profile/)
  assert.throws(() => validate(workspace({ extra: 1 })), /unknown field "extra"/)
  const missing = workspace()
  delete missing.profiles[0].panels[0].pages[0].controls[0].icon
  assert.throws(() => validate(missing), /icon is required/)
  const empty = workspace()
  empty.profiles[0].panels[0].pages = []
  assert.throws(() => validate(empty), /at least one page/)
  const wide = workspace()
  wide.profiles[0].panels[0].width = 2401
  assert.throws(() => validate(wide), /width must be an integer from 320 to 2400/)
})

test('requires ids to be unique across all levels', () => {
  assert.throws(() => validate(workspace({ id: 'profile' })), /duplicates id "profile"/)
})

test('limits total size', () => {
  assert.throws(
    () => validate(workspace({ image: 'data:image/png;base64,' + 'AAAA'.repeat(8 * 1024 * 1024) })),
    /larger than 32 MiB/,
  )
})

test('saves, replaces and loads without leftover files', (t) => {
  const dir = folder(t),
    file = path.join(dir, 'workspace.json')
  save(file, workspace())
  const next = workspace({ label: 'Gear ⚙', image: png })
  save(file, next)
  assert.deepEqual(load(file), next)
  assert.throws(() => save(file, workspace({ type: 'bad' })), /type/)
  assert.deepEqual(load(file), next)
  assert.deepEqual(fs.readdirSync(dir), ['workspace.json'])
})

test('cleans up when the file cannot be replaced', (t) => {
  const dir = folder(t),
    target = path.join(dir, 'target')
  fs.mkdirSync(target)
  assert.throws(() => save(target, workspace()))
  assert.deepEqual(fs.readdirSync(dir), ['target'])
})

test('load rejects absent, malformed, invalid and oversized files', (t) => {
  const file = path.join(folder(t), 'workspace.json')
  assert.throws(() => load(file), { code: 'ENOENT' })
  fs.writeFileSync(file, '{')
  assert.throws(() => load(file), /not valid JSON/)
  fs.writeFileSync(file, '{"version":1,"profiles":[],"__proto__":{}}')
  assert.throws(() => load(file), /unknown field "__proto__"/)
  fs.truncateSync(file, 32 * 1024 * 1024 + 1)
  assert.throws(() => load(file), /larger than 32 MiB/)
})

test('all starter profiles survive a workspace round trip', (t) => {
  const window = {}
  require('node:vm').runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/presets.js'), 'utf8'), {
    window,
  })
  const data = structuredClone(window.starterWorkspace())
  const file = path.join(folder(t), 'starter.json')
  save(file, data)
  assert.deepEqual(load(file), data)
})
