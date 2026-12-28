const fs = require('node:fs')
const { randomUUID } = require('node:crypto')
const { codes } = require('./native')
const Dashboard = require('./ui/dashboard')

const MAX_BYTES = 32 * 1024 * 1024
const MAX_TEXT = 200
const MAX_KEYS = 8
const MAX_RULES = 16
const LIMIT = 1e9
const types = Object.keys(Dashboard.types)
const sources = Object.keys(Dashboard.sources)
const fields = Object.keys(Dashboard.fields)
const commands = Object.keys(Dashboard.commands)
const fonts = ['inter', 'mono', 'condensed', 'serif']
const themes = ['graphite', 'night', 'paper']
const operators = ['<', '<=', '=', '>=', '>', '!=']
const effects = ['light', 'flash', 'hide']

function fail(path, message) {
  throw new Error(`Invalid workspace: ${path} ${message}`)
}
function object(value, path, fields, optional = []) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(path, 'must be an object')
  for (const field of fields) if (!Object.hasOwn(value, field)) fail(`${path}.${field}`, 'is required')
  for (const key of Object.keys(value))
    if (!fields.includes(key) && !optional.includes(key))
      fail(path, `has unknown field ${JSON.stringify(key.slice(0, 64))}`)
}
function list(value, path, visit) {
  if (!Array.isArray(value)) fail(path, 'must be an array')
  for (let i = 0; i < value.length; i++) visit(value[i], `${path}[${i}]`)
}
function text(value, path, max = MAX_TEXT) {
  if (typeof value !== 'string' || value.length > max)
    fail(path, `must be a string of at most ${max} characters`)
}
function choice(value, path, options) {
  if (!options.includes(value)) fail(path, `must be one of ${options.map((x) => x || '(empty)').join(', ')}`)
}
function boolean(value, path) {
  if (typeof value !== 'boolean') fail(path, 'must be true or false')
}
function number(value, path) {
  if (!Number.isFinite(value) || Math.abs(value) > LIMIT)
    fail(path, `must be a number from ${-LIMIT} to ${LIMIT}`)
}
function integer(value, path, min, max) {
  if (!Number.isInteger(value) || value < min || value > max)
    fail(path, `must be an integer from ${min} to ${max}`)
}
function color(value, path) {
  if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) fail(path, 'must be a #rrggbb color')
}
function identifier(value, path) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(value))
    fail(path, 'must be 1 to 64 letters, digits, underscores or hyphens')
}
function condition(value, path, extra) {
  object(value, path, ['field', 'op', 'value', extra])
  if (extra === 'pageId' && value.field === 'aircraft') {
    choice(value.op, path + '.op', ['contains'])
    text(value.value, path + '.value', 128)
    if (!value.value.trim()) fail(path + '.value', 'must name an aircraft')
    return
  }
  choice(value.field, `${path}.field`, fields)
  choice(value.op, `${path}.op`, operators)
  number(value.value, `${path}.value`)
}
function binding(value, path) {
  list(value, path, (key, at) => {
    if (typeof key !== 'string' || !Object.hasOwn(codes, key)) fail(at, 'is not a supported key code')
  })
  if (value.length > MAX_KEYS) fail(path, `must have at most ${MAX_KEYS} keys`)
  if (new Set(value).size !== value.length) fail(path, 'must not repeat a key')
}
function image(value, path) {
  if (value === '') return
  const prefix = typeof value === 'string' && /^data:image\/(?:png|jpeg|webp);base64,/.exec(value)
  if (!prefix) fail(path, 'must be empty or a base64 PNG, JPEG or WebP data URL')
  const data = value.slice(prefix[0].length)
  if (!data || Buffer.from(data, 'base64').toString('base64') !== data) fail(path, 'has invalid base64 data')
}

const profileOptions = { source: (value, path) => choice(value, path, sources) }
const panelOptions = {
  wallpaper: image,
  fontFile(value, path) {
    object(value, path, ['name', 'data'])
    text(value.name, path + '.name')
    if (typeof value.data !== 'string' || value.data.length > 2800000)
      fail(path, 'must be a WOFF2 font up to 2 MiB')
    const bytes = Buffer.from(value.data, 'base64')
    if (
      bytes.length < 48 ||
      bytes.length > 2 * 1024 * 1024 ||
      bytes.toString('base64') !== value.data ||
      bytes.readUInt32BE(0) !== 0x774f4632 ||
      bytes.readUInt32BE(8) !== bytes.length
    )
      fail(path, 'must be a WOFF2 font')
  },
  font: (value, path) => choice(value, path, fonts),
  theme: (value, path) => choice(value, path, themes),
  rules(value, path) {
    list(value, path, (rule, at) => condition(rule, at, 'pageId'))
    if (value.length > MAX_RULES) fail(path, `must have at most ${MAX_RULES} rules`)
  },
}
const command = (value, path) => choice(value, path, ['', ...commands])
const controlOptions = {
  group: identifier,
  locked: boolean,
  transparent: boolean,
  centerKeys: binding,
  field: (value, path) => choice(value, path, ['', ...fields]),
  min: number,
  max: number,
  decimals: (value, path) => integer(value, path, 0, 4),
  unit: (value, path) => text(value, path, 16),
  threshold(value, path) {
    condition(value, path, 'effect')
    choice(value.effect, `${path}.effect`, effects)
  },
  guardMs: (value, path) => integer(value, path, 350, 3000),
  command,
  altCommand: command,
  centerCommand: command,
}
// Undefined counts as unset because JSON omits it.
function optional(value, path, checks) {
  for (const [key, check] of Object.entries(checks))
    if (value[key] !== undefined) check(value[key], `${path}.${key}`)
}

