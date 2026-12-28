const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const Dashboard = require('../ui/dashboard')
const { validate } = require('../workspace')

const window = {}
for (const file of ['templates.js', 'presets.js'])
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui', file), 'utf8'), { window })
const build = () => structuredClone(window.cockpitTemplates())
const templates = build()

const TITLE_HEIGHT = 40
const passive = ['label', 'image', 'gauge', 'readout', 'lamp']
const pages = templates.flatMap((profile) =>
  profile.panels.flatMap((panel) =>
    panel.pages.map((page) => ({
      profile,
      panel,
      page,
      at: `${profile.name} / ${panel.name} / ${page.name}`,
    })),
  ),
)
const controls = pages.flatMap(({ page, at, ...rest }) =>
  page.controls.map((control) => ({ ...rest, control, at: `${at} / ${control.label}` })),
)
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const inside = (a, frame) =>
  a.x >= frame.x &&
  a.x + a.w <= frame.x + frame.w &&
  a.y >= frame.y + TITLE_HEIGHT &&
  a.y + a.h <= frame.y + frame.h

test('offers one valid profile per simulator, X-Plane first', () => {
  assert.deepEqual(
    templates.map((profile) => profile.source),
    ['xplane', 'msfs', 'iracing', 'simhub'],
  )
  validate({ version: 1, profiles: templates })
  for (const { name, panels } of templates) {
    assert.ok(
      panels.some((p) => p.width > p.height),
      `${name} landscape`,
    )
    assert.ok(
      panels.some((p) => p.height > p.width),
      `${name} portrait`,
    )
    for (const panel of panels) assert.ok(panel.pages.length > 1, `${name} / ${panel.name} pages`)
  }
})

test('returns fresh profiles that can be added repeatedly beside the starter', () => {
  const starter = structuredClone(window.starterWorkspace())
  validate({ version: 1, profiles: [...starter.profiles, ...build(), ...build()] })
  const [first] = window.cockpitTemplates()
  first.panels[0].pages[0].controls[0].keys.push('KeyA')
  assert.deepEqual(build()[0].panels[0].pages[0].controls[0].keys, [])
})

test('controls are touchable and never collide', () => {
  for (const { panel, control, at } of controls) {
    assert.ok(control.x + control.w <= panel.width && control.y + control.h <= panel.height, `${at} clipped`)
    if (!passive.includes(control.type)) assert.ok(control.w >= 88 && control.h >= 88, `${at} is too small`)
  }
  for (const { page, at } of pages) {
    const frames = page.controls.filter((c) => c.type === 'label')
    const items = page.controls.filter((c) => c.type !== 'label')
    items.forEach((a, i) => {
      for (const b of items.slice(i + 1)) assert.ok(!overlap(a, b), `${at}: ${a.label} covers ${b.label}`)
      for (const frame of frames)
        assert.ok(!overlap(a, frame) || inside(a, frame), `${at}: ${a.label} crosses ${frame.label}`)
    })
    frames.forEach((a, i) => {
      for (const b of frames.slice(i + 1)) assert.ok(!overlap(a, b), `${at}: ${a.label} covers ${b.label}`)
    })
  }
})

test('uses only readings and commands its simulator supports', () => {
  for (const { profile, control, at } of controls) {
    for (const field of [control.field, control.threshold?.field].filter(Boolean))
      assert.ok(Dashboard.fields[field].sources.includes(profile.source), `${at}: ${field}`)
    for (const command of [control.command, control.altCommand, control.centerCommand].filter(Boolean))
      assert.ok(Dashboard.commands[command].sources.includes(profile.source), `${at}: ${command}`)
    if (['gauge', 'readout'].includes(control.type)) assert.ok(control.field, `${at} has no reading`)
    if (control.type === 'lamp') assert.ok(control.field || control.threshold, `${at} has no reading`)
  }
})

test('every input does something and no chord means two things', () => {
  const commandFor = { keys: 'command', altKeys: 'altCommand', centerKeys: 'centerCommand' }
  const meanings = new Map()
  for (const { profile, control, at } of controls) {
    for (const [name, , placeholder] of Dashboard.bindings(control.type)) {
      const keys = control[name] ?? []
      const command = control[commandFor[name]]
      const optional = placeholder.startsWith('Same as')
      assert.ok(optional || keys.length || command, `${at}: ${name} is unassigned`)
      assert.ok(!(keys.length && command), `${at}: ${name} has a shortcut its command hides`)
      if (!keys.length) continue
      assert.ok(!/Delete|NumpadDecimal/.test(keys.join()), `${at}: Windows reserves this with Control + Alt`)
      const chord = `${profile.id} ${[...keys].sort().join('+')}`
      const meaning = `${control.label} ${name}`
      assert.equal(meanings.get(chord) ?? meaning, meaning, `${at}: ${keys.join('+')} is reused`)
      meanings.set(chord, meaning)
    }
  }
})

test('icons exist in the bundled set', () => {
  const { icons } = require('lucide')
  const pascal = (name) => name.replace(/(?:^|-)(.)/g, (_, letter) => letter.toUpperCase())
  for (const { control, at } of controls)
    if (control.icon) assert.ok(Object.hasOwn(icons, pascal(control.icon)), `${at}: ${control.icon}`)
})

test('covers every kind of live control and keeps groups on one page', () => {
  const used = new Set(controls.map(({ control }) => control.type))
  for (const type of Object.keys(Dashboard.types)) if (type !== 'image') assert.ok(used.has(type), type)
  const groups = pages
    .map(({ page }) => [...new Set(page.controls.map((c) => c.group).filter(Boolean))])
    .flat()
  assert.ok(groups.length)
  assert.equal(new Set(groups).size, groups.length)
})

test('racing panels open the pit page on pit road and return afterwards', () => {
  for (const { panels, name } of templates.filter((p) => ['iracing', 'simhub'].includes(p.source)))
    for (const panel of panels) {
      const [drive, pit] = panel.pages
      assert.equal(Dashboard.pageFor(panel, { inPit: 0 }, { inPit: 1 }), pit.id, `${name} / ${panel.name}`)
      assert.equal(Dashboard.pageFor(panel, { inPit: 1 }, { inPit: 1 }), null)
      assert.equal(Dashboard.pageFor(panel, { inPit: 1 }, { inPit: 0 }), drive.id)
      assert.equal(Dashboard.pageFor(panel, { inPit: 1 }, {}), null)
    }
})
