import { chromium } from 'playwright-core'
import { mkdir, readFile, readdir } from 'node:fs/promises'
import { parse } from 'yaml'
import { notesDir } from '../tools/build.mjs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const root = process.env.SITE_URL || pathToFileURL(resolve('dist')).href + '/'
const index = JSON.parse(
  (await readFile('dist/notes.js', 'utf8')).slice(
    'window.kotobaIndex='.length,
    -1,
  ),
)
const browser = await chromium.launch(
  process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: 'chrome' },
)
const page = await browser.newPage({
  viewport: { width: 1024, height: 820 },
  colorScheme: 'light',
})
const errors = []
page.on('pageerror', (err) => errors.push(err.message))
page.on('console', (msg) => {
  if (['error', 'warning'].includes(msg.type())) errors.push(msg.text())
})
page.setDefaultTimeout(3500)
const go = async (file) => {
  await page.goto(root + file)
  await page.evaluate(() => document.fonts.ready)
}
const size = async (width, height = 812) => {
  await page.setViewportSize({ width, height })
  await page.evaluate(
    () =>
      new Promise((r) =>
        requestAnimationFrame(() => requestAnimationFrame(() => r())),
      ),
  )
}
const shot = (name) =>
  page.screenshot({
    path: 'test-output/' + name + '.png',
    animations: 'disabled',
  })
