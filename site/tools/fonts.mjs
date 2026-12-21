import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { Blob, Face } from 'harfbuzzjs'
import subsetFont from 'subset-font'

// Keep the original files untouched. Replace the reserved family name only
// in the subset's family/full/PostScript name records, before HarfBuzz rebuilds it.
function renameSubset(buf) {
  for (let i = 12; i < 12 + 16 * buf.readUInt16BE(4); i += 16) {
    if (buf.toString('ascii', i, i + 4) !== 'name') continue
    const start = buf.readUInt32BE(i + 8)
    const strings = start + buf.readUInt16BE(start + 4)
    for (let n = 0; n < buf.readUInt16BE(start + 2); n++) {
      const p = start + 6 + n * 12
      if (![1, 3, 4, 6, 16, 21, 25].includes(buf.readUInt16BE(p + 6))) continue
      const offset = strings + buf.readUInt16BE(p + 10)
      const record = buf.subarray(offset, offset + buf.readUInt16BE(p + 8))
      for (const encode of [
        (s) => Buffer.from(s, 'utf16le').swap16(),
        (s) => Buffer.from(s),
      ]) {
        const idx = record.indexOf(encode('Source'))
        if (idx >= 0) encode('Kotoba').copy(record, idx)
      }
    }
  }
}
export async function buildFonts(text, motto) {
  await mkdir('.build-cache', { recursive: true })
  const needed = new Set(
    text + '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ',
  )
  const css = []
  for (const [family, filename] of [
    ['KotobaJP', 'SourceHanSerifJP-VF'],
    ['KotobaSC', 'SourceHanSerifCN-VF'],
    ['KotobaBrush', 'YujiBoku-Regular'],
  ]) {
    const buffer = await readFile('fonts/' + filename + '.ttf')
    const brush = family === 'KotobaBrush'
    const face = new Face(
      new Blob(
        buffer.buffer.slice(
          buffer.byteOffset,
          buffer.byteOffset + buffer.length,
        ),
      ),
    )
    const chars = new Set(face.collectUnicodes())
    const use = [...(brush ? new Set(motto) : needed)]
      .filter((c) => chars.has(c.codePointAt(0)))
      .sort()
      .join('')
    if (!brush) {
      for (const c of use) needed.delete(c)
      renameSubset(buffer)
    }
    const id = createHash('sha256')
      .update(buffer)
      .update(use)
      .digest('hex')
      .slice(0, 14)
    const name = family + '-' + id + '.woff2'
    const path = '.build-cache/' + name
    try {
      await copyFile(path, 'dist/' + family + '.woff2')
    } catch (err) {
      if (err.code !== 'ENOENT') throw err
      const result = await subsetFont(buffer, use, {
        targetFormat: 'woff2',
        noHinting: true,
        preserveNameIds: [0, 13, 14],
      })
      await writeFile(path, result)
      await copyFile(path, 'dist/' + family + '.woff2')
    }
    css.push(
      '@font-face{font-family:' +
        family +
        ';src:url(./' +
        family +
        '.woff2?v=' +
        id +
        ") format('woff2');font-weight:" +
        (brush ? '400' : '250 900') +
        ';font-display:swap}',
    )
  }
  for (const font of ['SourceHanSerif', 'YujiBoku'])
    await copyFile(
      'fonts/' + font + '-LICENSE.txt',
      'dist/' + font + '-LICENSE.txt',
    )
  return css.join('\n')
}
