import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { watch } from 'node:fs'
import { build, notesDir } from './build.mjs'

const host = process.env.HOST || '127.0.0.1'
const port = Number(process.env.PORT || 4173)
const types = {
  html: 'text/html',
  js: 'text/javascript',
  css: 'text/css',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
  txt: 'text/plain',
}
const server = createServer(async (req, res) => {
  const file = req.url.split('?')[0].slice(1) || 'index.html'
  const match = /^[\w-]+\.(html|js|css|svg|woff2|txt)$/.exec(file)
  if (!match || !['HEAD', 'GET'].includes(req.method))
    return res.writeHead(404).end()
  try {
    const content = await readFile('dist/' + file)
    res.writeHead(200, {
      'Content-Type': types[match[1]],
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    })
    res.end(content)
  } catch {
    res.writeHead(404).end()
  }
})
server.listen(port, host, () => console.log(`ことば  http://${host}:${port}/`))
if (process.argv.includes('--watch')) {
  let timer,
    last = Promise.resolve()
  for (const dir of ['src', notesDir])
    watch(dir, (_, file) => {
      if (!file?.match(/\.(?:js|md|css|html|svg)$/)) return
      clearTimeout(timer)
      timer = setTimeout(() => {
        last = last.then(build).catch(console.error)
      }, 200)
    })
}