function serialize(workspace) {
  const ids = new Set()
  function id(value, path) {
    identifier(value, path)
    if (ids.has(value)) fail(path, `duplicates id "${value}"`)
    ids.add(value)
  }
  function controls(items, path, panel) {
    list(items, path, (control, at) => {
      object(
        control,
        at,
        ['id', 'type', 'label', 'x', 'y', 'w', 'h', 'color', 'icon', 'keys', 'altKeys', 'image'],
        Object.keys(controlOptions),
      )
      id(control.id, `${at}.id`)
      choice(control.type, `${at}.type`, types)
      text(control.label, `${at}.label`)
      integer(control.w, `${at}.w`, 32, panel.width)
      integer(control.h, `${at}.h`, 32, panel.height)
      integer(control.x, `${at}.x`, 0, panel.width - control.w)
      integer(control.y, `${at}.y`, 0, panel.height - control.h)
      color(control.color, `${at}.color`)
      if (
        typeof control.icon !== 'string' ||
        control.icon.length > 64 ||
        !/^(?:[a-z0-9]+(?:-[a-z0-9]+)*)?$/.test(control.icon)
      )
        fail(`${at}.icon`, 'must be empty or a kebab-case icon name')
      binding(control.keys, `${at}.keys`)
      binding(control.altKeys, `${at}.altKeys`)
      image(control.image, `${at}.image`)
      optional(control, at, controlOptions)
      if (control.min !== undefined && control.max !== undefined && control.min >= control.max)
        fail(`${at}.min`, 'must be less than max')
    })
  }
  object(workspace, 'workspace', ['version', 'profiles'], ['parts'])
  if (workspace.parts !== undefined)
    list(workspace.parts, 'workspace.parts', (part, at) => {
      object(part, at, ['name', 'controls', 'source'])
      text(part.name, at + '.name')
      choice(part.source, at + '.source', sources)
      controls(part.controls, at + '.controls', { width: 2400, height: 2400 })
      if (!part.controls.length) fail(at + '.controls', 'is empty')
    })
  if (workspace.version !== 1) fail('workspace.version', 'must be 1')
  list(workspace.profiles, 'workspace.profiles', (profile, at) => {
    object(profile, at, ['id', 'name', 'panels'], Object.keys(profileOptions))
    optional(profile, at, profileOptions)
    id(profile.id, `${at}.id`)
    text(profile.name, `${at}.name`)
    list(profile.panels, `${at}.panels`, (panel, at) => {
      object(panel, at, ['id', 'name', 'width', 'height', 'background', 'pages'], Object.keys(panelOptions))
      optional(panel, at, panelOptions)
      id(panel.id, `${at}.id`)
      text(panel.name, `${at}.name`)
      integer(panel.width, `${at}.width`, 320, 2400)
      integer(panel.height, `${at}.height`, 320, 2400)
      color(panel.background, `${at}.background`)
      list(panel.pages, `${at}.pages`, (page, at) => {
        object(page, at, ['id', 'name', 'controls'])
        id(page.id, `${at}.id`)
        text(page.name, `${at}.name`)
        controls(page.controls, `${at}.controls`, panel)
      })
      if (!panel.pages.length) fail(`${at}.pages`, 'must have at least one page')
      list(panel.rules ?? [], `${at}.rules`, (rule, at) => {
        if (!panel.pages.some((page) => page.id === rule.pageId))
          fail(`${at}.pageId`, 'must be a page of this panel')
      })
    })
  })
  if (workspace.profiles.some((profile) => !profile.panels.length))
    fail('profile.panels', 'must have at least one panel')
  if (!workspace.profiles.length) fail('workspace.profiles', 'must have at least one profile')
  const json = JSON.stringify(workspace)
  if (Buffer.byteLength(json) > MAX_BYTES) fail('workspace', 'is larger than 32 MiB')
  return json
}

function validate(workspace) {
  serialize(workspace)
  return workspace
}

function save(path, workspace) {
  const json = serialize(workspace)
  const temporary = `${path}.${randomUUID()}.tmp`
  try {
    fs.writeFileSync(temporary, json, { flag: 'wx', mode: 0o600, flush: true })
    fs.renameSync(temporary, path)
  } catch (error) {
    fs.rmSync(temporary, { force: true })
    throw error
  }
}

function load(path) {
  if (fs.statSync(path).size > MAX_BYTES) fail('file', 'is larger than 32 MiB')
  const json = fs.readFileSync(path, 'utf8')
  let workspace
  try {
    workspace = JSON.parse(json)
  } catch (error) {
    throw new Error(`Invalid workspace: file is not valid JSON (${error.message})`, { cause: error })
  }
  return validate(workspace)
}

module.exports = { validate, save, load }
