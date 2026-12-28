const { feedback, matches } = require('./ui/dashboard')

// Milliseconds. A pulse spans a few frames so games that poll the keyboard see it.
// The gap separates two presses of the same key.
const PULSE = 50,
  GAP = 30,
  REPEAT_DELAY = 400,
  REPEAT_EVERY = 120,
  WATCH = 100,
  GUARD = 900,
  ANSWER = 2000, // a command without a result by then has failed
  CONFIRM = 5000, // a linked field that stands still this long did not react
  CONFIRM_MAX = 30000 // gear and flaps keep moving for a while

// Taps one client may have waiting on one control, so a fast swipe does not keep stepping afterwards.
const WAITING = 4
const display = ['label', 'image', 'gauge', 'readout', 'lamp']
const stepped = ['rocker', 'rotary', 'slider']

class Engine {
  // command(name) runs a simulator command, values() returns current telemetry. Without them, controls
  // that need them report an error. onAction only hears about actions that were really performed, which
  // for a command can be after its client has left.
  constructor({
    profile,
    target,
    native,
    onState,
    onError,
    command,
    keyboard = true,
    values = () => ({}),
    onAction = () => {},
  }) {
    Object.assign(this, { target, native, onState, onError, command, keyboard, values, onAction })
    this.controls = new Map(
      profile.panels
        .flatMap((p) => p.pages)
        .flatMap((p) => p.controls)
        .map((c) => [c.id, c]),
    )
    this.presses = [] // fingers currently down: {client,control,side,keys,timer,done}, keys only for hold
    this.queue = [] // taps waiting for the current pulse: {press,repeat}
    this.pulse = null // tap being played: {client,keys,timer}
    this.held = new Map() // key -> number of chords using it
    this.on = new Set() // ids of toggles that are on, except those linked to a field
    this.positions = new Map() // switch id -> side last selected
    this.pending = new Map() // toggle id -> {client,expected,reading,until,limit} awaiting telemetry
    this.timers = new Map() // stopwatch id -> {elapsed,since}, since is null while paused
    this.last = this.summary()
    this.watch = setInterval(() => this.check(), WATCH)
  }

  hidden({ threshold }) {
    return threshold?.effect === 'hide' && matches(threshold, this.values())
  }

