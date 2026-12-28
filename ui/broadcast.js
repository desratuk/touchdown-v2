;(() => {
  const NO_KEYS = 'none'
  const DIRECT_SOURCES = ['xplane', 'msfs']
  const MAX_READOUTS = 6
  const FEED = {
    connecting: ['wait', 'connecting'],
    connected: ['ok', 'connected'],
    disconnected: ['bad', 'not connected'],
    error: ['bad', 'connection problem'],
  }

  let session = null // the open dialog: {onDevices, onStopped, onFeed}
  // Choices from the last start. A different profile starts in demo again.
  let last = { profileId: '', mode: 'demo', target: '', address: '' }

  // The bridge has no unsubscribe, so listen once and forward to the open dialog.
  window.desktop.devices((devices) => session?.onDevices(devices))
  window.desktop.stopped(() => session?.onStopped())
  window.desktop.feed((feed) => session?.onFeed(feed))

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

  function choice(input, title, text) {
    return el(
      'label',
      { className: 'broadcast-choice' },
      input,
      el('span', {}, el('strong', { textContent: title }), el('span', { textContent: text })),
    )
  }

  // Frames arrive many times a second. Unchanged text must not be announced again.
  function setText(node, text) {
    if (node.textContent !== text) node.textContent = text
  }

  function statusCell(iconName) {
    const title = el('strong')
    const text = el('p')
    const node = el('div', { className: 'broadcast-cell' }, icon(iconName), el('div', {}, title, text))
    return {
      node,
      set(tone, heading, detail) {
        node.dataset.tone = tone
        node.title = detail
        setText(title, heading)
        setText(text, detail)
      },
    }
  }

  // Electron prefixes errors with "Error invoking remote method 'x': Error: ".
  function reason(error) {
    return String(error?.message || error).replace(/^Error invoking remote method '[^']*': (\w*Error: )?/, '')
  }

  // Fields the profile uses come first, then the main fields of its source.
  function readoutFields(profile) {
    const pages = profile.panels.flatMap((p) => p.pages)
    const used = [
      ...pages.flatMap((p) => p.controls).flatMap((c) => [c.field, c.threshold?.field]),
      ...profile.panels.flatMap((p) => (p.rules || []).map((r) => r.field)),
    ]
    const available = Object.keys(Dashboard.fields).filter((f) =>
      Dashboard.fields[f].sources.includes(profile.source),
    )
    return [...new Set([...used.filter((f) => available.includes(f)), ...available])].slice(0, MAX_READOUTS)
  }

  function reading(field, value) {
    const { min, max, unit } = Dashboard.fields[field]
    const flag = min === 0 && max === 1 && !unit
    if (flag && Number.isFinite(value)) return value ? 'On' : 'Off'
    return Dashboard.format(field, value)
  }

  window.showBroadcast = (profile, panelId) => {
    if (session) return
    if (last.profileId !== profile.id)
      last = { profileId: profile.id, mode: 'demo', target: '', address: last.address }
    const desktop = window.desktop
    const source = profile.source || 'none'
    const sourceName = Dashboard.sources[source]
    const hasSource = source !== 'none'
    const canDirect = DIRECT_SOURCES.includes(source)
    const hasCommands = profile.panels.some((p) =>
      p.pages.some((page) => page.controls.some((c) => c.command || c.altCommand || c.centerCommand)),
    )
    let state = 'setup' // setup, starting, live, stopping
    let interrupted = false // the computer locked or slept while starting
    let apps = []
    let url = ''
    let run = null // outputs of the current broadcast: {demo, app, direct}
    let feed = {}
    let qrRequest = 0
    let copyTimer
    const rows = new Map() // device id -> entry from addDevice

    const title = el('h2', { id: 'broadcast-title', textContent: 'Broadcast' })
    const close = el(
      'button',
      { type: 'button', className: 'broadcast-icon', title: 'Close', onclick: () => dialog.close() },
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
    const modeInput = (value) =>
      el('input', {
        type: 'radio',
        name: 'broadcast-mode',
        value,
        checked: last.mode === value,
        onchange: updateSetup,
      })
    const demoInput = modeInput('demo')
    const liveInput = modeInput('live')
    const targetSelect = el('select', {
      id: 'broadcast-target',
      required: true,
      onchange: updateSetup,
    })
    const directInput = el('input', { type: 'checkbox', onchange: updateSetup })
    const directChoice = choice(
      directInput,
      `Send commands straight to ${sourceName}`,
      hasCommands
        ? 'For controls with a simulator command. If you also send keys to an app, that app must be in front.'
        : 'No control in this profile has a simulator command yet. Add one in the editor.',
    )
    const targetField = el(
      'div',
      { className: 'broadcast-field' },
      el('label', { htmlFor: 'broadcast-target', textContent: 'Send keys to' }),
      targetSelect,
      el('p', { className: 'broadcast-hint', textContent: 'App not listed? Open it, then refresh.' }),
    )
    const addressSelect = el('select', {
      id: 'broadcast-address',
      required: true,
      onchange: updateSetup,
    })
    const addressHint = el('p', { className: 'broadcast-hint' })
    const summaryText = el('span')
    const summary = el('div', { className: 'broadcast-summary' }, icon('Radio'), summaryText)
    summary.setAttribute('role', 'status')
    const keyNotes = [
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
    ]
    const lightNote = note(
      'ToggleLeft',
      'Some lights follow your taps',
      'A toggle without a live data field does not read the real switch. If you move the switch in the app, its light can be wrong.',
    )
    const refresh = button('outline', 'RefreshCw', 'Refresh', loadSetup)
    const cancel = el('button', {
      type: 'button',
      className: 'outline',
      textContent: 'Cancel',
      onclick: () => dialog.close(),
    })
    const startText = el('span')
    const start = el('button', { type: 'submit', className: 'primary' }, icon('Radio'), startText)
    const setup = el(
      'form',
      { className: 'broadcast-setup', onsubmit: startBroadcast },
      el(
        'div',
        { className: 'broadcast-body' },
        el(
          'fieldset',
          { className: 'broadcast-modes' },
          el('legend', { textContent: 'Mode' }),
          choice(demoInput, 'Demo', 'Try your panels with made-up data. Nothing is sent to any app.'),
          choice(
            liveInput,
            'Live',
            hasSource
              ? `Show real data from ${sourceName} and choose what to send.`
              : 'Send keys to an app. This profile has no live data source.',
          ),
        ),
        el(
          'div',
          { className: 'broadcast-options' },
          targetField,
          el(
            'div',
            { className: 'broadcast-field' },
            el('label', { htmlFor: 'broadcast-address', textContent: 'Network' }),
            addressSelect,
            addressHint,
          ),
          directChoice,
        ),
        summary,
        el(
          'ul',
          { className: 'broadcast-notes' },
          note(
            'Wifi',
            'Use a Wi-Fi network you trust',
            'The connection is not encrypted. Anyone on the network who has the link can use your controls until you stop.',
          ),
          ...keyNotes,
          lightNote,
        ),
      ),
      el('footer', {}, refresh, cancel, start),
    )

    // Live
    const dataCell = statusCell('Activity')
    const keysCell = statusCell('Keyboard')
    const commandsCell = statusCell('Zap')
    const strip = el(
      'div',
      { className: 'broadcast-status' },
      dataCell.node,
      keysCell.node,
      commandsCell.node,
    )
    strip.setAttribute('role', 'status')
    const panelSelect = el(
      'select',
      { id: 'broadcast-panel', onchange: updateQr },
      option('', 'Let the device choose'),
      ...profile.panels.map((p) => option(p.id, p.name)),
    )
    const restoreInput = el('input', { type: 'checkbox', onchange: updateQr })
    const qrImage = el('img', { alt: 'QR code that opens the selected panel', hidden: true })
    const copyText = el('span', { textContent: 'Copy link' })
    const copy = el(
      'button',
      { type: 'button', className: 'outline', onclick: copyLink },
      icon('Copy'),
      copyText,
    )
    const joinHint = el('p', { className: 'broadcast-hint' })
    const readouts = hasSource
      ? readoutFields(profile).map((field) => {
          const { label, unit } = Dashboard.fields[field]
          const value = el('span')
          const unitText = el('small', { textContent: unit })
          const node = el(
            'div',
            {},
            el('dt', { textContent: label, title: label }),
            el('dd', {}, value, unitText),
          )
          return { field, value, unitText, node }
        })
      : []
    const readoutTitle = el('h3')
    const readoutSection = el(
      'section',
      { hidden: !readouts.length },
      readoutTitle,
      el('dl', { className: 'broadcast-readouts' }, ...readouts.map((r) => r.node)),
    )
    const count = el('span', { className: 'broadcast-count', textContent: '0' })
    const list = el('ul', { className: 'broadcast-devices' })
    const empty = el(
      'div',
      { className: 'broadcast-empty' },
      icon('TabletSmartphone'),
      el('p', { textContent: 'No devices connected yet. Scan the code to connect one.' }),
    )
    const stop = button('broadcast-stop', 'Square', 'Stop broadcast', stopBroadcast)
    const live = el(
      'div',
      { className: 'broadcast-live', hidden: true },
      strip,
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
          el(
            'label',
            {
              className: 'broadcast-check',
              title:
                'A device that connected before opens the panel it used last. New devices open the panel above.',
            },
            restoreInput,
            "Reopen a device's last panel",
          ),
          joinHint,
        ),
        el(
          'div',
          { className: 'broadcast-connected' },
          readoutSection,
          el('section', {}, el('h3', {}, 'Connected devices', count), empty, list),
        ),
      ),
      el(
        'footer',
        {},
        el('p', {
          className: 'broadcast-hint',
          textContent:
            'Editing is locked while broadcasting. Toggle lights without live data follow your taps, not the app.',
        }),
        stop,
      ),
    )

    const dialog = el(
      'dialog',
      { className: 'broadcast' },
      el('header', {}, el('div', {}, title, el('p', { textContent: profile.name })), close),
      alertBox,
      setup,
      live,
    )
    dialog.setAttribute('aria-labelledby', title.id)

    function setState(next) {
      state = next
      const running = state === 'live' || state === 'stopping'
      dialog.classList.toggle('is-live', running)
      dialog.classList.toggle('is-demo', running && run.demo)
      dialog.closedBy = state === 'setup' ? 'closerequest' : 'none'
      title.textContent = !running ? 'Broadcast' : run.demo ? 'Demo running' : 'Broadcasting live'
      setup.hidden = running
      live.hidden = !running
      close.hidden = state !== 'setup'
      for (const field of [demoInput, liveInput, addressSelect, refresh, cancel, start])
        field.disabled = state === 'starting'
      stop.disabled = state === 'stopping'
      updateSetup()
    }

    function showError(message) {
      alertText.textContent = message
      alertBox.hidden = !message
    }

    async function attempt(failure, task) {
      showError('')
      try {
        await task()
        return true
      } catch (error) {
        showError(`${failure} ${reason(error)}`)
        return false
      }
    }

    // What would be sent if the broadcast started now.
    function outputs() {
      const demo = demoInput.checked
      return {
        demo,
        app: demo ? null : apps.find((a) => String(a.pid) === targetSelect.value) || null,
        direct: !demo && canDirect && directInput.checked,
      }
    }

    function summarize({ demo, app, direct }) {
      if (demo) return 'Nothing is sent. Devices show made-up data and respond to taps.'
      if (!app && targetSelect.value !== NO_KEYS) return 'Choose where to send keys.'
      if (!app && !direct) return `Display only. Devices show ${sourceName} data, and taps send nothing.`
      const keys = app ? `Keys go to ${app.name}.` : 'No keys are sent.'
      if (!canDirect) return keys
      return `${keys} ${direct ? `Commands go to ${sourceName}.` : 'No commands are sent.'}`
    }

    function updateSetup() {
      const next = outputs()
      targetField.hidden = next.demo
      directChoice.hidden = next.demo || !canDirect
      // A hidden required field would block the form without a visible message.
      targetSelect.disabled = next.demo || state === 'starting'
      directInput.disabled = !hasCommands || state === 'starting'
      for (const item of keyNotes) item.hidden = !next.app
      lightNote.hidden = next.demo
      addressHint.textContent =
        addressSelect.value === '127.0.0.1'
          ? 'Other devices cannot connect with this option. Use it to try panels in a browser here.'
          : 'Your phone or tablet must be on this network.'
      setText(summaryText, summarize(next))
      startText.textContent =
        state === 'starting' ? 'Starting…' : next.demo ? 'Start demo' : 'Start live broadcast'
    }

    async function loadSetup() {
      const targetName =
        targetSelect.value === NO_KEYS
          ? NO_KEYS
          : apps.find((a) => String(a.pid) === targetSelect.value)?.name || last.target
      const address = addressSelect.value || last.address
      refresh.disabled = start.disabled = true
      await attempt('Could not list apps and networks.', async () => {
        const data = await desktop.setup()
        apps = data.apps
        targetSelect.replaceChildren(
          placeholder('Choose an app'),
          ...(hasSource ? [option(NO_KEYS, 'No keyboard output')] : []),
          ...apps.map((a) => option(String(a.pid), a.name)),
        )
        const app = apps.find((a) => a.name === targetName)
        // When the previous app is gone, ask again instead of silently sending no keys.
        const noKeys = hasSource && (!targetName || targetName === NO_KEYS)
        targetSelect.value = app ? String(app.pid) : noKeys ? NO_KEYS : ''
        addressSelect.replaceChildren(
          ...data.addresses.map((a) => option(a.address, `${a.name} (${a.address})`)),
        )
        if (data.addresses.some((a) => a.address === address)) addressSelect.value = address
        start.disabled = false
      })
      refresh.disabled = false
      updateSetup()
    }

    async function startBroadcast(event) {
      event.preventDefault()
      if (state !== 'setup') return
      const address = addressSelect.value
      run = outputs()
      last = {
        profileId: profile.id,
        mode: run.demo ? 'demo' : 'live',
        target: run.demo ? last.target : run.app ? run.app.name : NO_KEYS,
        address,
      }
      interrupted = false
      feed = {}
      showError('')
      onDevices([])
      setState('starting')
      try {
        const started = await desktop.start({
          profile,
          address,
          target: run.app ? run.app.pid : null,
          source: run.demo ? 'demo' : source,
          direct: run.direct,
        })
        url = started.url || started
        if (interrupted) {
          await desktop.stop()
          throw Error('The computer locked or went to sleep. Start again when you are ready.')
        }
      } catch (error) {
        setState('setup')
        showError(reason(error))
        return
      }
      joinHint.textContent =
        address === '127.0.0.1'
          ? 'This link only works on this computer. Copy it into a browser here.'
          : 'Scan with a device on the same network. Only share the link with people you trust.'
      readoutTitle.textContent = run.demo ? 'Demo data' : 'Live data'
      renderFeed()
      setState('live')
      updateQr()
      panelSelect.focus()
    }

    async function stopBroadcast() {
      setState('stopping')
      if (await attempt('Could not stop the broadcast.', () => desktop.stop())) dialog.close()
      else setState('live')
    }

    function link() {
      const panel = panelSelect.value ? `&panel=${encodeURIComponent(panelSelect.value)}` : ''
      return url + panel + (restoreInput.checked ? '&restore=1' : '')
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
      if (!(await attempt('Could not copy the link.', () => desktop.copy(link())))) return
      resetCopy()
      copyText.textContent = 'Copied'
      copy.firstChild.replaceWith(icon('Check'))
      copyTimer = setTimeout(resetCopy, 1800)
    }

    function renderFeed() {
      const { demo, app, direct } = run
      const connected = feed.state === 'connected'
      if (demo) dataCell.set('demo', 'Demo data', 'Made-up values, not from a simulator')
      else if (!hasSource) dataCell.set('off', 'No live data', 'This profile is keyboard only')
      else {
        const [tone, label] = FEED[feed.state] || FEED.connecting
        const aircraft = feed.values?.aircraft
        dataCell.set(
          tone,
          `${sourceName} ${label}`,
          aircraft || feed.detail || 'Waiting for the first values',
        )
      }

      if (!app) keysCell.set('off', 'Keyboard off', 'No keys are sent')
      else if (feed.focus === false)
        keysCell.set('wait', 'Keys paused', `Click the ${app.name} window to send keys`)
      else if (feed.focus) keysCell.set('ok', `Keys go to ${app.name}`, 'It is the active window')
      else keysCell.set('wait', `Keys go to ${app.name}`, 'Only while it is the active window')

      // The host checks the target window before commands too.
      if (direct && connected && app && feed.focus === false)
        commandsCell.set('wait', 'Commands paused', `Click the ${app.name} window to send commands`)
      else if (direct && connected) commandsCell.set('ok', 'Commands on', `Sent straight to ${sourceName}`)
      else if (direct) commandsCell.set('wait', 'Commands paused', `Waiting for ${sourceName}`)
      else
        commandsCell.set(
          'off',
          'Commands off',
          demo || canDirect
            ? 'No simulator commands are sent'
            : hasSource
              ? `Not available for ${sourceName}`
              : 'Needs a live data source',
        )

      // Never leave the last values on screen after the source is lost.
      const values = (demo || connected) && feed.values ? feed.values : {}
      for (const { field, value, unitText } of readouts) {
        const text = reading(field, values[field])
        setText(value, text)
        unitText.hidden = text === '—'
      }
    }

    function onFeed(next) {
      feed = next
      if (run) renderFeed()
    }

    function addDevice(id) {
      const name = el('input', { type: 'text', maxLength: 48, spellcheck: false, title: 'Rename' })
      const page = el('span')
      const lastTap = el('span')
      const lastAction = el('span')
      const select = el(
        'select',
        {},
        placeholder('Choosing a panel'),
        ...profile.panels.map((p) => option(p.id, p.name)),
      )
      const action = (iconName, onclick) =>
        el('button', { type: 'button', className: 'broadcast-icon', onclick }, icon(iconName))
      const identify = action('BellRing', () =>
        attempt(`Could not identify ${entry.name}.`, () => desktop.identify({ id })),
      )
      const disconnect = action('Unplug', () =>
        attempt(`Could not disconnect ${entry.name}.`, () => desktop.disconnect({ id })),
      )
      const entry = { name: '', panelId: '', page, lastTap, lastAction, select }

      entry.setName = (next) => {
        if (entry.name === next) return
        entry.name = next
        if (document.activeElement !== name) name.value = next
        name.setAttribute('aria-label', `Name of ${next}`)
        select.setAttribute('aria-label', `Panel on ${next}`)
        for (const [node, verb] of [
          [identify, 'Identify'],
          [disconnect, 'Disconnect'],
        ]) {
          node.title = `${verb} ${next}`
          node.setAttribute('aria-label', node.title)
        }
      }
      name.onkeydown = (event) => {
        if (event.isComposing || !['Enter', 'Escape'].includes(event.key)) return
        event.preventDefault()
        if (event.key === 'Escape') name.value = entry.name
        name.blur()
      }
      name.onblur = async () => {
        const next = name.value.trim()
        const changed = next && next !== entry.name && rows.has(id)
        if (
          !changed ||
          !(await attempt(`Could not rename ${entry.name}.`, () => desktop.rename({ id, name: next })))
        )
          name.value = entry.name
      }
      select.onchange = async () => {
        const assigned = await attempt(`Could not change the panel on ${entry.name}.`, () =>
          desktop.assign({ id, panel: select.value }),
        )
        if (!assigned) select.value = entry.panelId
      }
      entry.row = el(
        'li',
        {},
        icon('TabletSmartphone'),
        el('div', {}, name, page),
        el('div', { className: 'broadcast-last' }, lastTap, lastAction),
        select,
        el('div', { className: 'broadcast-actions' }, identify, disconnect),
      )
      rows.set(id, entry)
      list.append(entry.row)
      return entry
    }

    function describeTap({ keys, command, timer }) {
      if (timer) return timer + ' stopwatch'
      if (!command && !keys?.length) return 'No action assigned'
      const text = command ? Dashboard.commands[command]?.label || 'Unknown command' : window.chordText(keys)
      return (command ? run.direct : run.app) ? text : `${text} (not sent)`
    }

    // Rows are updated in place so an open panel menu or a name being typed is kept.
    function onDevices(devices) {
      const ids = new Set(devices.map((d) => d.id))
      for (const [id, entry] of rows) {
        if (ids.has(id)) continue
        rows.delete(id)
        entry.row.remove()
      }
      for (const device of devices) {
        const known = rows.get(device.id)
        const entry = known || addDevice(device.id)
        const panel = profile.panels.find((p) => p.id === device.panelId)
        const page = panel?.pages.find((p) => p.id === device.pageId)
        entry.setName(device.name || `Device ${device.id}`)
        setText(entry.page, page ? `Page: ${page.name}` : 'No page open')
        setText(
          entry.lastTap,
          device.last ? `Last tap: ${device.last.label || 'unnamed control'}` : 'No taps yet',
        )
        setText(entry.lastAction, device.last ? describeTap(device.last) : '')
        entry.lastTap.parentNode.title = [entry.lastTap.textContent, entry.lastAction.textContent]
          .filter(Boolean)
          .join('\n')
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
      setState('setup')
      loadSetup().then(() => {
        if (alertBox.hidden) showError('Broadcast stopped because the computer locked or went to sleep.')
      })
    }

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

    session = { onDevices, onStopped, onFeed }
    setState('setup')
    document.body.append(dialog)
    dialog.showModal()
    ;(last.mode === 'demo' ? demoInput : liveInput).focus()
    loadSetup()
  }
})()
