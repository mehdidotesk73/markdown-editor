import { describe, it, expect } from 'vitest'
import { headingsOf, tocTree, tocRows, type TocNode } from './toc'

const shape = (nodes: TocNode[]): unknown[] => nodes.map((n) => (n.children.length ? [n.text, shape(n.children)] : n.text))

describe('contents panel', () => {
  it('finds every heading with its line, as the preview reads them', () => {
    const md = ['# Title', '', 'Intro *text*', '', 'Setext', '------', '', '```', '# not a heading', '```', '', '> ### In a quote', '', '## **Bold** heading'].join('\n')
    expect(headingsOf(md)).toEqual([
      { level: 1, text: 'Title', line: 0 },
      { level: 2, text: 'Setext', line: 4 },
      { level: 3, text: 'In a quote', line: 11 },
      { level: 2, text: 'Bold heading', line: 13 },
    ])
  })

  it('nests each heading under the closest higher-level one above it', () => {
    const hs = [1, 2, 3, 3, 2, 4, 1, 3].map((level, i) => ({ level, text: `h${i}`, line: i }))
    expect(shape(tocTree(hs))).toEqual([
      ['h0', [['h1', ['h2', 'h3']], ['h4', ['h5']]]],
      ['h6', ['h7']],
    ])
  })

  it('keeps a document that starts below the top level flat until a parent appears', () => {
    const hs = [3, 2, 3].map((level, i) => ({ level, text: `h${i}`, line: i }))
    expect(shape(tocTree(hs))).toEqual(['h0', ['h1', ['h2']]])
  })

  it('lists the tree in reading order with each heading\'s depth', () => {
    const hs = [1, 3, 2, 1].map((level, i) => ({ level, text: `h${i}`, line: i }))
    expect(tocRows(tocTree(hs)).map((r) => [r.text, r.depth])).toEqual([['h0', 0], ['h1', 1], ['h2', 1], ['h3', 0]])
  })
})
