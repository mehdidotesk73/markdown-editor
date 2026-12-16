// The PDF's bookmarks (the contents in a PDF viewer's sidebar) and the optional
// contents page, typeset for real by pdfmake and read back with pdf.js: nested
// as the app's contents panel nests them, each opening the page its heading is on.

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

type Outline = { title: string; dest: unknown; items: Outline[] }
const pages: string[] = []
let outline: Outline[] = []
const bookmarkPage = new Map<string, number>()
// With the contents page on:
const cPages: string[] = []
const cLinkPages: number[] = []

beforeAll(async () => {
  pdfmake.setFonts({
    Sans: face('DejaVuSans.woff', 'DejaVuSans-Bold.woff', 'DejaVuSans-Oblique.woff', 'DejaVuSans-BoldOblique.woff'),
    Mono: face('DejaVuSansMono.woff', 'DejaVuSansMono-Bold.woff', 'DejaVuSansMono.woff', 'DejaVuSansMono-Bold.woff'),
  })
  pdfmake.setUrlAccessPolicy(() => false)
  const def = buildDocument(parse(md), 'bookmarks', { math: new Map(), images: new Map(), inlineMath: (s) => s }, 'Sans', undefined, { bookmarks: true })
  const buf: Uint8Array = await pdfmake.createPdf(def).getBuffer()
  const pdf = await getDocument({ data: new Uint8Array(buf) }).promise
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p)
    pages.push(((await page.getTextContent()).items as { str: string; hasEOL?: boolean }[]).map((i) => i.str + (i.hasEOL ? '\n' : ' ')).join(''))
  }
  outline = ((await pdf.getOutline()) ?? []) as Outline[]
  const visit = async (o: Outline[]) => {
    for (const x of o) {
      const dest = typeof x.dest === 'string' ? await pdf.getDestination(x.dest) : (x.dest as unknown[])
      bookmarkPage.set(x.title, (await pdf.getPageIndex(dest![0] as { num: number; gen: number })) + 1)
      await visit(x.items)
    }
  }
  await visit(outline)

  const withPage = buildDocument(parse(md), 'contents', { math: new Map(), images: new Map(), inlineMath: (s) => s }, 'Sans', undefined, { bookmarks: true, contentsPage: true })
  const cpdf = await getDocument({ data: new Uint8Array(await pdfmake.createPdf(withPage).getBuffer()) }).promise
  for (let p = 1; p <= cpdf.numPages; p++) {
    const page = await cpdf.getPage(p)
    cPages.push(((await page.getTextContent()).items as { str: string; hasEOL?: boolean }[]).map((i) => i.str + (i.hasEOL ? '\n' : ' ')).join(''))
    if (p > 1) continue
    for (const a of (await page.getAnnotations()) as { subtype: string; dest: unknown }[]) {
      if (a.subtype !== 'Link') continue
      const dest = typeof a.dest === 'string' ? await cpdf.getDestination(a.dest) : (a.dest as unknown[])
      cLinkPages.push((await cpdf.getPageIndex(dest![0] as { num: number; gen: number })) + 1)
    }
  }
})

/** The page a heading is typeset on. */
const pageOf = (t: string) => pages.findIndex((p) => new RegExp(`^${t}\\s*$`, 'm').test(p)) + 1

describe('PDF bookmarks', () => {
  it('adds no contents page: the document starts on page 1', () => {
    expect(pageOf('Alpha')).toBe(1)
  })

  it('nests the bookmarks as the contents panel does', () => {
    const tree = (o: Outline[]): unknown => o.map((x) => (x.items.length ? [x.title, tree(x.items)] : x.title))
    expect(tree(outline)).toEqual([['Alpha', ['Bravo', 'Charlie']], 'Delta'])
  })

  it('opens each heading’s page', () => {
    for (const t of ['Alpha', 'Bravo', 'Charlie', 'Delta']) {
      expect(pageOf(t), t).toBeGreaterThan(0)
      expect(bookmarkPage.get(t), t).toBe(pageOf(t))
    }
    expect(new Set(bookmarkPage.values()).size).toBeGreaterThan(1)
  })

  describe('with the contents page on', () => {
    const cPageOf = (t: string) => cPages.findIndex((p, i) => i > 0 && new RegExp(`^${t}\\s*$`, 'm').test(p)) + 1
    const TITLES = ['Alpha', 'Bravo', 'Charlie', 'Delta']

    it('starts with the contents page; the document follows on the next page', () => {
      expect(cPages[0]).toMatch(/^Contents/)
      expect(cPages[0]).not.toMatch(/Paragraph 0/)
      expect(cPageOf('Alpha')).toBe(2)
    })

    it('lists every heading with the page it lands on', () => {
      for (const t of TITLES) expect(cPages[0], t).toMatch(new RegExp(`${t}\\s+${cPageOf(t)}\\b`))
    })

    it('links each row (its text and its number) to its heading’s page', () => {
      expect(cLinkPages).toEqual(TITLES.flatMap((t) => [cPageOf(t), cPageOf(t)]))
    })
  })
})
