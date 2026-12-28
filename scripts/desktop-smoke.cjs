// Real editor, broadcast and five isolated browser sessions. Loopback and Demo only.
// The host never gets a keyboard target, and the test never touches the user's workspace.
const path = require('node:path')
const fs = require('node:fs')
const { tmpdir } = require('node:os')
const assert = require('node:assert/strict')
if (!process.versions.electron) {
  const folder = fs.mkdtempSync(path.join(tmpdir(), 'touchdown-test-'))
  try {
    const env = { ...process.env, TOUCHDOWN_TEST_FOLDER: folder }
    delete env.ELECTRON_RUN_AS_NODE
    const child = require('node:child_process').spawnSync(require('electron'), [__filename], {
      stdio: 'inherit',
      env,
      timeout: 90000,
    })
    if (child.error) throw child.error
    process.exitCode = child.status ?? 1
  } finally {
    fs.rmSync(folder, { recursive: true, force: true })
  }
} else {
  const { app, BrowserWindow, shell } = require('electron')
  app.setPath('userData', process.env.TOUCHDOWN_TEST_FOLDER)
  app.dock?.hide()
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  const run = (win, js) => win.webContents.executeJavaScript(js, true)
  async function until(win, js) {
    const end = Date.now() + 5000
    while (!(await run(win, js))) {
      if (Date.now() > end) throw Error('Timed out waiting for ' + js)
      await wait(30)
    }
  }
  const errors = []
  function watch(win) {
    win.webContents.on('console-message', (e) => {
      if (e.level === 'error') errors.push(e.message)
    })
  }
  // Record the URL passed to the QR encoder in memory, just as a device would scan it.
  let url
  const qr = require('qrcode'),
    toDataURL = qr.toDataURL
  qr.toDataURL = (link, ...args) => {
    url = link
    return toDataURL(link, ...args)
  }
  // Exercise the real Help button and file copy without opening the user's browser.
  let guide
  shell.openPath = async (file) => {
    guide = file
    return ''
  }
  async function checkGuide(win) {
    await run(win, "document.querySelector('#guide').click()")
    const reader = new BrowserWindow({ show: false, width: 390, height: 780, useContentSize: true })
    watch(reader)
    for (let attempt = 0; !guide && attempt < 100; attempt++) await wait(20)
    assert.equal(guide, path.join(app.getPath('userData'), 'Touchdown-User-Guide.html'))
    await reader.loadFile(guide)
    assert.equal(await run(reader, "document.querySelectorAll('article').length"), 7)
    assert.equal(
      await run(
        reader,
        `[...document.links].every(link =>
      link.getAttribute('href').startsWith('#') ? !!document.getElementById(link.hash.slice(1)) :
      link.protocol === 'https:' || link.protocol === 'data:')`,
      ),
      true,
    )
    assert.equal(
      await run(
        reader,
        `Promise.all([...document.images].map(img => {
      img.loading='eager'
      return img.decode().then(() => img.src.startsWith('data:') && img.naturalWidth > 0)
    })).then(values => values.length > 0 && values.every(Boolean))`,
      ),
      true,
    )
    assert.equal(await run(reader, 'document.documentElement.scrollWidth<=innerWidth'), true)
    for (const name of ['training-rig', 'race-workshop']) {
      const encoded = await run(
        reader,
        `document.querySelector('a[download="${name}.json"]').href.split(',')[1]`,
      )
      const data = JSON.parse(Buffer.from(encoded, 'base64'))
      require('../workspace').validate(data)
      assert.deepEqual(data, require('../docs/' + name + '.json'))
    }
    reader.destroy()
    console.log('Offline guide, links, illustrations, phone layout and both practice workspaces passed')
  }
  async function checkRaceDash(win) {
    const edit = (js) => run(win, js)
    await edit(`{
      const menu=document.querySelector('#profile select')
      menu.selectedIndex=2
      menu.dispatchEvent(new Event('change'))
      document.querySelector('#preview').click()
    }`)
    const setField = (value) =>
      edit(`{
      const field = document.querySelector('[aria-label="Data field"]')
      field.value='${value}'
      field.dispatchEvent(new Event('change'))
    }`)
    const segment = (name) =>
      edit(
        `[...document.querySelectorAll('.preview-segments button')].find(b=>b.textContent==='${name}').click()`,
      )
    await setField('fuel')
    await segment('Set')
    for (const value of [13, 12, 9]) {
      await edit(`{
        const input=document.querySelector('[aria-label="Exact test value"]')
        input.value=${value}
        input.dispatchEvent(new Event('input'))
        input.dispatchEvent(new Event('change'))
      }`)
      assert.equal(
        await edit(
          `document.querySelector('.control-lamp[aria-label^="Low Fuel,"]').classList.contains('flash')`,
        ),
        value <= 12,
      )
    }
    await segment('Unavailable')
    assert.equal(
      await edit(`!!document.querySelector('.control-lamp.unknown[aria-label="Low Fuel, no data"]')`),
      true,
    )
    await setField('inPit')
    await segment('On')
    await until(win, "document.querySelector('#tabs button.selected').textContent==='Pit Stop'")
    await segment('Off')
    await until(win, "document.querySelector('#tabs button.selected').textContent==='Race'")
    await edit(`{
      document.querySelector('#preview').click()
      const menu=document.querySelector('#profile select')
      menu.selectedIndex=0
      menu.dispatchEvent(new Event('change'))
    }`)
    console.log('Fuel warning, missing data and pit entry and exit passed')
  }
  async function test(win) {
    watch(win)
    const edit = (js) => run(win, js)
    const ready = (js) => until(win, js)
    await ready("document.querySelector('#saved').textContent==='Saved locally'")
    assert.equal(await edit("document.querySelector('#source').value"), 'xplane')
    await checkGuide(win)
    await checkRaceDash(win)
    await edit("document.querySelector('#templates').click()")
    assert.equal(await edit("document.querySelectorAll('.gallery-list button').length"), 6)
    await edit("document.querySelector('.gallery').close()")
    await edit(`
      document.querySelector('#layers button:last-child').click()
      document.querySelector('#layers button:nth-last-child(2)').dispatchEvent(new MouseEvent('click',{bubbles:true,shiftKey:true}))
      document.querySelector('[aria-label="Group selection"]').click()
      document.querySelector('#save-part').click()
      document.querySelector('#popup input').value='My lights'
      document.querySelector('#popup .primary').click()
      document.querySelector('#tabs [aria-label="New page"]').click()
      document.querySelector('#popup input').value='Checklist'
      document.querySelector('#popup .primary').click()
      document.querySelector('#parts').click()
      document.querySelector('#popup .part-list button').click()
    `)
    await ready("document.querySelector('#saved').textContent==='Saved locally'")
    assert.equal(await edit("document.querySelectorAll('#canvas .control').length"), 2)
    await edit(`
      document.querySelector('.rules-button').click()
      document.querySelector('.rules-modal [aria-label="Add rule"]').click()
      const field = document.querySelector('.rule-row select')
      field.value='aircraft'
      field.dispatchEvent(new Event('change'))
      const text = document.querySelector('.rule-row input')
      text.value='Bonanza'
      text.dispatchEvent(new Event('input'))
      document.querySelector('.rules-modal .primary').click()
      document.querySelector('#preview').click()
      document.querySelector('.preview-devices button:last-child').click()
      document.querySelector('[title="Rotate device"]').click()
    `)
    await ready("document.getElementById('frame').classList.contains('device')")
    await edit("document.querySelector('.preview-rules button').click()")
    await ready("document.querySelector('#tabs button.selected').textContent === 'Radio'")
    await edit("document.querySelector('#preview').click();document.querySelector('#tabs button').click()")
    console.log('Editor, group, saved part, aircraft rule and device preview passed')
    const broadcast = async (restore = false) => {
      url = null
      await edit("document.getElementById('broadcast').click()")
      await ready('document.querySelector(\'#broadcast-address option[value="127.0.0.1"]\') !== null')
      await edit(`
        document.querySelector('[name="broadcast-mode"][value="demo"]').click()
        document.getElementById('broadcast-address').value='127.0.0.1'
        document.querySelector('.broadcast-setup [type="submit"]').click()
      `)
      await ready("!!document.querySelector('.broadcast-live:not([hidden]) .broadcast-qr img:not([hidden])')")
      if (restore) {
        await edit("document.querySelector('.broadcast-join input[type=checkbox]').click()")
        await ready("!document.querySelector('.broadcast-qr img').hidden")
        assert.ok(url.endsWith('&restore=1'))
      }
      assert.equal(new URL(url).hostname, '127.0.0.1')
    }
    const open = async (id) => {
      const device = new BrowserWindow({
        show: false,
        width: id === 4 ? 420 : 1180,
        height: id === 4 ? 800 : 820,
        webPreferences: { partition: 'device-' + id, sandbox: true, backgroundThrottling: false },
      })
      watch(device)
      await device.loadURL(url)
      await until(
        device,
        "document.getElementById('notice').hidden && !!document.querySelector('#surface .control')",
      )
      return device
    }
    const stop = async () => {
      await edit("document.querySelector('.broadcast-stop').click()")
      await ready("document.querySelector('dialog.broadcast')===null")
    }
    await broadcast()
    const devices = []
    for (let i = 0; i < 5; i++) devices.push(await open(i))
    await ready("document.querySelectorAll('.broadcast-devices li').length===5")
    const first = devices[0],
      last = devices[4]
    const gear = '.control-toggle[aria-label="Gear"]'
    await until(first, `document.querySelector('${gear}').classList.contains("active")`)
    await run(
      first,
      `const gearControl=document.querySelector('${gear}');for(const type of ['keydown','keyup'])gearControl.dispatchEvent(new KeyboardEvent(type,{key:'Enter',code:'Enter',bubbles:true}))`,
    )
    await until(last, `!document.querySelector('${gear}').classList.contains("active")`)
    await edit(`
      const row=document.querySelector('.broadcast-devices li:last-child')
      const name = row.querySelector('input')
      name.focus()
      name.value='Right console'
      name.blur()
      const panelChoice = row.querySelector('select')
      panelChoice.selectedIndex=2
      panelChoice.dispatchEvent(new Event('change'))
      row.querySelector('.broadcast-actions button').click()
    `)
    await until(
      last,
      "document.querySelector('#panel-name').textContent==='Approach Phone' && !document.getElementById('identify').hidden",
    )
    assert.equal(await run(first, "document.getElementById('panel-name').textContent"), 'Flight Deck')
    await run(last, "document.querySelector('#tabs button:nth-child(2)').click()")
    await ready("document.querySelector('.broadcast-devices li:last-child').textContent.includes('Radio')")
    const original = url
    for (const device of devices) device.destroy()
    await stop()
    await broadcast(true)
    assert.notEqual(url.split('&')[0], original.split('&')[0])
    const restored = await open(4)
    await until(
      restored,
      "document.getElementById('device-id').textContent.startsWith('Right console') && document.querySelector('#tabs button[aria-current]').textContent==='Radio' && document.getElementById('panel-name').textContent==='Approach Phone'",
    )
    await edit("document.querySelector('.broadcast-devices .broadcast-actions button:last-child').click()")
    await until(restored, "!document.getElementById('notice').hidden")
    restored.destroy()
    await stop()
    assert.deepEqual(errors, [])
    console.log(
      'Five screens, gear feedback, reassignment, rename, identify, saved layout and disconnect passed',
    )
  }
  app.once('browser-window-created', (_, win) => {
    win.webContents.once('did-finish-load', async () => {
      try {
        await test(win)
        app.quit()
      } catch (error) {
        console.error(String(error.stack).replace(/#token=[a-f0-9]+/g, '#token=…'))
        if (errors.length) console.error(errors.slice(-3))
        app.exit(1)
      }
    })
  })
  require('../main')
}
