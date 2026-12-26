'use strict'
{
  const $ = (id) => document.getElementById(id)
  const app = $('app')
  const stage = $('stage')
  const surface = $('surface')
  const PRESSABLE = ['button', 'hold', 'toggle', 'rocker']
  const MAX_ZOOM = 6

  // The URL fragment holds the token, panel and page, so a refresh, bookmark or
  // duplicated tab comes back to the same place.
  let link = new URLSearchParams(location.hash.slice(1))
  let profile = null
  let panel = null
  let page = null
  let lit = []

  function remember() {
    link.set('panel', panel.id)
    link.set('page', page.id)
    history.replaceState(null, '', '#' + link)
  }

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
    ws.onopen = () => ws.send(JSON.stringify({ type: 'join', token: link.get('token') }))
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
      $('device-id').textContent = 'Device ' + message.device + (message.simulation ? ' · Simulation' : '')
      lit = message.active
      app.classList.remove('offline')
      notice()
      start()
      keepAwake()
    } else if (message.type === 'state') {
      lit = message.active
      showLit()
    } else if (message.type === 'panel') {
      const target = findPanel(message.id)
      if (target && target === panel) showPicker(false)
      else if (target) openPanel(target)
    } else if (message.type === 'test') {
      toast(message.label + ' · ' + window.chordText(message.keys))
    } else if (message.type === 'error') {
      if (live) toast(message.message)
      else reject(message.message)
    }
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

  // ---- Panels and pages ----

  const findPanel = (id) => profile && profile.panels.find((item) => item.id === id)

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
    openPage(panel.pages.find((item) => item.id === pageId) || panel.pages[0])
  }

  function openPage(next) {
    releaseAll()
    page = next
    remember()
    send({ type: 'view', panelId: panel.id, pageId: page.id })
    window.drawPanel(surface, panel, page)
    showLit()
    for (const tab of $('tabs').children) {
      if (tab.dataset.page === page.id) {
        tab.setAttribute('aria-current', 'page')
        tab.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      } else tab.removeAttribute('aria-current')
    }
  }

  function showLit() {
    for (const control of surface.querySelectorAll('.control'))
      control.classList.toggle('active', lit.includes(control.dataset.id))
  }

  function showPicker(open) {
    if (open) {
      releaseAll()
      setAdjusting(false)
      drawPicker()
    }
    $('picker').hidden = !open
    $('panels').setAttribute('aria-expanded', open && Boolean(panel))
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
        thumb.setAttribute('aria-hidden', 'true')
        const preview = document.createElement('div')
        const scale = Math.min(132 / item.width, 88 / item.height)
        preview.style.cssText = `position:relative;width:${item.width}px;height:${item.height}px`
        preview.style.transform = `translate(${(132 - item.width * scale) / 2}px, ${(88 - item.height * scale) / 2}px) scale(${scale})`
        window.drawPanel(preview, item, item.pages[0])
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
  }

  // ---- Touch ----

  const held = new Map() // pointerId -> { id, side, element }
  const isHeld = (id, side) => [...held.values()].some((item) => item.id === id && item.side === side)

  function press(event) {
    if (!live || !page || (event.pointerType === 'mouse' && event.button !== 0)) return
    const element = event.target.closest('.control')
    if (!element) return
    const control = page.controls.find((item) => item.id === element.dataset.id)
    if (!control || !PRESSABLE.includes(control.type)) return
    let target = element
    let side = ''
    if (control.type === 'rocker') {
      target = event.target.closest('[data-side]')
      if (!target) return
      side = target.dataset.side
    }
    // Two fingers on one control count as one press, ending when the last one lifts.
    if (!isHeld(control.id, side)) send({ type: 'down', id: control.id, side })
    held.set(event.pointerId, { id: control.id, side, element: target })
    // Keep the press if the finger slides off the control.
    element.setPointerCapture(event.pointerId)
    target.classList.add('touching')
    // The host lights the whole rocker, so only this device knows which side is down.
    if (side) target.classList.add('active')
    if (navigator.vibrate) navigator.vibrate(12)
  }

  function lift(pointerId) {
    const item = held.get(pointerId)
    if (!item) return
    held.delete(pointerId)
    if (isHeld(item.id, item.side)) return
    send({ type: 'up', id: item.id, side: item.side })
    unmark(item)
  }

  // Leave the mark long enough to see on a very quick tap.
  function unmark(item) {
    setTimeout(() => {
      if (isHeld(item.id, item.side)) return
      item.element.classList.remove('touching')
      if (item.side) item.element.classList.remove('active')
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

  stage.addEventListener('pointerdown', (event) => {
    if (!adjusting) return press(event)
    fingers.set(event.pointerId, stagePoint(event))
    stage.setPointerCapture(event.pointerId)
  })

  stage.addEventListener('pointermove', (event) => {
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
  function toast(text) {
    clearTimeout(toastTimer)
    $('toast').textContent = text
    $('toast').hidden = false
    toastTimer = setTimeout(() => ($('toast').hidden = true), 5000)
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
    attempts = 0
    connect()
  })
  new ResizeObserver(layout).observe(app)

  window.lucide.createIcons()
  $('sleep-tip').hidden = Boolean(navigator.wakeLock)
  connect()
  setTimeout(checkAlive, 4000)
}