  down(client, id, side = '') {
    const control = this.controls.get(id)
    if (!control || display.includes(control.type) || this.hidden(control) || this.find(client, id, side))
      return
    if (control.type === 'timer') return this.stopwatch(client, control, side)
    const press = { client, control, side, keys: [] }
    let action
    try {
      action = this.action(press)
    } catch (error) {
      return this.onError(client, error.message)
    }
    if (control.type === 'hold' && !action.command) {
      if (!this.ready(client) || !this.press(action.keys, client)) return
      press.keys = action.keys
      this.presses.push(press)
      this.performed(press, action)
    } else if (control.type === 'guarded') {
      if (!this.ready(client)) return
      this.presses.push(press)
      press.timer = setTimeout(() => this.tap(press), control.guardMs ?? GUARD)
    } else {
      this.presses.push(press)
      if (stepped.includes(control.type)) this.repeat(press, REPEAT_DELAY)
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
    this.queue = this.queue.filter((tap) => tap.press.client !== client)
    this.presses.filter((press) => press.client === client).forEach((press) => this.drop(press))
    this.changed()
  }

  close() {
    this.closed = true
    this.controls.clear() // later down() calls find nothing
    for (const state of [this.on, this.positions, this.pending, this.timers]) state.clear()
    this.clear()
    if (!this.held.size) clearInterval(this.watch)
  }

  // A guarded control only counts once its action was performed.
  active() {
    const pressed = this.presses
      .filter((p) => p.control.type !== 'toggle' && (p.control.type !== 'guarded' || p.done))
      .map((p) => p.control.id)
    return [...new Set([...this.on, ...pressed])]
  }

  frame() {
    const now = Date.now()
    return {
      active: this.active(),
      positions: Object.fromEntries(this.positions),
      pending: [...this.pending.keys()],
      timers: Object.fromEntries(
        [...this.timers].map(([id, { elapsed, since }]) => [
          id,
          { elapsed: since === null ? elapsed : elapsed + now - since, running: since !== null },
        ]),
      ),
    }
  }

  find(client, id, side) {
    return this.presses.find((p) => p.client === client && p.control.id === id && p.side === side)
  }

  drop(press) {
    clearTimeout(press.timer)
    this.presses = this.presses.filter((p) => p !== press)
    this.queue = this.queue.filter((tap) => !tap.repeat || tap.press !== press)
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

  // Everything in frame() except the running time, which displays advance themselves.
  summary() {
    return JSON.stringify([this.active(), [...this.positions], [...this.pending.keys()], [...this.timers]])
  }

  changed() {
    const next = this.summary()
    if (next === this.last) return
    this.last = next
    this.onState(this.active())
  }

  // Stopwatches live on the host only, so they work whatever app is in front.
  stopwatch(client, control, side) {
    const now = Date.now(),
      { elapsed, since } = this.timers.get(control.id) || { elapsed: 0, since: null }
    if (side === 'reset') this.timers.delete(control.id)
    else if (since === null) this.timers.set(control.id, { elapsed, since: now })
    else this.timers.set(control.id, { elapsed: elapsed + now - since, since: null })
    this.onAction(client, control, side, { keys: [], command: undefined })
    this.changed()
  }

  // What a press does right now, or an error to show. A command never falls back to the shortcut.
  action({ control, side }) {
    const name = control.label || control.type
    let alt = side === 'plus',
      expected
    if (control.type === 'toggle') {
      if (this.pending.has(control.id)) throw Error('Still waiting for the game to confirm ' + name)
      const on = control.field ? feedback(control, this.values()) : this.on.has(control.id)
      if (on === null) throw Error('No live data for ' + name)
      alt = on && (control.altCommand || control.altKeys.length > 0)
      expected = !on
    }
    const [keys, command] =
      side === 'center'
        ? [control.centerKeys, control.centerCommand]
        : alt
          ? [control.altKeys, control.altCommand]
          : [control.keys, control.command]
    if (command && !this.command) throw Error('Simulator commands are not available for ' + name)
    if (!command && !keys?.length) throw Error('No shortcut assigned to ' + name)
    if (!command && !this.keyboard) throw Error('Keyboard output is off for this broadcast.')
    return { keys: command ? [] : keys, command: command || undefined, expected }
  }

  performed(press, { keys, command, expected }) {
    const { client, control, side } = press
    press.done = true
    if (control.type === 'switch') this.positions.set(control.id, side)
    if (control.type === 'toggle') {
      if (control.field) {
        const now = Date.now()
        this.pending.set(control.id, {
          client,
          expected,
          reading: this.values()?.[control.field],
          until: now + CONFIRM,
          limit: now + CONFIRM_MAX,
        })
      } else this.on[expected ? 'add' : 'delete'](control.id)
    }
    this.onAction(client, control, side, { keys, command })
    this.changed()
  }

  // Reschedule first: tap() may lose focus and cancel this timer.
  repeat(press, delay) {
    press.timer = setTimeout(() => {
      this.repeat(press, REPEAT_EVERY)
      if (!this.queue.length) this.tap(press, true)
    }, delay)
  }

  // Taps play one at a time so chords from different fingers do not mix.
  tap(press, repeat = false) {
    const waiting = this.queue.filter(
      (t) => t.press.client === press.client && t.press.control === press.control,
    )
    if (waiting.length < WAITING) this.queue.push({ press, repeat })
    this.next()
  }

  next() {
    while (!this.pulse && this.queue.length) {
      const { press } = this.queue.shift(),
        { client } = press
      if (this.hidden(press.control)) continue
      if (!this.ready(client)) return
      let action
      try {
        action = this.action(press)
      } catch (error) {
        this.onError(client, error.message)
        continue
      }
      if (action.command) return this.run(press, action)
      const { keys } = action
      if (!this.press(keys, client)) {
        clearTimeout(press.timer) // do not repeat the error
        continue
      }
      const pulse = (this.pulse = { client, keys })
      pulse.timer = setTimeout(() => {
        this.unpress(keys, client)
        pulse.keys = []
        pulse.timer = setTimeout(() => {
          this.pulse = null
          this.next()
        }, GAP)
      }, PULSE)
      this.performed(press, action)
    }
  }

  // The next tap waits for the result, so a slow simulator never receives a burst. A failure also
  // discards the taps that were waiting for it, because they are stale by then.
  run(press, action) {
    const pulse = (this.pulse = { client: press.client, keys: [] })
    const finish = (message) => {
      if (pulse.finished || this.closed) return
      pulse.finished = true
      clearTimeout(pulse.timer)
      if (message) {
        const affected = new Set([press.client, ...this.queue.map((tap) => tap.press.client)])
        this.queue = []
        clearTimeout(press.timer)
        affected.forEach((client) => this.onError(client, message))
      } else this.performed(press, action)
      if (this.pulse !== pulse) return
      this.pulse = null
      this.next()
    }
    pulse.timer = setTimeout(() => finish('The simulator did not respond'), ANSWER)
    new Promise((resolve) => resolve(this.command(action.command))).then(
      () => finish(),
      (error) => finish(error?.message || 'The simulator rejected the command'),
    )
  }

  // True when keys may be sent. Otherwise releases everything and tells everyone affected.
  ready(...clients) {
    let message = 'The target app is not in front'
    try {
      if (!this.target || this.native.foreground() === this.target) return true
    } catch (error) {
      message = error.message
    }
    const presses = [...this.presses, ...this.queue.map((tap) => tap.press)]
    const affected = new Set([...clients, ...presses.map((p) => p.client)])
    this.clear()
    affected.forEach((client) => this.onError(client, message))
    return false
  }

  check() {
    for (const [key, count] of [...this.held].reverse()) if (!count) this.lift(key)
    if (this.closed && !this.held.size) clearInterval(this.watch)
    if (this.presses.length || this.pulse) this.ready()
    // A rule can hide a control while a finger is still down or a tap is queued.
    if (this.queue.length) this.queue = this.queue.filter(({ press }) => !this.hidden(press.control))
    for (const press of this.presses) {
      if (!this.hidden(press.control)) continue
      this.drop(press)
      this.changed()
    }
    if (this.pending.size) this.confirm()
  }

  confirm() {
    const values = this.values(),
      now = Date.now()
    for (const [id, wait] of this.pending) {
      const control = this.controls.get(id),
        reading = values?.[control.field]
      if (reading !== wait.reading) {
        wait.reading = reading
        wait.until = Math.min(now + CONFIRM, wait.limit)
      }
      const confirmed = feedback(control, values) === wait.expected
      if (!confirmed && now < wait.until) continue
      this.pending.delete(id)
      if (!confirmed) this.onError(wait.client, 'The game did not confirm ' + (control.label || control.type))
    }
    this.changed()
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
