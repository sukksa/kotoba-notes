;(() => {
  const bar = $('.bar'),
    lookup = $('.lookup'),
    input = $('input', lookup),
    hits = $('.hits'),
    list = $('.hitlist'),
    hist = $('.hist'),
    open = $('.open-search')
  let filter = 'all',
    active = -1,
    results = [],
    pageSize = 30,
    pending = false,
    visible = false,
    query = ''
  let recent = loadJSON('recent', [])
  if (!Array.isArray(recent)) recent = []
  const element = (tag, value = '') => {
    const node = document.createElement(tag)
    node.textContent = value
    return node
  }
  function position() {
    if (hits.hidden) return
    const rect = lookup.getBoundingClientRect()
    const end = Math.min(
      innerWidth - 10,
      Math.max(hits.offsetWidth + 10, rect.right),
    )
    hits.style.right = rect.right - end - 1 + 'px'
  }
  function show(box) {
    hits.hidden = box !== hits
    hist.hidden = box !== hist
    expanded(input, !!box)
    position()
  }
  function close() {
    visible = false
    bar.classList.remove('expanded')
    expanded(open, false)
    show(null)
    input.removeAttribute('aria-activedescendant')
  }
  function fetchIndex() {
    if (pending || window.kotobaIndex) return
    pending = true
    const script = element('script')
    script.src = './notes.js'
    script.onload = () => {
      pending = false
      if (visible) render()
    }
    script.onerror = () => {
      pending = false
      list.replaceChildren(
        element('p', '讀込に失敗しました。もう一度お試し下さい。'),
      )
    }
    document.head.append(script)
  }
  function put(value) {
    input.value = value
    input.focus()
    render()
  }
  function render() {
    visible = true
    active = -1
    input.removeAttribute('aria-activedescendant')
    query = input.value.trim()
    $('.reset').hidden = !input.value
    $('kbd', lookup).hidden = !!input.value
    fetchIndex()
    if (!query) {
      $('.recent').replaceChildren(
        ...recent.map((word) => {
          const b = element('button', word)
          b.onclick = () => put(word)
          return b
        }),
      )
      show(recent.length ? hist : null)
      return
    }
    const status = $('.hits-head span')
    list.replaceChildren()
    list.scrollTop = 0
    show(hits)
    if (!window.kotobaIndex) {
      status.textContent = '讀込中…'
      return
    }
    results = []
    const q = query.toLowerCase()
    for (const note of window.kotobaIndex) {
      if (filter !== 'all' && note.level !== filter) continue
      for (const [id, kind, text] of note.rows) {
        const offset = text.toLowerCase().indexOf(q)
        if (offset >= 0) results.push({ note, id, kind, text, offset })
      }
    }
    results.sort((a, b) => a.kind - b.kind)
    status.textContent = results.length + ' 件'
    if (!results.length) list.append(element('p', '該當する箇所がありません'))
    else appendPage(0)
  }
  function appendPage(start) {
    $('.more', list)?.remove()
    for (let i = start; i < Math.min(start + pageSize, results.length); i++) {
      const { note, id, text, offset } = results[i]
      const a = element('a')
      a.setAttribute('role', 'option')
      a.id = 'option-' + i
      a.lang = 'zh-CN'
      a.href = './' + note.page + '#' + id + ':' + encodeURIComponent(query)
      const info = element('small')
      info.append(
        element('b', note.level),
        '　' + note.number + '　' + note.title,
      )
      const end = offset + query.length
      a.append(
        info,
        (offset > 22 ? '…' : '') + text.slice(Math.max(0, offset - 22), offset),
        element('mark', text.slice(offset, end)),
        text.slice(end, end + 45) + (text.length > end + 45 ? '…' : ''),
      )
      a.onclick = () => {
        recent = [query, ...recent.filter((w) => w !== query)].slice(0, 6)
        remember('recent', JSON.stringify(recent))
        close()
        input.blur()
        if (a.href === location.href)
          window.dispatchEvent(new Event('hashchange'))
      }
      list.append(a)
    }
    if (start + pageSize < results.length) {
      const b = element('button', '更に表示')
      b.className = 'more'
      b.onclick = () => appendPage(start + pageSize)
      list.append(b)
    }
  }
  for (const b of $$('[data-filter]'))
    b.onclick = () => {
      filter = b.dataset.filter
      $$('[data-filter]').forEach((btn) => pressed(btn, b === btn))
      render()
    }
  $('#kt-clear-history').onclick = () => {
    recent = []
    remember('recent', '[]')
    put('')
  }
  $('.reset').onclick = () => put('')
  input.onfocus = render
  input.oninput = render
  input.onclick = () => {
    if (!visible) render()
  }
  input.onkeydown = (e) => {
    if (e.isComposing || !visible || !query || !results.length) return
    if (e.key === 'Enter') {
      e.preventDefault()
      $('#option-' + Math.max(0, active), list)?.click()
    }
    if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return
    e.preventDefault()
    const old = $('.keymatch', list)
    old?.classList.remove('keymatch')
    old?.setAttribute('aria-selected', 'false')
    active = Math.max(
      0,
      Math.min(results.length - 1, active + (e.key === 'ArrowDown' ? 1 : -1)),
    )
    if (!$('#option-' + active, list)) $('.more', list)?.click()
    const item = $('#option-' + active, list)
    item.classList.add('keymatch')
    item.setAttribute('aria-selected', 'true')
    input.setAttribute('aria-activedescendant', item.id)
    item.scrollIntoView({ block: 'nearest' })
  }
  function start() {
    if (mobile.matches) {
      bar.classList.add('expanded')
      expanded(open, true)
    }
    input.focus()
    input.select()
    if (!visible) render()
  }
  open.onclick = start
  $('.close-search').onclick = close
  document.addEventListener('click', (e) => {
    const path = e.composedPath()
    if (!path.includes(lookup) && !path.includes(open)) close()
  })
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && visible) {
      close()
      input.blur()
    }
    if (
      (e.ctrlKey || e.metaKey) &&
      e.key.toLowerCase() === 'k' &&
      bar.offsetHeight
    ) {
      e.preventDefault()
      $('.theme[aria-expanded=true]')?.click()
      $('.typebox [aria-expanded=true]')?.click()
      start()
    }
  })
  window.addEventListener('resize', position)
  window.addEventListener('pagehide', close)
})()
