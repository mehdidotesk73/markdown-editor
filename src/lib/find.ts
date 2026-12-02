// Find and replace in the editor's text (pure; FindBar.vue and Workspace.vue
// draw it). Matches are [start, end) offsets into the text. Plain text, whole
// words or a regular expression, with or without matching case. Replacing
// goes through the browser's undo stack in the component; this only works out
// what to put where.

export interface FindOptions {
  caseSensitive: boolean
  wholeWord: boolean
  regex: boolean
}

export interface Match {
  start: number
  end: number
}

/** More than this many matches are still counted, but not all highlighted. */
export const MAX_MATCHES = 10_000

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// A word character for "whole word": letters and digits in any script, and _.
const WORD = '[\\p{L}\\p{N}_]'

/** The pattern a query searches with, or an error message for a bad regex. */
export function patternFor(query: string, opts: FindOptions): RegExp | { error: string } {
  let source = opts.regex ? query : escapeRegex(query)
  if (opts.wholeWord) source = `(?<!${WORD})(?:${source})(?!${WORD})`
  try {
    return new RegExp(source, `gu${opts.caseSensitive ? '' : 'i'}`)
  } catch (e) {
    return { error: (e as Error).message.replace(/^Invalid regular expression: /, '') }
  }
}

/** Every match of the query in the text (empty matches skipped). */
export function findMatches(text: string, query: string, opts: FindOptions): { matches: Match[]; error?: string } {
  if (!query) return { matches: [] }
  const re = patternFor(query, opts)
  if (!(re instanceof RegExp)) return { matches: [], error: re.error }
  const matches: Match[] = []
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m[0].length === 0) {
      re.lastIndex++ // a pattern like ^ or a* matched nothing here: move on
      continue
    }
    matches.push({ start: m.index, end: m.index + m[0].length })
    if (matches.length >= MAX_MATCHES) break
  }
  return { matches }
}

/** The match to show first: the first one at or after `pos`, wrapping to the top. */
export function matchFrom(matches: readonly Match[], pos: number): number {
  if (!matches.length) return -1
  const i = matches.findIndex((m) => m.start >= pos)
  return i < 0 ? 0 : i
}

/** The next (dir 1) or previous (dir -1) match, wrapping around. */
export function stepMatch(count: number, current: number, dir: 1 | -1): number {
  if (!count) return -1
  if (current < 0) return dir > 0 ? 0 : count - 1
  return (current + dir + count) % count
}

/**
 * What replaces one match. For a regex, `$1`, `$&` and the rest work as in
 * String.replace, with the whole text as context (so lookarounds still see it).
 */
export function replacementAt(text: string, m: Match, query: string, replace: string, opts: FindOptions): string {
  if (!opts.regex) return replace
  const re = patternFor(query, opts)
  if (!(re instanceof RegExp)) return replace
  const sticky = new RegExp(re.source, re.flags.replace('g', '') + 'y')
  sticky.lastIndex = m.start
  const out = text.replace(sticky, replace)
  return out.slice(m.start, m.start + (m.end - m.start) + (out.length - text.length))
}

/** The whole text with every match replaced. */
export function replaceAll(text: string, query: string, replace: string, opts: FindOptions): { text: string; count: number } {
  const { matches } = findMatches(text, query, opts)
  if (!matches.length) return { text, count: 0 }
  let out = ''
  let at = 0
  for (const m of matches) {
    out += text.slice(at, m.start) + replacementAt(text, m, query, replace, opts)
    at = m.end
  }
  return { text: out + text.slice(at), count: matches.length }
}
