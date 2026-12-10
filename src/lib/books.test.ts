import { describe, expect, it } from 'vitest'
import { bookAssetBase, joinChapters, parseManifest } from './books'

describe('books', () => {
  it('keeps only well-formed manifest entries', () => {
    const list = parseManifest([
      { id: 'a', title: 'A', chapters: ['1.md'] },
      { id: 'b', title: 'B' },
      { id: 'c', title: 'C', chapters: ['x.md', 5] },
      'junk',
    ])
    expect(list.map((b) => b.id)).toEqual(['a'])
    expect(parseManifest(null)).toEqual([])
  })

  it('joins chapters with a blank line so headings start a new block', () => {
    expect(joinChapters(['# A\ntext', '## B\n\n'])).toBe('# A\ntext\n\n## B\n')
  })

  it('resolves the asset folder for a book', () => {
    expect(bookAssetBase('engineering-manager-az')).toBe('books/engineering-manager-az/')
  })
})

describe('manifest chapter level', () => {
  it('keeps a valid chapterLevel and drops an invalid one', () => {
    const [a, b] = parseManifest([
      { id: 'a', title: 'A', chapters: ['x.md'], chapterLevel: 2 },
      { id: 'b', title: 'B', chapters: ['x.md'], chapterLevel: 9 },
    ])
    expect(a.chapterLevel).toBe(2)
    expect(b.chapterLevel).toBeUndefined()
  })
})
