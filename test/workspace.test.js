const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { validate, save, load } = require('../workspace')
const Dashboard = require('../ui/dashboard')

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
    ['type', 'unknown'],
    ['type', 'toString'],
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

const rule = (extra) => ({ field: 'gear', op: '>=', value: 100, pageId: 'page', ...extra })
const threshold = (extra) => ({ field: 'fuel', op: '<', value: 10, effect: 'flash', ...extra })
function panelWith(extra) {
  const value = workspace()
  Object.assign(value.profiles[0].panels[0], extra)
  return value
}

test('accepts every control type, source, field and command', () => {
  for (const type of Object.keys(Dashboard.types)) validate(workspace({ type }))
  for (const field of ['', ...Object.keys(Dashboard.fields)]) validate(workspace({ field }))
  for (const command of ['', ...Object.keys(Dashboard.commands)])
    validate(workspace({ command, altCommand: command, centerCommand: command }))
  for (const source of Object.keys(Dashboard.sources)) {
    // Fields and commands of another source stay valid, so switching source never blocks saving.
    const value = workspace({
      field: 'altitude',
      command: 'gearDown',
      threshold: threshold({ field: 'rpm' }),
    })
    value.profiles[0].source = source
    validate(value)
  }
})

test('saves and loads all optional fields', (t) => {
  const value = workspace({
    type: 'switch',
    group: 'gear-group',
    locked: true,
    transparent: false,
    centerKeys: ['KeyG'],
    field: 'gear',
    min: -1e9,
    max: 1e9,
    decimals: 4,
    unit: 'a'.repeat(16),
    threshold: threshold(),
    guardMs: 350,
    command: 'gearDown',
    altCommand: 'gearUp',
    centerCommand: '',
  })
  value.profiles[0].source = 'xplane'
  const panel = value.profiles[0].panels[0]
  Object.assign(panel, { wallpaper: png, font: 'mono', theme: 'night', rules: Array(16).fill(rule()) })
  panel.pages[0].controls.push(control({ id: 'second', group: 'gear-group', guardMs: 3000, min: 5 }))
  const file = path.join(folder(t), 'workspace.json')
  save(file, value)
  assert.deepEqual(load(file), value)
})

test('treats undefined optional fields as unset', () => {
  validate(workspace({ field: undefined, min: undefined, max: 1, threshold: undefined }))
  validate(panelWith({ wallpaper: undefined, rules: undefined }))
})

test('rejects invalid optional control fields with their path', () => {
  for (const [field, value, at = field] of [
    ['group', ''],
    ['group', 'has space'],
    ['locked', 1],
    ['transparent', 'true'],
    ['centerKeys', ['Nope']],
    ['centerKeys', ['KeyG', 'KeyG']],
    ['field', 'toString'],
    ['field', '__proto__'],
    ['field', null],
    ['min', NaN],
    ['min', '0'],
    ['max', Infinity],
    ['max', 1e9 + 1],
    ['decimals', 5],
    ['decimals', 1.5],
    ['unit', 'a'.repeat(17)],
    ['threshold', null],
    ['threshold', {}],
    ['threshold', threshold({ field: '' }), 'threshold.field'],
    ['threshold', threshold({ op: '==' }), 'threshold.op'],
    ['threshold', threshold({ value: null }), 'threshold.value'],
    ['threshold', threshold({ effect: 'run' }), 'threshold.effect'],
    ['threshold', threshold({ script: 'x' })],
    ['guardMs', 349],
    ['guardMs', 3001],
    ['command', 'constructor'],
    ['altCommand', 'sim/operation/quit'],
    ['centerCommand', ['gearDown']],
  ])
    assert.throws(
      () => validate(workspace({ [field]: value })),
      (error) => error.message.includes(`controls[0].${at}`),
      `${field}: ${String(value).slice(0, 40)}`,
    )
  assert.throws(() => validate(workspace({ min: 1, max: 1 })), /min must be less than max/)
})

test('rejects invalid profile and panel options', () => {
  const profile = workspace()
  profile.profiles[0].source = 'demo'
  assert.throws(() => validate(profile), /profiles\[0\]\.source must be one of/)
  for (const [extra, at] of [
    [{ wallpaper: 'https://example.com/a.png' }, 'wallpaper'],
    [{ wallpaper: 'data:image/svg+xml;base64,AAAA' }, 'wallpaper'],
    [{ font: 'Comic Sans' }, 'font'],
    [{ theme: 'url(x)' }, 'theme'],
    [{ rules: {} }, 'rules'],
    [{ rules: Array(17).fill(rule()) }, 'rules'],
    [{ rules: [null] }, 'rules[0]'],
    [{ rules: [rule({ field: 'nope' })] }, 'rules[0].field'],
    [{ rules: [rule({ op: 'in' })] }, 'rules[0].op'],
    [{ rules: [rule({ value: -1e10 })] }, 'rules[0].value'],
    [{ rules: [rule({ extra: 1 })] }, 'rules[0]'],
  ])
    assert.throws(
      () => validate(panelWith(extra)),
      (error) => error.message.includes(`panels[0].${at}`),
      JSON.stringify(extra).slice(0, 80),
    )
})

test('requires rules to target a page of their own panel', () => {
  assert.throws(() => validate(panelWith({ rules: [rule({ pageId: 'missing' })] })), /rules\[0\]\.pageId/)
  const value = panelWith({ rules: [rule({ pageId: 'page2' })] })
  const panel = value.profiles[0].panels[0]
  value.profiles[0].panels.push({
    ...panel,
    id: 'panel2',
    pages: [{ id: 'page2', name: '', controls: [] }],
    rules: [],
  })
  assert.throws(() => validate(value), /panels\[0\]\.rules\[0\]\.pageId must be a page of this panel/)
  value.profiles[0].panels[1].pages[0].id = 'other'
  panel.pages.push({ id: 'page2', name: '', controls: [] })
  validate(value)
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

test('backups keep independent saved parts, embedded WOFF2 data and aircraft page rules', () => {
  const data = workspace()
  const panel = data.profiles[0].panels[0]
  data.parts = [{ name: 'Radio', source: 'xplane', controls: [control({ id: 'knob', type: 'rotary' })] }]
  const bytes = fs.readFileSync(
    path.join(__dirname, '../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'),
  )
  panel.fontFile = { name: 'Custom', data: bytes.toString('base64') }
  panel.rules = [{ field: 'aircraft', op: 'contains', value: '172', pageId: 'page' }]
  assert.equal(validate(data), data)
  panel.rules[0].value = '  '
  assert.throws(() => validate(data), /aircraft/)
  panel.rules[0].value = 'A320'
  panel.fontFile.data = 'data:text/plain,untrusted'
  assert.throws(() => validate(data), /WOFF2/)
  delete panel.fontFile
  data.parts[0].controls[0].id = 'control'
  assert.throws(() => validate(data), /duplicates/)
  data.parts[0].controls = []
  assert.throws(() => validate(data), /empty/)
})
