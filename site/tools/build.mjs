import { readFile, writeFile, readdir, mkdir, copyFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import MarkdownIt from 'markdown-it'
import { parse } from 'yaml'
import { buildFonts } from './fonts.mjs'

export const notesDir = fileURLToPath(
  new URL('../../初级日语语法复习笔记/', import.meta.url),
)
const motto = '一日一課、積ミテ學ヲ成ス'
const md = new MarkdownIt({ html: false })
const esc = md.utils.escapeHtml
const read = (path) => readFile(path, 'utf8')
const out = (name, data) => writeFile('dist/' + name, data)
const levels = { N5: '基礎篇', N4: '應用篇' }
const digits = '〇一二三四五六七八九'
function numeral(n) {
  return n < 10
    ? digits[n]
    : (n >= 20 ? '二' : '') + '十' + (n % 10 ? digits[n % 10] : '')
}
const part = (n) => '第' + numeral(n) + '篇'
const file = (n) => String(n).padStart(2, '0') + '.html'
const active = (a, b) => (a === b ? ' aria-current="page"' : '')
function titleHTML(title) {
  return esc(title).replace(
    /「こそあど」|ます形|ない形|て形|た形/g,
    '<span class="keep">$&</span>',
  )
}

// Build the search data and target IDs from the same tokens used for HTML.
function renderBody(body, n) {
  const tokens = md.parse(body, {})
  const toc = [],
    rows = []
  const plain = (t) =>
    t.children
      .filter((c) => c.type === 'text' || c.type === 'code_inline')
      .map((c) => c.content)
      .join('')
      .replaceAll('<br>', '　')
      .replace(/<rt>[^<]*<\/rt>|<\/?ruby>/g, '')
  if (tokens[0]?.tag === 'h1') tokens.splice(0, 3)
  const index = (token, type, text) => {
    const id = 'b' + (token.map[0] + 1)
    token.attrSet('id', id)
    rows.push([id, type, text])
    return id
  }
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i],
      next = tokens[i + 1]
    if (t.type === 'heading_open') {
      const label = plain(next)
      const id = index(t, 0, label)
      toc.push({ id, depth: Number(t.tag.slice(1)), label })
    }
    if (t.type === 'tr_open') {
      const line = []
      for (let j = i + 1; tokens[j].type !== 'tr_close'; j++)
        if (tokens[j].type === 'inline') line.push(plain(tokens[j]))
      index(t, 2, line.join('　'))
    }
    if (t.type === 'paragraph_open' && next.type === 'inline') {
      const lines = [[]]
      for (const child of next.children) {
        if (child.type === 'hardbreak') lines.push([])
        else lines.at(-1).push(child)
      }
      index(
        t.hidden ? tokens[i - 1] : t,
        lines.length > 1 ? 1 : 3,
        lines.map((children) => plain({ children })).join('　'),
      )
      if (lines.length > 1) {
        next.type = 'html_inline'
        // Dialogue may have several Japanese speakers followed by a group of translations.
        next.content = lines
          .map((children) => {
            const japanese = /[ぁ-ヾ]/.test(plain({ children }))
            return `<span lang="${japanese ? 'ja' : 'zh-CN'}" class="${japanese ? 'example' : 'translation'}">${md.renderer.renderInline(children, md.options, {})}</span>`
          })
          .join('')
      }
    }
  }
  let html = md.renderer.render(tokens, md.options, {})
  // Preserve only the literal, attribute-free annotations used in the notes.
  html = html.replace(/&lt;(br|\/?ruby|\/?rt)&gt;/g, '<$1>')
  // Let short annotated words wrap as a unit, including their okurigana.
  html = html.replace(
    /<ruby>[^<]+<rt>[^<]+<\/rt><\/ruby>[ぁ-ゖ]+、?/g,
    '<span class="phrase">$&</span>',
  )
  html = html.replace(
    /<td>([^<>]+)<br>([^<>]+)<\/td>/g,
    '<td><span class="example" lang="ja">$1</span><span class="translation">$2</span></td>',
  )
  html = html
    .replaceAll('<table>', '<div class="table-block"><table>')
    .replaceAll('</table>', '</table></div>')
  if (n === 1) html = html.replace('<table>', '<table class="summary">')
  return { html, rows, toc }
}
async function loadNotes() {
  const notes = []
  for (const name of await readdir(notesDir)) {
    if (!/^(0[1-9]|1\d|2[0-4])-.*\.md$/i.test(name)) continue
    const text = (await read(resolve(notesDir, name)))
      .replace(/^\uFEFF/, '')
      .replaceAll('\r\n', '\n')
    const match = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)
    if (!match) throw Error('缺少 Front Matter ' + name)
    const meta = parse(match[1])
    const { title, description, seriesOrder: n, tags, draft } = meta
    const level = tags?.find((t) => Object.hasOwn(levels, t))
    if (
      draft ||
      !title ||
      !description ||
      !level ||
      !Number.isInteger(n) ||
      n < 1 ||
      n > 24
    )
      throw Error('请检查篇号、标题、摘要、标签和草稿标记 ' + name)
    notes.push({ n, level, title, description, ...renderBody(match[2], n) })
  }
  notes.sort((a, b) => a.n - b.n)
  if (notes.length !== 24 || !notes.every((d, i) => d.n === i + 1))
    throw Error('需要 01–24 篇，且 seriesOrder 不能重复')
  return notes
}
function home(notes) {
  const tabs = Object.entries(levels)
    .map(
      ([level, name]) =>
        `<a href="#${level}" data-group="${level}"><b>${level}</b>${name}</a>`,
    )
    .join('')
  const groups = Object.keys(levels)
    .map((level) => {
      const items = notes.filter((d) => d.level === level)
      const entries = items
        .map(
          (d) => `<a class="entry" href="./${file(d.n)}">
  <span class="serial">${part(d.n)}</span>
  <span class="summary-text" lang="zh-CN"><span class="name">${titleHTML(d.title)}</span><span class="desc">${esc(d.description)}</span></span>
  <svg viewBox="0 0 20 20" class="arrow" aria-hidden="true"><path d="m7 4 6 6-6 6"/></svg></a>`,
        )
        .join('\n')
      return `<section id="${level}" data-total="全${numeral(items.length)}篇" aria-label="${level}">${entries}</section>`
    })
    .join('\n')
  return `<main class="home"><h1>${motto}</h1><nav class="groups" aria-label="級別目次">${tabs}<span class="count" role="status"></span></nav>${groups}</main>`
}
function book(notes, note) {
  const books = Object.entries(levels)
    .map(([level, name]) => {
      const links = notes
        .filter((d) => d.level === level)
        .map(
          (d) =>
            `<a href="./${file(d.n)}"${active(d.n, note.n)}><small>${numeral(d.n)}</small><span lang="zh-CN">${titleHTML(d.title)}</span></a>`,
        )
        .join('\n')
      return `<details ${level === note.level ? 'open' : ''}><summary>${level}　${name}</summary><div class="chapters">${links}</div></details>`
    })
    .join('\n')
  return `<aside id="kt-book" class="side book"><h2>總目次</h2>${books}</aside>`
}
const closeBtn = '<button class="dismiss" aria-label="閉ぢる">×</button>'
function chapter(notes, d, logo) {
  const links = d.toc
    .map(
      ({ id, depth, label }) =>
        `<a href="#${id}" class="depth-${depth}">${esc(label)}</a>`,
    )
    .join('\n')
  return `<main class="reader">
 ${book(notes, d)}
 <div class="scroll" role="region" aria-label="本文" tabindex="0">
 <div class="mobile-brand">${logo}</div>
 <article lang="zh-CN"><div class="folio" lang="ja"><span>${d.level}　${levels[d.level]}</span><span>${part(d.n)}</span></div>
 <h1 id="title">${titleHTML(d.title)}</h1>
 ${d.html}</article></div>
 <aside id="kt-topics" class="side topics"><div class="sheet-head"><h2>本篇目次</h2>${closeBtn}</div>
 <nav lang="zh-CN" aria-label="節別目次">${links}</nav></aside></main>
 <div class="floating">
 <button data-panel="topics" aria-controls="kt-topics" aria-label="本篇目次"><svg viewBox="0 0 22 22" aria-hidden="true"><path d="M3 5h1m4 0h11M3 11h1m4 0h11M3 17h1m4 0h11"/></svg></button>
 <button data-panel="prefs" aria-controls="kt-prefs" aria-label="讀書設定">Aa</button></div>
 <div id="kt-prefs" class="prefs flyout" hidden><div class="sheet-head"><h2>讀書設定</h2>${closeBtn}</div></div>
 <div class="shade" hidden></div>`
}

