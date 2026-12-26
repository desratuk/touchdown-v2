const $ = (id) => document.getElementById(id)
const uid = () => crypto.randomUUID()
const clamp = (value, min, max) => Math.min(max, Math.max(min, Math.round(value)))
const icons = {
  button: 'SquareMousePointer',
  hold: 'Hand',
  toggle: 'ToggleRight',
  rocker: 'ArrowLeftRight',
  label: 'Type',
  image: 'Image',
}
const types = {
  button: 'Button',
  hold: 'Hold',
  toggle: 'Toggle',
  rocker: 'Rocker',
  label: 'Label',
  image: 'Image',
}
const canvas = $('canvas'),
  frame = $('frame'),
  viewport = $('viewport'),
  popup = $('popup')
let data,
  codes,
  profile,
  panel,
  page,
  control,
  scale,
  zoom = 1,
  snap = true,
  preview = false
const past = [],
  future = [],
  lit = new Set()
let current,
  saveNumber = 0,
  noticeTimer
function element(tag, text, cls) {
  const el = document.createElement(tag)
  if (text) el.textContent = text
  if (cls) el.className = cls
  return el
}
function icon(name) {
  return lucide.createElement(lucide.icons[name])
}
function button(name, title, onclick, text = '', cls = '') {
  const b = element('button', null, cls)
  b.title = title
  b.setAttribute('aria-label', title)
  if (name) b.append(icon(name))
  if (text) b.append(element('span', text))
  b.onclick = onclick
  return b
}
function notify(text) {
  clearTimeout(noticeTimer)
  $('notice').textContent = text
  $('notice').hidden = false
  noticeTimer = setTimeout(() => ($('notice').hidden = true), 4500)
}
function blankPage(name = 'Page 1') {
  return { id: uid(), name, controls: [] }
}
function blankPanel(name = 'Panel 1') {
  return { id: uid(), name, width: 1000, height: 640, background: '#15181b', pages: [blankPage()] }
}
function snapshot() {
  return { data: structuredClone(data), ids: [profile.id, panel.id, page.id, control?.id] }
}
function select(ids = []) {
  const find = (list, id) => list.find((item) => item.id === id) || list[0]
  profile = find(data.profiles, ids[0])
  panel = find(profile.panels, ids[1])
  page = find(panel.pages, ids[2])
  control = page.controls.find((c) => c.id === ids[3])
}
function persist() {
  const n = ++saveNumber
  $('saved').textContent = 'Saving…'
  desktop
    .save(data)
    .then(() => {
      if (n === saveNumber) $('saved').textContent = 'Saved locally'
    })
    .catch((err) => {
      if (n === saveNumber) {
        $('saved').textContent = 'Save failed'
        notify(err.message)
      }
    })
}
function commit() {
  past.push(current)
  if (past.length > 50) past.shift()
  future.length = 0
  current = snapshot()
  persist()
  render()
}
function restore(from, to) {
  if (!from.length) return
  to.push(current)
  current = from.pop()
  data = structuredClone(current.data)
  select(current.ids)
  persist()
  render()
}
function navigate(p, pn = p.panels[0], pg = pn.pages[0]) {
  if (pn !== panel) zoom = 1
  profile = p
  panel = pn
  page = pg
  control = null
  current.ids = [p.id, pn.id, pg.id]
  render()
}
function editName(kind, item, add, drop) {
  popup.replaceChildren(element('h2', (item ? 'Edit ' : 'New ') + kind))
  const input = element('input')
  input.placeholder = kind + ' name'
  input.maxLength = 200
  input.value = item?.name || ''
  function apply() {
    if (!input.value.trim()) return input.focus()
    popup.close()
    if (item) item.name = input.value.trim()
    else add(input.value.trim())
    commit()
  }
  input.onkeydown = (e) => {
    if (e.key === 'Enter') apply()
  }
  const actions = element('div', null, 'row')
  if (drop)
    actions.append(
      button(
        'Trash2',
        'Delete ' + kind,
        () => {
          popup.replaceChildren(
            element('h2', 'Delete ' + item.name + '?'),
            element('p', 'This removes the ' + kind + ' and everything inside it. You can undo this change.'),
          )
          const row = element('div', null, 'row')
          row.append(
            button(null, 'Cancel', () => popup.close(), 'Cancel'),
            button(
              null,
              'Delete',
              () => {
                popup.close()
                drop()
                commit()
              },
              'Delete',
              'danger outline',
            ),
          )
          popup.append(row)
        },
        '',
        'danger',
      ),
      element('div', null, 'spacer'),
    )
  actions.append(
    button(null, 'Cancel', () => popup.close(), 'Cancel'),
    button(null, 'Save', apply, item ? 'Save' : 'Create', 'primary'),
  )
  popup.append(input, actions)
  popup.showModal()
  input.select()
}
function addPanel() {
  editName('panel', null, (name) => {
    panel = blankPanel(name)
    profile.panels.push(panel)
    page = panel.pages[0]
    control = null
    zoom = 1
  })
}
function render() {
  const picker = element('select')
  picker.title = 'Profile'
  for (const p of data.profiles) picker.add(new Option(p.name, p.id, false, p === profile))
  picker.onchange = () => navigate(data.profiles.find((p) => p.id === picker.value))
  $('profile').replaceChildren(
    picker,
    button('Pencil', 'Edit profile', () =>
      editName(
        'profile',
        profile,
        null,
        data.profiles.length > 1
          ? () => {
              data.profiles.splice(data.profiles.indexOf(profile), 1)
              select()
            }
          : null,
      ),
    ),
    button('Plus', 'New profile', () =>
      editName('profile', null, (name) => {
        profile = { id: uid(), name, panels: [blankPanel()] }
        data.profiles.push(profile)
        select([profile.id])
      }),
    ),
  )
  const undo = button('Undo2', 'Undo', () => restore(past, future)),
    redo = button('Redo2', 'Redo', () => restore(future, past))
  undo.disabled = !past.length
  redo.disabled = !future.length
  $('history').replaceChildren(undo, redo)
  $('panels').replaceChildren(
    ...profile.panels.map((p) => {
      const b = button(
        p.width < p.height ? 'Smartphone' : 'Tablet',
        p.name,
        () => navigate(profile, p),
        p.name,
        p === panel ? 'selected' : '',
      )
      b.append(element('small', String(p.pages.length)))
      return b
    }),
  )
  $('tabs').replaceChildren(
    ...panel.pages.map((pg) => {
      const b = button(
        null,
        pg.name,
        () => navigate(profile, panel, pg),
        pg.name,
        pg === page ? 'selected' : '',
      )
      if (pg === page && !preview) {
        const pen = icon('Pencil')
        pen.onclick = (e) => {
          e.stopPropagation()
          editName(
            'page',
            pg,
            null,
            panel.pages.length > 1
              ? () => {
                  panel.pages.splice(panel.pages.indexOf(pg), 1)
                  page = panel.pages[0]
                  control = null
                }
              : null,
          )
        }
        b.append(pen)
      }
      return b
    }),
  )
  if (!preview)
    $('tabs').append(
      button('Copy', 'Duplicate page', () => {
        page = structuredClone(page)
        page.id = uid()
        page.name = page.name.slice(0, 195) + ' copy'
        for (const c of page.controls) c.id = uid()
        panel.pages.push(page)
        control = null
        commit()
      }),
      button('Plus', 'New page', () =>
        editName('page', null, (name) => {
          page = blankPage(name)
          panel.pages.push(page)
          control = null
        }),
      ),
    )
  $('layers').replaceChildren(
    ...[...page.controls].reverse().map((c) =>
      button(
        icons[c.type],
        c.label || types[c.type],
        () => {
          control = c
          render()
        },
        c.label || types[c.type],
        c === control ? 'selected' : '',
      ),
    ),
  )
  const properties = $('properties')
  properties.replaceChildren()
  if (preview) {
    properties.append(
      element('div', 'Test controls here without sending keys.', 'help'),
      element('div', null, 'help'),
    )
    properties.lastChild.id = 'feedback'
  } else if (control)
    inspectControl(properties, {
      control,
      panel,
      codes,
      commit,
      duplicate,
      remove,
      chooseImage: () => pickImage(control),
      moveLayer: (dir) => {
        const list = page.controls,
          i = list.indexOf(control),
          to = clamp(i + dir, 0, list.length - 1)
        list.splice(i, 1)
        list.splice(to, 0, control)
        commit()
      },
    })
  else panelSettings()
  canvas.classList.toggle('testing', preview)
  drawPanel(canvas, panel, page)
  if (preview) for (const node of canvas.children) node.classList.toggle('active', lit.has(node.dataset.id))
  else if (control) {
    const outline = element('div', null, 'selection')
    outline.append(element('b'))
    position(outline, control)
    canvas.append(outline)
  }
  $('status').replaceChildren(
    button(
      'Settings2',
      'Panel settings',
      () => {
        control = null
        render()
      },
      panel.width + ' × ' + panel.height,
      'size',
    ),
    element('div', null, 'spacer'),
    button(
      'Grid3x3',
      'Snap to 8 px grid',
      () => {
        snap = !snap
        render()
      },
      'Snap',
      snap ? 'selected' : '',
    ),
    button('Minus', 'Zoom out', () => setZoom(zoom - 0.15)),
    button(null, 'Fit panel', () => setZoom(1), 'Fit'),
    button('Plus', 'Zoom in', () => setZoom(zoom + 0.15)),
    element('small', null, 'percent'),
  )
  fit()
}
function setZoom(z) {
  zoom = Math.max(0.4, Math.min(4, z))
  fit()
}
function fit() {
  if (!panel) return
  const padding = parseFloat(getComputedStyle(viewport).padding) * 2
  scale =
    Math.min(
      (viewport.clientWidth - padding) / panel.width,
      (viewport.clientHeight - padding) / panel.height,
    ) * zoom
  frame.style.width = panel.width * scale + 'px'
  frame.style.height = panel.height * scale + 'px'
  canvas.style.width = panel.width + 'px'
  canvas.style.height = panel.height + 'px'
  canvas.style.transform = 'scale(' + scale + ')'
  $('status').lastChild.textContent = Math.round(scale * 100) + '%'
}
new ResizeObserver(fit).observe(viewport)
function panelSettings() {
  const form = element('div')
  form.id = 'panelForm'
  form.append(element('h2', 'Panel settings'))
  function field(title, key, type = 'text') {
    const label = element('label', title)
    const input = element('input')
    input.type = type
    input.value = panel[key]
    input.maxLength = 200
    input.onchange = () => {
      if (type === 'number') {
        const next = clamp(+input.value, 320, 2400),
          ratio = next / panel[key]
        const [x, w] = key === 'width' ? ['x', 'w'] : ['y', 'h']
        for (const pg of panel.pages)
          for (const c of pg.controls) {
            c[w] = clamp(c[w] * ratio, 32, next)
            c[x] = clamp(c[x] * ratio, 0, next - c[w])
          }
        panel[key] = next
      } else panel[key] = input.value.trim() || panel[key]
      commit()
    }
    label.append(input)
    form.append(label)
  }
  field('Panel name', 'name')
  field('Width', 'width', 'number')
  field('Height', 'height', 'number')
  field('Background', 'background', 'color')
  form.append(element('p', 'Resizing scales every page. Each device fits the panel to its screen.'))
  form.append(
    button(
      'Copy',
      'Duplicate panel',
      () => {
        panel = structuredClone(panel)
        panel.id = uid()
        panel.name = panel.name.slice(0, 195) + ' copy'
        for (const pg of panel.pages) {
          pg.id = uid()
          for (const c of pg.controls) c.id = uid()
        }
        profile.panels.push(panel)
        page = panel.pages[0]
        commit()
      },
      'Duplicate panel',
      'outline',
    ),
  )
  if (profile.panels.length > 1)
    form.append(
      button(
        'Trash2',
        'Delete panel',
        () => {
          profile.panels.splice(profile.panels.indexOf(panel), 1)
          select([profile.id])
          commit()
          notify('Panel removed. Undo to restore.')
        },
        'Delete panel',
        'danger',
      ),
    )
  $('properties').append(form)
}
function position(node, c) {
  Object.assign(node.style, { left: c.x + 'px', top: c.y + 'px', width: c.w + 'px', height: c.h + 'px' })
}
function duplicate() {
  control = {
    ...structuredClone(control),
    id: uid(),
    x: Math.min(control.x + 16, panel.width - control.w),
    y: Math.min(control.y + 16, panel.height - control.h),
  }
  page.controls.push(control)
  commit()
}
function remove() {
  page.controls.splice(page.controls.indexOf(control), 1)
  control = null
  commit()
}
function grid(value) {
  return snap ? Math.round(value / 8) * 8 : Math.round(value)
}
function add(type, x = panel.width / 2, y = panel.height / 2, image = '') {
  if (preview) return
  const w = type === 'rocker' || type === 'label' ? 192 : 128,
    h = type === 'label' ? 48 : 128
  control = {
    id: uid(),
    type,
    label: types[type],
    color: '#5ce5bc',
    icon: type === 'button' ? 'zap' : '',
    keys: [],
    altKeys: [],
    image,
    x: clamp(grid(x - w / 2), 0, panel.width - w),
    y: clamp(grid(y - h / 2), 0, panel.height - h),
    w,
    h,
  }
  page.controls.push(control)
  commit()
}
function readImage(file, done) {
  if (!file) return
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024)
    return notify('Choose a PNG, JPEG or WebP up to 5 MB.')
  const reader = new FileReader()
  reader.onload = () => done(reader.result)
  reader.onerror = () => notify('Unable to read this image.')
  reader.readAsDataURL(file)
}
function pickImage(c, x, y) {
  const input = $('upload')
  input.value = ''
  input.onchange = () =>
    readImage(input.files[0], (image) => {
      if (c) {
        c.image = image
        commit()
      } else add('image', x, y, image)
    })
  input.click()
}
for (const [type, name] of Object.entries(types)) {
  const tool = button(
    icons[type],
    'Add ' + name,
    () => (type === 'image' ? pickImage() : add(type)),
    name,
    'outline',
  )
  tool.draggable = true
  tool.ondragstart = (e) => e.dataTransfer.setData('application/x-touchdown', type)
  $('tools').append(tool)
}
viewport.ondragover = (e) => e.preventDefault()
viewport.ondrop = (e) => {
  e.preventDefault()
  if (preview) return
  const rect = canvas.getBoundingClientRect(),
    x = (e.clientX - rect.left) / scale,
    y = (e.clientY - rect.top) / scale
  const type = e.dataTransfer.getData('application/x-touchdown')
  if (type === 'image') pickImage(null, x, y)
  else if (Object.hasOwn(types, type)) add(type, x, y)
  else readImage(e.dataTransfer.files[0], (image) => add('image', x, y, image))
}
let drag
viewport.onpointerdown = (e) => {
  if (e.button !== 0 || drag) return
  const node = e.target.closest('.control')
  const resize = e.target.closest('.selection b')
  if (!node && !resize) {
    if (!preview) {
      control = null
      render()
    }
    return
  }
  const c = resize ? control : page.controls.find((item) => item.id === node.dataset.id)
  if (preview) {
    if (c?.type === 'rocker' && !e.target.closest('[data-side]')) return
    if (!c || ['label', 'image'].includes(c.type)) return
    const alt =
      c.type === 'rocker'
        ? e.target.closest('[data-side]')?.dataset.side === 'plus'
        : lit.has(c.id) && c.altKeys.length
    $('feedback').textContent = c.label + ' · ' + chordText(alt ? c.altKeys : c.keys)
    if (c.type === 'toggle') {
      if (lit.has(c.id)) lit.delete(c.id)
      else lit.add(c.id)
      node.classList.toggle('active')
    } else {
      node.classList.add('active')
      node.setPointerCapture(e.pointerId)
      node.onlostpointercapture = () => node.classList.remove('active')
    }
    return
  }
  e.preventDefault()
  control = c
  drag = { original: { ...c }, resize, id: e.pointerId, x: e.clientX, y: e.clientY }
  viewport.setPointerCapture(e.pointerId)
  render()
}
viewport.onpointermove = (e) => {
  if (!drag || drag.id !== e.pointerId) return
  const { original: o, resize } = drag
  const dx = (e.clientX - drag.x) / scale,
    dy = (e.clientY - drag.y) / scale
  if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 3) return
  drag.moved = true
  if (resize) {
    control.w = clamp(grid(o.w + dx), 32, panel.width - o.x)
    control.h = clamp(grid(o.h + dy), 32, panel.height - o.y)
  } else {
    control.x = clamp(grid(o.x + dx), 0, panel.width - o.w)
    control.y = clamp(grid(o.y + dy), 0, panel.height - o.h)
  }
  position(canvas.querySelector('[data-id="' + control.id + '"]'), control)
  position(canvas.lastChild, control)
}
viewport.onlostpointercapture = (e) => {
  if (drag?.id !== e.pointerId) return
  const { moved } = drag
  drag = null
  if (moved) commit()
}
$('newPanel').onclick = addPanel
$('preview').onclick = () => {
  preview = !preview
  lit.clear()
  for (const id of ['library', 'profile', 'history']) $(id).inert = preview
  $('preview').replaceChildren(icon(preview ? 'Pencil' : 'Play'), preview ? 'Edit panel' : 'Preview')
  render()
}
$('broadcast').onclick = () => showBroadcast(profile, panel.id)
$('export').onclick = () => desktop.exportFile(data).catch((err) => notify(err.message))
$('import').onclick = async () => {
  try {
    const imported = await desktop.importFile()
    if (!imported) return
    for (const p of imported.profiles) {
      p.id = uid()
      for (const pn of p.panels) {
        pn.id = uid()
        for (const pg of pn.pages) {
          pg.id = uid()
          for (const c of pg.controls) c.id = uid()
        }
      }
    }
    data.profiles.push(...imported.profiles)
    select([imported.profiles[0].id])
    commit()
    notify('Imported ' + imported.profiles.length + ' profiles. Undo to remove them.')
  } catch (err) {
    notify(err.message)
  }
}
document.addEventListener('keydown', (e) => {
  if (
    e.defaultPrevented ||
    preview ||
    drag ||
    document.querySelector('dialog[open]') ||
    e.target.matches('input,select,textarea,[contenteditable]')
  )
    return
  const cmd = e.metaKey || e.ctrlKey
  if (cmd && e.code === 'KeyZ') {
    e.preventDefault()
    return e.shiftKey ? restore(future, past) : restore(past, future)
  }
  if (!control) return
  if (e.key === 'Escape') {
    control = null
    render()
  } else if (e.key === 'Backspace' || e.key === 'Delete') remove()
  else if (cmd && e.code === 'KeyD') {
    e.preventDefault()
    duplicate()
  } else if (e.key.startsWith('Arrow')) {
    e.preventDefault()
    const step = e.shiftKey ? 8 : 1
    control.x = clamp(
      control.x + step * ((e.key === 'ArrowRight') - (e.key === 'ArrowLeft')),
      0,
      panel.width - control.w,
    )
    control.y = clamp(
      control.y + step * ((e.key === 'ArrowDown') - (e.key === 'ArrowUp')),
      0,
      panel.height - control.h,
    )
    commit()
  }
})
lucide.createIcons()
desktop
  .load()
  .then((result) => {
    codes = result.codes
    data = result.data || starterWorkspace()
    select()
    control = page.controls[0]
    current = snapshot()
    render()
    if (!result.data) persist()
    else $('saved').textContent = 'Saved locally'
  })
  .catch((err) => {
    $('properties').textContent = err.message
    console.error(err)
  })

