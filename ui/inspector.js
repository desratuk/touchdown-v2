/* Properties sidebar for the selected control. */
;(() => {
  const { icons, createElement } = window.lucide
  const { Dashboard } = window
  const MODIFIERS = ['Control', 'Alt', 'Shift', 'Meta']
  const MAX_KEYS = 8
  const MAX_RESULTS = 60
  const IMAGE = /^data:image\/(png|jpeg|webp);base64,/

  const LIMIT = 1e9
  const GUARD_MS = 900

  // Which optional settings each type uses. Changing type drops the rest.
  const numeric = ['gauge', 'readout', 'rotary', 'slider']
  const ranged = ['gauge', 'slider']
  const status = ['lamp', 'button', 'hold', 'toggle', 'switch', 'guarded']
  const zones = ['button', 'hold', 'toggle', 'guarded']
  const commandFor = { keys: 'command', altKeys: 'altCommand', centerKeys: 'centerCommand' }
  const formatting = ['min', 'max', 'decimals', 'unit']

  const comparisons = [
    ['>', 'is above'],
    ['>=', 'is at least'],
    ['<', 'is below'],
    ['<=', 'is at most'],
    ['=', 'equals'],
    ['!=', 'is not'],
  ]
  const effects = [
    ['light', 'Light it up'],
    ['flash', 'Flash it'],
    ['hide', 'Hide it'],
  ]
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
  let state = {} // {id, picker, types, icons, search}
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
  let pending = null // {commit, focus}
  let pressed = false
  let timer

  function flush() {
    clearTimeout(timer)
    if (!pending) return
    const { commit, focus } = pending
    pending = null
    remember(focus)
    commit()
  }
  function save(focus) {
    pending = { commit: view.options.commit, focus }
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

  const hint = (textContent) => h('small', { textContent })
  const warning = (textContent) =>
    h('small', { className: 'warning' }, svg('TriangleAlert'), h('span', { textContent }))

  // Choices are [value, text] pairs or ready-made nodes such as an optgroup.
  function select(choices, value, pick, props) {
    const node = h(
      'select',
      {
        ...props,
        onchange: () => {
          // A native menu can swallow the pointerup that would otherwise release the commit.
          pressed = false
          pick(node.value)
        },
      },
      ...choices.map((item) =>
        Array.isArray(item) ? h('option', { value: item[0], textContent: item[1] }) : item,
      ),
    )
    node.value = value
    return node
  }

  function assign(control, key, value) {
    if (value === undefined || value === '') delete control[key]
    else control[key] = value
  }

  // Empty and unreadable input both give undefined. validity.badInput tells them apart.
  const readNumber = (input) =>
    Number.isFinite(input.valueAsNumber) ? Math.max(-LIMIT, Math.min(LIMIT, input.valueAsNumber)) : undefined

  // Entries of Dashboard.fields or Dashboard.commands for this source. A saved choice the source
  // lacks stays listed, so changing the profile never silently rewrites the control.
  function supported(table, source, current) {
    return Object.entries(table)
      .filter(([id, item]) => id === current || item.sources.includes(source))
      .map(([id, item]) => {
        const name = item.unit ? `${item.label} (${item.unit})` : item.label
        return [id, item.sources.includes(source) ? name : `Unavailable: ${name}`]
      })
  }

  function unavailable(item, source) {
    if (!item || item.sources.includes(source)) return null
    const names = item.sources.map((id) => Dashboard.sources[id]).join(' or ')
    return warning(`${item.label} needs ${names}. This profile uses ${Dashboard.sources[source]}.`)
  }

  function toggleLock({ control }) {
    assign(control, 'locked', control.locked ? undefined : true)
    save('lock')
  }

  function heading(options) {
    const { control, duplicate, remove } = options
    const locked = !!control.locked
    return h(
      'header',
      {},
      h('h2', { textContent: 'Properties' }),
      tool(locked ? 'Lock' : 'LockOpen', 'Lock control', () => toggleLock(options), {
        title: locked ? 'Unlock control' : 'Lock control',
        className: 'lock',
        'aria-pressed': String(locked),
        'data-focus': 'lock',
      }),
      tool('Copy', 'Duplicate control', () => act(duplicate), { 'data-focus': 'duplicate' }),
      tool('Trash2', 'Delete control', () => act(remove), { className: 'delete', disabled: locked }),
    )
  }

  function lockedNote(options) {
    return h(
      'div',
      { className: 'locked' },
      h('span', { textContent: 'This control is locked.' }),
      button({ className: 'outline', textContent: 'Unlock', onclick: () => toggleLock(options) }),
    )
  }

  function changeType(control, type) {
    const used = Dashboard.bindings(type).map(([name]) => name)
    control.type = type
    for (const name of ['keys', 'altKeys']) if (!used.includes(name)) control[name] = []
    if (!used.includes('centerKeys')) delete control.centerKeys
    for (const [name, command] of Object.entries(commandFor))
      if (!used.includes(name)) delete control[command]
    if (!numeric.includes(type) && !status.includes(type)) delete control.field
    if (!numeric.includes(type)) for (const key of formatting) delete control[key]
    if (!ranged.includes(type)) for (const key of ['min', 'max']) delete control[key]
    if (!zones.includes(type)) delete control.transparent
    if (type !== 'guarded') delete control.guardMs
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
    const current = Dashboard.types[control.type]
    const toggle = button(
      {
        className: 'outline current',
        'aria-label': `Behavior: ${current.label}`,
        'aria-expanded': String(!!state.types),
        'data-focus': 'types',
        onclick: () => {
          state.types = !state.types
          refresh(state.types ? `type-${control.type}` : 'types')
        },
      },
      svg(current.icon),
      h('span', { textContent: current.label }),
      svg('ChevronDown'),
    )
    const choices = () =>
      Object.entries(Dashboard.types).map(([type, { label: name, icon, hint: title }]) =>
        button(
          {
            title,
            'aria-pressed': String(type === control.type),
            'data-focus': `type-${type}`,
            onclick: () => {
              state.types = false
              if (type === control.type) return refresh('types')
              state.picker = ''
              changeType(control, type)
              save('types')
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
        toggle,
        state.types && h('div', { className: 'types' }, ...choices()),
        hint(current.hint),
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

  // Direct simulator command or keyboard shortcut. Hidden when the source has no commands.
  function commandField({ control, profile }, name, title) {
    const key = commandFor[name]
    const command = control[key]
    const choices = supported(Dashboard.commands, profile.source || 'none', command)
    if (!choices.length) return null
    const group = h('optgroup', { label: 'Simulator commands' })
    group.append(...choices.map(([value, textContent]) => h('option', { value, textContent })))
    return select(
      [['', 'Keyboard shortcut'], group],
      command || '',
      (value) => {
        assign(control, key, value)
        if (value && state.picker === name) state.picker = ''
        save()
      },
      { 'aria-label': `${title}: action`, 'data-focus': `command-${name}` },
    )
  }

  function binding(options, [name, title, placeholder]) {
    const { control, codes, profile } = options
    const keys = control[name] || []
    const command = control[commandFor[name]]
    const action = commandField(options, name, title)
    if (command) {
      return h(
        'div',
        { className: 'field', role: 'group', 'aria-label': title },
        h('span', { textContent: title }),
        action,
        unavailable(Dashboard.commands[command], profile.source || 'none'),
        keys.length > 0 && hint(`Replaces ${keys.map(keyText).join(' + ')}, which is not sent.`),
      )
    }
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
      const shown = recording ? held : control[name] || []
      const prompt = recording ? (held.length ? '+' : 'Press keys…') : !shown.length && placeholder
      record.classList.toggle('recording', recording)
      record.title = recording ? 'Click to cancel' : 'Click to record a shortcut'
      record.setAttribute(
        'aria-label',
        recording ? `${title}: recording` : `${title}: ${shown.map(keyText).join(' + ') || placeholder}`,
      )
      record.replaceChildren(...chips(shown), ...(prompt ? [h('span', { textContent: prompt })] : []))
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
      action,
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
    const keys = control[name] || []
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
              const now = control[name] || []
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

  function guardField({ control }) {
    const seconds = (value) => `${(value / 1000).toFixed(2)} s`
    const value = control.guardMs ?? GUARD_MS
    const shown = h('output', { textContent: seconds(value) })
    // Set the limits before the value, or the browser clamps it to 0 to 100.
    const input = h('input', {
      type: 'range',
      min: 350,
      max: 3000,
      step: 50,
      value,
      'aria-label': 'Hold time',
      'aria-valuetext': seconds(value),
      'data-focus': 'guard',
      oninput: () => {
        shown.textContent = seconds(input.valueAsNumber)
        input.setAttribute('aria-valuetext', shown.textContent)
      },
      onchange: () => {
        control.guardMs = input.valueAsNumber
        save()
      },
    })
    return h(
      'div',
      { className: 'field' },
      h('span', { textContent: 'Hold to confirm' }),
      h('div', { className: 'line' }, input, shown),
    )
  }

  function actions(options) {
    const { control, profile } = options
    const source = profile.source || 'none'
    const items = Dashboard.bindings(control.type)
    if (!items.length) return null
    const direct = items.some(([name]) =>
      Dashboard.commands[control[commandFor[name]]]?.sources.includes(source),
    )
    return section(
      'Actions',
      ...items.map((item) => binding(options, item)),
      direct && hint(`Commands go straight to ${Dashboard.sources[source]}. They never fall back to a key.`),
      control.type === 'guarded' && guardField(options),
    )
  }

  function dataField(control, source) {
    const needed = control.type === 'gauge' || control.type === 'readout'
    const item = Dashboard.fields[control.field]
    return h(
      'div',
      { className: 'field' },
      field(
        numeric.includes(control.type) ? 'Value to show' : 'Status from',
        select(
          [['', needed ? 'Choose a value' : 'None'], ...supported(Dashboard.fields, source, control.field)],
          control.field || '',
          (id) => {
            assign(control, 'field', id)
            // Limits and units belong to the old value.
            for (const key of formatting) delete control[key]
            save()
          },
          { 'data-focus': 'field' },
        ),
      ),
      unavailable(item, source),
      item?.sources.includes(source) &&
        control.type === 'toggle' &&
        hint('Follows the simulator, so it only responds while live data arrives.'),
      item?.sources.includes(source) &&
        status.includes(control.type) &&
        hint(
          Dashboard.extensionFields.includes(control.field)
            ? 'Lit at 99% extension or more. This does not indicate a mechanical lock.'
            : 'Lit when the simulator reports a value above 0.',
        ),
    )
  }

  function rangeFields(control, item) {
    const note = h('small', { className: 'warning', role: 'alert', hidden: true })
    const inputs = {}
    // Both inputs are read together, so a new range can be typed in either order.
    const change = () => {
      const bad = Object.values(inputs).filter((input) => input.validity.badInput)
      const min = readNumber(inputs.min)
      const max = readNumber(inputs.max)
      const crossed = (min ?? item.min) >= (max ?? item.max)
      for (const input of Object.values(inputs))
        input.setAttribute('aria-invalid', String(crossed || bad.includes(input)))
      note.hidden = !crossed && !bad.length
      note.textContent = bad.length ? 'Enter a number.' : 'Minimum must be below maximum. Not saved yet.'
      if (!note.hidden) return
      assign(control, 'min', min)
      assign(control, 'max', max)
      save()
    }
    const number = (key, name) => {
      inputs[key] = h('input', {
        type: 'number',
        step: 'any',
        value: control[key] ?? '',
        placeholder: item[key],
        'data-focus': key,
        onchange: change,
      })
      return field(name, inputs[key])
    }
    return [h('div', { className: 'pair' }, number('min', 'Minimum'), number('max', 'Maximum')), note]
  }

  function formatFields(control, item) {
    const unit = h('input', {
      type: 'text',
      value: control.unit || '',
      placeholder: item.unit || 'None',
      maxLength: 16,
      spellcheck: false,
      'data-focus': 'unit',
      onchange: () => {
        assign(control, 'unit', unit.value.trim())
        save()
      },
    })
    const decimals = select(
      [['', `Auto (${item.decimals})`], ...['0', '1', '2', '3', '4'].map((digit) => [digit, digit])],
      String(control.decimals ?? ''),
      (value) => {
        assign(control, 'decimals', value === '' ? undefined : Number(value))
        save()
      },
      { 'data-focus': 'decimals' },
    )
    return h('div', { className: 'pair' }, field('Unit', unit), field('Decimals', decimals))
  }

  const isFlag = (item) => item.min === 0 && item.max === 1 && !item.unit

  function starterRule(control, id, effect) {
    const item = Dashboard.fields[id]
    if (isFlag(item)) return { field: id, op: '=', value: 1, effect }
    const own = id === control.field
    const min = (own ? control.min : undefined) ?? item.min
    const max = (own ? control.max : undefined) ?? item.max
    return { field: id, op: '>=', value: Math.round(min + (max - min) * 0.75), effect }
  }

  function ruleField(control, source) {
    const rule = control.threshold
    const choices = supported(Dashboard.fields, source, rule?.field)
    if (!rule) {
      if (!choices.length) return null
      const ids = choices.map(([id]) => id)
      return button(
        {
          className: 'outline',
          'data-focus': 'rule-add',
          onclick: () => {
            const id = ids.includes(control.field) ? control.field : ids[0]
            control.threshold = starterRule(control, id, 'flash')
            save('rule-field')
          },
        },
        svg('Plus'),
        h('span', { textContent: 'Add visual rule' }),
      )
    }

    const item = Dashboard.fields[rule.field]
    const value = h('input', {
      type: 'number',
      step: 'any',
      value: rule.value,
      'aria-label': item.unit ? `Rule value in ${item.unit}` : 'Rule value',
      'data-focus': 'rule-value',
      onchange: () => {
        const next = readNumber(value)
        value.value = next ?? rule.value
        if (next === undefined || next === rule.value) return
        rule.value = next
        save()
      },
    })
    const onOff = isFlag(item) && rule.op === '=' && [0, 1].includes(rule.value)
    const condition = onOff
      ? select(
          [
            ['1', 'is on'],
            ['0', 'is off'],
          ],
          String(rule.value),
          (next) => {
            rule.value = Number(next)
            save()
          },
          { 'aria-label': 'Rule state', 'data-focus': 'rule-state' },
        )
      : h(
          'div',
          { className: 'line' },
          select(
            comparisons,
            rule.op,
            (op) => {
              rule.op = op
              save()
            },
            { 'aria-label': 'Rule comparison', 'data-focus': 'rule-op' },
          ),
          value,
          item.unit && h('small', { textContent: item.unit }),
        )
    return h(
      'div',
      { className: 'rule', role: 'group', 'aria-label': 'Visual rule' },
      h(
        'div',
        { className: 'line' },
        h('strong', { textContent: 'Visual rule' }),
        tool(
          'Trash2',
          'Remove visual rule',
          () => {
            delete control.threshold
            save('rule-add')
          },
          { 'data-focus': 'rule-remove' },
        ),
      ),
      field(
        'When',
        select(
          choices,
          rule.field,
          (id) => {
            control.threshold = starterRule(control, id, rule.effect)
            save()
          },
          { 'data-focus': 'rule-field' },
        ),
      ),
      condition,
      rule.field === 'driveGear' && hint('Reverse is -1 and neutral is 0.'),
      unavailable(item, source),
      field(
        'Then',
        select(
          effects,
          rule.effect,
          (effect) => {
            rule.effect = effect
            save()
          },
          { 'data-focus': 'rule-effect' },
        ),
      ),
    )
  }

  function liveData({ control, profile }) {
    const source = profile.source || 'none'
    const bindable = numeric.includes(control.type) || status.includes(control.type)
    if (source === 'none' && !control.field && !control.threshold) {
      // Only displays are useless without data. Keyboard controls need no reminder.
      return (
        ['gauge', 'readout', 'lamp'].includes(control.type) &&
        section('Live data', hint('Choose a data source for this profile to show live values here.'))
      )
    }
    const item = Dashboard.fields[control.field]
    return section(
      'Live data',
      Dashboard.lampRule(control)
        ? hint('The visual rule controls this lamp. Remove the rule to use Status from.')
        : bindable && dataField(control, source),
      ...(item && ranged.includes(control.type) ? rangeFields(control, item) : []),
      item && numeric.includes(control.type) && formatFields(control, item),
      ruleField(control, source),
    )
  }

  function zoneField({ control }) {
    const input = h('input', {
      type: 'checkbox',
      checked: !!control.transparent,
      'data-focus': 'transparent',
      onchange: () => {
        assign(control, 'transparent', input.checked || undefined)
        save()
      },
    })
    return h(
      'div',
      { className: 'field' },
      h('label', { className: 'check' }, input, h('span', { textContent: 'Invisible touch zone' })),
      hint('Place it over panel artwork. The outline only shows in the editor.'),
    )
  }

  function appearance(options) {
    const { type, transparent } = options.control
    return section(
      'Appearance',
      zones.includes(type) && zoneField(options),
      type !== 'image' && !transparent && colorField(options),
      type !== 'image' && !transparent && iconField(options),
      !transparent && imageField(options),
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
    if (state.id !== control.id)
      state = { id: control.id, picker: '', types: false, icons: false, search: '' }
    if (control.locked) state.picker = ''

    root.replaceChildren(
      h(
        'div',
        { className: 'inspector' },
        heading(options),
        control.locked && lockedNote(options),
        h(
          'fieldset',
          { disabled: !!control.locked },
          general(options),
          actions(options),
          liveData(options),
          appearance(options),
          layout(options),
        ),
      ),
    )
    restore()
  }
})()
