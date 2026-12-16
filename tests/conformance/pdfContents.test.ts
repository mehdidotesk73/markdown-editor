// The PDF's contents, typeset for real by pdfmake and read back with pdf.js:
// the contents page lists every heading with the page it lands on, each row
// links to its heading, and the viewer's bookmarks nest as the app's contents
// panel does.

import { describe, it, expect, beforeAll } from 'vitest'
import { join } from 'node:path'
import pdfmake from 'pdfmake'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { parse } from '../../src/lib/md'
import { buildDocument } from '../../src/lib/pdf/markdownToPdf'

const FONTS = join(__dirname, '../../public/fonts/')
const face = (n: string, b: string, i: string, bi: string) => ({ normal: FONTS + n, bold: FONTS + b, italics: FONTS + i, bolditalics: FONTS + bi })

const filler = Array.from({ length: 40 }, (_, i) => `Paragraph ${i} of filler text that takes up some room on the page.`).join('\n\n')
const md = `# Alpha\n\n${filler}\n\n### Bravo\n\n${filler}\n\n## Charlie\n\nshort\n\nDelta\n=====\n\n${filler}\n`
const TITLES = ['Alpha', 'Bravo', 'Charlie', 'Delta']

type Outline = { title: string; items: Outline[] }
let pages: string[] = []
let contentsLinks: unknown[] = []
let outline: Outline[] = []
let destPages: number[] = []

beforeAll(async () => {
  pdfmake.setFonts({
    Sans: face('DejaVuSans.woff', 'DejaVuSans-Bold.woff', 'DejaVuSans-Oblique.woff', 'DejaVuSans-BoldOblique.woff'),
    Mono: face('DejaVuSansMono.woff', 'DejaVuSansMono-Bold.woff', 'DejaVuSansMono.woff', 'DejaVuSansMono-Bold.woff'),
  })
  pdfmake.setUrlAccessPolicy(() => false)
  const def = buildDocument(parse(md), 'contents', { math: new Map(), images: new Map(), inlineMath: (s) => s }, 'Sans', undefined, { contents: true })
  const buf: Uint8Array = await pdfmake.createPdf(def).getBuffer()
  const pdf = await getDocument({ data: new Uint8Array(buf) }).promise
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p)
    pages.push(((await page.getTextContent()).items as { str: string; hasEOL?: boolean }[]).map((i) => i.str + (i.hasEOL ? '\n' : ' ')).join(''))
    if (p === 1) contentsLinks = (await page.getAnnotations()).filter((a: { subtype: string }) => a.subtype === 'Link').map((a: { dest: unknown }) => a.dest)
  }
  outline = ((await pdf.getOutline()) ?? []) as Outline[]
  for (const d of contentsLinks) {
    const dest = typeof d === 'string' ? await pdf.getDestination(d) : (d as unknown[])
    destPages.push((await pdf.getPageIndex(dest![0] as { num: number; gen: number })) + 1)
  }
})

/** The page each heading is typeset on (after the contents page). */
const pageOf = (t: string) => pages.findIndex((p, i) => i > 0 && new RegExp(`^${t}\\s*$`, 'm').test(p)) + 1

describe('PDF contents', () => {
  it('opens with a contents page, and the document starts on the next page', () => {
    expect(pages[0]).toMatch(/^Contents/)
    expect(pages[0]).not.toMatch(/Paragraph 0/)
    expect(pageOf('Alpha')).toBe(2)
  })

  it('lists every heading with the page it lands on', () => {
    for (const t of TITLES) {
      expect(pageOf(t), t).toBeGreaterThan(1)
      expect(pages[0], t).toMatch(new RegExp(`${t}\\s+${pageOf(t)}\\b`))
    }
  })

  it('links each row to its heading’s page', () => {
    // A row is two links (its text and its page number), both to the heading.
    const expected = TITLES.flatMap((t) => [pageOf(t), pageOf(t)])
    expect(destPages).toEqual(expected)
  })

  it('nests the bookmarks as the contents panel does', () => {
    const tree = (o: Outline[]): unknown => o.map((x) => (x.items.length ? [x.title, tree(x.items)] : x.title))
    expect(tree(outline)).toEqual([['Alpha', ['Bravo', 'Charlie']], 'Delta'])
  })
})
