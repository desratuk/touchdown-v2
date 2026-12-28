// Geometry uses panel units. Move the whole selection by one clamped delta so that
// hitting a panel edge never changes the spacing between controls.
;(() => {
  function bounds(items) {
    const x = Math.min(...items.map((c) => c.x)),
      y = Math.min(...items.map((c) => c.y))
    return {
      x,
      y,
      w: Math.max(...items.map((c) => c.x + c.w)) - x,
      h: Math.max(...items.map((c) => c.y + c.h)) - y,
    }
  }
  function move(items, panel, dx, dy) {
    const box = bounds(items)
    dx = Math.max(-box.x, Math.min(panel.width - box.x - box.w, Math.round(dx)))
    dy = Math.max(-box.y, Math.min(panel.height - box.y - box.h, Math.round(dy)))
    for (const c of items) {
      c.x += dx
      c.y += dy
    }
  }
  function resize(items, panel, w, h) {
    const box = bounds(items)
    const sx = Math.min((panel.width - box.x) / box.w, Math.max(w / box.w, ...items.map((c) => 32 / c.w)))
    const sy = Math.min((panel.height - box.y) / box.h, Math.max(h / box.h, ...items.map((c) => 32 / c.h)))
    for (const c of items) {
      const right = box.x + Math.round((c.x + c.w - box.x) * sx)
      const bottom = box.y + Math.round((c.y + c.h - box.y) * sy)
      c.x = box.x + Math.round((c.x - box.x) * sx)
      c.y = box.y + Math.round((c.y - box.y) * sy)
      c.w = right - c.x
      c.h = bottom - c.y
    }
  }
  function align(items, axis, fraction) {
    const size = axis === 'x' ? 'w' : 'h'
    const box = bounds(items)
    for (const c of items) c[axis] = box[axis] + Math.round((box[size] - c[size]) * fraction)
  }
  function distribute(items, axis) {
    if (items.length < 3) return false
    const size = axis === 'x' ? 'w' : 'h'
    const box = bounds(items)
    const order = [...items].sort((a, b) => a[axis] - b[axis])
    const gap = (box[size] - items.reduce((sum, c) => sum + c[size], 0)) / (items.length - 1)
    if (gap < 0) return false
    let start = box[axis]
    for (const c of order) {
      c[axis] = Math.round(start)
      start += c[size] + gap
    }
    return true
  }
  function copyControls(items) {
    const groups = new Map()
    return structuredClone(items).map((c) => {
      c.id = crypto.randomUUID()
      if (c.group) {
        if (!groups.has(c.group)) groups.set(c.group, crypto.randomUUID())
        c.group = groups.get(c.group)
      }
      return c
    })
  }
  function copyPanel(panel) {
    const result = {
      ...panel,
      id: crypto.randomUUID(),
      pages: panel.pages.map((pg) => ({
        ...pg,
        id: crypto.randomUUID(),
        controls: copyControls(pg.controls),
      })),
    }
    if (panel.rules)
      result.rules = panel.rules.map((rule) => ({
        ...rule,
        pageId: result.pages[panel.pages.findIndex((pg) => pg.id === rule.pageId)].id,
      }))
    return result
  }
  const api = { bounds, move, resize, align, distribute, copyControls, copyPanel }
  if (typeof module !== 'undefined') module.exports = api
  else window.Arrange = api
})()
