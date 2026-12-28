/* Desktop preview: runs a panel on example data. It never sends keys, commands or network traffic. */
;(() => {
  const { icons, createElement } = window.lucide
  const { Dashboard } = window

  // Timing matches engine.js and remote.js, so a panel feels the same here as on a tablet.
  const TICK = 100,
    REPEAT_DELAY = 400,
    REPEAT_EVERY = 120,
    GUARD = 900,
    SLIDE_OFF = 24, // pixels outside a guarded control that cancel it
    DRAG_STEP = 20, // pixels per rotary or slider step
    LINGER = 90 // keeps a quick tap visible
  const LIMIT = 1e9
  const DISPLAY = ['gauge', 'readout', 'lamp']
  const STEPPED = ['rocker', 'rotary', 'slider']
  const SIDED = [...STEPPED, 'switch', 'timer']

  // Browser viewports in CSS pixels, long side first. Fit has no size.
  const devices = [
    { name: 'Fit', icon: 'Scan', about: 'Fit the panel to the editor' },
    { name: 'iPad', icon: 'Tablet', about: 'iPad 11-inch', size: [1180, 820] },
    { name: 'iPad mini', icon: 'Tablet', about: 'iPad mini', size: [1133, 744] },
    { name: 'Tablet', icon: 'Tablet', about: 'Android tablet', size: [1280, 800] },
    { name: 'iPhone', icon: 'Smartphone', about: 'iPhone', size: [852, 393] },
    { name: 'Phone', icon: 'Smartphone', about: 'Android phone', size: [915, 412] },
  ]
  const symbols = { '<=': '≤', '>=': '≥', '!=': '≠' }
  const effects = { light: 'Lights', flash: 'Flashes', hide: 'Hides' }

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
  const span = (className, textContent = '') => h('span', { className, textContent })
  const press = (node, on) => node.setAttribute('aria-pressed', String(on))
  function put(node, text) {
    if (node.textContent !== text) node.textContent = text
  }
  function section(title, tool, ...children) {
    return h(
      'div',
      { className: 'preview-section', role: 'group', 'aria-label': title },
      h('div', { className: 'preview-heading' }, span('preview-title', title), tool),
      ...children,
    )
  }

  const nameOf = (control) => control.label || Dashboard.types[control.type].label
  const isFlag = ({ min, max, decimals }) => min === 0 && max === 1 && !decimals
  const withUnit = (text, unit) => text + (unit && !'°%'.includes(unit) ? ' ' : '') + unit

  window.createPreview = (profile) => {
    const source = profile.source || 'none'
    const simulation = Dashboard.simulation(source)
    const { overrides } = simulation
    const available = Object.keys(Dashboard.fields).filter(
      (key) => source === 'none' || Dashboard.fields[key].sources.includes(source),
    )
    const listeners = new AbortController()

    let context = null // latest arguments of show()
    let interval
    let running = true
    let clock = 0 // demo time in ms
    let last = performance.now()
    let values = simulation.read(0)
    let previous = values // sample the page rules were last checked against
    let presses = [] // {pointerId, control, side, drag, y, at, timer, done, refused, lifted}
    let timers = {} // stopwatch id -> {elapsed, since}, since is null while paused
    let positions = {}
    let field = available[0]
    let device = devices[0]
    let landscape = true
    let adjusting = null // value input being dragged or typed in
    let scroll = 0
    let latest = null // last reported action, to count repeats
    const lit = new Set() // toggles that are on, except those linked to a field

    // ---- Inspector ----

    const action = {
      name: span('preview-name', 'Tap a control'),
      count: h('span', { className: 'preview-count', 'aria-hidden': 'true' }),
      caption: h('small', { hidden: true }),
      binding: h('kbd', { hidden: true }),
      note: h('small', { textContent: 'Its shortcut or command appears here.' }),
    }
    const actionCard = h(
      'div',
      { className: 'preview-action', role: 'status' },
      h('div', { className: 'preview-line' }, action.name, action.count),
      action.caption,
      action.binding,
      action.note,
    )

    const deviceButtons = devices.map((item) =>
      button({ title: item.about, onclick: () => setDevice(item) }, svg(item.icon), span('', item.name)),
    )
    const rotate = button(
      { className: 'preview-tool', title: 'Rotate device', onclick: () => setDevice(device, !landscape) },
      svg('RotateCw'),
      span('', 'Rotate'),
    )
    const deviceSize = h('small')

    const demoState = span('preview-state')
    const demoButton = button({ className: 'outline', onclick: toggleDemo })

    const picker = h('select', { 'aria-label': 'Data field', onchange: () => selectField(picker.value) })
    const resetButton = button(
      { className: 'preview-tool', title: 'Return every value to the demo', onclick: resetValues },
      svg('RotateCcw'),
      span(''),
    )
    const reading = h('output', { className: 'preview-reading' })
    const segments = {
      demo: segment('Demo', () => delete overrides[field]),
      fixed: segment('Set', () => (overrides[field] = rounded(values[field] ?? Dashboard.sample(field)))),
      off: segment('Off', () => (overrides[field] = 0)),
      on: segment('On', () => (overrides[field] = 1)),
      missing: segment('Unavailable', () => (overrides[field] = null)),
    }
    const range = h('input', {
      type: 'range',
      'aria-label': 'Test value',
      oninput: () => setValue(range.valueAsNumber),
      onpointerdown: () => (adjusting = range),
      onchange: settle,
    })
    const number = h('input', {
      type: 'number',
      'aria-label': 'Exact test value',
      oninput: () => {
        adjusting = number
        setValue(number.valueAsNumber)
      },
      onchange: settle,
      onblur: settle,
    })
    const adjuster = h('div', { className: 'preview-line' }, range, number)

    const pageRules = h('div', { className: 'preview-rules' })
    const warnings = h('div', { className: 'preview-rules' })
    const ruleSection = section(
      'Rules',
      null,
      h('small', { textContent: 'Select a rule to trigger it.' }),
      pageRules,
      warnings,
    )
    let ruleRows = [] // {rule, row} for both lists

    const root = h(
      'div',
      { className: 'preview-inspector' },
      h(
        'div',
        { className: 'preview-header' },
        h('h2', { textContent: 'Preview' }),
        h('small', { textContent: 'Nothing is sent' }),
      ),
      section('Last action', null, actionCard),
      section('Device', rotate, h('div', { className: 'preview-devices' }, ...deviceButtons), deviceSize),
      section(
        'Demo data',
        null,
        h('div', { className: 'preview-line' }, demoState, demoButton),
        h('small', {
          textContent:
            source === 'none'
              ? 'Example values. No simulator is connected.'
              : 'Example values for ' + Dashboard.sources[source] + '. No simulator is connected.',
        }),
      ),
      section(
        'Test a value',
        resetButton,
        picker,
        reading,
        h('div', { className: 'preview-segments' }, ...Object.values(segments)),
        adjuster,
      ),
      ruleSection,
    )

    function segment(label, apply) {
      return button(
        {
          onclick: () => {
            apply()
            step()
          },
        },
        span('', label),
      )
    }

    // The parent clears the sidebar while rendering, which would drop keyboard focus.
    function rerender(change) {
      const focused = document.activeElement
      change()
      if (root.contains(focused)) focused.focus({ preventScroll: true })
    }

    // ---- Device ----

    function setDevice(next, turned = landscape) {
      device = next
      landscape = turned
      drawDevice()
      rerender(() => context.resize(...(viewport() || [null, null])))
    }

    function viewport() {
      if (!device.size) return null
      return landscape ? device.size : [...device.size].reverse()
    }

    function drawDevice() {
      const size = viewport()
      deviceButtons.forEach((node, i) => press(node, devices[i] === device))
      rotate.disabled = !size
      const { panel } = context
      if (!size) return put(deviceSize, 'Panel only, scaled to the editor.')
      const scale = Math.min(size[0] / panel.width, size[1] / panel.height)
      put(deviceSize, `${size.join(' × ')} px. Panel shown at ${Math.round(scale * 100)}%.`)
    }

    // ---- Demo and test values ----

    function toggleDemo() {
      step()
      running = !running
      drawDemo()
      paint()
    }

    function drawDemo() {
      demoButton.replaceChildren(svg(running ? 'Pause' : 'Play'), span('', running ? 'Pause' : 'Resume'))
      demoState.classList.toggle('running', running)
    }

    const rounded = (value) => Number(value.toFixed(Dashboard.fields[field].decimals))

    // The next step() then applies any page rule.
    function settle() {
      adjusting = null
    }

    function setValue(value) {
      if (!Number.isFinite(value) || Math.abs(value) > LIMIT) return
      overrides[field] = value
      step()
    }

    function resetValues() {
      for (const key of Object.keys(overrides)) delete overrides[key]
      step()
    }

    function selectField(key) {
      if (!available.includes(key)) return
      field = key
      picker.value = key
      const info = Dashboard.fields[key]
      const flag = isFlag(info)
      Object.assign(range, { min: info.min, max: info.max, step: 10 ** -info.decimals })
      number.step = range.step
      number.value = ''
      adjuster.hidden = segments.fixed.hidden = flag
      segments.off.hidden = segments.on.hidden = !flag
      drawValue()
    }

    function listFields(panel) {
      const used = new Set((panel.rules || []).map((rule) => rule.field))
      for (const page of panel.pages)
        for (const control of page.controls) used.add(control.field).add(control.threshold?.field)
      const group = (label, keys) =>
        keys.length &&
        h('optgroup', { label }, ...keys.map((key) => new Option(Dashboard.fields[key].label, key)))
      const mine = available.filter((key) => used.has(key))
      const groups = [
        group('On this panel', mine),
        group(
          'Other data',
          available.filter((key) => !used.has(key)),
        ),
      ]
      picker.replaceChildren(...groups.filter(Boolean))
      selectField(mine[0] || field)
    }

    function drawValue() {
      const info = Dashboard.fields[field]
      const value = values[field]
      const known = Number.isFinite(value)
      const override = overrides[field]
      const mode = !Object.hasOwn(overrides, field) ? 'demo' : override === null ? 'missing' : 'fixed'
      put(
        reading,
        !known
          ? 'No data'
          : isFlag(info)
            ? value
              ? 'On'
              : 'Off'
            : withUnit(Dashboard.format(field, value), info.unit),
      )
      reading.classList.toggle('missing', !known)
      press(segments.demo, mode === 'demo')
      press(segments.fixed, mode === 'fixed')
      press(segments.off, mode === 'fixed' && !override)
      press(segments.on, mode === 'fixed' && Boolean(override))
      press(segments.missing, mode === 'missing')

      if (known && adjusting !== range) range.value = value
      if (document.activeElement !== number) number.value = known ? rounded(value) : ''
      adjuster.classList.toggle('fixed', mode === 'fixed')
      range.style.setProperty('--fill', ((range.value - range.min) / (range.max - range.min)) * 100 + '%')

      const changed = Object.keys(overrides).length
      resetButton.disabled = !changed
      put(resetButton.lastChild, changed ? 'Reset ' + changed : 'Reset')
    }

    // ---- Rules ----

    function ruleRow(rule, result) {
      const aircraft = rule.field === 'aircraft'
      const info = aircraft ? { label: 'Aircraft', unit: '' } : Dashboard.fields[rule.field]
      const supported = aircraft ? ['msfs', 'xplane'].includes(source) : available.includes(rule.field)
      const row = button(
        {
          disabled: !supported,
          title: supported ? 'Trigger this rule' : 'Not provided by ' + Dashboard.sources[source],
          onclick: () => trigger(rule),
        },
        span('preview-lamp'),
        h(
          'span',
          {},
          span('', withUnit(`${info.label} ${symbols[rule.op] || rule.op} ${rule.value}`, info.unit)),
          h('small', { textContent: result }),
        ),
      )
      return { rule, row }
    }

    function listRules({ panel, page }) {
      const pageName = (id) => panel.pages.find((item) => item.id === id)?.name
      const turns = (panel.rules || []).map((rule) => ruleRow(rule, 'Opens ' + pageName(rule.pageId)))
      const alerts = page.controls
        .filter((control) => control.threshold)
        .map((control) =>
          ruleRow(control.threshold, effects[control.threshold.effect] + ' ' + nameOf(control)),
        )
      pageRules.replaceChildren(...turns.map(({ row }) => row))
      warnings.replaceChildren(...alerts.map(({ row }) => row))
      ruleRows = [...turns, ...alerts]
      ruleSection.hidden = !ruleRows.length
    }

    function trigger(rule) {
      if (rule.field === 'aircraft') {
        overrides.aircraft = rule.value
        previous = { ...previous, aircraft: '' }
        return step()
      }
      const { min, max, decimals } = Dashboard.fields[rule.field]
      const unit = 10 ** -decimals
      const options = [rule.value, rule.value + unit, rule.value - unit].filter((value) =>
        Dashboard.matches(rule, { [rule.field]: value }),
      )
      selectField(rule.field)
      overrides[rule.field] = options.find((value) => value >= min && value <= max) ?? options[0]
      // Page rules act when they become true, so forget the last reading in case this one already was.
      previous = { ...previous }
      delete previous[rule.field]
      step()
    }

    // ---- Frame ----

    const down = () => presses.filter((item) => !item.lifted)

    function step() {
      if (!context) return
      const now = performance.now()
      if (running) clock += now - last
      last = now
      values = simulation.read(clock / 1000)
      for (const item of down()) {
        const rule = item.control.threshold
        if (rule?.effect !== 'hide' || !Dashboard.matches(rule, values)) continue
        clearTimeout(item.timer)
        presses = presses.filter((other) => other !== item)
        report(item.control, { note: 'Released because a rule hid this control.' })
      }
      scroll = context.properties.scrollTop
      // Changing page under a finger, or while a value is being set, would cut that short.
      if (!adjusting && !down().length) {
        const target = Dashboard.pageFor(context.panel, previous, values)
        previous = values
        if (target && target !== context.page.id) return rerender(() => context.goToPage(target))
      }
      paint()
    }

    function paint() {
      if (!context) return
      const now = performance.now()
      const pressed = presses.filter(
        ({ control, done }) => control.type !== 'toggle' && (control.type !== 'guarded' || done),
      )
      window.updatePanel(context.canvas, context.page, {
        values,
        active: [...new Set([...lit, ...pressed.map((item) => item.control.id)])],
        positions,
        timers: Object.fromEntries(
          Object.entries(timers).map(([id, { elapsed, since }]) => [
            id,
            { elapsed: since === null ? elapsed : elapsed + now - since, running: since !== null },
          ]),
        ),
        pending: [],
      })
      for (const node of context.canvas.querySelectorAll('.control')) {
        const own = presses.filter((item) => item.control.id === node.dataset.id)
        node.classList.toggle(
          'arming',
          own.some((item) => item.control.type === 'guarded' && !item.done && !item.refused && !item.lifted),
        )
        if (!STEPPED.some((type) => node.classList.contains('control-' + type))) continue
        for (const side of node.querySelectorAll('[data-side]'))
          side.classList.toggle(
            'active',
            own.some((item) => item.side === side.dataset.side),
          )
      }
      const seconds = Math.floor(clock / 1000)
      const time = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
      put(demoState, (running ? 'Running ' : 'Paused at ') + time)
      for (const { rule, row } of ruleRows) row.classList.toggle('met', Dashboard.matches(rule, values))
      drawValue()
    }

    // ---- Presses ----

    function report(control, { caption = '', keys, command, note = '', warning = false }) {
      const binding = command ? Dashboard.commands[command].label : keys ? window.chordText(keys) : ''
      const key = binding && [control.id, caption, binding].join('|')
      latest = { key, count: key && latest?.key === key ? latest.count + 1 : 1 }
      const kind = command ? 'Simulator command' : keys ? 'Shortcut' : ''
      put(action.name, nameOf(control))
      put(action.count, latest.count > 1 ? '×' + latest.count : '')
      put(action.caption, [caption, kind].filter(Boolean).join(' · '))
      put(action.binding, binding)
      put(action.note, note)
      for (const node of [action.caption, action.binding, action.note]) node.hidden = !node.textContent
      actionCard.classList.toggle('warning', warning)
    }

    // What this press does right now. Mirrors action() in engine.js, including what it refuses to do.
    function resolve({ control, side }) {
      const { type } = control
      const titles = Dashboard.bindings(type)
      let slot = side === 'center' ? 'centerKeys' : side === 'plus' ? 'altKeys' : 'keys'
      let title = slot
      let on
      if (type === 'toggle') {
        on = control.field ? Dashboard.feedback(control, values) : lit.has(control.id)
        if (on === null) return { problem: 'No live data, so this toggle sends nothing.' }
        if (on) title = 'altKeys'
        if (on && (control.altCommand || control.altKeys.length)) slot = 'altKeys'
      }
      const caption = titles.length > 1 ? titles.find(([name]) => name === title)[1] : ''
      const command = {
        keys: control.command,
        altKeys: control.altCommand,
        centerKeys: control.centerCommand,
      }[slot]
      const keys = control[slot]
      if (!command && !keys?.length) return { caption, problem: 'No shortcut assigned.' }
      return { caption, on, ...(command ? { command } : { keys }) }
    }

    function perform(item) {
      const { control } = item
      const { problem, on, ...result } = resolve(item)
      if (problem) return fail(item, { ...result, note: problem })
      if (result.command) {
        try {
          simulation.command(result.command)
        } catch (error) {
          return fail(item, { ...result, note: error.message })
        }
      }
      item.done = true
      if (control.type === 'switch') positions[control.id] = item.side
      let note = ''
      if (control.type === 'hold') note = 'Held down'
      if (control.type === 'toggle') {
        if (!control.field) lit[on ? 'delete' : 'add'](control.id)
      }
      if (result.keys) simulation.shortcut(control, item.side)
      report(control, { ...result, note })
      step()
    }

    function fail(item, result) {
      clearTimeout(item.timer)
      item.refused = true
      report(item.control, { ...result, warning: true })
    }

    function repeat(item, delay) {
      item.timer = setTimeout(() => {
        repeat(item, REPEAT_EVERY)
        perform(item)
      }, delay)
    }

    function stopwatch(control, side) {
      const now = performance.now()
      const { elapsed, since } = timers[control.id] || { elapsed: 0, since: null }
      if (side === 'reset') delete timers[control.id]
      else if (since === null) timers[control.id] = { elapsed, since: now }
      else timers[control.id] = { elapsed: elapsed + now - since, since: null }
      report(control, {
        note: 'Stopwatch ' + (side === 'reset' ? 'reset' : since === null ? 'started' : 'paused'),
      })
      paint()
    }

    function move(event) {
      const item = down().find(({ pointerId }) => pointerId === event.pointerId)
      if (!item) return
      if (item.drag) {
        const steps = Math.trunc((item.y - event.clientY) / DRAG_STEP)
        if (!steps) return
        item.y -= steps * DRAG_STEP
        item.side = steps > 0 ? 'plus' : 'minus'
        for (let i = 0; i < Math.abs(steps) && presses.includes(item); i++) perform(item)
      } else if (item.control.type === 'guarded' && !item.done) {
        const box = context.canvas.querySelector(`[data-id="${item.control.id}"]`).getBoundingClientRect()
        const x = Math.max(box.left - event.clientX, event.clientX - box.right)
        const y = Math.max(box.top - event.clientY, event.clientY - box.bottom)
        if (Math.max(x, y) > SLIDE_OFF) lift(event)
      }
    }

    function lift(event) {
      settle()
      const item = down().find(({ pointerId }) => pointerId === event.pointerId)
      if (!item) return
      clearTimeout(item.timer)
      item.lifted = true
      const { control, done, refused } = item
      if (control.type === 'guarded' && !done && !refused)
        report(control, { note: 'Released too early, so nothing would be sent.', warning: true })
      if (control.type === 'hold' && done)
        put(action.note, `Released after ${((performance.now() - item.at) / 1000).toFixed(1)} s`)
      setTimeout(() => {
        presses = presses.filter((other) => other !== item)
        paint()
      }, LINGER)
      step()
    }

    function release() {
      for (const item of presses) clearTimeout(item.timer)
      presses = []
      settle()
    }

    const { signal } = listeners
    window.addEventListener('pointermove', move, { signal })
    window.addEventListener('pointerup', lift, { signal })
    window.addEventListener('pointercancel', lift, { signal })
    window.addEventListener(
      'blur',
      () => {
        release()
        paint()
      },
      { signal },
    )
    drawDemo()

    return {
      show(next) {
        const newPanel = next.panel !== context?.panel
        const newPage = next.page !== context?.page
        if (newPage) release()
        context = next
        if (newPanel) {
          landscape = next.panel.width >= next.panel.height
          listFields(next.panel)
        }
        if (newPage) listRules(next)
        drawDevice()
        next.properties.append(root)
        next.properties.scrollTop = scroll
        paint()
        interval ||= setInterval(step, TICK)
      },

      down(event) {
        if (event.button !== 0) return
        const id = event.target.closest('.control')?.dataset.id
        const control = context.page.controls.find((item) => item.id === id)
        if (!control || ['label', 'image'].includes(control.type)) return
        const { type } = control
        const linked = Dashboard.lampRule(control)?.field || control.field || control.threshold?.field
        if (DISPLAY.includes(type)) {
          selectField(linked)
          const info = Dashboard.fields[linked]
          return report(control, { note: info ? 'Shows ' + info.label : 'No data field linked.' })
        }

        const side = event.target.closest('[data-side]')?.dataset.side
        const drag = !side && ['rotary', 'slider'].includes(type) && event.target.closest('[data-drag]')
        if (SIDED.includes(type) && !side && !drag) return
        if (linked) selectField(linked)
        if (type === 'timer') return stopwatch(control, side)
        const item = {
          pointerId: event.pointerId,
          control,
          side,
          drag: Boolean(drag),
          y: event.clientY,
          at: performance.now(),
        }
        if (!drag) {
          const { problem, on, ...result } = resolve(item)
          if (problem) return fail(item, { ...result, note: problem })
        }
        presses.push(item)
        if (drag) return report(control, { note: 'Drag up or down to step.' })
        if (type === 'guarded') {
          const wait = control.guardMs || GUARD
          item.timer = setTimeout(perform, wait, item)
          report(control, { note: `Keep holding for ${wait / 1000} s` })
          return paint()
        }
        if (STEPPED.includes(type)) repeat(item, REPEAT_DELAY)
        perform(item)
      },

      close() {
        clearInterval(interval)
        listeners.abort()
        release()
        context = null
        root.remove()
      },
    }
  }
})()
