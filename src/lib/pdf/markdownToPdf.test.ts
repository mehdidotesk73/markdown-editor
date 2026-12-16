import { describe, it, expect } from 'vitest'
import { parse } from '../md'
import { breakLongTokens, bookmarksOf, buildDocument, pdfCodeTint, CONTENT_WIDTH, PAGE, type Content, type PdfAssets, type RenderedMath } from './markdownToPdf'
import { texToUnicode } from './inlineMath'
import { texToSvg } from './math'

// Plain-object view of the content tree, for poking at.
type Node = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

const FAKE_SVG: RenderedMath = { svg: '<svg/>', width: 100, height: 20 }

function assets(over: Partial<PdfAssets> = {}): PdfAssets {
  return {
    math: new Map(),
    images: new Map(),
    inlineMath: (tex) => `«${tex}»`,
    ...over,
  }
}

function content(md: string, a: PdfAssets = assets()): Content[] {
  return (buildDocument(parse(md), 'Doc', a) as Node).content as Content[]
}

/** Flatten nested arrays so tests can find nodes regardless of grouping. */
function flat(c: Content[]): Node[] {
  return c.flatMap((x) => (Array.isArray(x) ? flat(x) : [x as Node]))
}

/** All text of a run list, concatenated. */
function textOf(runs: unknown): string {
  if (typeof runs === 'string') return runs
  if (Array.isArray(runs)) return runs.map(textOf).join('')
  if (runs && typeof runs === 'object' && 'text' in runs) return textOf((runs as Node).text)
  return ''
}

