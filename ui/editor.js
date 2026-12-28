const $ = (id) => document.getElementById(id)
const uid = () => crypto.randomUUID()
const clamp = (value, min, max) => Math.min(max, Math.max(min, Math.round(value)))
const icons = Object.fromEntries(Object.entries(Dashboard.types).map(([key, t]) => [key, t.icon]))
const types = Object.fromEntries(Object.entries(Dashboard.types).map(([key, t]) => [key, t.label]))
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
  preview = null,
  deviceSize = null,
  selected = [],
  clipboard = []
const past = [],
  future = []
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
  return {
    data: structuredClone(data),
    ids: [profile.id, panel.id, page.id, ...selection().map((c) => c.id)],
  }
}
function select(ids = []) {
  const find = (list, id) => list.find((item) => item.id === id) || list[0]
  profile = find(data.profiles, ids[0])
  panel = find(profile.panels, ids[1])
  page = find(panel.pages, ids[2])
  selected = page.controls.filter((c) => ids.slice(3).includes(c.id))
  control = selected[0]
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
function workspaceSize(value) {
  return new Blob([JSON.stringify(value)]).size
}
function commit() {
  const size = workspaceSize(data)
  if (size > 32 * 1024 * 1024) {
    data = structuredClone(current.data)
    select(current.ids)
    render()
    notify('This change would exceed 32 MB. Try smaller artwork or export and remove an unused profile.')
    return false
  }
  past.push(current)
  while (past.length > Math.min(50, Math.max(1, Math.floor((128 * 1024 * 1024) / size)))) past.shift()
  future.length = 0
  current = snapshot()
  persist()
  render()
  return true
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
  selected = []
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
function selection() {
  if (!control) return []
  if (!selected.includes(control)) return [control]
  return page.controls.filter((c) => selected.includes(c))
}
function choose(c, extend = false, single = false) {
  const group = !single && c.group ? page.controls.filter((item) => item.group === c.group) : [c]
  const existing = selection()
  if (!extend) selected = group
  else if (existing.includes(c)) selected = existing.filter((item) => !group.includes(item))
  else selected = [...new Set([...existing, ...group])]
  control = selected.includes(c) ? c : selected[0]
}
for (const [id, label] of Object.entries(Dashboard.sources)) $('source').add(new Option(label, id))
$('source').onchange = () => {
  profile.source = $('source').value
  commit()
}
function render() {
  $('source').value = profile.source || 'none'
  $('save-part').disabled = !control
  const picked = selection()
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
                  if (panel.rules) panel.rules = panel.rules.filter((rule) => rule.pageId !== pg.id)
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
        page = {
          ...page,
          id: uid(),
          name: page.name.slice(0, 195) + ' copy',
          controls: Arrange.copyControls(page.controls),
        }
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
  if (!preview)
    $('tabs').append(
      element('div', null, 'spacer'),
      button(
        'Workflow',
        'Edit page rules',
        () => editRules(profile, panel, commit),
        panel.rules?.length ? 'Rules · ' + panel.rules.length : 'Rules',
        'rules-button',
      ),
    )
  $('layers').replaceChildren(
    ...[...page.controls].reverse().map((c) => {
      const row = button(
        icons[c.type],
        c.label || types[c.type],
        (e) => {
          choose(c, e.shiftKey, e.altKey)
          render()
        },
        c.label || types[c.type],
        picked.includes(c) ? 'selected' : '',
      )
      if (c.locked || c.group) row.append(icon(c.locked ? 'Lock' : 'Group'))
      return row
    }),
  )
  const properties = $('properties')
  properties.replaceChildren()
  canvas.classList.toggle('testing', !!preview)
  drawPanel(canvas, panel, page)
  if (preview) {
    preview.show({
      panel,
      page,
      canvas,
      properties,
      goToPage(id) {
        const next = panel.pages.find((pg) => pg.id === id)
        if (next) navigate(profile, panel, next)
      },
      resize(width, height) {
        deviceSize = width && height ? { width, height } : null
        zoom = 1
        fit()
      },
    })
  } else if (picked.length > 1) selectionSettings(picked)
  else if (control)
    inspectControl(properties, {
      profile,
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
  if (!preview) {
    updatePanel(canvas, page, { values: Dashboard.demo(0, profile.source || 'none') })
    for (const c of picked) {
      const node = canvas.querySelector('[data-id="' + c.id + '"]')
      node.classList.toggle('picked', picked.length > 1)
    }
    if (picked.length) {
      const outline = element('div', null, 'selection')
      if (!picked.some((c) => c.locked)) outline.append(element('b'))
      else outline.classList.add('fixed')
      position(outline, Arrange.bounds(picked))
      canvas.append(outline)
    }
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
  if (preview) {
    $('status').firstChild.disabled = true
    $('status').children[2].hidden = true
  }
  if (profile.source && profile.source !== 'none')
    $('status').children[1].append(element('small', preview ? 'Simulated' : 'Sample data', 'sample-tag'))
  fit()
}
function setZoom(z) {
  zoom = Math.max(0.4, Math.min(4, z))
  fit()
}
function fit() {
  if (!panel) return
  const padding = parseFloat(getComputedStyle(viewport).padding) * 2
  const bounds = deviceSize || panel
  const factor =
    Math.min(
      (viewport.clientWidth - padding) / bounds.width,
      (viewport.clientHeight - padding) / bounds.height,
    ) * zoom
  const width = bounds.width * factor,
    height = bounds.height * factor
  scale = Math.min(width / panel.width, height / panel.height)
  frame.style.width = width + 'px'
  frame.style.height = height + 'px'
  frame.classList.toggle('device', !!deviceSize)
  canvas.style.left = (width - panel.width * scale) / 2 + 'px'
  canvas.style.top = (height - panel.height * scale) / 2 + 'px'
  canvas.style.width = panel.width + 'px'
  canvas.style.height = panel.height + 'px'
  canvas.style.transform = 'scale(' + scale + ')'
  $('status').lastChild.textContent = Math.round(scale * 100) + '%'
}
new ResizeObserver(() => requestAnimationFrame(fit)).observe(viewport)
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
  const sizes = element('div', null, 'panel-sizes')
  sizes.append(form.children[2], form.children[3])
  form.append(sizes)
  field('Background', 'background', 'color')
  function choice(title, key, options) {
    const label = element('label', title)
    const input = element('select')
    for (const [id, text] of Object.entries(options))
      input.add(new Option(text, id, false, panel[key] === id))
    input.onchange = () => {
      panel[key] = input.value
      if (key === 'theme')
        panel.background = { graphite: '#15181b', night: '#080d13', paper: '#e2e5e3' }[input.value]
      commit()
    }
    label.append(input)
    form.append(label)
  }
  choice('Theme', 'theme', { graphite: 'Graphite', night: 'Night', paper: 'Paper' })
  if (panel.fontFile) {
    const name = element('p', 'Lettering · ' + panel.fontFile.name)
    form.append(
      name,
      button(
        'X',
        'Remove custom font',
        () => {
          delete panel.fontFile
          commit()
        },
        'Remove custom font',
        'outline',
      ),
    )
  } else {
    choice('Lettering', 'font', { inter: 'Inter', mono: 'Monospace', condensed: 'Condensed', serif: 'Serif' })
    form.append(
      button(
        'FileType',
        'Embed a WOFF2 font you have permission to share',
        () => pickFont(panel),
        'Import font',
        'outline',
      ),
    )
  }
  form.append(
    button(
      'ImagePlus',
      'Choose background image',
      () => pickImage(panel),
      panel.wallpaper ? 'Replace artwork' : 'Background image',
      'outline',
    ),
  )
  if (panel.wallpaper)
    form.append(
      button(
        'X',
        'Remove background image',
        () => {
          delete panel.wallpaper
          commit()
        },
        'Remove artwork',
      ),
    )
  form.append(element('p', 'Resizing scales every page. Each device fits the panel to its screen.'))
  form.append(
    button(
      'Copy',
      'Duplicate panel',
      () => {
        panel = Arrange.copyPanel(panel)
        panel.name = panel.name.slice(0, 195) + ' copy'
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
function selectMany(items) {
  selected = items
  control = items[0]
}
function setGroup(group) {
  if (selection().some((c) => c.locked)) return notify('Unlock the selection first.')
  for (const c of selection()) {
    if (group) c.group = group
    else delete c.group
  }
  commit()
}
function lock(items, value) {
  for (const c of items) {
    if (value) c.locked = true
    else delete c.locked
  }
  commit()
}
function selectionSettings(items) {
  const form = element('div', null, 'multiple')
  const locked = items.some((c) => c.locked)
  const grouped = items.some((c) => c.group)
  const header = element('div', null, 'row')
  header.append(
    element('h2', items.length + ' selected'),
    element('div', null, 'spacer'),
    button(locked ? 'Lock' : 'LockOpen', locked ? 'Unlock selection' : 'Lock selection', () =>
      lock(items, !locked),
    ),
    button('Copy', 'Duplicate selection', duplicate),
    button('Trash2', 'Delete selection', remove, '', 'danger'),
  )
  header.lastChild.disabled = locked
  form.append(header)
  const body = element('fieldset')
  body.disabled = locked
  const group = element('div', null, 'row')
  group.append(
    button('Group', 'Group selection', () => setGroup(uid()), 'Group', 'outline'),
    button('Ungroup', 'Ungroup selection', () => setGroup(null), 'Ungroup', 'outline'),
  )
  group.lastChild.disabled = !grouped
  group.firstChild.disabled = grouped && items.every((c) => c.group === items[0].group)
  body.append(group, element('h3', 'Align'))
  const align = element('div', null, 'align')
  for (const [name, title, axis, fraction] of [
    ['AlignStartVertical', 'Left', 'x', 0],
    ['AlignCenterVertical', 'Centre horizontally', 'x', 0.5],
    ['AlignEndVertical', 'Right', 'x', 1],
    ['AlignStartHorizontal', 'Top', 'y', 0],
    ['AlignCenterHorizontal', 'Centre vertically', 'y', 0.5],
    ['AlignEndHorizontal', 'Bottom', 'y', 1],
  ])
    align.append(
      button(
        name,
        'Align ' + title,
        () => {
          Arrange.align(items, axis, fraction)
          commit()
        },
        '',
        'outline',
      ),
    )
  body.append(align, element('h3', 'Distribute'))
  const distribute = element('div', null, 'row')
  for (const [title, name, axis] of [
    ['Across', 'AlignHorizontalSpaceBetween', 'x'],
    ['Down', 'AlignVerticalSpaceBetween', 'y'],
  ]) {
    const b = button(
      name,
      'Distribute ' + title,
      () => {
        if (Arrange.distribute(items, axis)) commit()
        else notify('Spread the controls apart first to leave room for even gaps.')
      },
      title,
      'outline',
    )
    b.disabled = items.length < 3
    distribute.append(b)
  }
  body.append(distribute)
  form.append(
    body,
    element(
      'p',
      locked
        ? 'Unlock to arrange these controls.'
        : 'Shift-click to add or remove a control. Alt-click to edit one member of a group.',
    ),
  )
  form.append(element('h3', 'Selection'))
  for (const item of items)
    form.append(
      button(
        icons[item.type],
        'Edit ' + (item.label || types[item.type]),
        () => {
          choose(item, false, true)
          render()
        },
        item.label || types[item.type],
        'selected-layer',
      ),
    )
  $('properties').append(form)
}
function paste(items, center = false) {
  if (!items.length) return
  const copies = Arrange.copyControls(items)
  for (const c of copies) delete c.locked
  const box = Arrange.bounds(copies)
  if (box.w > panel.width || box.h > panel.height) {
    Arrange.move(copies, { width: box.w, height: box.h }, -box.x, -box.y)
    const ratio = Math.min(panel.width / box.w, panel.height / box.h)
    Arrange.resize(copies, panel, box.w * ratio, box.h * ratio)
    if (copies.some((c) => c.w < 32 || c.h < 32))
      return notify('This selection is too large for the panel. Paste fewer controls at a time.')
  } else Arrange.move(copies, panel, 16, 16)
  if (center) {
    const bounds = Arrange.bounds(copies)
    Arrange.move(
      copies,
      panel,
      (panel.width - bounds.w) / 2 - bounds.x,
      (panel.height - bounds.h) / 2 - bounds.y,
    )
  }
  page.controls.push(...copies)
  selectMany(copies)
  commit()
}
function duplicate() {
  paste(selection())
}
function remove() {
  const items = selection()
  if (items.some((c) => c.locked)) return notify('Unlock the selection first.')
  page.controls = page.controls.filter((c) => !items.includes(c))
  selectMany([])
  commit()
}
function grid(value) {
  return snap ? Math.round(value / 8) * 8 : Math.round(value)
}
function add(type, x = panel.width / 2, y = panel.height / 2, image = '') {
  if (preview) return
  const [w, h] = {
    rocker: [192, 112],
    label: [192, 48],
    slider: [136, 240],
    rotary: [200, 184],
    switch: [224, 120],
    guarded: [176, 152],
    gauge: [216, 216],
    readout: [216, 112],
    lamp: [176, 88],
    timer: [240, 152],
  }[type] || [128, 128]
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
  if (profile.source && profile.source !== 'none') {
    const racing = ['iracing', 'simhub'].includes(profile.source)
    if (type === 'gauge') control.field = racing ? 'rpm' : 'airspeed'
    if (type === 'readout') control.field = racing ? 'speed' : 'altitude'
    if (type === 'lamp') control.field = racing ? 'inPit' : 'gearHandle'
  }
  page.controls.push(control)
  selected = [control]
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
function pickFont(target) {
  const input = element('input')
  input.type = 'file'
  input.accept = '.woff2,font/woff2'
  input.onchange = async () => {
    const file = input.files[0]
    if (!file) return
    if (file.size > 2 * 1024 * 1024) return notify('Choose a WOFF2 font up to 2 MB.')
    try {
      const bytes = await file.arrayBuffer()
      if (
        new DataView(bytes).getUint32(0) !== 0x774f4632 ||
        new DataView(bytes).getUint32(8) !== bytes.byteLength
      )
        throw Error()
      await new FontFace('Touchdown check', bytes).load()
      const reader = new FileReader()
      reader.onload = () => {
        if (target !== panel) return
        target.fontFile = { name: file.name.slice(0, 200), data: reader.result.split(',')[1] }
        commit()
      }
      reader.onerror = () => notify('Unable to read this font.')
      reader.readAsDataURL(file)
    } catch {
      notify('Choose a valid WOFF2 font.')
    }
  }
  input.click()
}
function pickImage(c, x, y) {
  const input = $('upload')
  input.value = ''
  input.onchange = () =>
    readImage(input.files[0], (image) => {
      if (c) {
        if (c === panel) c.wallpaper = image
        else c.image = image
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
  tool.title = Dashboard.types[type].hint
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
  if (preview) return preview.down(e)
  const node = e.target.closest('.control')
  const resize = e.target.closest('.selection b')
  if (!node && !resize) {
    selectMany([])
    render()
    return
  }
  e.preventDefault()
  if (!resize) {
    const c = page.controls.find((item) => item.id === node.dataset.id)
    if (!c) return
    if (e.shiftKey || e.altKey || !selection().includes(c) || selection().length === 1)
      choose(c, e.shiftKey, e.altKey)
    if (e.shiftKey || !control) return render()
  }
  const items = selection()
  if (items.some((c) => c.locked)) return render()
  const original = items.map(({ x, y, w, h }) => ({ x, y, w, h }))
  drag = {
    items,
    original,
    box: Arrange.bounds(original),
    resize,
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
  }
  viewport.setPointerCapture(e.pointerId)
  render()
}
viewport.onpointermove = (e) => {
  if (!drag || drag.id !== e.pointerId) return
  const { original, items, box, resize } = drag
  const dx = (e.clientX - drag.x) / scale,
    dy = (e.clientY - drag.y) / scale
  if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 3) return
  drag.moved = true
  items.forEach((item, i) => Object.assign(item, original[i]))
  if (resize) Arrange.resize(items, panel, grid(box.w + dx), grid(box.h + dy))
  else Arrange.move(items, panel, grid(box.x + dx) - box.x, grid(box.y + dy) - box.y)
  for (const item of items) position(canvas.querySelector('[data-id="' + item.id + '"]'), item)
  position(canvas.lastChild, Arrange.bounds(items))
}
viewport.onlostpointercapture = (e) => {
  if (drag?.id !== e.pointerId) return
  const { moved } = drag
  drag = null
  if (moved) commit()
}
$('guide').onclick = () => desktop.guide().catch((error) => notify(error.message))
$('newPanel').onclick = addPanel
$('preview').onclick = () => {
  if (preview) {
    preview.close()
    preview = null
    deviceSize = null
  } else {
    preview = createPreview(profile)
    selectMany([])
  }
  zoom = 1
  for (const id of ['library', 'profile', 'history', 'templates']) $(id).inert = !!preview
  $('preview').replaceChildren(icon(preview ? 'Pencil' : 'Play'), preview ? 'Edit panel' : 'Preview')
  render()
}
$('broadcast').onclick = () => showBroadcast(profile, panel.id)
$('save-part').onclick = () => {
  const items = selection()
  if (!items.length) return
  editName('part', null, (name) => {
    const controls = Arrange.copyControls(items)
    const bounds = Arrange.bounds(controls)
    const group = uid()
    for (const c of controls) {
      c.x -= bounds.x
      c.y -= bounds.y
      if (controls.length > 1) c.group = group
    }
    data.parts ||= []
    data.parts.push({ name, source: profile.source || 'none', controls })
    notify('Saved ' + name + ' in Saved parts.')
  })
}
$('parts').onclick = () => {
  popup.replaceChildren(
    element('h2', 'Saved parts'),
    element(
      'p',
      'Select one or more controls, then use the bookmark beside Layers to save them here. Each insert is an independent copy.',
    ),
  )
  const list = element('div', null, 'part-list')
  for (const part of data.parts || []) {
    const row = element('div', null, 'row')
    const insert = button(
      'Plus',
      'Insert ' + part.name,
      () => {
        popup.close()
        paste(part.controls, true)
        if (part.source !== (profile.source || 'none'))
          notify('This part uses ' + Dashboard.sources[part.source] + '. Check its bindings and data fields.')
      },
      part.name,
    )
    row.append(
      insert,
      button('Pencil', 'Edit saved part', () => {
        popup.close()
        editName('part', part, null, () => data.parts.splice(data.parts.indexOf(part), 1))
      }),
    )
    list.append(row)
  }
  popup.append(
    list,
    button(null, 'Close', () => popup.close(), 'Close', 'outline'),
  )
  popup.showModal()
}
function importProfiles(profiles, parts = []) {
  if (parts.length) {
    data.parts ||= []
    data.parts.push(...parts.map((part) => ({ ...part, controls: Arrange.copyControls(part.controls) })))
  }

  const fresh = profiles.map((p) => ({ ...p, id: uid(), panels: p.panels.map(Arrange.copyPanel) }))
  data.profiles.push(...fresh)
  select([fresh[0].id])
  zoom = 1
  if (!commit()) throw Error('This would exceed the 32 MB workspace limit. Try adding a single panel.')
  notify(
    fresh.length === 1
      ? 'Added ' + profile.name + ' as a new profile.'
      : 'Added ' + fresh.length + ' profiles.',
  )
}
function importPanel(pn) {
  panel = Arrange.copyPanel(pn)
  profile.panels.push(panel)
  page = panel.pages[0]
  selectMany([])
  zoom = 1
  if (!commit()) throw Error('This would exceed the 32 MB workspace limit.')
  notify('Added ' + panel.name + ' to ' + profile.name + '.')
}
$('templates').onclick = () =>
  showGallery({ profile, addProfile: (p) => importProfiles([p]), addPanel: importPanel })
$('export').onclick = () => shareWorkspace({ data, profile, panel, notify })
$('import').onclick = () =>
  importWorkspace({ profile, addProfiles: importProfiles, addPanel: importPanel, notify })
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
  if (cmd && e.code === 'KeyA') {
    e.preventDefault()
    selectMany([...page.controls])
    return render()
  }
  if (cmd && e.code === 'KeyV') {
    e.preventDefault()
    return paste(clipboard)
  }
  if (!control) return
  const items = selection()
  if (cmd && e.code === 'KeyC') {
    e.preventDefault()
    clipboard = structuredClone(items)
    return notify(items.length === 1 ? 'Copied control.' : 'Copied ' + items.length + ' controls.')
  }
  if (cmd && e.code === 'KeyG') {
    e.preventDefault()
    if (e.shiftKey || items.length > 1) setGroup(e.shiftKey ? null : uid())
    return
  }
  if (e.key === 'Escape') {
    selectMany([])
    render()
  } else if (e.key === 'Backspace' || e.key === 'Delete') remove()
  else if (cmd && e.code === 'KeyD') {
    e.preventDefault()
    duplicate()
  } else if (e.key.startsWith('Arrow')) {
    e.preventDefault()
    if (items.some((c) => c.locked)) return notify('Unlock the selection first.')
    const step = e.shiftKey ? 8 : 1
    Arrange.move(
      items,
      panel,
      step * ((e.key === 'ArrowRight') - (e.key === 'ArrowLeft')),
      step * ((e.key === 'ArrowDown') - (e.key === 'ArrowUp')),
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
    if (!result.data) data.profiles.unshift(...cockpitTemplates())
    select()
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
        const bindings = Dashboard.bindings(c.type)
        for (const [field, title] of bindings) {
          if (c.type === 'toggle' && field === 'altKeys' && !c.altCommand && !c.altKeys.length) continue
          const command = c[{ keys: 'command', altKeys: 'altCommand', centerKeys: 'centerCommand' }[field]]
          const keys = c[field] || []
          const key = command ? 'sim/' + command : [...keys].sort().join('|')
          const chord = command ? Dashboard.commands[command].label : chordText(keys)
          const suffix = bindings.length > 1 ? ' · ' + title : ''
          counts.set(key, (counts.get(key) || 0) + 1)
          entries.push({ pn, pg, c, key, label: (c.label || types[c.type]) + suffix, chord })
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
