// The contents panel: every heading in the document, nested — each heading
// sits under the nearest heading above it with a higher level (a smaller #).
// Read from the same tree the preview renders (lib/md), so setext headings
// count, and a "#" inside a code block doesn't.

import { parse } from './md'
import { plainText, type Block } from './md/ast'

export interface Heading {
  level: number
  text: string
  /** The heading's first source line, 0-based. */
  line: number
}

export interface TocNode extends Heading {
  children: TocNode[]
}

/** Every heading, in document order (inside quotes and lists too). */
export function headingsOf(md: string): Heading[] {
  return headingsIn(parse(md))
}

/** The same, from an already-parsed tree (the PDF export's contents page reads this). */
export function headingsIn(doc: Block): Heading[] {
  const out: Heading[] = []
  const walk = (b: Block) => {
    if (b.type === 'heading') out.push({ level: b.level, text: plainText(b.inlines).trim() || '(empty heading)', line: b.startLine - 1 })
    b.children.forEach(walk)
  }
  walk(doc)
  return out
}

/** Nest headings: a heading goes under the closest one before it with a lower level. */
export function tocTree(headings: readonly Heading[]): TocNode[] {
  const roots: TocNode[] = []
  const stack: TocNode[] = []
  for (const h of headings) {
    const node: TocNode = { ...h, children: [] }
    while (stack.length && stack[stack.length - 1].level >= h.level) stack.pop()
    ;(stack.length ? stack[stack.length - 1].children : roots).push(node)
    stack.push(node)
  }
  return roots
}

export interface TocRow extends Heading {
  /** How deep it nests in the tree (0 = top), for its indent. */
  depth: number
}

/** The tree as rows in reading order, each with its depth — what the panel draws. */
export function tocRows(tree: readonly TocNode[], depth = 0): TocRow[] {
  return tree.flatMap((n) => [{ level: n.level, text: n.text, line: n.line, depth }, ...tocRows(n.children, depth + 1)])
}
