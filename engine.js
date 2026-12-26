// Milliseconds. A pulse spans a few frames so games that poll the keyboard see it.
// The gap separates two presses of the same key.
const PULSE = 50,
  GAP = 30,
  REPEAT_DELAY = 400,
  REPEAT_EVERY = 120,
  WATCH = 100

class Engine {
  constructor({ profile, target, native, onState, onError }) {
    Object.assign(this, { target, native, onState, onError })
    this.controls = new Map(
      profile.panels
        .flatMap((p) => p.pages)
        .flatMap((p) => p.controls)
        .map((c) => [c.id, c]),
    )
    this.presses = [] // fingers currently down: {client,control,side,keys,timer}, keys only for hold
    this.queue = [] // taps waiting for the current pulse: {client,control,side}
    this.pulse = null // tap being played: {client,keys,timer}
    this.held = new Map() // key -> number of chords using it
    this.on = new Set() // ids of toggles that are on
    this.last = ''
    this.watch = setInterval(() => this.check(), WATCH)
  }

  down(client, id, side = '') {
    const control = this.controls.get(id)
    if (!control || control.type === 'label' || control.type === 'image' || this.find(client, id, side))
      return
    const press = { client, control, side, keys: [] }
    if (control.type === 'hold') {
      if (!this.ready(client) || !this.press(control.keys, client)) return
      press.keys = control.keys
      this.presses.push(press)
    } else {
      this.presses.push(press)
      if (control.type === 'rocker') this.repeat(press, REPEAT_DELAY)
      this.tap(press)
    }
    this.changed()
  }

  up(client, id, side = '') {
    const press = this.find(client, id, side)
    if (!press) return
    this.drop(press)
    this.changed()
  }

  // A tap already being played finishes by itself. Waiting taps are discarded.
  release(client) {
    this.queue = this.queue.filter((tap) => tap.client !== client)
    this.presses.filter((press) => press.client === client).forEach((press) => this.drop(press))
    this.changed()
  }

  close() {
    this.closed = true
    this.controls.clear() // later down() calls find nothing
    this.on.clear()
    this.clear()
    if (!this.held.size) clearInterval(this.watch)
  }

  active() {
    const pressed = this.presses.filter((p) => p.control.type !== 'toggle').map((p) => p.control.id)
    return [...new Set([...this.on, ...pressed])]
  }

  find(client, id, side) {
    return this.presses.find((p) => p.client === client && p.control.id === id && p.side === side)
  }

  drop(press) {
    clearTimeout(press.timer)
    this.presses = this.presses.filter((p) => p !== press)
    this.unpress(press.keys, press.client)
  }

  clear() {
    this.queue = []
    if (this.pulse) {
      clearTimeout(this.pulse.timer)
      this.unpress(this.pulse.keys, this.pulse.client)
      this.pulse = null
    }
    this.presses.forEach((press) => this.drop(press))
    this.changed()
  }

  changed() {
    const ids = this.active(),
      next = ids.join()
    if (next === this.last) return
    this.last = next
    this.onState(ids)
  }

  // Reschedule first: tap() may lose focus and cancel this timer.
  repeat(press, delay) {
    press.timer = setTimeout(() => {
      this.repeat(press, REPEAT_EVERY)
      if (!this.queue.length) this.tap(press)
    }, delay)
  }

  // Taps play one at a time so chords from different fingers do not mix.
  tap({ client, control, side }) {
    this.queue.push({ client, control, side })
    this.next()
  }

  next() {
    while (!this.pulse && this.queue.length) {
      const { client, control, side } = this.queue.shift()
      if (!this.ready(client)) return
      const toggle = control.type === 'toggle',
        wasOn = this.on.has(control.id)
      const alt = control.type === 'rocker' ? side === 'plus' : toggle && wasOn && control.altKeys.length > 0
      const keys = alt ? control.altKeys : control.keys
      if (!this.press(keys, client)) continue
      if (toggle) this.on[wasOn ? 'delete' : 'add'](control.id)
      const pulse = (this.pulse = { client, keys })
      pulse.timer = setTimeout(() => {
        this.unpress(keys, client)
        pulse.keys = []
        pulse.timer = setTimeout(() => {
          this.pulse = null
          this.next()
        }, GAP)
      }, PULSE)
      this.changed()
    }
  }

  // True when keys may be sent. Otherwise releases everything and tells everyone affected.
  ready(...clients) {
    let message = 'The target app is not in front'
    try {
      if (!this.target || this.native.foreground() === this.target) return true
    } catch (error) {
      message = error.message
    }
    const affected = new Set([...clients, ...[...this.presses, ...this.queue].map((p) => p.client)])
    this.clear()
    affected.forEach((client) => this.onError(client, message))
    return false
  }

  check() {
    for (const [key, count] of [...this.held].reverse()) if (!count) this.lift(key)
    if (this.closed && !this.held.size) clearInterval(this.watch)
    if (this.presses.length || this.pulse) this.ready()
  }

  press(keys, client) {
    for (const [i, key] of keys.entries()) {
      const count = this.held.get(key) || 0
      try {
        if (!count && this.target) this.native.send(this.target, key, true)
      } catch (error) {
        this.unpress(keys.slice(0, i), client)
        this.onError(client, error.message)
        return false
      }
      this.held.set(key, count + 1)
    }
    return true
  }

  unpress(keys, client) {
    for (const key of [...keys].reverse()) {
      const count = this.held.get(key) - 1
      this.held.set(key, count)
      if (count) continue
      const error = this.lift(key)
      if (error) this.onError(client, error.message)
    }
  }

  // A key the system refuses to release stays in held with count 0, and check() retries it.
  lift(key) {
    try {
      if (this.target) this.native.send(this.target, key, false)
      this.held.delete(key)
    } catch (error) {
      return error
    }
  }
}

module.exports = Engine
