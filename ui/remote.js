'use strict'
{
  const $ = (id) => document.getElementById(id)
  const app = $('app')
  const stage = $('stage')
  const surface = $('surface')
  const WHOLE = ['button', 'hold', 'toggle', 'guarded'] // pressed anywhere on the control
  const STEPPED = ['rocker', 'rotary', 'slider'] // minus and plus sides, lit only while pressed
  const SIDED = [...STEPPED, 'switch', 'timer']
  const MAX_ZOOM = 6

  // The URL fragment holds the token, panel and page, so a refresh, bookmark or
  // duplicated tab comes back to the same place.
  let link = new URLSearchParams(location.hash.slice(1))
  let profile = null
  let panel = null
  let page = null
  let source = 'none'
  let deviceName = ''
  let simulation = false

  // Lets the host recognise this device next time. crypto.randomUUID needs HTTPS, this does not.
  function deviceKey() {
    let key
    try {
      key = localStorage.getItem('touchdown-device')
    } catch {}
    if (/^[\w-]{8,64}$/.test(key)) return key
    key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join(
      '',
    )
    try {
      localStorage.setItem('touchdown-device', key)
    } catch {}
    return key
  }
  const identity = deviceKey() // kept in memory too, for browsers that block site data

  function remember() {
    link.set('panel', panel.id)
    link.set('page', page.id)
    saveLink()
  }

  const saveLink = () => history.replaceState(null, '', '#' + link)

  // ---- Connection ----

  let socket = null
  let live = false // joined, and presses reach the host
  let rejected = false // the host refused this link, so retrying is pointless
  let attempts = 0
  let retryTimer
  let joinTimer

  function send(message) {
    if (live && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message))
  }

  function notice(title, text, canRetry) {
    $('notice').hidden = !title
    $('notice-title').textContent = title || ''
    $('notice-text').textContent = text || ''
    $('retry').hidden = !canRetry
  }

  function closeSocket() {
    clearTimeout(retryTimer)
    clearTimeout(joinTimer)
    const old = socket
    socket = null
    live = false
    app.classList.add('offline')
    dropHeld()
    syncReach()
    loseFrame()
    if (old) old.close()
  }

  function connect() {
    closeSocket()
    rejected = false
    if (!link.get('token')) {
      reject('Scan the code shown in Touchdown on your computer to connect this device.')
      return
    }
    if (!attempts) notice('Connecting', 'Looking for Touchdown on your computer.')
    const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws')
    socket = ws
    joinTimer = setTimeout(lost, 6000)
    ws.onopen = () => ws.send(JSON.stringify({ type: 'join', token: link.get('token'), deviceKey: identity }))
    ws.onmessage = (event) => {
      if (ws === socket) receive(JSON.parse(event.data))
    }
    ws.onclose = (event) => {
      if (ws !== socket) return
      if (event.code === 1008) reject(event.reason)
      else lost()
    }
  }

  function lost() {
    closeSocket()
    attempts++
    notice(
      'Reconnecting',
      'Controls are off until the connection returns. Check that Touchdown is still broadcasting and this device is on the same network.',
      true,
    )
    retryTimer = setTimeout(connect, Math.min(400 * 2 ** (attempts - 1), 4000))
  }

  function reject(reason) {
    closeSocket()
    rejected = true
    notice('Not connected', reason || 'Scan the code shown in Touchdown on your computer again.', true)
  }

  function receive(message) {
    if (message.type === 'ready') {
      clearTimeout(joinTimer)
      live = true
      attempts = 0
      profile = message.profile
      source = message.source || 'none'
      deviceName = message.deviceName || 'Device ' + message.device
      simulation = Boolean(message.simulation)
      showDevice()
      app.classList.remove('offline')
      notice()
      restore(message)
      known = null
      receiveFrame({ active: message.active, ...message.frame }, message.feed)
      start()
      keepAwake()
    } else if (message.type === 'frame') {
      receiveFrame(message.frame, message.feed)
    } else if (message.type === 'state') {
      frame.active = message.active
      render()
    } else if (message.type === 'named') {
      deviceName = message.name
      showDevice()
      toast('This device is now called ' + deviceName)
    } else if (message.type === 'identify') {
      identify()
    } else if (message.type === 'panel') {
      const target = findPanel(message.id)
      if (target && target === panel) showPicker(false)
      else if (target) openPanel(target)
    } else if (message.type === 'test') {
      const command = window.Dashboard.commands[message.command]
      toast(message.label + ' · ' + (message.timer || command?.label || window.chordText(message.keys)))
    } else if (message.type === 'error') {
      if (!live) return reject(message.message)
      // The host may have dropped a guarded press it cannot carry out. End it here too.
      for (const [key, item] of held) {
        if (item.control.type !== 'guarded' || item.done) continue
        item.refused = true
        lift(key)
      }
      toast(message.message)
    }
  }

  function showDevice() {
    $('device-id').textContent = deviceName + (simulation ? ' · Simulation' : '')
  }

  let identifyTimer
  function identify() {
    clearTimeout(identifyTimer)
    $('identify-name').textContent = deviceName
    $('identify-about').textContent = panel ? panel.name : ''
    $('identify').hidden = false
    identifyTimer = setTimeout(() => ($('identify').hidden = true), 4000)
    buzz([80, 60, 80])
  }

  // A dead Wi-Fi link can leave the socket looking open for minutes, so ask the
  // host for a small file and reconnect if it does not answer.
  async function checkAlive() {
    if (live && !document.hidden) {
      const ws = socket
      const abort = new AbortController()
      const timer = setTimeout(() => abort.abort(), 3000)
      try {
        await fetch('remote.css', { method: 'HEAD', cache: 'no-store', signal: abort.signal })
      } catch {
        if (ws === socket && !document.hidden) lost()
      }
      clearTimeout(timer)
    }
    setTimeout(checkAlive, 4000)
  }

  let wakeLock = null
  async function keepAwake() {
    // Browsers only allow this over HTTPS or localhost. The picker shows a tip otherwise.
    if (!navigator.wakeLock || document.hidden || (wakeLock && !wakeLock.released)) return
    try {
      wakeLock = await navigator.wakeLock.request('screen')
    } catch {
      $('sleep-tip').hidden = false
    }
  }

  // ---- Live state ----

  let frame = { values: {}, active: [], positions: {}, timers: {}, pending: [] }
  let received = 0 // when the frame arrived, to advance running stopwatches
  let known = null // last value seen for every field, so a gap in the data is not a change
  let turnTo = '' // page chosen by a rule, waiting until no control is held
  let ticker

  function receiveFrame(next, feed) {
    frame = { values: {}, active: [], positions: {}, timers: {}, pending: [], ...next }
    received = performance.now()
    const before = known
    known = { ...known, ...frame.values }
    // The first frame is the starting point. After that a page only turns when a rule becomes true,
    // so a page chosen by hand stays until then.
    if (before && panel) turnTo = window.Dashboard.pageFor(panel, before, known) || turnTo
    showFeed(feed)
    render()
    for (const [pointer, item] of held) {
      if (!item.element.classList.contains('concealed')) continue
      item.refused = true
      lift(pointer)
    }
    turnPage()
  }

  // Without a connection the readings are unknown and the stopwatches stop where they were.
  function loseFrame() {
    const timers = Object.fromEntries(
      Object.entries(timersNow()).map(([id, timer]) => [id, { ...timer, running: false }]),
    )
    frame = { ...frame, values: {}, timers }
    turnTo = ''
    showFeed()
    render()
  }

  function timersNow() {
    const passed = performance.now() - received
    return Object.fromEntries(
      Object.entries(frame.timers).map(([id, timer]) => [
        id,
        timer.running ? { ...timer, elapsed: timer.elapsed + passed } : timer,
      ]),
    )
  }

  function render() {
    clearTimeout(ticker)
    if (!page) return
    window.updatePanel(surface, page, { ...frame, timers: timersNow() })
    markHeld()
    showLevel()
    if (page.controls.some((control) => frame.timers[control.id]?.running)) ticker = setTimeout(render, 50)
  }

  function turnPage() {
    if (!turnTo || held.size) return
    const target = panel.pages.find((item) => item.id === turnTo)
    turnTo = ''
    if (!target || target === page) return
    openPage(target)
    toast('Switched to ' + target.name, 2000)
  }

  const FEED = { connected: 'Live', connecting: 'Waiting', disconnected: 'No data', error: 'No data' }
  let feedState = ''
  let feedDetail = ''
  function showFeed(feed) {
    const state = live && source !== 'none' ? feed?.state || 'connecting' : ''
    const detail = feed?.detail || ''
    if (state === feedState && detail === feedDetail) return
    const name = source === 'demo' ? 'Demo data' : window.Dashboard.sources[source]
    const wasConnected = feedState === 'connected'
    feedState = state
    feedDetail = detail
    $('feed').hidden = !state
    if (!state) return
    $('feed').dataset.state = source === 'demo' ? 'demo' : state
    $('feed-text').textContent = source === 'demo' ? 'Demo' : FEED[state]
    $('feed').title = [name, detail || FEED[state]].join(': ')
    $('feed').setAttribute('aria-label', $('feed').title)
    if (wasConnected && state !== 'connected') toast($('feed').title)
  }

  // ---- Panels and pages ----

  const findPanel = (id) => profile && profile.panels.find((item) => item.id === id)

  // A returning device asks for the panel it had last time. Later reconnects use the link again.
  function restore(message) {
    if (link.get('restore') !== '1') return
    if (findPanel(message.preferredPanelId)) {
      link.set('panel', message.preferredPanelId)
      link.set('page', message.preferredPageId || '')
    }
    link.delete('restore')
    saveLink()
  }

  function start() {
    const current = findPanel(link.get('panel'))
    const only = profile.panels.length === 1 && profile.panels[0]
    const pickerOpen = !$('picker').hidden
    if (current || only) {
      openPanel(current || only, link.get('page'))
      if (pickerOpen && panel) showPicker(true)
      return
    }
    panel = page = null
    surface.replaceChildren()
    $('tabs').replaceChildren()
    $('panel-name').textContent = 'Panels'
    $('adjust').disabled = true
    setAdjusting(false)
    showPicker(true)
  }

  function openPanel(next, pageId) {
    panel = next
    $('panel-name').textContent = panel.name
    document.title = panel.name + ' - Touchdown'
    stage.style.background = panel.background
    surface.style.width = panel.width + 'px'
    surface.style.height = panel.height + 'px'
    $('adjust').disabled = false
    $('tabs').replaceChildren(
      ...(panel.pages.length > 1 ? panel.pages : []).map((item) => {
        const tab = document.createElement('button')
        tab.type = 'button'
        tab.dataset.page = item.id
        tab.textContent = item.name
        return tab
      }),
    )
    setAdjusting(false)
    showPicker(false)
    layout()
    const aircraftPage = panel.rules?.find(
      (rule) => rule.field === 'aircraft' && window.Dashboard.matches(rule, frame.values),
    )?.pageId
    openPage(panel.pages.find((item) => item.id === (pageId || aircraftPage)) || panel.pages[0])
  }

  function openPage(next) {
    releaseAll()
    page = next
    turnTo = ''
    remember()
    send({ type: 'view', panelId: panel.id, pageId: page.id })
    window.drawPanel(surface, panel, page)
    render()
    for (const tab of $('tabs').children) {
      if (tab.dataset.page === page.id) {
        tab.setAttribute('aria-current', 'page')
        tab.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      } else tab.removeAttribute('aria-current')
    }
  }

  // Controls that cannot be used right now are also out of reach of the keyboard.
  const syncReach = () => (surface.inert = !live || adjusting || !$('picker').hidden)

  function showPicker(open) {
    if (open) {
      releaseAll()
      setAdjusting(false)
      drawPicker()
    }
    $('picker').hidden = !open
    $('panels').setAttribute('aria-expanded', open && Boolean(panel))
    syncReach()
  }

  function drawPicker() {
    $('picker-title').textContent = profile.panels.length ? 'Choose a panel' : 'No panels yet'
    $('profile').textContent = profile.panels.length
      ? profile.name
      : 'Add a panel in Touchdown on your computer, then start broadcasting again.'
    $('choices').replaceChildren(
      ...profile.panels.map((item) => {
        const choice = document.createElement('button')
        choice.type = 'button'
        choice.dataset.panel = item.id
        if (item === panel) choice.setAttribute('aria-current', 'true')

        const thumb = document.createElement('div')
        thumb.className = 'thumb'
        thumb.inert = true // its controls are only a picture here
        const preview = document.createElement('div')
        const scale = Math.min(132 / item.width, 88 / item.height)
        preview.style.cssText = `position:relative;width:${item.width}px;height:${item.height}px`
        preview.style.transform = `translate(${(132 - item.width * scale) / 2}px, ${(88 - item.height * scale) / 2}px) scale(${scale})`
        window.drawPanel(preview, item, item.pages[0])
        window.updatePanel(preview, item.pages[0], frame)
        thumb.append(preview)

        const about = document.createElement('span')
        about.className = 'about'
        const name = document.createElement('b')
        name.textContent = item.name
        const pages = document.createElement('small')
        pages.textContent = item.pages.length > 1 ? item.pages.map((p) => p.name).join(', ') : '1 page'
        about.append(name, pages)
        choice.append(thumb, about)
        return choice
      }),
    )
  }

  // ---- Fit, zoom and position ----

  // zoom is relative to fit. x and y are the panel point (0 to 1) at the middle of the screen.
  let view = { zoom: 1, x: 0.5, y: 0.5 }
  let fit = 1
  let left = 0
  let top = 0

  const viewKey = () =>
    `touchdown-view:${panel.id}:${app.clientWidth > app.clientHeight ? 'landscape' : 'portrait'}`
  const fitScale = () => Math.min(stage.clientWidth / panel.width, stage.clientHeight / panel.height)

  // Storage throws when a browser blocks site data. The panel then returns to fit on resize.
  function loadView() {
    try {
      return JSON.parse(localStorage.getItem(viewKey()))
    } catch {
      return null
    }
  }

  function saveView() {
    try {
      localStorage.setItem(viewKey(), JSON.stringify(view))
    } catch {}
  }

  function layout() {
    if (!panel) return
    app.classList.remove('rail')
    const withTopBar = fitScale()
    app.classList.add('rail')
    if (fitScale() <= withTopBar) app.classList.remove('rail')
    fit = fitScale()
    view = loadView() || { zoom: 1, x: 0.5, y: 0.5 }
    place()
  }

  function place() {
    const scale = fit * view.zoom
    const along = (size, room, centre) =>
      size <= room + 1 ? (room - size) / 2 : Math.min(0, Math.max(room - size, room / 2 - centre * size))
    const width = panel.width * scale
    const height = panel.height * scale
    left = along(width, stage.clientWidth, view.x)
    top = along(height, stage.clientHeight, view.y)
    view.x = (stage.clientWidth / 2 - left) / width
    view.y = (stage.clientHeight / 2 - top) / height
    surface.style.transform = `translate(${left}px, ${top}px) scale(${scale})`
    surface.style.setProperty('--scale', scale)
    $('zoom').textContent = Math.round(view.zoom * 100) + '%'
  }

  // Zoom by factor, keeping the panel point under `from` beneath `to`.
  function zoomAt(factor, from, to = from) {
    const before = fit * view.zoom
    const pointX = (from.x - left) / before
    const pointY = (from.y - top) / before
    view.zoom = Math.min(MAX_ZOOM, Math.max(1, view.zoom * factor))
    const after = fit * view.zoom
    view.x = (stage.clientWidth / 2 - to.x + pointX * after) / (panel.width * after)
    view.y = (stage.clientHeight / 2 - to.y + pointY * after) / (panel.height * after)
    place()
  }

  const middle = () => ({ x: stage.clientWidth / 2, y: stage.clientHeight / 2 })

  const fingers = new Map()
  function gesture() {
    const points = [...fingers.values()]
    const x = points.reduce((sum, point) => sum + point.x, 0) / points.length
    const y = points.reduce((sum, point) => sum + point.y, 0) / points.length
    const spread = points.reduce((sum, point) => sum + Math.hypot(point.x - x, point.y - y), 0)
    return { x, y, spread }
  }

  function stagePoint(event) {
    const box = stage.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }

  let adjusting = false
  function setAdjusting(on) {
    if (on) releaseAll()
    adjusting = on
    fingers.clear()
    app.classList.toggle('adjusting', on)
    $('view').hidden = !on
    $('adjust').setAttribute('aria-pressed', on)
    syncReach()
  }

  // ---- Touch ----

  // Pointer id or key code -> { control, element, target, side, at }. A drag also has steps, and no side.
  const held = new Map()
  const isHeld = (id, side) => [...held.values()].some((item) => item.control.id === id && item.side === side)
  const buzz = (pattern) => navigator.vibrate && navigator.vibrate(pattern)

  function controlAt(node) {
    const element = live && page ? node.closest('.control') : null
    const control = element && page.controls.find((item) => item.id === element.dataset.id)
    return control ? { element, control } : {}
  }

  function press(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const { element, control } = controlAt(event.target)
    if (!control) return
    const target = SIDED.includes(control.type)
      ? event.target.closest('[data-side]')
      : WHOLE.includes(control.type) && element
    const area = !target && event.target.closest('[data-drag]')
    if (target) hold(event.pointerId, element, control, target)
    else if (!area || isHeld(control.id)) return
    else {
      held.set(event.pointerId, {
        control,
        element,
        target: area,
        y: event.clientY,
        at: event.timeStamp,
        speed: 0,
        steps: 0,
      })
      aim(element, control)
      render()
    }
    // Keep the press if the finger slides off the control.
    element.setPointerCapture(event.pointerId)
  }

  function hold(pointerId, element, control, target) {
    const side = target.dataset.side || ''
    // Two fingers on one control count as one press, ending when the last one lifts.
    if (!isHeld(control.id, side)) send({ type: 'down', id: control.id, side })
    held.set(pointerId, { control, element, target, side, at: performance.now() })
    if (side && STEPPED.includes(control.type)) aim(element, control)
    render()
    buzz(12)
  }

  function lift(pointerId) {
    const item = held.get(pointerId)
    if (!item) return
    held.delete(pointerId)
    const { control, side } = item
    if (isHeld(control.id, side)) return
    if (side !== undefined) send({ type: 'up', id: control.id, side })
    // Near the end the host may have acted already, so only explain a press that was clearly too short.
    const short = performance.now() - item.at < (control.guardMs || 900) - 100
    if (control.type === 'guarded' && short && !item.refused)
      toast(`Keep holding ${control.label || 'this button'} until it lights up`, 2500)
    unmark(item)
    turnPage()
  }

  // Shown at once, before the host answers. A guarded control only lights when the host has acted.
  function markHeld() {
    for (const item of held.values()) {
      const { control, element, target, side } = item
      target.classList.add('touching')
      // The host lights the whole control, so only this device knows which side is down.
      if (side && STEPPED.includes(control.type)) target.classList.add('active')
      if (control.type !== 'guarded') continue
      if (!item.done && frame.active.includes(control.id)) {
        item.done = true
        buzz(60)
      }
      element.classList.toggle('arming', !item.done)
    }
  }

  // Leave the mark long enough to see on a very quick tap.
  function unmark(item) {
    const { control, element, target, side } = item
    clearTimeout(item.timer)
    element.classList.remove('arming')
    setTimeout(() => {
      if (isHeld(control.id, side)) return
      target.classList.remove('touching')
      if (side && STEPPED.includes(control.type)) target.classList.remove('active')
      render()
    }, 90)
  }

  function dropHeld() {
    const items = [...held.values()]
    held.clear()
    items.forEach(unmark)
  }

  function releaseAll() {
    dropHeld()
    send({ type: 'release' })
  }

  // ---- Steps ----

  const STEP_EVERY = 90 // ms, just slower than the host can play taps, so none pile up there
  const FINE = 26 // screen pixels per step while dragging slowly
  const COARSE = 12 // and while dragging fast
  const FAST = 0.15 // pixels per ms
  let stepped = 0

  function step(element, control, side) {
    stepped = performance.now()
    if (isHeld(control.id, side)) return
    send({ type: 'down', id: control.id, side })
    send({ type: 'up', id: control.id, side })
    if (level?.element !== element) aim(element, control)
    level.count += side === 'plus' ? 1 : -1
    level.at = stepped
    const target = element.querySelector(`[data-side="${side}"]`)
    if (target) {
      target.classList.add('active')
      setTimeout(() => {
        if (!isHeld(control.id, side)) target.classList.remove('active')
      }, 60)
    }
    buzz(8)
    showLevel()
  }

  // Up is plus. Steps never outlive the finger, and at most three wait for their turn.
  function drag(item, event) {
    const moved = item.y - event.clientY
    const speed = Math.abs(moved) / Math.max(1, event.timeStamp - item.at)
    item.speed = item.speed * 0.7 + speed * 0.3
    item.y = event.clientY
    item.at = event.timeStamp
    if (moved * item.steps < 0 && Math.abs(item.steps) >= 1) item.steps = 0
    const steps = item.steps + moved / (item.speed > FAST ? COARSE : FINE)
    item.steps = Math.max(-3, Math.min(3, steps))
    playSteps(item)
  }

  function playSteps(item) {
    clearTimeout(item.timer)
    if (Math.abs(item.steps) < 1) return
    const wait = stepped + STEP_EVERY - performance.now()
    if (wait <= 0) {
      step(item.element, item.control, item.steps > 0 ? 'plus' : 'minus')
      item.steps -= Math.sign(item.steps)
    }
    item.timer = setTimeout(playSteps, wait > 0 ? wait : STEP_EVERY, item)
  }

  // The reading, or the steps sent when there is none, next to the control instead of under the finger.
  let level = null // { element, control, count, at }
  let levelTimer
  function aim(element, control) {
    level = { element, control, count: 0, at: performance.now() }
  }

  function showLevel() {
    const using = level && [...held.values()].some((item) => item.element === level.element)
    if (using) level.at = performance.now()
    if (level && performance.now() - level.at < 900) {
      const { element, control, count } = level
      const field = window.Dashboard.fields[control.field]
      $('level-value').textContent = field
        ? window.Dashboard.format(control.field, frame.values[control.field], control.decimals)
        : (count > 0 ? '+' : count < 0 ? '−' : '') + Math.abs(count)
      $('level-unit').textContent = field
        ? (control.unit ?? field.unit)
        : Math.abs(count) === 1
          ? 'step'
          : 'steps'
      const box = element.getBoundingClientRect()
      const room = stage.getBoundingClientRect()
      const above = box.top - room.top > 72
      const x = Math.max(64, Math.min(room.width - 64, box.left + box.width / 2 - room.left))
      const y = above ? box.top - room.top - 10 : Math.min(box.bottom - room.top + 10, room.height - 62)
      $('level').style.transform = `translate(${x}px, ${y}px) translate(-50%, ${above ? '-100%' : '0'})`
      $('level').hidden = field ? false : !count
      clearTimeout(levelTimer)
      if (!using) levelTimer = setTimeout(showLevel, 900)
    } else {
      level = null
      $('level').hidden = true
    }
  }

  stage.addEventListener('pointerdown', (event) => {
    if (!adjusting) return press(event)
    fingers.set(event.pointerId, stagePoint(event))
    stage.setPointerCapture(event.pointerId)
  })

  stage.addEventListener('pointermove', (event) => {
    const item = held.get(event.pointerId)
    if (item && item.side === undefined) return drag(item, event)
    if (item && item.control.type === 'guarded' && !item.done) {
      // Sliding off is the way to back out of a guarded control.
      const box = item.element.getBoundingClientRect()
      const x = Math.max(box.left - event.clientX, event.clientX - box.right)
      const y = Math.max(box.top - event.clientY, event.clientY - box.bottom)
      if (Math.max(x, y) > 24) lift(event.pointerId)
      return
    }
    if (!fingers.has(event.pointerId)) return
    const before = gesture()
    fingers.set(event.pointerId, stagePoint(event))
    const after = gesture()
    zoomAt(before.spread && after.spread ? after.spread / before.spread : 1, before, after)
  })

  for (const type of ['pointerup', 'pointercancel'])
    window.addEventListener(type, (event) => {
      lift(event.pointerId)
      if (fingers.delete(event.pointerId)) saveView()
    })

  // Some mobile browsers lose a pointerup during system gestures. When no finger
  // is left on the screen, nothing can still be held.
  for (const type of ['touchend', 'touchcancel'])
    window.addEventListener(type, (event) => {
      if (!event.touches.length && held.size) releaseAll()
    })

  // Keyboards and switch access. Space or Enter presses, arrow keys step a rotary or slider.
  const ARROWS = { ArrowUp: 'plus', ArrowRight: 'plus', ArrowDown: 'minus', ArrowLeft: 'minus' }
  surface.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const { element, control } = controlAt(event.target)
    if (!control) return
    const side = ['rotary', 'slider'].includes(control.type) && ARROWS[event.key]
    if (side) {
      event.preventDefault()
      if (performance.now() - stepped >= STEP_EVERY) step(element, control, side)
    } else if ([' ', 'Enter'].includes(event.key)) {
      event.preventDefault()
      if (!event.repeat && !held.has(event.code)) hold(event.code, element, control, event.target)
    }
  })
  window.addEventListener('keyup', (event) => lift(event.code))
  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return
    if (held.size) releaseAll()
    else if (adjusting) setAdjusting(false)
    else if (panel) showPicker(false)
  })

  // Stops the magnifier, text selection and double-tap zoom on iOS.
  stage.addEventListener('touchstart', (event) => event.preventDefault(), { passive: false })
  document.addEventListener('gesturestart', (event) => event.preventDefault())
  document.addEventListener('contextmenu', (event) => event.preventDefault())
  document.addEventListener('dragstart', (event) => event.preventDefault())

  stage.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault()
      if (!adjusting) return
      zoomAt(Math.exp(-event.deltaY / 400), stagePoint(event))
      saveView()
    },
    { passive: false },
  )

  // ---- Buttons ----

  $('panels').addEventListener('click', () => {
    if (panel) showPicker($('picker').hidden)
  })
  $('choices').addEventListener('click', (event) => {
    const choice = event.target.closest('[data-panel]')
    if (!choice) return
    const target = findPanel(choice.dataset.panel)
    if (target === panel) showPicker(false)
    else openPanel(target)
  })
  $('tabs').addEventListener('click', (event) => {
    const tab = event.target.closest('[data-page]')
    if (!tab) return
    showPicker(false)
    turnTo = ''
    if (tab.dataset.page !== page.id) openPage(panel.pages.find((item) => item.id === tab.dataset.page))
  })

  $('adjust').addEventListener('click', () => {
    showPicker(false)
    setAdjusting(!adjusting)
  })
  $('done').addEventListener('click', () => setAdjusting(false))
  const zoomButton = (id, factor) =>
    $(id).addEventListener('click', () => {
      zoomAt(factor(), middle())
      saveView()
    })
  zoomButton('zoom-in', () => 1.25)
  zoomButton('zoom-out', () => 0.8)
  zoomButton('fit', () => 1 / view.zoom)
  zoomButton(
    'fill',
    () => Math.max(stage.clientWidth / panel.width, stage.clientHeight / panel.height) / (fit * view.zoom),
  )

  $('feed').addEventListener('click', () => toast($('feed').title))
  $('retry').addEventListener('click', () => {
    attempts = 0
    connect()
  })

  const root = document.documentElement
  const requestFull = root.requestFullscreen || root.webkitRequestFullscreen
  const exitFull = document.exitFullscreen || document.webkitExitFullscreen
  const isFull = () => Boolean(document.fullscreenElement || document.webkitFullscreenElement)
  $('fullscreen').hidden = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
  $('fullscreen').addEventListener('click', async () => {
    if (!requestFull) {
      toast('For full screen on iPhone, tap Share, then Add to Home Screen.')
      return
    }
    try {
      await (isFull() ? exitFull.call(document) : requestFull.call(root, { navigationUI: 'hide' }))
    } catch {
      toast('This browser blocked full screen.')
    }
  })
  for (const type of ['fullscreenchange', 'webkitfullscreenchange'])
    document.addEventListener(type, () => app.classList.toggle('full', isFull()))

  let toastTimer
  function toast(text, ms = 5000) {
    clearTimeout(toastTimer)
    $('toast').textContent = text
    $('toast').hidden = false
    toastTimer = setTimeout(() => ($('toast').hidden = true), ms)
  }

  // ---- Page lifecycle ----

  let hiddenAt = 0
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt = Date.now()
      releaseAll()
      return
    }
    // Phones often kill sockets in the background without reporting it.
    if (!rejected && (!live || Date.now() - hiddenAt > 5000)) {
      attempts = 0
      connect()
    } else keepAwake()
  })
  window.addEventListener('blur', releaseAll)
  window.addEventListener('pagehide', releaseAll)
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) connect()
  })
  window.addEventListener('online', () => {
    if (!live && !rejected) connect()
  })
  window.addEventListener('hashchange', () => {
    link = new URLSearchParams(location.hash.slice(1))
    known = null
    attempts = 0
    connect()
  })
  new ResizeObserver(layout).observe(app)

  window.lucide.createIcons()
  $('sleep-tip').hidden = Boolean(navigator.wakeLock)
  connect()
  setTimeout(checkAlive, 4000)
}
