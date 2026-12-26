/* Properties sidebar for the selected control. */
;(() => {
  const { icons, createElement } = window.lucide
  const MODIFIERS = ['Control', 'Alt', 'Shift', 'Meta']
  const MAX_KEYS = 8
  const MAX_RESULTS = 60
  const IMAGE = /^data:image\/(png|jpeg|webp);base64,/

  const types = {
    button: ['Button', 'SquareMousePointer', 'Sends the shortcut once per tap.'],
    hold: ['Hold', 'Hand', 'Keeps the shortcut pressed until you let go.'],
    toggle: ['Toggle', 'ToggleRight', 'Sends a shortcut on each tap and stays lit while on.'],
    rocker: ['Rocker', 'ArrowLeftRight', 'Two sides with their own shortcuts. Repeats while held.'],
    label: ['Label', 'Type', 'Text only. It does not send keys.'],
    image: ['Image', 'Image', 'Picture only. It does not send keys.'],
  }
  const bindings = {
    button: [['keys', 'Shortcut', 'Click to record']],
    hold: [['keys', 'Shortcut', 'Click to record']],
    toggle: [
      ['keys', 'Turning on', 'Click to record'],
      ['altKeys', 'Turning off', 'Same as turning on'],
    ],
    rocker: [
      ['keys', 'Minus side', 'Click to record'],
      ['altKeys', 'Plus side', 'Click to record'],
    ],
    label: [],
    image: [],
  }
  const colors = [
    ['Mint', '#5ce5bc'],
    ['Green', '#8bdc65'],
    ['Amber', '#f5b13d'],
    ['Red', '#ff5f52'],
    ['Violet', '#ab93ff'],
    ['Blue', '#64b5ff'],
    ['Gray', '#9caab3'],
    ['White', '#f3f8fa'],
  ]
  const commonIcons = (
    'power key-round play pause square gauge timer flag fuel droplets wrench cog car plane ' +
    'plane-takeoff plane-landing navigation compass map radar radio mic headphones volume-2 lightbulb ' +
    'sun eye camera fan wind snowflake thermometer battery-charging zap triangle-alert shield lock ' +
    'anchor rotate-ccw crosshair rocket'
  ).split(' ')

  // code:width:height in key units. "." is a gap, letters and digits expand to one key each, # is the numpad.
  const keyboard = [
    'Escape . F1 F2 F3 F4 .:.5 F5 F6 F7 F8 .:.5 F9 F10 F11 F12',
    'Backquote 1234567890 Minus Equal Backspace:2 .:.5 Insert Home PageUp .:1.5 NumpadDivide NumpadMultiply NumpadSubtract',
    'Tab:1.5 qwertyuiop BracketLeft BracketRight Backslash:1.5 .:.5 Delete End PageDown .:.5 #789 NumpadAdd:1:2',
    '.:1.75 asdfghjkl Semicolon Quote Enter:2.25 .:4 #456',
    'Shift:2.25 zxcvbnm Comma Period Slash Shift:2.75 .:1.5 ArrowUp .:1.5 #123 NumpadEnter:1:2',
    'Control:1.25 Alt:1.25 Meta:1.25 Space:7.5 Meta:1.25 Alt:1.25 Control:1.25 .:.5 ArrowLeft ArrowDown ArrowRight .:.5 Numpad0:2 NumpadDecimal',
  ]
  const caps = {
    PageUp: 'PgUp',
    PageDown: 'PgDn',
    Insert: 'Ins',
    Delete: 'Del',
    NumpadAdd: '+',
    NumpadSubtract: '-',
    NumpadMultiply: '*',
    NumpadDivide: '/',
    NumpadDecimal: '.',
  }
  const keyCode = (event) => event.code.replace(/^(Control|Alt|Shift|Meta)(Left|Right)$/, '$1')
  const capText = (code) => caps[code] || window.chordText([code.replace('Numpad', '')])
  const keyText = (code) => (code.startsWith('Numpad') ? `Num ${capText(code)}` : window.chordText([code]))

  // Survives the full re-render that follows every commit.
  let view = null // {root, options} of the latest render
  let state = {} // {id, picker, icons, search}
  let memory = null // focus and scroll to put back
  let recorders = {}

  function h(tag, props, ...children) {
    const node = document.createElement(tag)
    for (const [key, value] of Object.entries(props || {})) {
      if (key in node) node[key] = value
      else node.setAttribute(key, value)
    }
    node.append(...children.filter(Boolean))
    return node
  }
  const svg = (name) => createElement(icons[name], { 'aria-hidden': 'true' })
  const button = (props, ...children) => h('button', { type: 'button', ...props }, ...children)
  const tool = (name, label, onclick, props) =>
    button({ title: label, 'aria-label': label, onclick, ...props }, svg(name))

  function remember(focus) {
    const active = document.activeElement
    const inside = view.root.contains(active)
    memory = {
      id: view.options.control.id,
      focus: focus || (inside && active.dataset.focus),
      start: inside ? active.selectionStart : null,
      end: inside ? active.selectionEnd : null,
      top: view.root.scrollTop,
    }
  }

  function restore() {
    if (memory) view.root.scrollTop = memory.top
    openPicker()
    if (!memory) return
    const { id, focus, start, end } = memory
    memory = null
    const node = id === state.id && focus && view.root.querySelector(`[data-focus="${focus}"]`)
    if (!node) return
    node.focus({ preventScroll: true })
    if (node.type === 'number') node.select()
    else if (node.type === 'text' && start != null) node.setSelectionRange(start, end)
  }

  function refresh(focus) {
    remember(focus)
    window.inspectControl(view.root, view.options)
  }

  // A field changes on blur, which is often the start of a click on something the re-render replaces.
  // Commit once that click has a target, so neither the edit nor the click is lost.
  let pending = null
  let pressed = false
  let timer

  function flush() {
    clearTimeout(timer)
    if (!pending) return
    const commit = pending
    pending = null
    remember()
    commit()
  }
  function save() {
    pending = view.options.commit
    clearTimeout(timer)
    if (!pressed) timer = setTimeout(flush)
  }
  function act(callback) {
    flush()
    remember()
    callback()
  }

  window.addEventListener(
    'pointerdown',
    (event) => {
      pressed = true
      if (!view?.root.isConnected) return
      const { root } = view
      const popup = root.querySelector('.key-picker')
      if (popup && !popup.contains(event.target) && !event.target.closest('.binding')) {
        state.picker = ''
        popup.hidePopover()
        for (const node of root.querySelectorAll('.binding [aria-expanded]'))
          node.setAttribute('aria-expanded', 'false')
      }
      if (root.contains(event.target)) return
      if (root.contains(document.activeElement)) document.activeElement.blur()
      if (!event.target.closest('button, input, select')) flush()
    },
    true,
  )
  for (const type of ['pointerup', 'pointercancel']) {
    window.addEventListener(
      type,
      () => {
        pressed = false
        if (pending) timer = setTimeout(flush)
      },
      true,
    )
  }
  window.addEventListener('click', flush, true)

  function field(label, node) {
    return h('label', { className: 'field' }, h('span', { textContent: label }), node)
  }

  function section(title, ...children) {
    return h('section', {}, title && h('h3', { textContent: title }), ...children)
  }

  function heading({ control, duplicate, remove }) {
    return h(
      'header',
      {},
      h('h2', { textContent: 'Properties' }),
      tool('Copy', 'Duplicate control', () => act(duplicate), { 'data-focus': 'duplicate' }),
      tool('Trash2', 'Delete control', () => act(remove), { className: 'delete' }),
    )
  }

  function general({ control }) {
    const label = h('input', {
      type: 'text',
      value: control.label,
      maxLength: 200,
      spellcheck: false,
      'data-focus': 'label',
      onchange: () => {
        control.label = label.value.trim()
        save()
      },
      onkeydown: (event) => {
        if (event.key === 'Enter') label.blur()
      },
    })
    const choices = Object.entries(types).map(([type, [name, icon]]) =>
      button(
        {
          'aria-pressed': String(type === control.type),
          'data-focus': `type-${type}`,
          onclick: () => {
            if (type === control.type) return
            control.type = type
            state.picker = ''
            save()
          },
        },
        svg(icon),
        h('span', { textContent: name }),
      ),
    )
    return section(
      '',
      field('Label', label),
      h(
        'div',
        { className: 'field', role: 'group', 'aria-label': 'Behavior' },
        h('span', { textContent: 'Behavior' }),
        h('div', { className: 'types' }, ...choices),
        h('small', { textContent: types[control.type][2] }),
      ),
    )
  }

  function setKeys(control, name, keys) {
    control[name] = [
      ...MODIFIERS.filter((key) => keys.includes(key)),
      ...keys.filter((key) => !MODIFIERS.includes(key)),
    ]
    save()
  }

  const chips = (keys) => keys.map((key) => h('kbd', { textContent: keyText(key) }))

  function binding({ control, codes }, [name, title, placeholder]) {
    const keys = control[name]
    let recording = false
    let held = []

    const note = h('small', { role: 'status', hidden: true })
    const record = button({
      className: 'record',
      'data-focus': `record-${name}`,
      onclick: () => recorders[name](),
      onblur: () => recording && toggle(),
      onkeydown: (event) => {
        if (!recording) return
        event.preventDefault()
        event.stopPropagation()
        if (event.repeat) return
        const code = keyCode(event)
        if (MODIFIERS.includes(code)) {
          if (!held.includes(code)) held.push(code)
          paint()
        } else if (codes.includes(code)) {
          finish([...held, code])
        } else {
          note.textContent = `${event.code || 'That key'} is not supported. Try another key.`
        }
      },
      onkeyup: (event) => {
        if (!recording) return
        event.preventDefault()
        event.stopPropagation()
        if (held.length && MODIFIERS.includes(keyCode(event))) finish(held)
      },
    })

    function paint() {
      const shown = recording ? held : control[name]
      const hint = recording ? (held.length ? '+' : 'Press keys…') : !shown.length && placeholder
      record.classList.toggle('recording', recording)
      record.title = recording ? 'Click to cancel' : 'Click to record a shortcut'
      record.setAttribute(
        'aria-label',
        recording ? `${title}: recording` : `${title}: ${shown.map(keyText).join(' + ') || placeholder}`,
      )
      record.replaceChildren(...chips(shown), ...(hint ? [h('span', { textContent: hint })] : []))
    }
    function toggle() {
      recording = !recording
      held = []
      note.textContent = 'Release a modifier to use it on its own.'
      note.hidden = !recording
      paint()
      if (recording) record.focus()
    }
    function finish(next) {
      toggle()
      setKeys(control, name, next)
      paint()
    }
    recorders[name] = toggle
    paint()

    const open = state.picker === name
    const close = () => {
      state.picker = ''
      refresh(`picker-${name}`)
    }
    return h(
      'div',
      {
        className: 'field binding',
        role: 'group',
        'aria-label': title,
        onkeydown: (event) => {
          if (!open || event.key !== 'Escape') return
          event.stopPropagation()
          close()
        },
      },
      h('span', { textContent: title }),
      h(
        'div',
        { className: 'line' },
        record,
        tool(
          'Keyboard',
          'Pick keys',
          () => {
            state.picker = state.picker === name ? '' : name
            refresh()
          },
          { className: 'outline', 'aria-expanded': String(open), 'data-focus': `picker-${name}` },
        ),
        keys.length > 0 &&
          tool(
            'X',
            'Clear shortcut',
            () => {
              setKeys(control, name, [])
            },
            { 'data-focus': `clear-${name}` },
          ),
      ),
      note,
      open && keyPicker(control, codes, name, title, close),
    )
  }

  function expand(token) {
    if (/^[a-z]+$/.test(token)) return [...token.toUpperCase()].map((letter) => `Key${letter}`)
    if (/^\d+$/.test(token)) return [...token].map((digit) => `Digit${digit}`)
    if (token.startsWith('#')) return [...token.slice(1)].map((digit) => `Numpad${digit}`)
    return [token]
  }

  function keyPicker(control, codes, name, title, close) {
    const keys = control[name]
    const full = keys.length >= MAX_KEYS
    const board = h('div', { className: 'keyboard' })
    keyboard.forEach((row, y) => {
      let x = 1
      for (const token of row.split(' ').flatMap(expand)) {
        const [code, width = 1, height = 1] = token.split(':')
        const span = width * 4
        if (code !== '.') {
          const on = keys.includes(code)
          const key = button({
            textContent: capText(code),
            title: keyText(code),
            'aria-label': keyText(code),
            'aria-pressed': String(on),
            'data-focus': `key-${code}`,
            disabled: !codes.includes(code) || (full && !on),
            onclick: () => {
              const now = control[name]
              setKeys(control, name, now.includes(code) ? now.filter((key) => key !== code) : [...now, code])
            },
          })
          key.style.gridArea = `${y + 1} / ${x} / span ${height} / span ${span}`
          board.append(key)
        }
        x += span
      }
    })
    return h(
      'div',
      {
        className: 'key-picker',
        popover: 'manual',
        role: 'dialog',
        'aria-label': `Pick keys: ${title}`,
      },
      h(
        'div',
        { className: 'line' },
        h('strong', { textContent: title }),
        h(
          'div',
          { className: 'chord' },
          ...chips(keys),
          !keys.length && h('small', { textContent: 'Click keys to add or remove them.' }),
          full && h('small', { textContent: `${MAX_KEYS} keys is the limit.` }),
        ),
        tool('X', 'Close', close, { 'data-focus': 'close-picker' }),
      ),
      board,
    )
  }

  function openPicker() {
    const popup = view.root.querySelector('.key-picker')
    if (!popup) return
    const side = view.root.getBoundingClientRect()
    const row = popup.parentElement.getBoundingClientRect()
    if (side.left > innerWidth / 2) popup.style.right = `${innerWidth - side.left + 10}px`
    else popup.style.left = `${side.right + 10}px`
    popup.style.setProperty('--top', `${row.top}px`)
    popup.showPopover()
  }

  function colorField({ control }) {
    const set = (value) => {
      control.color = value.toLowerCase()
      save()
    }
    const current = control.color.toLowerCase()
    const hex = h('input', {
      type: 'text',
      value: current,
      maxLength: 7,
      spellcheck: false,
      'aria-label': 'Color hex value',
      'data-focus': 'hex',
      onchange: () => {
        const match = /^#?([0-9a-f]{6})$/i.exec(hex.value.trim())
        if (match) set(`#${match[1]}`)
        else hex.value = control.color
      },
    })
    const custom = h('input', {
      type: 'color',
      value: current,
      title: 'Custom color',
      'aria-label': 'Custom color',
      'data-focus': 'color',
      onchange: () => set(custom.value),
    })
    const swatches = colors.map(([name, value]) => {
      const swatch = button({
        title: name,
        'aria-label': name,
        'aria-pressed': String(value === current),
        'data-focus': `color-${name}`,
        onclick: () => set(value),
      })
      swatch.style.setProperty('--swatch', value)
      return swatch
    })
    return h(
      'div',
      { className: 'field', role: 'group', 'aria-label': 'Color' },
      h('span', { textContent: 'Color' }),
      h('div', { className: 'swatches' }, ...swatches),
      h('div', { className: 'line' }, custom, hex),
    )
  }

  const pascal = (name) =>
    name
      .split('-')
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join('')
  const kebab = (name) =>
    name.replace(/[A-Z]|(?<![\dx])\d+/g, (part, at) => (at ? '-' : '') + part.toLowerCase())
  const hasIcon = (name) => Object.hasOwn(icons, pascal(name))
  let iconNames

  function findIcons(search) {
    const words = search
      .toLowerCase()
      .split(/[\s-]+/)
      .filter(Boolean)
    if (!words.length) return commonIcons.filter(hasIcon)
    iconNames ||= Object.keys(icons).map(kebab)
    // Lucide lists renamed icons under every name. Show each drawing once.
    const seen = new Set()
    return iconNames
      .filter((name) => words.every((word) => name.includes(word)))
      .sort((a, b) => b.startsWith(words[0]) - a.startsWith(words[0]))
      .filter((name) => {
        const drawing = icons[pascal(name)]
        return !seen.has(drawing) && seen.add(drawing)
      })
  }

  function iconField({ control }) {
    const known = control.icon && hasIcon(control.icon)
    const toggle = button(
      {
        className: 'outline current',
        'aria-expanded': String(!!state.icons),
        'data-focus': 'icons',
        onclick: () => {
          state.icons = !state.icons
          state.search = ''
          refresh(state.icons ? 'icon-search' : 'icons')
          view.root.querySelector('.icons')?.scrollIntoView({ block: 'nearest' })
        },
      },
      svg(known ? pascal(control.icon) : 'Ban'),
      h('span', { textContent: control.icon ? control.icon.replaceAll('-', ' ') : 'No icon' }),
      svg('ChevronDown'),
    )
    const wrap = h(
      'div',
      { className: 'field', role: 'group', 'aria-label': 'Icon' },
      h('span', { textContent: 'Icon' }),
      toggle,
    )
    if (!state.icons) return wrap

    const grid = h('div', { className: 'icons' })
    const status = h('small', { role: 'status' })
    const choice = (name) =>
      button(
        {
          title: name ? name.replaceAll('-', ' ') : 'No icon',
          'aria-label': name ? name.replaceAll('-', ' ') : 'No icon',
          'aria-pressed': String(name === control.icon),
          'data-focus': `icon-${name}`,
          onclick: () => {
            control.icon = name
            save()
          },
        },
        svg(name ? pascal(name) : 'Ban'),
      )
    const search = h('input', {
      type: 'text',
      value: state.search,
      placeholder: 'Search icons',
      spellcheck: false,
      'aria-label': 'Search icons',
      'data-focus': 'icon-search',
      oninput: () => {
        state.search = search.value
        fill()
      },
    })
    function fill() {
      const found = findIcons(state.search)
      const shown = found.slice(0, MAX_RESULTS).map(choice)
      if (!state.search.trim()) shown.unshift(choice(''))
      grid.replaceChildren(...shown)
      status.hidden = found.length > 0 && found.length <= MAX_RESULTS
      status.textContent = found.length
        ? `Showing ${MAX_RESULTS} of ${found.length}. Type more to narrow it down.`
        : 'No icons match. Try another word.'
    }
    fill()
    wrap.append(search, grid, status)
    return wrap
  }

  function imageField({ control, chooseImage }) {
    const has = IMAGE.test(control.image)
    return h(
      'div',
      { className: 'field', role: 'group', 'aria-label': 'Image' },
      h('span', { textContent: 'Image' }),
      has && h('img', { src: control.image, alt: '', draggable: false }),
      h(
        'div',
        { className: 'line' },
        button(
          { className: 'outline', 'data-focus': 'image', onclick: () => act(chooseImage) },
          svg('ImagePlus'),
          h('span', { textContent: has ? 'Replace' : 'Choose image' }),
        ),
        has &&
          button({
            className: 'outline',
            textContent: 'Remove',
            'data-focus': 'image-remove',
            onclick: () => {
              control.image = ''
              save()
            },
          }),
      ),
      has && control.type !== 'image' && h('small', { textContent: 'Shown instead of the icon.' }),
    )
  }

  function layout({ control, panel, moveLayer }) {
    const number = (key, name, label, min, max) => {
      const input = h('input', {
        type: 'number',
        value: control[key],
        min,
        max,
        step: 1,
        'aria-label': label,
        'data-focus': key,
        onchange: () => {
          if (input.value === '') {
            input.value = control[key]
            return
          }
          const value = Math.max(min, Math.min(max, Math.round(input.valueAsNumber)))
          input.value = value
          if (value === control[key]) return
          control[key] = value
          // Growing past the edge moves the control back inside the panel.
          control.x = Math.min(control.x, panel.width - control.w)
          control.y = Math.min(control.y, panel.height - control.h)
          save()
        },
      })
      return h('label', { className: 'number', title: label }, h('span', { textContent: name }), input)
    }
    const page = panel.pages.find((item) => item.controls.includes(control))
    const index = page ? page.controls.indexOf(control) : 0
    const last = page ? page.controls.length - 1 : 0
    return section(
      'Layout',
      h(
        'div',
        { className: 'numbers' },
        number('x', 'X', 'Left position in pixels', 0, panel.width - control.w),
        number('y', 'Y', 'Top position in pixels', 0, panel.height - control.h),
        number('w', 'W', 'Width in pixels', 32, panel.width),
        number('h', 'H', 'Height in pixels', 32, panel.height),
      ),
      h(
        'div',
        { className: 'field', role: 'group', 'aria-label': 'Layer' },
        h('span', { textContent: `Layer ${index + 1} of ${last + 1}` }),
        h(
          'div',
          { className: 'line' },
          button(
            {
              className: 'outline',
              title: 'Bring forward',
              'data-focus': 'forward',
              disabled: index === last,
              onclick: () => act(() => moveLayer(1)),
            },
            svg('ArrowUp'),
            h('span', { textContent: 'Forward' }),
          ),
          button(
            {
              className: 'outline',
              title: 'Send back',
              'data-focus': 'back',
              disabled: index === 0,
              onclick: () => act(() => moveLayer(-1)),
            },
            svg('ArrowDown'),
            h('span', { textContent: 'Back' }),
          ),
        ),
      ),
    )
  }

  window.inspectControl = (root, options) => {
    const { control } = options
    view = { root, options }
    recorders = {}
    if (state.id !== control.id) state = { id: control.id, picker: '', icons: false, search: '' }

    const keys = bindings[control.type].map((item) => binding(options, item))
    const picture = control.type === 'image'
    root.replaceChildren(
      h(
        'div',
        { className: 'inspector' },
        heading(options),
        general(options),
        keys.length > 0 && section('Keys', ...keys),
        section(
          'Appearance',
          !picture && colorField(options),
          !picture && iconField(options),
          imageField(options),
        ),
        layout(options),
      ),
    )
    restore()
  }
})()
