const fs = require('node:fs')
const { randomUUID } = require('node:crypto')
const { codes } = require('./native')

const MAX_BYTES = 32 * 1024 * 1024
const MAX_TEXT = 200
const MAX_KEYS = 8
const types = ['button', 'hold', 'toggle', 'rocker', 'label', 'image']

function fail(path, message) {
  throw new Error(`Invalid workspace: ${path} ${message}`)
}
function object(value, path, fields) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(path, 'must be an object')
  for (const field of fields) if (!Object.hasOwn(value, field)) fail(`${path}.${field}`, 'is required')
  for (const key of Object.keys(value))
    if (!fields.includes(key)) fail(path, `has unknown field ${JSON.stringify(key.slice(0, 64))}`)
}
function list(value, path, visit) {
  if (!Array.isArray(value)) fail(path, 'must be an array')
  for (let i = 0; i < value.length; i++) visit(value[i], `${path}[${i}]`)
}
function text(value, path) {
  if (typeof value !== 'string' || value.length > MAX_TEXT)
    fail(path, `must be a string of at most ${MAX_TEXT} characters`)
}
function integer(value, path, min, max) {
  if (!Number.isInteger(value) || value < min || value > max)
    fail(path, `must be an integer from ${min} to ${max}`)
}
function color(value, path) {
  if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) fail(path, 'must be a #rrggbb color')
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

function serialize(workspace) {
  const ids = new Set()
  function id(value, path) {
    if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(value))
      fail(path, 'must be 1 to 64 letters, digits, underscores or hyphens')
    if (ids.has(value)) fail(path, `duplicates id "${value}"`)
    ids.add(value)
  }
  object(workspace, 'workspace', ['version', 'profiles'])
  if (workspace.version !== 1) fail('workspace.version', 'must be 1')
  list(workspace.profiles, 'workspace.profiles', (profile, at) => {
    object(profile, at, ['id', 'name', 'panels'])
    id(profile.id, `${at}.id`)
    text(profile.name, `${at}.name`)
    list(profile.panels, `${at}.panels`, (panel, at) => {
      object(panel, at, ['id', 'name', 'width', 'height', 'background', 'pages'])
      id(panel.id, `${at}.id`)
      text(panel.name, `${at}.name`)
      integer(panel.width, `${at}.width`, 320, 2400)
      integer(panel.height, `${at}.height`, 320, 2400)
      color(panel.background, `${at}.background`)
      list(panel.pages, `${at}.pages`, (page, at) => {
        object(page, at, ['id', 'name', 'controls'])
        id(page.id, `${at}.id`)
        text(page.name, `${at}.name`)
        list(page.controls, `${at}.controls`, (control, at) => {
          object(control, at, [
            'id',
            'type',
            'label',
            'x',
            'y',
            'w',
            'h',
            'color',
            'icon',
            'keys',
            'altKeys',
            'image',
          ])
          id(control.id, `${at}.id`)
          if (!types.includes(control.type)) fail(`${at}.type`, `must be one of ${types.join(', ')}`)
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
        })
      })
      if (!panel.pages.length) fail(`${at}.pages`, 'must have at least one page')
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