export async function build() {
  await mkdir('dist', { recursive: true })
  const notes = await loadNotes()
  const logo = `<a class="logotype" href="./index.html" aria-label="ことば 總目次">${await read('src/logo.svg')}</a>`
  const header = (await read('src/header.html')).replace('<!-- logo -->', logo)
  const assets = [
    'base.css',
    'reader.css',
    'common.js',
    'reader.js',
    'search.js',
    'favicon.svg',
  ]
  for (const asset of assets) await copyFile('src/' + asset, 'dist/' + asset)
  const index = notes.map((d) => ({
    page: file(d.n),
    level: d.level,
    number: part(d.n),
    title: d.title,
    rows: [['title', 0, d.title], ...d.rows, ['title', 4, d.description]],
  }))
  await out('notes.js', 'window.kotobaIndex=' + JSON.stringify(index) + ';')
  const pages = []
  for (const d of [null, ...notes]) {
    const title = d ? d.title + ' · ことば' : 'ことば · 初级日语语法复习笔记'
    const desc = d
      ? d.description
      : '按 N5、N4 分级浏览 24 篇初级日语语法笔记，查找语法点、变形表、日语例句与中文翻译。'
    const head = d
      ? header
      : header.replace(/<!-- reader -->[\s\S]*?<!-- \/reader -->/, '')
    const html = `<!doctype html>
<html lang="ja"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<meta name="robots" content="index,follow"><link rel="icon" href="./favicon.svg">
<script>try{document.documentElement.dataset.theme=localStorage.getItem('kotoba.theme')||'system'}catch{}</script>
<link rel="stylesheet" href="./fonts.css"><link rel="stylesheet" href="./base.css">
${d ? '<link rel="stylesheet" href="./reader.css">' : ''}
<script defer src="./common.js"></script>
${d ? '<script defer src="./reader.js"></script>' : ''}
<script defer src="./search.js"></script>
</head><body class="${d ? 'is-reading' : 'is-home'}" data-note="${d?.n || 0}">
${head}
${d ? chapter(notes, d, logo) : home(notes)}
</body></html>`
    pages.push(html)
    await out(d ? file(d.n) : 'index.html', html)
  }
  const glyphs =
    pages.join('').replace(/<[^>]*>/g, '') +
    (await Promise.all(assets.map((name) => read('src/' + name)))).join('')
  await out('fonts.css', await buildFonts(glyphs, motto))
  console.log(
    'ことば · ' +
      notes.length +
      ' 篇 · ' +
      notes.reduce((n, d) => n + d.toc.length, 0) +
      ' 个章节 · ' +
      resolve('dist'),
  )
}
if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await build()
