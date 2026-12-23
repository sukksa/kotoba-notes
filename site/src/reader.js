;(() => {
  const body = document.body,
    article = $('article'),
    host = $('.scroll')
  const topics = $('.topics'),
    nav = $('nav', topics),
    prefs = $('.prefs'),
    shade = $('.shade')
  const key = 'position.' + body.dataset.note
  const toc = $$('a', nav).map((link) => ({ link, heading: $(link.hash) }))
  let current,
    ready = false,
    timer,
    tableKey = '',
    panel,
    trigger,
    anchor,
    blocks = []
  remember('level', $('.folio span').textContent.slice(0, 2))

  // Keep short grammar units together without altering the text of the notes.
  function phrase(text) {
    const node = document.createElement('span')
    node.className = 'phrase'
    node.textContent = text
    return node
  }
  for (const el of $$('article p,article p strong,.summary td')) {
    const summary = el.closest('.summary')
    for (const run of Array.from(el.childNodes)) {
      if (run.nodeType !== Node.TEXT_NODE) continue
      const parts = run.data.split(
        summary ? /(?<=[、／])/ : /(「[^「」]{1,7}」)/,
      )
      if (parts.length > 1)
        run.replaceWith(
          ...parts
            .filter(Boolean)
            .map((part) =>
              summary || /^「[^「」]{1,7}」$/.test(part) ? phrase(part) : part,
            ),
        )
    }
  }
  for (const node of $$('article h3,article h4,.topics a')) {
    if (!node.textContent.startsWith('名词₁＋は＋名词₂＋')) continue
    node.classList.add('formula')
    node.replaceChildren(
      ...node.textContent.split(/(?<=名词₂＋)|(?<=／)/).map(phrase),
    )
  }

  const tables = $$('.table-block').map((block) => {
    const source = $('table', block)
    const labels = Array.from(source.rows[0].cells, (c) => c.textContent)
    const pair =
      labels.length === 4 && labels[1] === '读音' && labels[3] === '读音'
    if (pair && labels[0] === '月数') {
      for (const td of $$('td:nth-child(even)', source)) {
        if (td.children.length || !td.textContent.includes('／')) continue
        const split = td.textContent.split(/(?<=／)/)
        td.replaceChildren(...split.map(phrase))
      }
    }
    return {
      source,
      block,
      count: labels.length,
      pair,
      months: pair && labels[0] === '月数',
    }
  })
  function groupColumns(count, cap, pair) {
    if (pair)
      return [
        [0, 1],
        [2, 3],
      ]
    const groups = []
    let col = 1
    for (let left = Math.ceil((count - 1) / (cap - 1)); left > 0; left--) {
      const size = Math.ceil((count - col) / left)
      groups.push([0, ...Array.from({ length: size }, () => col++)])
    }
    return groups
  }
  function fitTables(force = false) {
    const width = article.getBoundingClientRect().width
    const unit = parseFloat(getComputedStyle($('table') || article).fontSize)
    const id = [width, unit].join('/')
    if (!width || (!force && id === tableKey)) return
    tableKey = id
    article.classList.toggle('narrow', width < unit * 13)
    for (const { source, block, count, months } of tables) {
      source.classList.toggle(
        'compact',
        count * unit * 3.08 + 16 * (count - 1) > width,
      )
      source.classList.toggle('roomy', months && width >= unit * 17 + 36)
      if (block.firstChild !== source) block.replaceChildren(source)
    }
    const overflow = tables.filter(
      ({ source, count }) =>
        count > 2 && source.getBoundingClientRect().width > width + 0.1,
    )
    for (const { source, block, count, pair } of overflow) {
      const cap = Math.min(
        count - 1,
        Math.max(2, Math.floor((width + 4) / (unit * 3.1 + 5))),
      )
      const groups = groupColumns(count, cap, pair)
      const pieces = groups.map((cols, i) => {
        const table = source.cloneNode(false)
        table.className = 'compact'
        table.createTHead()
        const tbody = table.createTBody()
        for (const row of source.rows) {
          if (pair && i && !cols.some((c) => row.cells[c]?.textContent.trim()))
            continue
          const tr = row.cloneNode(false)
          if (i) {
            tr.dataset.row = row.id
            tr.removeAttribute('id')
          }
          for (const c of cols)
            tr.append(
              row.cells[c]?.cloneNode(true) || document.createElement('td'),
            )
          ;(row.parentNode === source.tHead ? table.tHead : tbody).append(tr)
        }
        return table
      })
      block.replaceChildren(...pieces)
    }
    blocks = $$('[id],tr[data-row]', article)
    if (ready && location.hash) searchTarget(false)
    return true
  }

  // Reading positions use source block IDs so the anchor survives a change of type size.
  function top(node) {
    return node.getBoundingClientRect().top - host.getBoundingClientRect().top
  }
  function position() {
    if (host.scrollTop < 4) return { y: 0 }
    let lo = 0,
      hi = blocks.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (top(blocks[mid]) < 20) lo = mid + 1
      else hi = mid
    }
    const node = blocks[lo - 1]
    if (!node) return { y: host.scrollTop }
    const table = node.closest('table')
    const column = table
      ? Array.from(table.parentNode.children).indexOf(table)
      : 0
    return {
      id: node.id || node.dataset.row,
      column,
      offset: top(node),
      y: host.scrollTop,
    }
  }
  function targets(id) {
    return /^[a-z]\w*$/.test(id) ? $$(`#${id},[data-row="${id}"]`, article) : []
  }
  function restore(pos) {
    const nodes = targets(pos.id)
    const node = nodes[pos.column] || nodes[0]
    host.scrollTop = node ? host.scrollTop + top(node) - pos.offset : pos.y || 0
    anchor = position()
  }
  function preserve(change) {
    const before = position()
    change()
    fitTables(true)
    restore(before)
    track()
  }
  function save() {
    if (ready) remember(key, JSON.stringify(position()))
  }
  function reveal() {
    if (!current || !nav.clientHeight) return
    const item = current.link.getBoundingClientRect(),
      r = nav.getBoundingClientRect()
    if (item.top < r.top || item.bottom > r.bottom)
      nav.scrollTop += item.top - r.top - r.height * 0.33
  }
  function track() {
    if (!toc.length) return
    let lo = 0,
      hi = toc.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (top(toc[mid].heading) <= 42) lo = mid + 1
      else hi = mid
    }
    let i = lo - 1
    if (host.scrollHeight - host.clientHeight - host.scrollTop < 2)
      i = toc.length - 1
    const item = toc[Math.max(0, i)]
    if (current === item) return
    current = item
    for (const { link } of toc) {
      link.removeAttribute('aria-current')
      link.classList.remove('in-section')
    }
    item.link.setAttribute('aria-current', 'location')
    let major = item.link
    while (major && !major.classList.contains('depth-2'))
      major = major.previousElementSibling
    major?.classList.add('in-section')
    if (!mobile.matches) reveal()
  }
  function jump(node) {
    host.scrollTop += top(node) - 22
    anchor = position()
    track()
    host.focus({ preventScroll: true })
  }
  function searchTarget(scroll = true) {
    for (const mark of $$('mark', article)) {
      const parent = mark.parentNode
      mark.replaceWith(mark.textContent)
      parent.normalize()
    }
    const [id, raw] = location.hash.slice(1).split(':')
    if (!id) return false
    const nodes = targets(id)
    if (!nodes.length) return false
    let term = ''
    try {
      term = decodeURIComponent(raw || '').toLowerCase()
    } catch {}
    let target = nodes[0]
    for (const candidate of nodes) {
      if (!term) break
      const marked = []
      const walker = document.createTreeWalker(candidate, NodeFilter.SHOW_TEXT)
      const ranges = []
      let text = '',
        node
      while ((node = walker.nextNode())) {
        if (node.parentElement.closest('rt')) continue
        ranges.push([node, text.length])
        text += node.data
      }
      const offset = text.toLowerCase().indexOf(term)
      if (offset < 0) continue
      for (const [textNode, start] of ranges) {
        const from = Math.max(0, offset - start),
          to = Math.min(textNode.length, offset + term.length - start)
        if (to <= from) continue
        const range = new Range()
        range.setStart(textNode, from)
        range.setEnd(textNode, to)
        const mark = document.createElement('mark')
        range.surroundContents(mark)
        marked.push(mark)
      }
      target = marked[0] || candidate
      break
    }
    if (scroll) jump(target)
    return true
  }
  for (const { link, heading } of toc)
    link.onclick = (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return
      e.preventDefault()
      closePanel()
      jump(heading)
    }
  window.addEventListener('hashchange', () => searchTarget())
  host.addEventListener(
    'scroll',
    () => {
      if (
        ready &&
        article.getBoundingClientRect().width === Number(tableKey.split('/')[0])
      )
        anchor = position()
      track()
      clearTimeout(timer)
      timer = setTimeout(save, host.scrollTop < 50 ? 2400 : 400)
    },
    { passive: true },
  )
  window.addEventListener('pagehide', () => {
    clearTimeout(timer)
    if (host.scrollTop >= 50) save()
    closePanel()
  })
  for (const details of $$('.book details')) {
    details.ontoggle = () => {
      if (details.open)
        for (const other of $$('.book details'))
          if (other !== details) other.open = false
    }
  }
  const actions = $$('[data-action]')
  function updateActions() {
    for (const b of actions) {
      const a = b.dataset.action
      pressed(
        b,
        a === 'focus'
          ? body.classList.contains('focus')
          : !body.matches('.focus,.hide-' + a),
      )
    }
    reveal()
  }
  for (const b of actions)
    b.onclick = () =>
      preserve(() => {
        const a = b.dataset.action
        if (a === 'focus') body.classList.toggle('focus')
        else if (body.classList.contains('focus')) {
          body.classList.remove('focus', 'hide-' + a)
          body.classList.add(a === 'left' ? 'hide-right' : 'hide-left')
        } else body.classList.toggle('hide-' + a)
        updateActions()
      })
  updateActions()

  const options = {
    weight: ['太さ', { 300: '細', 400: '標準', 500: '中', 700: '太' }],
    leading: ['行間', { tight: '狹', normal: '標準', loose: '廣' }],
    margin: ['餘白', { tight: '狹', normal: '標準', loose: '廣' }],
    background: [
      '紙色',
      { auto: '自動', white: '白', warm: '生成', green: '綠', ink: '墨' },
    ],
  }
  const settings = {
    size: 16,
    weight: '400',
    leading: 'normal',
    margin: 'normal',
    background: 'auto',
  }
  const stored = loadJSON('prefs', {})
  if (Number.isInteger(stored.size) && stored.size >= 14 && stored.size <= 28)
    settings.size = stored.size
  prefs.insertAdjacentHTML(
    'beforeend',
    '<div class="pref">文字寸法<div class="choices"><button data-step="-1" aria-label="小さく">－</button><output></output><button data-step="1" aria-label="大きく">＋</button></div></div>',
  )
  for (const [key, [title, values]] of Object.entries(options)) {
    if (Object.hasOwn(values, stored[key])) settings[key] = stored[key]
    const buttons = Object.entries(values)
      .map(
        ([value, name]) =>
          `<button data-option="${key}" data-value="${value}">${name}</button>`,
      )
      .join('')
    prefs.insertAdjacentHTML(
      'beforeend',
      `<div class="pref">${title}<div class="choices" role="group" aria-label="${title}">${buttons}</div></div>`,
    )
  }
  function apply() {
    body.style.setProperty('--font-size', settings.size + 'px')
    body.style.setProperty('--weight', settings.weight)
    body.style.setProperty(
      '--leading',
      { tight: 1.65, normal: 1.92, loose: 2.2 }[settings.leading],
    )
    body.style.setProperty(
      '--pad',
      mobile.matches
        ? { tight: '3.3vw', normal: '5.3vw', loose: '8vw' }[settings.margin]
        : { tight: '1.5vw', normal: 'clamp(22px,3vw,48px)', loose: '5vw' }[
            settings.margin
          ],
    )
    body.dataset.paper = settings.background
    $('output', prefs).textContent = settings.size + ' px'
    for (const b of $$('[data-step]'))
      b.disabled = settings.size === (b.dataset.step === '1' ? 28 : 14)
    for (const b of $$('[data-option]'))
      pressed(b, settings[b.dataset.option] === b.dataset.value)
  }
  for (const b of $$('.choices button'))
    b.onclick = () => {
      if (b.dataset.step) settings.size += Number(b.dataset.step)
      else settings[b.dataset.option] = b.dataset.value
      preserve(apply)
      remember('prefs', JSON.stringify(settings))
      save()
    }
  function closePanel() {
    if (!panel) return
    if (panel === prefs) prefs.hidden = true
    topics.classList.remove('shown')
    shade.hidden = true
    host.inert = false
    $('.floating').inert = false
    expanded(trigger, false)
    if (panel.contains(document.activeElement))
      trigger.focus({ preventScroll: true })
    panel = null
  }
  for (const b of $$('.floating button,.typebox button')) {
    expanded(b, false)
    b.onclick = () => {
      const alreadyOpen = panel && trigger === b
      closePanel()
      if (alreadyOpen) return
      trigger = b
      panel = b.dataset.panel === 'topics' ? topics : prefs
      expanded(b, true)
      if (panel === prefs) prefs.hidden = false
      if (mobile.matches) {
        topics.classList.toggle('shown', panel === topics)
        shade.hidden = false
        shade.classList.toggle('soft', panel === prefs)
        host.inert = true
        $('.floating').inert = true
        $('.dismiss', panel).focus({ preventScroll: true })
        reveal()
      }
    }
  }
  document.addEventListener('click', (e) => {
    if (
      panel &&
      (e.target.closest('.dismiss') ||
        (!panel.contains(e.target) && !trigger.contains(e.target)))
    )
      closePanel()
  })
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closePanel()
  })
  for (const head of $$('.sheet-head')) {
    head.onpointerdown = (e) => {
      if (!mobile.matches || e.target.closest('button')) return
      const el = head.parentNode
      head.setPointerCapture(e.pointerId)
      let delta = 0
      head.onpointermove = (event) => {
        delta = Math.max(0, event.clientY - e.clientY)
        el.style.transform = `translateY(${delta}px)`
      }
      head.onlostpointercapture = () => {
        head.onpointermove = null
        el.style.transform = ''
        if (delta > 65) closePanel()
      }
    }
  }
  mobile.onchange = () => {
    closePanel()
    apply()
    fitTables(true)
    if (anchor) restore(anchor)
    track()
  }
  apply()
  fitTables()
  new ResizeObserver(() => {
    if (fitTables() && ready && anchor) {
      restore(anchor)
      track()
    }
  }).observe(article)
  history.scrollRestoration = 'manual'
  document.fonts.ready.then(() => {
    fitTables(true)
    $('.chapters [aria-current]').scrollIntoView({ block: 'nearest' })
    if (!searchTarget()) restore(loadJSON(key, { y: 0 }))
    track()
    ready = true
  })
})()
