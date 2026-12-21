const $ = (sel, root = document) => root.querySelector(sel)
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel))
const mobile = matchMedia('(max-width:720px)')
const saved = (key, fallback) => {
  try {
    return localStorage.getItem('kotoba.' + key) ?? fallback
  } catch {
    return fallback
  }
}
function remember(key, value) {
  try {
    localStorage.setItem('kotoba.' + key, value)
  } catch {}
}
function loadJSON(key, fallback) {
  try {
    return JSON.parse(saved(key, null)) ?? fallback
  } catch {
    return fallback
  }
}
function pressed(button, value) {
  button.setAttribute('aria-pressed', String(value))
}
function expanded(button, value) {
  button.setAttribute('aria-expanded', String(value))
}

;(() => {
  const modes = $('#kt-modes'),
    theme = $('.theme'),
    system = matchMedia('(prefers-color-scheme:dark)')
  function setTheme(value) {
    document.documentElement.dataset.theme = value
    const icon =
      value === 'system' ? (system.matches ? 'dark' : 'light') : value
    theme.replaceChildren($(`[data-val="${icon}"] svg`, modes).cloneNode(true))
    $$('button', modes).forEach((b) => pressed(b, b.dataset.val === value))
  }
  function close() {
    modes.hidden = true
    expanded(theme, false)
  }
  function sync() {
    const value = saved('theme', 'system')
    setTheme(['system', 'light', 'dark'].includes(value) ? value : 'system')
  }
  sync()
  system.addEventListener('change', sync)
  window.addEventListener('pageshow', sync)
  window.addEventListener('storage', sync)
  theme.onclick = () => {
    modes.hidden = !modes.hidden
    expanded(theme, !modes.hidden)
  }
  for (const b of $$('button', modes))
    b.onclick = () => {
      remember('theme', b.dataset.val)
      setTheme(b.dataset.val)
      close()
      theme.focus()
    }
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.mode')) close()
  })
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modes.hidden) {
      close()
      theme.focus()
    }
  })

  if (!$('.home')) return
  function show(level) {
    if (level !== 'N4') level = 'N5'
    for (const link of $$('[data-group]')) {
      const current = link.dataset.group === level
      $('#' + link.dataset.group).hidden = !current
      if (current) link.setAttribute('aria-current', 'page')
      else link.removeAttribute('aria-current')
    }
    $('.count').textContent = $('#' + level).dataset.total
  }
  show(location.hash.slice(1) || saved('level', 'N5'))
  for (const a of $$('[data-group]'))
    a.onclick = (e) => {
      e.preventDefault()
      const sticky =
        mobile.matches && $('.groups').getBoundingClientRect().top <= 0
      const group = a.dataset.group
      show(group)
      remember('level', group)
      history.replaceState({ group }, '', location.href.split('#')[0])
      if (sticky)
        window.scrollTo(
          0,
          $('.home h1').getBoundingClientRect().bottom + window.scrollY,
        )
    }
})()
