/* Template gallery, plus the export and import dialogs. Callers clone, save and select what is added. */
;(() => {
  const sourceOf = (profile) => profile.source || 'none'
  const count = (n, noun) => `${n} ${noun}${n === 1 ? '' : 's'}`

  function el(tag, className, ...children) {
    const node = document.createElement(tag)
    if (className) node.className = className
    node.append(...children.filter(Boolean))
    return node
  }

  function button(label, className, onclick, icon) {
    const node = el('button', className, icon && lucide.createElement(lucide.icons[icon]))
    node.type = 'button'
    node.onclick = onclick
    if (label) node.append(el('span', '', label))
    return node
  }

  function summary(profile) {
    const pages = profile.panels.reduce((total, panel) => total + panel.pages.length, 0)
    return `${count(profile.panels.length, 'panel')}, ${count(pages, 'page')}`
  }

  const sizes = new ResizeObserver((entries) => {
    for (const { target, contentRect } of entries) {
      const surface = target.firstChild
      const scale = Math.min(
        contentRect.width / surface.offsetWidth,
        contentRect.height / surface.offsetHeight,
      )
      surface.style.transform = `translate(-50%, -50%) scale(${scale})`
    }
  })

  function thumbnail(panel, source) {
    const surface = el('div')
    const page = panel.pages[0]
    drawPanel(surface, panel, page)
    updatePanel(surface, page, { values: Dashboard.demo(0, source) })
    surface.style.width = `${panel.width}px`
    surface.style.height = `${panel.height}px`
    const box = el('div', 'gallery-thumb', surface)
    box.inert = true
    box.setAttribute('aria-hidden', 'true')
    sizes.observe(box)
    return box
  }

  function openDialog(className, title, intro) {
    const dialog = el('dialog', `gallery ${className}`)
    const close = button('', 'gallery-close', () => dialog.close(), 'X')
    close.title = 'Close'
    close.setAttribute('aria-label', 'Close')
    dialog.setAttribute('aria-label', title)
    dialog.append(el('header', '', el('div', '', el('h2', '', title), el('p', '', intro)), close))
    dialog.onclose = () => {
      sizes.disconnect()
      dialog.remove()
    }
    document.body.append(dialog)
    return dialog
  }

  // Shared by the gallery and import: choose a profile, look through its panels, then add.
  function browse({ title, intro, note, profiles, profile, addPanel, profileActions }) {
    const dialog = openDialog('gallery-browser', title, intro)
    const list = el('div', 'gallery-list')
    const detail = el('div', 'gallery-detail')
    const error = el('p', 'gallery-error')
    const footer = el('footer')
    error.setAttribute('role', 'alert')
    error.hidden = true
    let chosen, panel

    async function run(action) {
      footer.inert = true
      error.hidden = true
      try {
        await action()
        dialog.close()
      } catch (err) {
        error.textContent = err.message
        error.hidden = false
      } finally {
        footer.inert = false
      }
    }

    const panelAction = button(`Add panel to ${profile.name}`, 'outline', () => run(() => addPanel(panel)))
    footer.append(
      panelAction,
      ...profileActions.map(({ label, primary, action }) =>
        button(label, primary ? 'primary' : 'outline', () => run(() => action(chosen))),
      ),
    )

    function choose(next) {
      chosen = next
      profiles.forEach((item, i) => list.children[i].setAttribute('aria-pressed', item === chosen))
      const source = sourceOf(chosen)
      const matches = source === sourceOf(profile)
      const stage = el('div', 'gallery-stage')
      const pages = el('p')
      const tabs = el('div', 'gallery-tabs')

      function show(nextPanel) {
        panel = nextPanel
        chosen.panels.forEach((item, i) => tabs.children[i].setAttribute('aria-pressed', item === panel))
        if (stage.firstChild) sizes.unobserve(stage.firstChild)
        stage.replaceChildren(thumbnail(panel, source))
        pages.textContent = `${panel.width} × ${panel.height}. ${panel.pages.length === 1 ? 'Page' : 'Pages'}: ${panel.pages.map((page) => page.name).join(', ')}`
      }

      tabs.append(...chosen.panels.map((item) => button(item.name, '', () => show(item))))
      show(chosen.panels[0])
      panelAction.disabled = !matches
      if (detail.children[1]) sizes.unobserve(detail.children[1].firstChild)
      detail.replaceChildren(
        el(
          'div',
          'gallery-heading',
          el('h3', '', chosen.name),
          el('span', 'gallery-source', Dashboard.sources[source]),
        ),
        stage,
        tabs,
        pages,
        el(
          'p',
          '',
          matches
            ? note
            : `To add one panel, first open a profile set to ${Dashboard.sources[source]}. ${profile.name} is set to ${Dashboard.sources[sourceOf(profile)]}.`,
        ),
      )
      detail.scrollTop = 0
    }

    list.append(
      ...profiles.map((item) => {
        const card = button('', 'gallery-card', () => choose(item))
        card.append(
          thumbnail(item.panels[0], sourceOf(item)),
          el('strong', '', item.name),
          el('small', '', Dashboard.sources[sourceOf(item)]),
          el('small', '', summary(item)),
        )
        return card
      }),
    )
    dialog.append(el('div', 'gallery-body', list, detail), error, footer)
    const initial = profiles.find((item) => sourceOf(item) === sourceOf(profile)) || profiles[0]
    choose(initial)
    dialog.showModal()
    list.children[profiles.indexOf(initial)].focus()
  }

  window.showGallery = ({ profile, addProfile, addPanel }) =>
    browse({
      title: 'Template gallery',
      intro: 'Previews use example data.',
      note: 'Check the shortcuts against your own game settings after adding.',
      profiles: [...cockpitTemplates(), ...starterWorkspace().profiles],
      profile,
      addPanel,
      profileActions: [{ label: 'Add as new profile', primary: true, action: addProfile }],
    })

  window.shareWorkspace = ({ data, profile, panel, notify }) => {
    const dialog = openDialog(
      'gallery-share',
      'Export',
      'Save a Touchdown file to share or keep as a backup.',
    )
    const choices = [
      {
        title: 'This panel',
        name: panel.name,
        contents: count(panel.pages.length, 'page'),
        // The file format holds profiles, so a single panel travels in a profile of its own.
        profiles: [{ ...profile, name: panel.name, panels: [panel] }],
      },
      { title: 'This profile', name: profile.name, contents: summary(profile), profiles: [profile] },
      {
        title: 'Entire workspace',
        name: data.profiles.map((item) => item.name).join(', '),
        contents: count(data.profiles.length, 'profile'),
        profiles: data.profiles,
      },
    ]
    const form = el('form')
    form.append(
      ...choices.map(({ title, name, contents }, i) => {
        const input = el('input')
        input.type = 'radio'
        input.name = 'share'
        input.value = i
        input.checked = i === 0
        return el(
          'label',
          'gallery-choice',
          input,
          el('span', '', el('strong', '', title), el('span', '', name), el('small', '', contents)),
        )
      }),
      el(
        'p',
        '',
        'The file includes layouts, bindings, images and fonts. Export the entire workspace to include saved parts.',
      ),
    )
    const save = button('Export', 'primary', null, 'Download')
    save.type = 'submit'
    form.append(
      el(
        'footer',
        '',
        button('Cancel', '', () => dialog.close()),
        save,
      ),
    )
    form.onsubmit = async (event) => {
      event.preventDefault()
      const { profiles } = choices[form.elements.share.value]
      dialog.close()
      try {
        await desktop.exportFile(profiles === data.profiles ? data : { version: 1, profiles })
      } catch (err) {
        notify(err.message)
      }
    }
    dialog.append(form)
    dialog.showModal()
    form.elements.share[0].focus()
  }

  window.importWorkspace = async ({ profile, addProfiles, addPanel, notify }) => {
    try {
      const imported = await desktop.importFile()
      if (!imported) return
      const { profiles } = imported
      const several = profiles.length > 1
      const profileActions = [
        {
          label: several ? 'Add this profile' : 'Add as new profile',
          primary: !several,
          action: (item) => addProfiles([item], several ? [] : imported.parts),
        },
      ]
      if (several)
        profileActions.push({
          label: 'Add all profiles',
          primary: true,
          action: () => addProfiles(profiles, imported.parts),
        })
      browse({
        title: 'Import',
        intro:
          `This file contains ${count(profiles.length, 'profile')}. Your existing profiles stay as they are.` +
          (imported.parts?.length ? ' Adding all profiles also imports saved parts.' : ''),
        note: 'Check the shortcuts against your own game settings after adding.',
        profiles,
        profile,
        addPanel,
        profileActions,
      })
    } catch (err) {
      notify(err.message)
    }
  }
})()
