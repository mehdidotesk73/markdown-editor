import { describe, it, expect } from 'vitest'
import { findMatches, matchFrom, stepMatch, replacementAt, replaceAll, type FindOptions } from './find'

const plain: FindOptions = { caseSensitive: false, wholeWord: false, regex: false }
const at = (text: string, q: string, o: Partial<FindOptions> = {}) =>
  findMatches(text, q, { ...plain, ...o }).matches.map((m) => text.slice(m.start, m.end))

describe('find', () => {
  it('finds plain text, ignoring case unless asked', () => {
    expect(at('Cat cat CAT', 'cat')).toEqual(['Cat', 'cat', 'CAT'])
    expect(at('Cat cat CAT', 'cat', { caseSensitive: true })).toEqual(['cat'])
    expect(at('a.b axb', 'a.b')).toEqual(['a.b']) // special characters are literal
    expect(findMatches('abc', '', plain).matches).toEqual([])
  })

  it('matches whole words only when asked, in any script', () => {
    expect(at('cat concat cat_x cats café', 'cat', { wholeWord: true })).toEqual(['cat'])
    expect(at('café cafés', 'café', { wholeWord: true })).toEqual(['café'])
  })

  it('takes a regular expression, reports a bad one, and skips empty matches', () => {
    expect(at('v1.2 v10', 'v\\d+', { regex: true })).toEqual(['v1', 'v10'])
    expect(findMatches('x', '(', { ...plain, regex: true }).error).toBeTruthy()
    expect(at('ab', 'x*', { regex: true })).toEqual([])
  })

  it('starts at the first match after the cursor, and steps around', () => {
    const m = findMatches('a a a', 'a', plain).matches
    expect(matchFrom(m, 1)).toBe(1)
    expect(matchFrom(m, 5)).toBe(0) // past the last: wrap to the top
    expect(stepMatch(3, 2, 1)).toBe(0)
    expect(stepMatch(3, 0, -1)).toBe(2)
    expect(stepMatch(0, -1, 1)).toBe(-1)
  })

  it('replaces one match or all, with regex groups', () => {
    const o = { ...plain, regex: true }
    const text = 'name: Ada, name: Bob'
    const [, second] = findMatches(text, 'name: (\\w+)', o).matches
    expect(replacementAt(text, second, 'name: (\\w+)', '$1!', o)).toBe('Bob!')
    expect(replaceAll(text, 'name: (\\w+)', '<$1>', o)).toEqual({ text: '<Ada>, <Bob>', count: 2 })
    expect(replaceAll('a.a.a', '.', '-', plain)).toEqual({ text: 'a-a-a', count: 2 })
    expect(replaceAll('abc', 'x', 'y', plain)).toEqual({ text: 'abc', count: 0 })
  })
})
