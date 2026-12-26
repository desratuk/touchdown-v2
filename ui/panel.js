/* Shared panel renderer: used by the desktop builder and the remote. */
;(() => {
  const DATA_IMAGE = /^data:image\/(png|jpeg|webp);base64,/
  const HEX = /^#[0-9a-f]{6}$/i
  const clamp = (min, value, max) => Math.max(min, Math.min(max, value))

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

  function side(control, name) {
    const plus = name === 'plus'
    const node = el('side', icon(plus ? 'plus' : 'minus'))
    node.dataset.side = name
    node.setAttribute('role', 'button')
    node.setAttribute('aria-label', `${control.label} ${name}`)
    return node
  }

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
  }

  function shapeOf({ type, w, h }) {
    if (type === 'label') return h >= 88 ? 'bay' : 'plain'
    if (h >= 180 && h >= w * 1.6) return 'tall'
    if (w >= Math.max(130, h * 1.75) && h >= 48) return type === 'rocker' && h < 92 ? 'low' : 'wide'
    if (Math.min(w, h) < (type === 'toggle' || type === 'rocker' ? 76 : 60)) return 'mini'
    return 'square'
  }

  function sizes(control, shape) {
    const { type, w, h, label } = control
    const short = Math.min(w, h)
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

  function drawControl(control) {
    const shape = shapeOf(control)
    const node = document.createElement('div')
    node.className = `control control-${control.type} shape-${shape}`
    node.dataset.id = control.id

    const { style } = node
    style.left = `${control.x}px`
    style.top = `${control.y}px`
    style.width = `${control.w}px`
    style.height = `${control.h}px`

    const color = HEX.test(control.color) ? control.color : '#5ce5bc'
    const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))
    const size = sizes(control, shape)
    style.setProperty('--c', color)
    style.setProperty('--rgb', rgb.join(','))
    style.setProperty('--text', `${size.text}px`)
    style.setProperty('--icon', `${Math.round(size.icon)}px`)

    if (control.type === 'rocker') node.setAttribute('role', 'group')
    else if (control.type === 'image') node.setAttribute('role', 'img')
    else if (control.type !== 'label') node.setAttribute('role', 'button')
    if (control.type !== 'label') node.setAttribute('aria-label', control.label)

    node.append(el('face', ...faces[control.type](control, shape)))
    return node
  }

  window.drawPanel = (element, panel, page) => {
    element.classList.add('panel-surface')
    element.style.backgroundColor = panel.background
    element.replaceChildren(...page.controls.map(drawControl))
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