describe('PDF layout rules', () => {
  it('sets title, A4 and the body fonts', () => {
    const doc = buildDocument(parse('Hi'), 'My notes', assets()) as Node
    expect(doc.info.title).toBe('My notes')
    expect(doc.pageSize).toBe('A4')
    expect(doc.defaultStyle.font).toBe('Sans')
  })

  it('h1/h2 get a rule beneath; deeper headings do not', () => {
    const [h1, h3] = content('# Title\n\n### Sub')
    expect(Array.isArray(h1)).toBe(true)
    const [head, rule] = h1 as Node[]
    expect(head).toMatchObject({ style: 'h1', headlineLevel: 1 })
    expect(rule.canvas).toBeDefined()
    expect(h3).toMatchObject({ style: 'h3', headlineLevel: 3 })
  })

  it('keeps a heading off the bottom of a page only when content follows on the next', () => {
    const doc = buildDocument(parse('# A'), 'x', assets()) as Node
    const q = (following: Node[], next: Node[]) => ({ getFollowingNodesOnPage: () => following, getNodesOnNextPage: () => next })
    expect(doc.pageBreakBefore({ headlineLevel: 2 }, q([], [{ text: 'body' }]))).toBe(true)
    expect(doc.pageBreakBefore({ headlineLevel: 2 }, q([{ canvas: [] }], [{ text: 'body' }]))).toBe(true) // only its own rule follows
    // pdfmake lists the page-number footer among the page's nodes; it doesn't count.
    expect(doc.pageBreakBefore({ headlineLevel: 1 }, q([{ canvas: [] }, { id: 'page-footer', text: '1 / 3' }], [{ svg: '<svg/>' }]))).toBe(true)
    expect(doc.pageBreakBefore({ headlineLevel: 2 }, q([{ text: 'body' }], []))).toBe(false)
    expect(doc.pageBreakBefore({ headlineLevel: 2 }, q([], []))).toBe(false) // last thing in the document
    expect(doc.pageBreakBefore({ text: 'p' }, q([], [{ text: 'x' }]))).toBe(false)
  })

  it('maps inline formatting to runs', () => {
    const [p] = content('Some **bold**, *it*, ~~gone~~, `code` and [link](https://e.x).') as Node[]
    const runs = p.text as Node[]
    expect(runs.find((r) => r.text === 'bold')).toMatchObject({ bold: true })
    expect(runs.find((r) => r.text === 'it')).toMatchObject({ italics: true })
    expect(runs.find((r) => r.text === 'gone')).toMatchObject({ decoration: 'lineThrough' })
    expect(runs.find((r) => r.text === 'code')).toMatchObject({ font: 'Mono' })
    expect(runs.find((r) => r.text === 'link')).toMatchObject({ link: 'https://e.x' })
  })

  it('decodes HTML entities in text', () => {
    expect(textOf(content('Tom & "Jerry"')[0])).toBe('Tom & "Jerry"')
  })

  it('builds nested and numbered lists', () => {
    const [ul] = content('- a\n- b\n  - c') as Node[]
    expect(ul.ul).toHaveLength(2)
    const nested = flat(ul.ul[1].stack).find((n) => n.ul)
    expect(nested?.ul).toHaveLength(1)
    const [ol] = content('3. three\n4. four') as Node[]
    expect(ol.ol).toHaveLength(2)
    expect(ol.start).toBe(3)
  })

  it('draws a checklist with its own boxes and no bullets', () => {
    const [list] = content('- [x] done\n- [ ] open') as Node[]
    expect(list.ul).toBeUndefined()
    expect(list.stack.map((i: Node) => i.columns[0].text)).toEqual(['☑', '☐'])
    expect(textOf(list.stack[0].columns[1].stack)).toBe('done')
  })

  it('keeps code blocks verbatim in the mono style, on a tinted panel', () => {
    const [code] = content('```\nif (a) {\n    b()\n}\n```') as Node[]
    const cell = code.table.body[0][0]
    expect(cell.style).toBe('code')
    expect(cell.text).toBe('if (a) {\n    b()\n}')
    expect(code.layout.fillColor()).toBe('#f9f6f0')
  })

  it("derives the code tint from the look's code colour: same hue, near white, still visible", () => {
    const navy = pdfCodeTint('#101929')
    const porcelain = pdfCodeTint('#f1eee8')
    const lum = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).reduce((a, b) => a + b, 0) / 3
    for (const t of [navy, porcelain]) {
      expect(lum(t.bg)).toBeGreaterThan(215) // light: a faded tint, not the dark preview colour
      expect(lum(t.bg)).toBeLessThan(245) // but clearly off white (#fffbf4 ≈ 251 vanished on screen)
      expect(lum(t.edge)).toBeLessThan(lum(t.bg))
    }
    // exactly the colours the user picked in the Code Tint Tuner
    expect([navy, pdfCodeTint('#222326'), pdfCodeTint('#121318'), porcelain, pdfCodeTint('#edf0f3')]).toEqual([
      { bg: '#dbe4f5', edge: '#7398d9' },
      { bg: '#e3e4e7', edge: '#9c9fa9' },
      { bg: '#e1e3eb', edge: '#9398b5' },
      { bg: '#efeae0', edge: '#c1af89' },
      { bg: '#e0e7ed', edge: '#8da4bc' },
    ])
    // navy stays blue (b > r), porcelain stays warm (r > b)
    const ch = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
    expect(ch(navy.bg)[2]).toBeGreaterThan(ch(navy.bg)[0])
    expect(ch(porcelain.bg)[0]).toBeGreaterThan(ch(porcelain.bg)[2])
    expect(pdfCodeTint('rgb(16, 25, 41)')).toEqual(navy)
    expect(pdfCodeTint('')).toEqual({ bg: '#f9f6f0', edge: '#e3dccf' })
  })

  it('uses the tint it is given for the panel', () => {
    const def = buildDocument(parse('```\nx\n```'), 't', assets(), 'Sans', { bg: '#eef2f8', edge: '#c9d4e6' }) as { content: Node[] }
    expect(def.content[0].layout.fillColor()).toBe('#eef2f8')
    expect(def.content[0].layout.hLineColor()).toBe('#c9d4e6')
  })

  it('draws a mermaid block as its SVG (sized px→pt, capped to the column), else as code', () => {
    const md = '```mermaid\nflowchart TD\nA --> B\n```'
    const src = 'flowchart TD\nA --> B'
    const drawn = content(md, assets({ diagrams: new Map([[src, { svg: '<svg/>', width: 200, height: 100 }]]) }))[0] as Node
    expect(drawn.svg).toBe('<svg/>')
    expect(drawn.width).toBe(150)
    const wide = content(md, assets({ diagrams: new Map([[src, { svg: '<svg/>', width: 5000, height: 100 }]]) }))[0] as Node
    expect(wide.width).toBeLessThanOrEqual(CONTENT_WIDTH)
    const tall = content(md, assets({ diagrams: new Map([[src, { svg: '<svg/>', width: 200, height: 4000 }]]) }))[0] as Node
    expect((tall.width * 4000) / 200).toBeLessThan(PAGE.height) // scaled to fit a page
    const fallback = content(md)[0] as Node
    expect(fallback.table.body[0][0].text).toBe(src)
  })

  it('lets long code blocks split across pages (no unbreakable)', () => {
    const [code] = content('```\n' + Array.from({ length: 80 }, (_, i) => `line ${i}`).join('\n') + '\n```') as Node[]
    expect(code.unbreakable).toBeUndefined()
    expect(code.table.body[0][0].text.split('\n')).toHaveLength(80)
  })

  it('splits only tokens longer than a whole line; ordinary lines are left to wrap at spaces', () => {
    expect(breakLongTokens('short words here', 10)).toBe('short words here')
    expect(breakLongTokens('a ' + 'x'.repeat(25) + ' b', 10)).toBe('a ' + 'x'.repeat(10) + '\n' + 'x'.repeat(10) + '\n' + 'x'.repeat(5) + ' b')
    const long = 'word '.repeat(60)
    const [code] = content('```\n' + long + '\n' + 'h'.repeat(200) + '\n```') as Node[]
    const lines = code.table.body[0][0].text.split('\n')
    expect(lines[0]).toBe(long.replace(/\t/g, '    ')) // a long line with spaces is untouched
    expect(lines.length).toBeGreaterThan(2) // the 200-char token is split
  })

  it('builds tables with a header row and column alignment', () => {
    const [t] = content('| A | B |\n|:-|-:|\n| 1 | 2 |\n| 3 | 4 |') as Node[]
    expect(t.table.headerRows).toBe(1)
    expect(t.table.body).toHaveLength(3)
    expect(t.table.body[0][0]).toMatchObject({ bold: true, alignment: 'left' })
    expect(t.table.body[1][1]).toMatchObject({ alignment: 'right' })
    expect(textOf(t.table.body[2][1].text)).toBe('4')
  })

  it('renders blockquotes with their content', () => {
    const [q] = content('> quoted **text**') as Node[]
    expect(textOf(q.table.body[0][0].stack)).toBe('quoted text')
  })

  it('embeds loaded images and falls back to alt text otherwise', () => {
    const md = '![cat](https://img/cat.png)'
    const missing = content(md)[0] as Node
    expect(textOf(missing)).toBe('[image: cat]')
    const loaded = content(md, assets({ images: new Map([['https://img/cat.png', { dataUrl: 'data:x', width: 2000, height: 100 }]]) }))[0] as Node
    expect(loaded.image).toBe('data:x')
    expect(loaded.width).toBeLessThanOrEqual(500) // fits the column, never upscales
  })
})