const click = (selector) => page.locator(selector).first().click()
const visible = (selector) => page.locator(selector).first().isVisible()
async function checkTables(file) {
  const issues = await page.evaluate(() => {
    const problems = []
    const scroll = document.querySelector('.scroll')
    if (scroll.scrollWidth > scroll.clientWidth + 1)
      problems.push(['scroll', scroll.scrollWidth, scroll.clientWidth])
    for (const table of document.querySelectorAll('table')) {
      const width = table.getBoundingClientRect().width
      const area = table.parentNode.getBoundingClientRect().width
      if (width > area + 0.2)
        problems.push([table.innerText.slice(0, 24), width, area])
      for (const cell of table.rows[0].cells) {
        const style = getComputedStyle(cell)
        const content =
          cell.getBoundingClientRect().width -
          parseFloat(style.paddingLeft) -
          parseFloat(style.paddingRight)
        if (content < parseFloat(style.fontSize) * 3 - 0.01)
          problems.push([cell.innerText, content])
      }
    }
    return problems
  })
  if (issues.length) errors.push([file, page.viewportSize().width, ...issues])
}
await mkdir('test-output', { recursive: true })
try {
  await go('index.html')
  assert(
    await page.evaluate(
      () =>
        document.fonts.check('16px KotobaJP', '文字') &&
        document.fonts.check('16px KotobaSC', '级') &&
        document.fonts.check('16px KotobaBrush', '學'),
    ),
  )
  await shot('home')
  assert.equal(await page.locator('.entry:visible').count(), 12)
  assert.equal(await page.locator('.entry').count(), 24)
  const sources = []
  for (const name of (await readdir(notesDir))
    .filter((x) => /^(0[1-9]|1\d|2[0-4])-.*\.md$/.test(x))
    .sort()) {
    const text = (await readFile(resolve(notesDir, name), 'utf8')).replaceAll(
      '\r\n',
      '\n',
    )
    const meta = parse(text.split('---\n')[1])
    sources.push({
      ...meta,
      headings: [...text.matchAll(/^#{2,4} (.+)$/gm)].map((m) => m[1].trim()),
      tables: (text.match(/^\|\s*:?-{3,}/gm) || []).length,
    })
  }
  assert.deepEqual(
    await page.locator('.name').allTextContents(),
    sources.map((s) => s.title),
  )
  assert.deepEqual(
    await page.locator('.desc').allTextContents(),
    sources.map((s) => s.description),
  )
  await click('[data-group=N4]')
  assert.equal(await visible('#N5'), false)
  await click('[data-group=N5]')
  await size(390)
  await shot('phone-home')
  await size(1024, 820)
  await click('.entry')
  await page.waitForURL('**/01.html')
  await page.evaluate(() => document.fonts.ready)
  await shot('desktop')
  await size(323, 574)
  await click('[data-panel=topics]')
  await click('.topics a:text-is("名词句")')
  await shot('phone-controls')
  assert(
    await page.evaluate(() => {
      const scroll = document.querySelector('.scroll')
      const article = document.querySelector('article').getBoundingClientRect()
      const [toc, prefs] = [
        ...document.querySelectorAll('.floating button'),
      ].map((el) => el.getBoundingClientRect())
      return (
        getComputedStyle(scroll).maskImage === 'none' &&
        scroll.getBoundingClientRect().bottom === innerHeight &&
        toc.left === prefs.left &&
        toc.bottom < prefs.top &&
        Math.abs(article.width - innerWidth * 0.894) < 1 &&
        article.right > toc.left
      )
    }),
  )
  await page.locator('.scroll').evaluate((el) => (el.scrollTop = 0))
  await size(390)
  await shot('phone')
  await click('[data-panel=topics]')
  await shot('topics')
  await click('.topics a:text-is("月数")')
  await shot('months')
  assert.equal(
    await page
      .locator('td:text-is("一か月")')
      .first()
      .evaluate((el) => {
        const range = document.createRange()
        range.selectNodeContents(el)
        return (
          range.getBoundingClientRect().height <
          parseFloat(getComputedStyle(el).fontSize) * 1.7
        )
      }),
    true,
  )
  await click('[data-panel=prefs]')
  await shot('settings')
  await click('[data-value=ink]')
  await click('[data-step="1"]')
  await click('.prefs .dismiss')
  await shot('ink')
  await click('[data-panel=prefs]')
  await click('[data-value=auto]')
  await click('[data-step="-1"]')
  await click('.prefs .dismiss')
  await size(1024)
  assert.equal(
    await page.locator('.topics [aria-current]').textContent(),
    '月数',
  )
  await click('.theme')
  await click('[data-val=dark]')
  await shot('dark')
  assert.equal(
    await page.evaluate(
      () =>
        getComputedStyle(document.querySelector('td')).color ===
        getComputedStyle(document.querySelector('article')).color,
    ),
    true,
  )
  await click('.theme')
  await click('[data-val=light]')
  await click('[data-action=left]')
  await click('[data-action=focus]')
  assert(!(await visible('.side')))
  await click('[data-action=focus]')
  assert((await visible('.topics')) && !(await visible('.book')))
  await click('[data-action=left]')
  await page.keyboard.press('Control+k')
  const input = page.locator('input')
  await input.fill('相机')
  await page.waitForSelector('.hitlist a')
  assert.equal(
    await input.evaluate((node) => getComputedStyle(node).outlineStyle),
    'none',
  )
  assert(!page.url().includes('#'))
  await shot('search')
  await page.keyboard.press('Enter')
  await page.waitForSelector('article mark')
  assert.equal(await page.locator('article mark').first().textContent(), '相机')
  await go('index.html')
  await size(390)
  await click('.open-search')
  await input.fill('读音')
  await page.waitForSelector('.hitlist a')
  await click('[data-filter=N5]')
  await shot('phone-search')
  await click('.hitlist a')
  await page.waitForSelector('article mark')
  assert(await visible('article mark'))
  await page.goBack()
  await page.waitForSelector('.home')
  await click('.open-search')
  await click('.recent button')
  await page.waitForSelector('.hitlist a')
  await click('.close-search')
  await go('02.html')
  await page.evaluate(
    () => (document.querySelector('.scroll').scrollTop = 1234),
  )
  await page.waitForTimeout(480)
  await go('index.html')
  await go('02.html')
  assert(
    Math.abs(
      (await page.locator('.scroll').evaluate((el) => el.scrollTop)) - 1234,
    ) < 3,
  )
  let tableCount = 0
  for (const [idx, source] of sources.entries()) {
    const file = String(idx + 1).padStart(2, '0') + '.html'
    await size(390)
    await go(file)
    const missing = await page.evaluate(
      (rows) => rows.filter(([id]) => !document.getElementById(id)),
      index[idx].rows,
    )
    assert.equal(missing.length, 0, 'Missing search targets in ' + file)
    assert.equal(
      await page
        .locator('article')
        .evaluate((el) => /<br>|<ruby>|<rt>/.test(el.textContent)),
      false,
    )
    if (idx === 1) {
      assert.equal(
        await page.locator('ruby:text-is("防") rt').first().textContent(),
        'ふせ',
      )
      const [row] = index[idx].rows.find(
        ([, type, text]) => type === 2 && text.includes('防ぐ'),
      )
      await page.evaluate((id) => {
        location.hash = id + ':防ぐ'
      }, row)
      await page.waitForSelector('td mark')
      assert.equal(
        (await page.locator('td mark').allTextContents()).join(''),
        '防ぐ',
      )
      assert.equal(await page.locator('rt mark').count(), 0)
    }
    if (idx === 11) assert((await page.locator('td .translation').count()) > 0)
    assert.equal(await page.locator('h1').textContent(), source.title)
    assert.equal(
      await page.locator('.chapters [aria-current] > span').textContent(),
      source.title,
    )
    assert.deepEqual(
      await page.locator('.topics a').allTextContents(),
      source.headings,
    )
    const count = await page.locator('.table-block').count()
    assert.equal(count, source.tables, file)
    tableCount += count
    await checkTables(file)
    await size(360)
    await checkTables(file)
    await page.evaluate(() => {
      document.body.style.setProperty('--font-size', '28px')
      document.body.style.setProperty('--pad', '8vw')
    })
    await size(320)
    await checkTables(file)
    await size(721)
    await checkTables(file)
  }
  console.log('Tables:', tableCount)
} finally {
  await browser.close()
  console.log('Errors:', errors.length, errors.slice(0, 8))
}
assert.deepEqual(errors, [])
console.log('24 notes, navigation, search, themes, layouts and progress OK')
