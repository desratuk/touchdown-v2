// A rule changes only this panel. It cannot trigger a shortcut or simulator command.
;(() => {
  window.editRules = (profile, panel, save) => {
    const modal = element('dialog', null, 'rules-modal')
    const rules = structuredClone(panel.rules || [])
    const fields = Object.entries(Dashboard.fields).filter(([, f]) => f.sources.includes(profile.source))
    const flying = ['msfs', 'xplane'].includes(profile.source)
    if (flying) fields.unshift(['aircraft', { label: 'Aircraft name' }])
    const form = element('form')
    const list = element('div', null, 'rule-list')
    const header = element('div', null, 'row')
    const heading = element('h2', 'Page rules')
    header.append(
      heading,
      element('div', null, 'spacer'),
      button('X', 'Close', () => modal.close()),
    )
    const hint = element(
      'p',
      'Switch pages when a condition becomes true. The first match wins. You can still change tabs by hand.',
    )
    const example = fields.some(([k]) => k === 'inPit') ? 'inPit' : 'gearHandle'
    const add = button(
      'Plus',
      'Add rule',
      () => {
        rules.push({ field: example, op: '=', value: 1, pageId: panel.pages[1].id })
        render()
        list.lastChild.scrollIntoView({ block: 'nearest' })
      },
      'Add rule',
      'outline',
    )
    function choice(label, choices, value, change) {
      const select = element('select')
      select.setAttribute('aria-label', label)
      for (const [id, text] of choices) select.add(new Option(text, id, false, id === value))
      select.onchange = () => change(select.value)
      return select
    }
    function render() {
      list.replaceChildren()
      add.disabled = !fields.length || panel.pages.length < 2 || rules.length >= 16
      const pages = panel.pages.map((pg) => [pg.id, pg.name])
      for (const [i, rule] of rules.entries()) {
        const row = element('div', null, 'rule-row')
        const value = element('input')
        const aircraft = rule.field === 'aircraft'
        value.type = aircraft ? 'text' : 'number'
        value.maxLength = 128
        if (aircraft) {
          value.placeholder = 'e.g. 172'
          value.pattern = '.*\\S.*'
          row.classList.add('aircraft-rule')
        }
        value.step = 'any'
        value.min = -1e9
        value.max = 1e9
        value.required = true
        value.value = rule.value
        value.setAttribute('aria-label', aircraft ? 'Aircraft name contains' : 'Threshold')
        value.oninput = () => {
          rule.value = aircraft ? value.value.trim() : value.valueAsNumber
        }
        const available = fields.some(([k]) => k === rule.field)
        const options = fields.map(([k, f]) => [k, f.label + (f.unit ? ' (' + f.unit + ')' : '')])
        if (!available)
          options.push([
            rule.field,
            (aircraft ? 'Aircraft name' : Dashboard.fields[rule.field].label) + ' (unavailable)',
          ])
        const field = choice('Reading', options, rule.field, (k) => {
          if (k === 'aircraft') Object.assign(rule, { op: 'contains', value: '' })
          else if (aircraft || !Number.isFinite(rule.value)) Object.assign(rule, { op: '=', value: 1 })
          rule.field = k
          render()
        })
        field.classList.toggle('danger', !available)
        const op = choice(
          'Condition',
          [
            ['=', '='],
            ['!=', '≠'],
            ['<', '<'],
            ['<=', '≤'],
            ['>', '>'],
            ['>=', '≥'],
          ],
          rule.op,
          (v) => (rule.op = v),
        )
        const target = choice('Open page', pages, rule.pageId, (id) => (rule.pageId = id))
        const remove = button(
          'Trash2',
          'Remove rule',
          () => {
            rules.splice(i, 1)
            render()
          },
          '',
          'danger',
        )
        const up = button('ChevronUp', 'Move earlier', () => {
          rules.splice(i - 1, 0, ...rules.splice(i, 1))
          render()
        })
        for (const b of [up, remove]) b.type = 'button'
        up.disabled = i === 0
        row.append(
          field,
          aircraft ? element('span', 'contains') : op,
          value,
          icon('ArrowRight'),
          target,
          up,
          remove,
        )
        list.append(row)
      }
      if (!fields.length || panel.pages.length < 2)
        list.append(
          element(
            'p',
            !fields.length
              ? 'Choose a game in the profile data source first.'
              : 'Add a second page to use automatic page changes.',
          ),
        )
      else if (!rules.length)
        list.append(
          element(
            'p',
            example === 'inPit'
              ? 'Try opening your pit controls when On pit road equals 1.'
              : 'Try opening an approach checklist when Gear handle down equals 1.',
          ),
        )
    }
    const actions = element('div', null, 'row')
    const done = button('Check', 'Save rules', null, 'Save rules', 'primary')
    done.type = 'submit'
    add.type = 'button'
    const cancel = button(null, 'Cancel', () => modal.close(), 'Cancel')
    cancel.type = 'button'
    actions.append(add, element('div', null, 'spacer'), cancel, done)
    form.onsubmit = (e) => {
      e.preventDefault()
      if (
        !rules.every((r) =>
          r.field === 'aircraft' ? r.value.trim() : Number.isFinite(r.value) && Math.abs(r.value) <= 1e9,
        )
      )
        return
      if (rules.length) panel.rules = rules
      else delete panel.rules
      modal.close()
      save()
    }
    form.append(list, actions)
    if (flying)
      hint.append(
        ' Match part of the aircraft name shown in Broadcast to open a cockpit page when that aircraft loads.',
      )
    modal.append(header, hint, form)
    modal.onclose = () => modal.remove()
    document.body.append(modal)
    render()
    modal.showModal()
  }
})()