describe('Math handling', () => {
  it('a line that is only $$…$$ is a typeset block (D2); mid-sentence it stays inline', () => {
    const [m] = content('$$ E=mc^2 $$', assets({ math: new Map([['E=mc^2', FAKE_SVG]]) })) as Node[]
    expect(m.svg).toBe('<svg/>')
    const [p] = content('Before $$ E=mc^2 $$ after') as Node[]
    expect(textOf(p)).toBe('Before «E=mc^2» after')
  })

  it('draws alerts with their title, and bullet labels as markers', () => {
    const [al] = content('> [!WARNING]\n> Careful.') as Node[]
    expect(textOf(al.table.body[0][0].stack)).toBe('WarningCareful.')
    const [ul] = content('- {1.1} Goals\n- {1.2} Scope') as Node[]
    expect(ul.stack.map((i: Node) => i.columns[0].text)).toEqual(['1.1', '1.2'])
  })

  it('keeps the number on a numbered todo, and ")" as typed', () => {
    const [ol] = content('1) [x] done\n2) [ ] open') as Node[]
    expect(ol.separator).toBe(')')
    expect(ol.ol[0].stack[0].columns[0].text).toBe('☑')
  })

  it('multi-line $$ blocks become typeset blocks', () => {
    const [m] = content('$$\na+b\n$$', assets({ math: new Map([['a+b', FAKE_SVG]]) })) as Node[]
    expect(m.svg).toBe('<svg/>')
    expect(m.alignment).toBe('center')
  })

  it('shows the TeX source when a formula could not be rendered', () => {
    const [m] = content('$$\n\\badmacro\n$$') as Node[]
    expect(m).toMatchObject({ text: '\\badmacro', font: 'Mono' })
  })

  it('inline $…$ goes through the inline converter, in italics', () => {
    const [p] = content('Area $x^2$ here') as Node[]
    expect((p.text as Node[]).find((r) => r.text === '«x^2»')).toMatchObject({ italics: true })
  })

  it('leaves prices alone', () => {
    expect(textOf(content('Costs $5 and $10 today.')[0])).toBe('Costs $5 and $10 today.')
  })

  it('converts inline TeX to readable Unicode', () => {
    expect(texToUnicode('x^2 + \\alpha_1')).toBe('x² + α₁')
    expect(texToUnicode('T(e)\\cap T(F)')).toContain('∩')
    expect(texToUnicode('\\frac{a}{b}')).toBe('(a)/(b)')
    expect(texToUnicode('\\bigl(E\\bigr)')).toBe('(E)')
  })

  it('renders display TeX to sized SVG with a concrete colour', () => {
    const r = texToSvg('E(F)=\\biguplus_{t\\in T(F)}\\bigl(E(t)\\cap E(F)\\bigr)', 10.5, '#123456')
    expect(r).not.toBeNull()
    expect(r!.svg.startsWith('<svg')).toBe(true)
    expect(r!.svg).not.toContain('currentColor')
    expect(r!.svg).toContain('#123456')
    expect(r!.width).toBeGreaterThan(50)
    expect(r!.height).toBeGreaterThan(10)
  })

  it('reports unrenderable TeX as null instead of throwing', () => {
    expect(texToSvg('\\frac{', 10.5, '#000')).toBeNull()
  })
})

