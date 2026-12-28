/* Shared panel renderer: used by the desktop builder and the remote. */
;(() => {
  const DATA_IMAGE = /^data:image\/(png|jpeg|webp);base64,/
  const HEX = /^#[0-9a-f]{6}$/i
  const SVG = 'http://www.w3.org/2000/svg'
  const PRESS = ['button', 'hold', 'toggle', 'guarded']
  const GROUPS = ['rocker', 'rotary', 'slider', 'timer']
  const DIALS = ['gauge', 'readout', 'lamp', 'image']
  const clamp = (min, value, max) => Math.max(min, Math.min(max, value))
  const views = new WeakMap() // control element -> function that shows a new reading

  function el(className, ...children) {
    const node = document.createElement('span')
    node.className = className
    node.append(...children.filter(Boolean))
    return node
  }

  function text(className, value) {
    const node = el(className)
    node.textContent = value
    return node
  }

  function draw(tag, attributes, ...children) {
    const node = document.createElementNS(SVG, tag)
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value)
    node.append(...children)
    return node
  }

  // Frames arrive many times a second, so only touch the page when something changed.
  function put(node, value) {
    if (node.textContent !== value) node.textContent = value
  }

  function attribute(node, name, value) {
    if (node.getAttribute(name) !== String(value)) node.setAttribute(name, value)
  }

  function icon(name) {
    const key = String(name || '')
      .split('-')
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join('')
    const icons = window.lucide.icons
    if (!Object.prototype.hasOwnProperty.call(icons, key)) return null
    return window.lucide.createElement(icons[key], { 'aria-hidden': 'true' })
  }

  function picture(source) {
    if (!DATA_IMAGE.test(source || '')) return null
    const img = document.createElement('img')
    img.src = source
    img.alt = ''
    img.draggable = false
    return img
  }

  function glyph(control) {
    const content = picture(control.image) || icon(control.icon)
    return content && el('glyph', content)
  }

  // Largest uppercase size that keeps the longest word on one line.
  function fitText(label, width, size) {
    const longest = Math.max(
      1,
      ...String(label)
        .split(/\s+/)
        .map((word) => word.length),
    )
    return Math.floor(clamp(10, Math.min(size, width / (longest * 0.75)), 20))
  }

  // Largest size that keeps a whole caption on one line.
  const fitLine = (length, width, size) =>
    Math.floor(clamp(10, Math.min(size, width / (Math.max(1, length) * 0.74)), 22))

  function side(control, name, ...content) {
    const node = el('side', ...(content.length ? content : [icon(name)]))
    node.dataset.side = name
    node.tabIndex = 0
    node.setAttribute('role', 'button')
    node.setAttribute('aria-label', `${control.label} ${name}`)
    return node
  }

  const caption = (c, ...more) => el('caption', glyph(c), text('name', c.label), ...more)

  // ---- Readings ----

  function scaleOf(control) {
    const info = window.Dashboard.fields[control.field] || {}
    const min = control.min ?? info.min ?? 0
    const max = control.max ?? info.max ?? 100
    return {
      min,
      max: max > min ? max : min + 100,
      unit: control.unit ?? info.unit ?? '',
      round: control.field === 'heading' && min === 0 && max === 360,
    }
  }

  const read = (control, value) => window.Dashboard.format(control.field, value, control.decimals)

  // The number and its unit. A degree sign belongs to the number.
  function quantity(control, { unit }) {
    const number = text('num', '—')
    const degrees = unit === '°'
    const node = el('value', number, unit && !degrees && text('unit', unit))
    const show = (value) =>
      put(number, read(control, value) + (degrees && Number.isFinite(value) ? unit : ''))
    return { node, number, show }
  }
  const longest = (control, { min, max }) =>
    Math.max(...[min, max].map((value) => read(control, value).length))

  // Turns a part to an angle. A full circle takes the short way past north.
  function rotor(node) {
    let at = null
    return (angle, round) => {
      const next = round && at !== null ? at + ((((angle - at) % 360) + 540) % 360) - 180 : angle
      if (next === at) return
      at = next
      node.style.transform = `rotate(${at.toFixed(2)}deg)`
    }
  }

  // Angles run clockwise from the top.
  function polar(centre, radius, angle) {
    const turn = (angle * Math.PI) / 180
    return `${(centre + radius * Math.sin(turn)).toFixed(2)} ${(centre - radius * Math.cos(turn)).toFixed(2)}`
  }

  const arc = (centre, radius, from, to) =>
    `M${polar(centre, radius, from)}A${radius} ${radius} 0 ${to - from > 180 ? 1 : 0} 1 ${polar(centre, radius, to)}`

  // A 1, 2 or 5 step, with the number of small divisions that suits it.
  function niceStep(rough) {
    const unit = 10 ** Math.floor(Math.log10(rough))
    const [step, parts] = [
      [1, 5],
      [2, 4],
      [5, 5],
      [10, 5],
    ].find(([size]) => size * unit >= rough * 0.999)
    return { step: step * unit, parts }
  }

  const SWEEP = 135 // a dial runs this far either side of the top

  function dialMarks(control, scale, d) {
    const { min, max, round } = scale
    const centre = d / 2
    const rim = centre * 0.885
    const long = d * 0.07
    const size = clamp(9, d * 0.088, 26)
    const angle = (value) =>
      round ? value : ((clamp(min, value, max) - min) / (max - min)) * SWEEP * 2 - SWEEP
    const { step, parts } = round
      ? { step: 30, parts: 6 }
      : niceStep((max - min) / (d >= 170 ? 10 : d >= 110 ? 6 : 4))
    const most = Math.max(Math.abs(min), Math.abs(max))
    const factor = round || most < 2000 ? 1 : most < 2e6 ? 1000 : 1e6
    // Prefer whole numerals, as on a real vertical speed dial, when there are enough of them.
    const whole = factor > 1 && Math.floor(max / factor) - Math.ceil(min / factor) >= 2
    const places = whole ? 0 : clamp(0, -Math.floor(Math.log10(step / factor) + 1e-9), 6)
    const small = step / parts
    const ticks = { major: '', minor: '' }
    const numerals = []

    const last = Math.floor(max / small + 1e-6) - (round ? 1 : 0)
    for (let i = Math.ceil(min / small - 1e-6); i <= last; i++) {
      const at = angle(i * small)
      const major = i % parts === 0
      const length = major ? long : long * 0.55
      ticks[major ? 'major' : 'minor'] += `M${polar(centre, rim, at)}L${polar(centre, rim - length, at)}`
      const degrees = i * small
      if (!major || d < 84 || (whole && Math.abs(degrees / factor - Math.round(degrees / factor)) > 1e-6))
        continue
      const label = round
        ? { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[degrees] || String(degrees / 10)
        : (degrees / factor).toFixed(places)
      const turn = (at * Math.PI) / 180
      const room = round
        ? size * 0.72
        : size * (0.28 + 0.31 * label.length * Math.abs(Math.sin(turn)) + 0.4 * Math.abs(Math.cos(turn)))
      const [x, y] = polar(centre, rim - long - room, at).split(' ')
      const numeral = draw('text', { x, y, dy: '0.36em', 'font-size': size.toFixed(1) })
      if (round) numeral.setAttribute('transform', `rotate(${at} ${x} ${y})`)
      if (round && degrees % 90 === 0) numeral.classList.add('cardinal')
      numeral.textContent = label
      numerals.push(numeral)
    }

    const marks = draw('svg', { viewBox: `0 0 ${d} ${d}`, class: 'marks', 'aria-hidden': 'true' })
    const limit = control.threshold
    if (
      !round &&
      limit &&
      limit.field === control.field &&
      limit.effect !== 'hide' &&
      /[<>]/.test(limit.op)
    ) {
      const edge = angle(limit.value)
      const [from, to] = limit.op.startsWith('>') ? [edge, SWEEP] : [-SWEEP, edge]
      if (to > from)
        marks.append(
          draw('path', {
            class: 'limit',
            d: arc(centre, rim - long * 0.2, from, to),
            'stroke-width': long * 0.4,
          }),
        )
    }
    marks.append(
      draw('path', { class: 'minor', d: ticks.minor, 'stroke-width': Math.max(1, d * 0.007) }),
      draw('path', { class: 'major', d: ticks.major, 'stroke-width': Math.max(1.75, d * 0.014) }),
      ...numerals,
    )
    return { marks, angle, factor }
  }

  function needle(d) {
    const c = d / 2
    const [tip, base, tail] = [d * 0.012, d * 0.026, d * 0.13]
    const top = c - c * 0.8
    return draw(
      'svg',
      { viewBox: `0 0 ${d} ${d}` },
      draw('path', {
        d: `M${c - tip} ${top + tip * 2}L${c} ${top}L${c + tip} ${top + tip * 2}L${c + base} ${c + tail}H${c - base}Z`,
      }),
    )
  }

  function aircraft(d) {
    const s = d / 100
    const half = 'M50 34C52 34 53 37 53 41V46L67 54V58L53 54.500V62L57.500 65.500V68L50 66.200'
    const path = `${half}L42.500 68V65.500L47 62V54.500L33 58V54L47 46V41C47 37 48 34 50 34Z`
    return draw('svg', { viewBox: `0 0 100 100`, width: 100 * s, height: 100 * s }, draw('path', { d: path }))
  }

  function gauge(c, shape, view) {
    const scale = scaleOf(c)
    const { round } = scale
    const inside = shape === 'square'
    const d = Math.round(
      inside
        ? Math.min(c.w, c.h)
        : shape === 'wide'
          ? Math.min(c.h - 16, c.w * 0.6)
          : Math.min(c.w - 16, c.h * 0.7),
    )
    const letters = Math.max(3, longest(c, scale))
    const { marks, angle, factor } = dialMarks(c, scale, d)
    const amount = quantity(c, scale)
    const room = shape === 'wide' ? c.w - d - 36 : c.w - 20
    const size = inside
      ? Math.min(d * (round ? 0.17 : 0.12), (d * 0.38) / (letters * 0.62))
      : Math.min(
          shape === 'wide' ? c.h * 0.3 : (c.h - d) * 0.36,
          room / ((letters + scale.unit.length * 0.5) * 0.64),
        )
    amount.number.style.fontSize = `${clamp(10, size, 72).toFixed(1)}px`

    const longWord = Math.max(...c.label.split(/\s+/).map((word) => word.length))
    const named = inside && longWord * 7 <= d * (round ? 0.46 : 0.56)
    const hand = el('hand', round ? marks : needle(d))
    const dial = el(
      `dial${round ? ' compass' : ''}${d < 100 ? ' tiny' : ''}`,
      !round && marks,
      named && text('name', c.label),
      factor > 1 && text('factor', factor === 1000 ? '×1000' : '×1M'),
      round && !inside && el('craft', aircraft(d)),
      hand,
      round ? el('lubber') : el('hub'),
      inside && amount.node,
    )
    dial.style.setProperty('--d', `${d}px`)

    const turn = rotor(hand)
    view.show = (value) => {
      if (Number.isFinite(value)) turn(round ? -value : angle(value), round)
      amount.show(value)
    }
    return inside ? [dial] : [dial, el('beside', caption(c), amount.node)]
  }

  // ---- Seven-segment digits ----

  const SEGMENTS = {
    0: 'abcdef',
    1: 'bc',
    2: 'abdeg',
    3: 'abcdg',
    4: 'bcfg',
    5: 'acdfg',
    6: 'acdefg',
    7: 'abc',
    8: 'abcdefg',
    9: 'abcdfg',
    '-': 'g',
    r: 'eg',
    n: 'ceg',
  }
  const across = (y) => [
    [8, y],
    [14, y - 6],
    [38, y - 6],
    [44, y],
    [38, y + 6],
    [14, y + 6],
  ]
  const down = (x, y) => [
    [x, y],
    [x + 6, y + 6],
    [x + 6, y + 34],
    [x, y + 40],
    [x - 6, y + 34],
    [x - 6, y + 6],
  ]
  const STROKES = {
    a: across(6),
    b: down(46, 8),
    c: down(46, 52),
    d: across(94),
    e: down(6, 52),
    f: down(6, 8),
    g: across(50),
  }
  const strokes = (x, names) =>
    [...names].map((name) => `M${STROKES[name].map(([px, py]) => `${px + x} ${py}`).join('L')}Z`).join('')
  const dot = (x, y) => `M${x - 7} ${y}a7 7 0 1 0 14 0a7 7 0 1 0-14 0Z`

  function digits(slots) {
    const ghost = draw('path', { class: 'ghost' })
    const lit = draw('path', { class: 'lit-segments' })
    const svg = draw(
      'svg',
      { class: 'digits', preserveAspectRatio: 'xMaxYMid meet', 'aria-hidden': 'true' },
      draw('g', { transform: 'skewX(-5)' }, ghost, lit),
    )
    let shown
    function show(value) {
      if (value === shown) return
      shown = value
      const cells = value.match(/[\dA-Za-z-]\.?|:/g) || []
      while (cells.length < slots) cells.unshift(' ')
      let x = 0
      let off = ''
      let on = ''
      for (const cell of cells) {
        if (cell === ':') {
          on += dot(x + 5, 32) + dot(x + 5, 68)
          x += 28
          continue
        }
        off += strokes(x, 'abcdefg')
        on += strokes(x, SEGMENTS[cell[0].toLowerCase()] || '')
        x += 71
        if (!cell[1]) continue
        on += dot(x - 1, 93) // a point gets its own space, so it still shows on a small phone
        x += 17
      }
      attribute(svg, 'viewBox', `-10 -2 ${x + 4} 104`)
      attribute(ghost, 'd', off)
      attribute(lit, 'd', on)
    }
    return { svg, show }
  }

  function readout(c, shape, view) {
    const scale = scaleOf(c)
    const places = (value) => read(c, value).replace('.', '').length
    const slots = c.field ? clamp(1, Math.max(places(scale.min), places(scale.max)), 12) : 3
    const display = digits(slots)
    view.show = (value) => display.show(Number.isFinite(value) ? read(c, value) : '-'.repeat(slots))
    return [el('screen', caption(c, scale.unit && text('unit', scale.unit)), display.svg)]
  }

  function clock(elapsed) {
    const tenths = Math.floor(Math.max(0, elapsed) / 100)
    const two = (value) => String(value).padStart(2, '0')
    const seconds = Math.floor(tenths / 10)
    const minutes = Math.floor(seconds / 60)
    if (minutes < 60) return `${two(minutes)}:${two(seconds % 60)}.${tenths % 10}`
    return `${Math.floor(minutes / 60)}:${two(minutes % 60)}:${two(seconds % 60)}`
  }

  function timer(c, shape, view, { word }) {
    const display = digits(0)
    const action = word && text('word', 'Start')
    const start = side(c, 'start', el('idle', icon('play')), el('busy', icon('pause')), action)
    const reset = side(c, 'reset', icon('rotate-ccw'), word && text('word', 'Reset'))
    view.show = (value, frame, node) => {
      const { elapsed = 0, running = false } = frame.timers[c.id] || {}
      display.show(clock(elapsed))
      node.classList.toggle('running', running)
      attribute(start, 'aria-label', `${c.label} ${running ? 'pause' : 'start'}`)
      if (action) put(action, running ? 'Pause' : 'Start')
    }
    return [el('screen', caption(c), display.svg), el('keys', start, reset)]
  }

  // ---- Knobs, levers and switches ----

  function rotary(c, shape, view) {
    const scale = scaleOf(c)
    const amount = quantity(c, scale)
    const from = scale.round ? 0 : -SWEEP
    const to = scale.round ? 359.9 : SWEEP
    const lit = draw('path', { class: 'ring-lit', d: arc(50, 47, from, to), pathLength: 100 })
    const ring = draw(
      'svg',
      { viewBox: '0 0 100 100', class: 'ring', 'aria-hidden': 'true' },
      draw('path', { d: arc(50, 47, from, to) }),
    )
    if (c.field && !scale.round) ring.append(lit)
    const dome = el('dome')
    const index = c.field && el('index', el('mark'))
    const knob = el('knob', ring, dome, index)
    knob.dataset.drag = 'rotary'
    const turns = c.field ? [rotor(dome), rotor(index)] : []
    view.show = (value) => {
      if (!c.field) return // no known position to show
      amount.show(value)
      if (!Number.isFinite(value)) return
      const part = (clamp(scale.min, value, scale.max) - scale.min) / (scale.max - scale.min)
      for (const turn of turns) turn(scale.round ? value : part * SWEEP * 2 - SWEEP, scale.round)
      lit.style.strokeDasharray = `${(part * 100).toFixed(1)} 200`
    }
    const sides = [side(c, 'minus'), side(c, 'plus')]
    if (shape === 'tall') sides.reverse()
    return [caption(c, c.field && amount.node), el('well', ...sides, knob)]
  }

  function slider(c, shape, view) {
    const scale = scaleOf(c)
    const amount = quantity(c, scale)
    const ticks = draw('svg', { viewBox: '0 0 10 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' })
    for (let i = 0; i <= 10; i++)
      ticks.append(draw('path', { class: i % 5 ? 'minor' : 'major', d: `M${i % 5 ? 3 : 0} ${i * 10}H10` }))
    const travel = el('travel', ticks, el('channel', c.field && el('fill')), el('throttle', el('grip')))
    const track = el('track', travel)
    track.dataset.drag = 'slider'
    view.show = (value) => {
      if (!c.field) return // no known position to show
      amount.show(value)
      const known = Number.isFinite(value)
      const part = known ? (clamp(scale.min, value, scale.max) - scale.min) / (scale.max - scale.min) : 0.5
      const at = part.toFixed(4)
      if (travel.style.getPropertyValue('--at') !== at) travel.style.setProperty('--at', at)
    }
    return [caption(c, c.field && amount.node), side(c, 'plus'), track, side(c, 'minus')]
  }

  // Left, centre and right. A tall switch stands up, with plus at the top.
  function threeWay(c, shape, view) {
    const tall = shape === 'tall'
    const sides = [
      side(c, 'minus', icon(tall ? 'chevron-down' : 'chevron-left')),
      side(c, 'center', el('zero')),
      side(c, 'plus', icon(tall ? 'chevron-up' : 'chevron-right')),
    ]
    const names = tall ? ['down', 'center', 'up'] : ['left', 'center', 'right']
    sides.forEach((node, i) => {
      node.setAttribute('role', 'radio')
      node.setAttribute('aria-label', `${c.label} ${names[i]}`)
    })
    if (tall) sides.reverse()
    view.show = (value, frame, node) => {
      const position = frame.positions[c.id] || 'center'
      node.dataset.position = position
      for (const item of sides) attribute(item, 'aria-checked', item.dataset.side === position)
    }
    return [caption(c), el('gate', el('rail', el('bat', el('grip'))), ...sides)]
  }

  const guarded = (c) => [
    el('nest', el('core', el('led'), glyph(c)), el('guard', glyph(c), text('word', 'Hold')), el('fuse')),
    text('name', c.label),
  ]

  const faces = {
    button: (c) => [el('cap', el('led'), glyph(c), text('name', c.label))],
    hold: (c) => [el('push', glyph(c)), text('name', c.label)],
    toggle: (c) => [el('led'), glyph(c), el('slot', el('lever', el('grip'))), text('name', c.label)],
    rocker: (c, shape) => {
      const sides = [side(c, 'minus'), el('pivot'), side(c, 'plus')]
      if (shape === 'tall') sides.reverse()
      return [el('head', glyph(c), text('name', c.label)), el('seesaw', ...sides)]
    },
    label: (c, shape) => [el('title', glyph(c), text('name', c.label), shape === 'bay' && el('rule'))],
    image: (c) => {
      const img = picture(c.image)
      return img ? [img] : [glyph(c) || el('glyph', icon('image')), text('name', c.label)]
    },
    gauge,
    readout,
    lamp: (c) => [el('lens', glyph(c), text('name', c.label))],
    rotary,
    slider,
    switch: threeWay,
    guarded,
    timer,
  }

  function shapeOf({ type, w, h }) {
    if (type === 'label') return h >= 88 ? 'bay' : 'plain'
    if (type === 'gauge') return w >= h * 1.45 ? 'wide' : h >= w * 1.3 ? 'tall' : 'square'
    if (type === 'readout') return h >= 64 ? 'square' : w < 150 ? 'mini' : 'low'
    if (type === 'lamp') return w >= h * 1.75 ? 'wide' : 'square'
    if (h >= 180 && h >= w * 1.6) return 'tall'
    if (w >= Math.max(130, h * 1.75) && h >= 48) return type === 'rocker' && h < 92 ? 'low' : 'wide'
    if (
      Math.min(w, h) < (['toggle', 'rocker', 'rotary', 'slider', 'switch', 'timer'].includes(type) ? 76 : 60)
    )
      return 'mini'
    return 'square'
  }

  // Hardware that shares its plate with a caption, in panel pixels.
  function instrumentSizes({ type, w, h, label, icon, image, field }, shape) {
    const short = Math.min(w, h)
    const mark = icon || image ? 2 : 0
    const line = (width, size) => {
      const text = fitLine(label.length + mark, width, size)
      return { text, icon: text * 1.3 }
    }
    if (type === 'gauge') {
      if (shape === 'square') return { text: fitText(label, short * 0.46, short * 0.068), icon: 0 }
      const text =
        shape === 'wide' ? fitText(label, w * 0.4 - 36, h * 0.13) : fitText(label, w - 24, h * 0.07)
      return { text, icon: text * 1.3 }
    }
    if (type === 'readout') return shape === 'low' ? line(w * 0.36, h * 0.3) : line((w - 30) * 0.7, h * 0.15)
    if (type === 'lamp') {
      const iconSize = clamp(14, short * (shape === 'wide' ? 0.5 : 0.36), 64)
      const room = w - 22 - (mark && shape === 'wide' ? iconSize + 10 : 0)
      return { text: fitText(label, room, short * (mark && shape !== 'wide' ? 0.18 : 0.3)), icon: iconSize }
    }
    if (type === 'timer') {
      const key = shape === 'wide' ? 0 : (w - 22) / 2
      const word = key >= 84 && h >= 120 ? clamp(10, (key - 46) / 3.9, 18) : 0
      return { ...line((shape === 'wide' ? w * 0.6 : w) - 34, short * 0.13), word }
    }
    if (type === 'guarded') {
      const text =
        shape === 'wide' ? fitText(label, w * 0.5 - 26, h * 0.2) : fitText(label, w - 20, short * 0.15)
      return { text: shape === 'mini' ? 10 : text, icon: clamp(14, short * 0.26, 52) }
    }

    // Rotary, slider and switch.
    if (shape === 'mini') return { text: 10, icon: 14, knob: Math.min(h - 8, (w - 8) * 0.62) }
    if (shape === 'wide') {
      const text = fitText(label, w * 0.36 - 18, h * 0.17)
      return { text, icon: text * 1.4, num: clamp(12, h * 0.2, 34), knob: Math.min(h - 22, w * 0.6 * 0.56) }
    }
    const beside = field && w >= 176
    const { text, icon: size } = line(beside ? (w - 20) * 0.52 : w - 20, short * 0.13)
    const num = field ? clamp(12, short * 0.14, 30) : 0
    const head = beside ? Math.max(text, num) * 1.3 : (text + num) * 1.25
    const room = h - 26 - head
    return {
      text,
      icon: size,
      num,
      beside,
      knob: shape === 'tall' ? Math.min(w - 26, room * 0.46) : Math.min(room - 6, (w - 16) * 0.56),
    }
  }

  function sizes(control, shape) {
    const { type, w, h, label } = control
    const short = Math.min(w, h)
    if (!['button', 'hold', 'toggle', 'rocker', 'label', 'image'].includes(type))
      return instrumentSizes(control, shape)
    if (type === 'label') {
      const size = shape === 'bay' ? 15 : clamp(10, h * 0.5, 40)
      return { text: size, icon: size * 1.25 }
    }
    if (shape === 'mini') return { text: fitText(label, w - 14, h * 0.3), icon: short * 0.5 }
    if (shape === 'low') {
      const iconSize = h * 0.4
      return { text: fitText(label, w * 0.5 - iconSize - 18, h * 0.24), icon: iconSize }
    }
    if (shape === 'wide') {
      const iconSize = clamp(16, h * (type === 'rocker' ? 0.26 : 0.46), 60)
      const room = type === 'rocker' ? w - iconSize - 34 : w - iconSize - (type === 'button' ? 52 : 92)
      return { text: fitText(label, room, h * 0.24), icon: iconSize }
    }
    if (type === 'rocker' && shape === 'square') {
      const iconSize = clamp(16, short * 0.22, 40)
      return { text: fitText(label, w - iconSize - 34, short * 0.16), icon: iconSize }
    }
    return {
      text: fitText(label, w - 22, short * 0.17),
      icon: clamp(16, short * (shape === 'tall' ? 0.44 : 0.37), 72),
    }
  }

  const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

  function luminance(rgb) {
    const [r, g, b] = rgb.map((v) => (v <= 10 ? v / 3295 : ((v / 255 + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }

  // Darkens a lamp colour until it can be read as ink on a light surface.
  function inkFor(rgb) {
    let ink = rgb
    while (luminance(ink) > 0.16) ink = ink.map((v) => Math.floor(v * 0.9))
    return ink
  }

  function drawControl(control, theme, ground) {
    const { type } = control
    const shape = shapeOf(control)
    const hidden = control.transparent && PRESS.includes(type)
    const node = document.createElement('div')
    node.className = `control control-${type} shape-${shape}${hidden ? ' transparent' : ''}`
    node.dataset.id = control.id

    const { style } = node
    style.left = `${control.x}px`
    style.top = `${control.y}px`
    style.width = `${control.w}px`
    style.height = `${control.h}px`

    const light = type === 'label' ? ground === 'light' : theme === 'paper'
    let rgb = channels(HEX.test(control.color) ? control.color : '#5ce5bc')
    if (theme === 'night') rgb = rgb.map((v) => Math.round(v * 0.72))
    const size = sizes(control, shape)
    style.setProperty('--c', `rgb(${rgb.join(',')})`)
    style.setProperty('--rgb', rgb.join(','))
    style.setProperty('--on', `rgb(${(light ? inkFor(rgb) : rgb).join(',')})`)
    style.setProperty('--legend', luminance(rgb) > 0.2 ? '#0a0d0e' : '#fff')
    style.setProperty('--text', `${size.text}px`)
    style.setProperty('--icon', `${Math.round(size.icon)}px`)
    if (size.num) style.setProperty('--num', `${Math.round(size.num)}px`)
    if (size.knob) style.setProperty('--knob', `${Math.max(16, Math.round(size.knob))}px`)
    if (size.word) style.setProperty('--word', `${Math.floor(size.word)}px`)
    if (size.beside) node.classList.add('beside-value')

    if (GROUPS.includes(type)) node.setAttribute('role', 'group')
    else if (type === 'switch') node.setAttribute('role', 'radiogroup')
    else if (DIALS.includes(type)) node.setAttribute('role', 'img')
    if (PRESS.includes(type)) {
      node.setAttribute('role', 'button')
      node.tabIndex = 0
    }
    if (type !== 'label') node.setAttribute('aria-label', control.label)
    if (type === 'guarded') {
      node.setAttribute('aria-label', `${control.label}, press and hold`)
      style.setProperty('--guard-ms', `${clamp(350, control.guardMs || 900, 3000)}ms`)
    }

    const view = {}
    const parts = hidden ? [type === 'guarded' && el('fuse')] : faces[type](control, shape, view, size)
    node.append(el('face', ...parts))
    if (view.show) views.set(node, view.show)
    return node
  }

  // What a screen reader hears for a control that shows a live value.
  function spoken(control, value, lit, unknown) {
    if (unknown) return `${control.label}, no data`
    if (control.type === 'lamp') return `${control.label}, ${lit ? 'on' : 'off'}`
    const unit = control.unit ?? window.Dashboard.fields[control.field]?.unit
    return `${control.label}, ${read(control, value)}${unit ? ` ${unit}` : ''}`
  }

  function refresh(node, control, frame) {
    const { type, field, threshold } = control
    const { values } = frame
    const value = values[field]
    const mark = (name, on) => node.classList.toggle(name, Boolean(on))
    const matched = Boolean(threshold) && window.Dashboard.matches(threshold, values)
    const ruled = window.Dashboard.lampRule(control)
    const state = field ? window.Dashboard.feedback(control, values) : null
    const lit = ruled ? matched : state === true
    const metered = ['gauge', 'readout'].includes(type)
    const unknown = ruled
      ? !Number.isFinite(values[threshold.field])
      : (field || metered || type === 'lamp') && !Number.isFinite(value)
    const pressed = frame.active.includes(control.id)

    // A linked toggle follows the simulator, never the last tap.
    mark('active', type === 'toggle' && field ? lit : pressed)
    mark('linked', field)
    mark('lit', lit)
    mark('unknown', unknown)
    mark('alert', matched && threshold.effect !== 'hide')
    mark('concealed', matched && threshold.effect === 'hide')
    mark('pending', frame.pending.includes(control.id))
    const flashing = matched && threshold.effect === 'flash'
    if (flashing && !node.classList.contains('flash'))
      node.style.setProperty('--phase', `${-Math.round(performance.now() % 1000)}ms`) // all lamps flash together
    mark('flash', flashing)

    if (type === 'toggle' || (field && PRESS.includes(type)))
      attribute(node, 'aria-pressed', unknown ? 'mixed' : type === 'toggle' && !field ? pressed : lit)
    else if (metered || type === 'lamp' || (field && ['rotary', 'slider'].includes(type)))
      attribute(node, 'aria-label', spoken(control, value, lit, unknown))
    views.get(node)?.(value, frame, node)
  }

  window.updatePanel = (element, page, frame) => {
    const { values, active, positions, timers, pending } = frame || {}
    const current = {
      values: values || {},
      active: active || [],
      positions: positions || {},
      timers: timers || {},
      pending: pending || [],
    }
    const controls = new Map(page.controls.map((control) => [control.id, control]))
    for (const node of element.children) {
      const control = controls.get(node.dataset.id)
      if (control) refresh(node, control, current)
    }
  }

  let fontId = 0
  window.drawPanel = (element, panel, page) => {
    const theme = panel.theme || 'graphite'
    const ground = luminance(channels(panel.background)) > 0.3 ? 'light' : 'dark'
    element.classList.add('panel-surface')
    Object.assign(element.dataset, { theme, ground, font: panel.font || 'inter' })
    element.style.backgroundColor = panel.background
    const wallpaper = picture(panel.wallpaper)
    if (wallpaper) wallpaper.className = 'wallpaper'
    element.replaceChildren(
      ...(wallpaper ? [wallpaper] : []),
      ...page.controls.map((control) => drawControl(control, theme, ground)),
    )
    element.style.fontFamily = ''
    if (panel.fontFile) {
      // An inline style lives only as long as its panel. User-supplied names never enter CSS.
      const name = 'TouchdownPanel' + ++fontId
      const css = document.createElement('style')
      css.textContent =
        '@font-face{font-family:' +
        name +
        ';src:url(data:font/woff2;base64,' +
        panel.fontFile.data +
        ') format("woff2");font-display:swap}'
      element.append(css)
      element.style.fontFamily = name + ', Inter, sans-serif'
    }
    window.updatePanel(element, page)
  }

  const mac = /Mac|iPhone|iPad/.test(navigator.platform)
  const keyNames = {
    Control: 'Ctrl',
    Alt: mac ? 'Option' : 'Alt',
    Meta: mac ? 'Cmd' : 'Win',
    Escape: 'Esc',
    ArrowLeft: '←',
    ArrowRight: '→',
    ArrowUp: '↑',
    ArrowDown: '↓',
    PageUp: 'Page Up',
    PageDown: 'Page Down',
    Minus: '-',
    Equal: '=',
    BracketLeft: '[',
    BracketRight: ']',
    Backslash: '\\',
    Semicolon: ';',
    Quote: "'",
    Comma: ',',
    Period: '.',
    Slash: '/',
    Backquote: '`',
    NumpadAdd: 'Num +',
    NumpadSubtract: 'Num -',
    NumpadMultiply: 'Num *',
    NumpadDivide: 'Num /',
    NumpadDecimal: 'Num .',
  }

  window.chordText = (keys) =>
    keys?.length
      ? keys
          .map((key) => keyNames[key] || key.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num '))
          .join(' + ')
      : 'Unassigned'
})()