$('shortcuts').onclick = () => {
  const modal = element('dialog', null, 'shortcuts')
  const heading = element('div', null, 'row')
  heading.append(
    element('h2', profile.name + ' shortcuts'),
    element('div', null, 'spacer'),
    button('X', 'Close', () => modal.close()),
  )
  const search = element('input')
  search.placeholder = 'Find a control, panel or shortcut'
  const filter = element('select')
  for (const title of ['All bindings', 'Reused', 'Unassigned']) filter.add(new Option(title, title))
  const row = element('div', null, 'row')
  row.append(search, filter)
  const list = element('div', null, 'mapping')
  const entries = [],
    counts = new Map()
  for (const pn of profile.panels)
    for (const pg of pn.pages)
      for (const c of pg.controls) {
        if (['label', 'image'].includes(c.type)) continue
        const rocker = c.type === 'rocker',
          separate = c.type === 'toggle' && c.altKeys.length
        const bindings = [[rocker ? ' −' : separate ? ' on' : '', c.keys]]
        if (rocker || separate) bindings.push([rocker ? ' +' : ' off', c.altKeys])
        for (const [suffix, keys] of bindings) {
          const key = [...keys].sort().join('|')
          counts.set(key, (counts.get(key) || 0) + 1)
          entries.push({ pn, pg, c, key, label: (c.label || types[c.type]) + suffix, chord: chordText(keys) })
        }
      }
  function refresh() {
    list.replaceChildren()
    for (const { pn, pg, c, key, label, chord } of entries) {
      const state = !key ? 'Unassigned' : counts.get(key) > 1 ? 'Reused' : ''
      if (filter.selectedIndex && state !== filter.value) continue
      const path = pn.name + ' / ' + pg.name
      if (!(label + ' ' + path + ' ' + chord).toLowerCase().includes(search.value.trim().toLowerCase()))
        continue
      const b = button(null, 'Edit ' + label, () => {
        modal.close()
        if (preview) $('preview').click()
        navigate(profile, pn, pg)
        control = c
        render()
        $('properties').scrollTop = 0
      })
      b.append(
        element('span', label),
        element('small', path),
        element('small', state === 'Reused' ? state : ''),
        element('kbd', chord),
      )
      list.append(b)
    }
    if (!list.childElementCount) list.append(element('p', 'No matching controls.'))
  }
  search.oninput = filter.onchange = refresh
  modal.append(
    heading,
    row,
    element('p', 'Select a row to edit it. Reused keys can be intentional across panels.'),
    list,
  )
  document.body.append(modal)
  modal.onclose = () => modal.remove()
  refresh()
  modal.showModal()
  search.focus()
}
