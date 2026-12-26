;(() => {
  const SIMULATION = 'simulation'
  const KNOWN_SIMS = /flight ?simulator|x-plane|prepar3d|\bp3d\b|\bdcs\b|falcon bms|il-2|flightgear|aerofly/i

  let session = null // the open dialog: {onDevices, onStopped}
  let lastTarget = '' // app name, or SIMULATION
  let lastAddress = ''

  // The bridge has no unsubscribe, so listen once and forward to the open dialog.
  window.desktop.devices((devices) => session?.onDevices(devices))
  window.desktop.stopped(() => session?.onStopped())

  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props)
    node.append(...children)
    return node
  }

  function icon(name) {
    const svg = lucide.createElement(lucide.icons[name])
    svg.setAttribute('aria-hidden', 'true')
    return svg
  }

  function button(className, iconName, text, onclick) {
    return el('button', { type: 'button', className, onclick }, icon(iconName), text)
  }

  function option(value, text) {
    return el('option', { value, textContent: text })
  }

  function placeholder(text) {
    return el('option', { value: '', textContent: text, disabled: true, hidden: true })
  }

  function note(iconName, title, text) {
    return el(
      'li',
      {},
      icon(iconName),
      el('div', {}, el('strong', { textContent: title }), el('p', { textContent: text })),
    )
  }

  // Electron prefixes errors with "Error invoking remote method 'x': Error: ".
  function reason(error) {
    return String(error?.message || error).replace(/^Error invoking remote method '[^']*': (\w*Error: )?/, '')
  }

  window.showBroadcast = (profile, panelId) => {
    if (session) return
    const desktop = window.desktop
    let state = 'setup' // setup, starting, live, stopping
    let interrupted = false // the computer locked or slept while starting
    let apps = []
    let url = ''
    let qrRequest = 0
    let copyTimer
    const rows = new Map() // device id -> {row, page, select}

    const title = el('h2', { id: 'broadcast-title', textContent: 'Broadcast' })
    const subtitle = el('p', { textContent: profile.name })
    const close = el(
      'button',
      { type: 'button', className: 'broadcast-close', title: 'Close', onclick: () => dialog.close() },
      icon('X'),
    )
    close.setAttribute('aria-label', 'Close')
    const alertText = el('span')
    const alertBox = el(
      'div',
      { className: 'broadcast-alert', hidden: true },
      icon('TriangleAlert'),
      alertText,
    )
    alertBox.setAttribute('role', 'alert')

    // Setup
    const targetSelect = el('select', { id: 'broadcast-target', required: true })
    const addressSelect = el('select', { id: 'broadcast-address', required: true })
    const addressHint = el('p', { className: 'broadcast-hint' })
    const refresh = button('outline', 'RefreshCw', 'Refresh', loadSetup)
    const cancel = el('button', {
      type: 'button',
      className: 'outline',
      textContent: 'Cancel',
      onclick: () => dialog.close(),
    })
    const startText = el('span', { textContent: 'Start broadcast' })
    const start = el('button', { type: 'submit', className: 'primary' }, icon('Radio'), startText)
    const setup = el(
      'form',
      { className: 'broadcast-setup' },
      el(
        'div',
        { className: 'broadcast-body' },
        el(
          'div',
          { className: 'broadcast-field' },
          el('label', { htmlFor: 'broadcast-target', textContent: 'Send keys to' }),
          el('div', { className: 'broadcast-row' }, targetSelect, refresh),
          el('p', {
            className: 'broadcast-hint',
            textContent:
              'App not listed? Open it, then refresh. Simulation lets you try panels without sending any keys.',
          }),
        ),
        el(
          'div',
          { className: 'broadcast-field' },
          el('label', { htmlFor: 'broadcast-address', textContent: 'Network' }),
          addressSelect,
          addressHint,
        ),
        el(
          'ul',
          { className: 'broadcast-notes' },
          note(
            'Wifi',
            'Use a Wi-Fi network you trust',
            'The connection is not encrypted. Anyone on the network who has the link can use your controls until you stop.',
          ),
          note(
            'AppWindow',
            'Keep the target app in front',
            'Keys are only sent while that app is the active window on this computer.',
          ),
          note(
            'Keyboard',
            'Check the sample key bindings',
            'Sample panels use example shortcuts. Match them to the key bindings in your app before relying on them.',
          ),
          note(
            'ToggleLeft',
            'Toggle lights follow your taps',
            'They start off and do not read the real switch position. If you move a switch in the app, the light can be wrong.',
          ),
        ),
      ),
      el('footer', {}, cancel, start),
    )

    // Live
    const panelSelect = el(
      'select',
      { id: 'broadcast-panel' },
      option('', 'Let the device choose'),
      ...profile.panels.map((p) => option(p.id, p.name)),
    )
    const qrImage = el('img', {
      alt: 'QR code that opens the selected panel',
      width: 200,
      height: 200,
      hidden: true,
    })
    const copyText = el('span', { textContent: 'Copy link' })
    const copy = el(
      'button',
      { type: 'button', className: 'outline', onclick: copyLink },
      icon('Copy'),
      copyText,
    )
    const joinHint = el('p', { className: 'broadcast-hint' })
    const count = el('span', { className: 'broadcast-count', textContent: '0' })
    const list = el('ul', { className: 'broadcast-devices' })
    const empty = el(
      'div',
      { className: 'broadcast-empty' },
      icon('TabletSmartphone'),
      el('p', { textContent: 'No devices connected yet. Scan the code to connect one.' }),
    )
    const focusTitle = el('strong')
    const focusText = el('p')
    const stop = button('broadcast-stop', 'Square', 'Stop broadcast', stopBroadcast)
    const live = el(
      'div',
      { className: 'broadcast-live', hidden: true },
      el(
        'div',
        { className: 'broadcast-body' },
        el(
          'section',
          { className: 'broadcast-join' },
          el(
            'div',
            { className: 'broadcast-field' },
            el('label', { htmlFor: 'broadcast-panel', textContent: 'Panel to open' }),
            panelSelect,
          ),
          el('div', { className: 'broadcast-qr' }, qrImage),
          copy,
          joinHint,
        ),
        el(
          'section',
          { className: 'broadcast-connected' },
          el('h3', {}, 'Connected devices', count),
          empty,
          list,
          el(
            'ul',
            { className: 'broadcast-notes' },
            el('li', {}, icon('AppWindow'), el('div', {}, focusTitle, focusText)),
            note(
              'ToggleLeft',
              'Toggle lights follow your taps',
              'They do not read the real switch position in the app.',
            ),
          ),
        ),
      ),
      el(
        'footer',
        {},
        el('p', { className: 'broadcast-hint', textContent: 'Editing is locked while broadcasting.' }),
        stop,
      ),
    )

    const dialog = el(
      'dialog',
      { className: 'broadcast' },
      el('header', {}, el('div', {}, title, subtitle), close),
      alertBox,
      setup,
      live,
    )
    dialog.setAttribute('aria-labelledby', title.id)

    function setState(next) {
      state = next
      const running = state === 'live' || state === 'stopping'
      dialog.classList.toggle('is-live', running)
      dialog.closedBy = state === 'setup' ? 'closerequest' : 'none'
      title.textContent = running ? 'Broadcasting' : 'Broadcast'
      setup.hidden = running
      live.hidden = !running
      close.hidden = state !== 'setup'
      for (const field of [targetSelect, addressSelect, refresh, cancel, start])
        field.disabled = state === 'starting'
      startText.textContent = state === 'starting' ? 'Starting…' : 'Start broadcast'
      stop.disabled = state === 'stopping'
    }

    function showError(message) {
      alertText.textContent = message
      alertBox.hidden = !message
    }

    function updateAddressHint() {
      addressHint.textContent =
        addressSelect.value === '127.0.0.1'
          ? 'Other devices cannot connect with this option. Use it to try panels in a browser here.'
          : 'Your phone or tablet must be on this same network.'
    }

    async function loadSetup() {
      const targetName =
        targetSelect.value === SIMULATION
          ? SIMULATION
          : apps.find((a) => String(a.pid) === targetSelect.value)?.name || lastTarget
      const address = addressSelect.value || lastAddress
      showError('')
      refresh.disabled = start.disabled = true
      try {
        const data = await desktop.setup()
        apps = data.apps
        targetSelect.replaceChildren(
          placeholder('Choose an app'),
          option(SIMULATION, 'Simulation (no keys sent)'),
          ...apps.map((a) => option(String(a.pid), a.name)),
        )
        const app =
          apps.find((a) => a.name === targetName) ||
          (!targetName && apps.find((a) => KNOWN_SIMS.test(a.name)))
        targetSelect.value = targetName === SIMULATION ? SIMULATION : app ? String(app.pid) : ''
        addressSelect.replaceChildren(
          ...data.addresses.map((a) => option(a.address, `${a.name} (${a.address})`)),
        )
        if (data.addresses.some((a) => a.address === address)) addressSelect.value = address
        updateAddressHint()
        start.disabled = false
      } catch (error) {
        showError(`Could not list apps and networks. ${reason(error)}`)
      }
      refresh.disabled = false
    }

    async function startBroadcast(event) {
      event.preventDefault()
      if (state !== 'setup') return
      const app = apps.find((a) => String(a.pid) === targetSelect.value)
      const address = addressSelect.value
      lastTarget = app ? app.name : SIMULATION
      lastAddress = address
      interrupted = false
      showError('')
      onDevices([])
      setState('starting')
      try {
        url = await desktop.start({ profile, address, target: app ? app.pid : null })
        if (interrupted) {
          await desktop.stop()
          throw Error('The computer locked or went to sleep. Start again when you are ready.')
        }
      } catch (error) {
        setState('setup')
        showError(reason(error))
        return
      }
      subtitle.textContent = `${profile.name} to ${app ? app.name : 'simulation'}`
      focusTitle.textContent = app ? `Bring ${app.name} to the front` : 'Simulation is on'
      focusText.textContent = app
        ? 'Click its window now. Controls stop working whenever another app is in front, including Touchdown.'
        : 'Controls respond on your devices, but no keys are sent.'
      joinHint.textContent =
        address === '127.0.0.1'
          ? 'This link only works on this computer. Copy it into a browser here.'
          : 'Scan with a device on the same network. Only share the link with people you trust.'
      setState('live')
      updateQr()
      panelSelect.focus()
    }

    async function stopBroadcast() {
      showError('')
      setState('stopping')
      try {
        await desktop.stop()
        dialog.close()
      } catch (error) {
        setState('live')
        showError(`Could not stop the broadcast. ${reason(error)}`)
      }
    }

    function link() {
      return panelSelect.value ? `${url}&panel=${encodeURIComponent(panelSelect.value)}` : url
    }

    function resetCopy() {
      clearTimeout(copyTimer)
      copyText.textContent = 'Copy link'
      copy.firstChild.replaceWith(icon('Copy'))
    }

    async function updateQr() {
      const request = ++qrRequest
      resetCopy()
      qrImage.hidden = true
      try {
        const src = await desktop.qr(link())
        if (request !== qrRequest) return
        qrImage.src = src
        qrImage.hidden = false
      } catch (error) {
        if (request === qrRequest)
          showError(`Could not create the QR code. Copy the link instead. ${reason(error)}`)
      }
    }

    async function copyLink() {
      try {
        await desktop.copy(link())
        resetCopy()
        copyText.textContent = 'Copied'
        copy.firstChild.replaceWith(icon('Check'))
        copyTimer = setTimeout(resetCopy, 1800)
      } catch (error) {
        showError(`Could not copy the link. ${reason(error)}`)
      }
    }

    function addDevice(id) {
      const name = `Device ${id}`
      const page = el('span')
      const select = el(
        'select',
        {},
        placeholder('Choosing a panel'),
        ...profile.panels.map((p) => option(p.id, p.name)),
      )
      select.setAttribute('aria-label', `Panel on ${name}`)
      const last = el('span')
      const entry = { page, last, select, panelId: '' }
      select.onchange = async () => {
        try {
          await desktop.assign({ id, panel: select.value })
        } catch (error) {
          select.value = entry.panelId
          showError(`Could not change the panel on ${name}. ${reason(error)}`)
        }
      }
      entry.row = el(
        'li',
        {},
        icon('TabletSmartphone'),
        el('div', {}, el('strong', { textContent: name }), page, last),
        select,
      )
      rows.set(id, entry)
      list.append(entry.row)
      return entry
    }

    // Rows are updated in place so an open panel menu is not closed by another device.
    function onDevices(devices) {
      const ids = new Set(devices.map((d) => d.id))
      for (const [id, entry] of rows) {
        if (ids.has(id)) continue
        entry.row.remove()
        rows.delete(id)
      }
      for (const device of devices) {
        const known = rows.get(device.id)
        const entry = known || addDevice(device.id)
        const panel = profile.panels.find((p) => p.id === device.panelId)
        const page = panel?.pages.find((p) => p.id === device.pageId)
        entry.page.textContent = page ? `Page: ${page.name}` : 'No page open'
        if (device.last) {
          entry.last.textContent = device.last.label + ' · ' + window.chordText(device.last.keys)
          entry.last.title = 'Last touch: ' + entry.last.textContent
        }
        if (!known || entry.panelId !== device.panelId) entry.select.value = entry.panelId = device.panelId
      }
      count.textContent = devices.length
      empty.hidden = devices.length > 0
      list.hidden = !devices.length
    }

    function onStopped() {
      if (state === 'starting') interrupted = true
      if (state !== 'live') return
      qrRequest++
      subtitle.textContent = profile.name
      setState('setup')
      loadSetup().then(() => {
        if (alertBox.hidden) showError('Broadcast stopped because the computer locked or went to sleep.')
      })
    }

    setup.onsubmit = startBroadcast
    addressSelect.onchange = updateAddressHint
    panelSelect.onchange = updateQr
    if (profile.panels.some((p) => p.id === panelId)) panelSelect.value = panelId
    dialog.addEventListener('cancel', (event) => {
      if (event.target === dialog && state !== 'setup') event.preventDefault()
    })
    // Keep editor shortcuts from acting on the workspace behind the dialog.
    dialog.addEventListener('keydown', (event) => event.stopPropagation())
    dialog.addEventListener('close', () => {
      clearTimeout(copyTimer)
      session = null
      dialog.remove()
    })

    session = { onDevices, onStopped }
    setState('setup')
    document.body.append(dialog)
    dialog.showModal()
    targetSelect.focus()
    loadSetup()
  }
})()