describe('bookmarks', () => {
  type N = Node
  const md = '# Intro\n\ntext\n\n### Deep\n\n## Mid\n\nSetext\n======\n\n```\n# not a heading\n```\n'
  const build = (src: string, bookmarks: boolean, contentsPage = false) => buildDocument(parse(src), 'Doc', assets(), 'Sans', undefined, { bookmarks, contentsPage }) as N
  const headings = (n: unknown, out: N[] = []): N[] => {
    if (Array.isArray(n)) n.forEach((x) => headings(x, out))
    else if (n && typeof n === 'object') {
      if ((n as N).ml === 'heading') out.push(n as N)
      Object.values(n).forEach((x) => headings(x, out))
    }
    return out
  }

  it('nests headings as the contents panel does: under the nearest smaller level', () => {
    expect([...bookmarksOf(parse(md)).refs.values()]).toEqual([
      { id: 'heading-1', parent: undefined },
      { id: 'heading-2', parent: 'heading-1' },
      { id: 'heading-3', parent: 'heading-1' },
      { id: 'heading-4', parent: undefined },
    ])
  })

  it('makes each heading a bookmark under its parent, and adds no page', () => {
    const doc = build(md, true)
    expect(headings(doc.content).map((h) => [h.id, h.outline, h.outlineParentId, h.outlineText])).toEqual([
      ['heading-1', true, undefined, 'Intro'],
      ['heading-2', true, 'heading-1', 'Deep'],
      ['heading-3', true, 'heading-1', 'Mid'],
      ['heading-4', true, undefined, 'Setext'],
    ])
    const plain = build(md, false)
    expect((doc.content as N[]).length).toBe((plain.content as N[]).length)
    expect(JSON.stringify(plain)).not.toMatch(/outline|heading-1/)
  })

  it('with the contents page on, starts with one linked row per heading, its page number, then a page break', () => {
    const content = build(md, true, true).content as N[]
    const page = content[0]
    expect(page.ml).toBe('contents')
    expect(page.pageBreak).toBe('after')
    const rows = (page.stack as N[]).filter((n) => n.ml === 'contents-row')
    expect(rows.map((r) => [r.columns[0].text, r.columns[0].margin[0]])).toEqual([['Intro', 0], ['Deep', 14], ['Mid', 14], ['Setext', 0]])
    expect(rows.map((r) => r.columns[0].linkToDestination)).toEqual(['heading-1', 'heading-2', 'heading-3', 'heading-4'])
    expect(rows.map((r) => r.columns[1].pageReference)).toEqual(['heading-1', 'heading-2', 'heading-3', 'heading-4'])
  })

  it('leaves the contents page out for fewer than two headings', () => {
    expect((build('# Only\n\ntext', true, true).content as N[])[0].ml).not.toBe('contents')
  })
})
