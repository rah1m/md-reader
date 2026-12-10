import { describe, expect, it } from 'vitest'
import { anchorFor, buildTocTree, hashText, parseDocument, progressAt, resolvePosition, stripInline } from './markdown'

describe('stripInline', () => {
  it('removes inline markup but keeps words', () => {
    expect(stripInline('The **bold** and `code` [link](http://x)')).toBe('The bold and code link')
    expect(stripInline('snake_case_name')).toBe('snake_case_name')
    expect(stripInline('_emph_ word')).toBe('emph word')
  })
})

describe('parseDocument', () => {
  it('splits at the top heading level and keeps a preamble', () => {
    const md = 'Intro text\n\n# One\n\nA\n\n## One.a\n\nB\n\n# Two\n\nC\n\n# Three\n\nD\n'
    const doc = parseDocument(md, 'book.md')
    expect(doc.sections.map((s) => s.chapter)).toEqual([false, true, true, true])
    expect(doc.sections[1].markdown).toContain('## One.a')
    expect(doc.headings.map((h) => [h.id, h.level, h.section])).toEqual([
      ['one', 1, 1],
      ['onea', 2, 1],
      ['two', 1, 2],
      ['three', 1, 3],
    ])
    expect(doc.title).toBe('One')
  })

  it('uses the next level when there is a single top-level title', () => {
    const md = '# Book\n\nhello\n\n## Ch 1\n\nx\n\n## Ch 2\n\ny'
    const doc = parseDocument(md)
    expect(doc.sections).toHaveLength(3)
    expect(doc.chapters).toEqual([0, 1, 2])
    expect(doc.sections[1].headingIds).toEqual(['ch-1'])
  })

  it('ignores headings inside fenced code', () => {
    const md = '# A\n\n```sh\n# not a heading\n```\n\n# B\n'
    const doc = parseDocument(md)
    expect(doc.headings.map((h) => h.text)).toEqual(['A', 'B'])
    expect(doc.sections[0].markdown).toContain('# not a heading')
  })

  it('detects setext headings and strips front matter', () => {
    const md = '---\ntitle: My Book\nauthor: X\n---\nPart one\n========\n\ntext\n\nPart two\n--------\n\nmore'
    const doc = parseDocument(md)
    expect(doc.title).toBe('My Book')
    expect(doc.headings.map((h) => [h.text, h.level])).toEqual([
      ['Part one', 1],
      ['Part two', 2],
    ])
  })

  it('makes duplicate heading ids unique like GitHub', () => {
    const doc = parseDocument('## Notes\n\na\n\n## Notes\n\nb')
    expect(doc.headings.map((h) => h.id)).toEqual(['notes', 'notes-1'])
  })

  it('chunks very large sections at safe blank lines, never inside code', () => {
    const para = 'word '.repeat(2000) // ~10k chars
    const code = '```\n' + 'x\n\ny\n'.repeat(4000) + '```'
    const md = '# Big\n\n' + Array(10).fill(para).join('\n\n') + '\n\n' + code + '\n\nend'
    const doc = parseDocument(md)
    expect(doc.sections.length).toBeGreaterThan(2)
    for (const s of doc.sections) {
      const fences = s.markdown.split('\n').filter((l) => l.startsWith('```')).length
      expect(fences % 2).toBe(0)
    }
    expect(doc.sections.filter((s) => s.chapter)).toHaveLength(1)
  })

  it('appends link reference definitions to sections that may use them', () => {
    const md = '# A\n\nsee [docs][1]\n\n# B\n\nplain\n\n[1]: https://example.com'
    const doc = parseDocument(md)
    expect(doc.sections[0].markdown).toContain('[1]: https://example.com')
    expect(doc.sections[1].markdown).toContain('[1]: https://example.com')
  })

  it('tracks offsets and the last heading before each section', () => {
    const doc = parseDocument('# A\n\naaaa\n\n# B\n\nbbbb')
    expect(doc.sections[0].offset).toBe(0)
    expect(doc.sections[1].offset).toBe(doc.sections[0].chars)
    expect(doc.totalChars).toBe(doc.sections[0].chars + doc.sections[1].chars)
    expect(doc.lastHeadingBefore).toEqual([null, 'a'])
  })

  it('handles an empty document', () => {
    const doc = parseDocument('', 'empty.md')
    expect(doc.sections).toHaveLength(1)
    expect(doc.title).toBe('empty')
  })
})

describe('progressAt', () => {
  it('weights progress by characters', () => {
    const doc = parseDocument('# A\n\n' + 'a'.repeat(96) + '\n\n# B\n\n' + 'b'.repeat(296))
    expect(progressAt(doc, 0, 0)).toBe(0)
    expect(progressAt(doc, 1, 0)).toBeCloseTo(doc.sections[1].offset / doc.totalChars)
    expect(progressAt(doc, 1, 1)).toBe(1)
    expect(progressAt(doc, 1, 5)).toBe(1)
  })
})

describe('buildTocTree', () => {
  it('nests headings and tolerates skipped levels', () => {
    const doc = parseDocument('# A\n\n### A.x\n\n## A.1\n\n# B')
    const tree = buildTocTree(doc.headings)
    expect(tree.map((n) => n.heading.text)).toEqual(['A', 'B'])
    expect(tree[0].children.map((n) => n.heading.text)).toEqual(['A.x', 'A.1'])
  })
})

describe('hashText', () => {
  it('is stable and content-sensitive', () => {
    expect(hashText('hello')).toBe(hashText('hello'))
    expect(hashText('hello')).not.toBe(hashText('hellp'))
  })
})

describe('shared definitions', () => {
  it('keeps each appended definition in its own block', () => {
    const doc = parseDocument('# A\n\n[x][r] and note[^1]\n\n[^1]: Note.\n[r]: https://e.com')
    expect(doc.sections[0].markdown).toContain('[^1]: Note.\n\n[r]: https://e.com')
  })
})

describe('chapter level', () => {
  it('goes one level deeper when the top level has fewer than three headings', () => {
    // A book with two parts (#) whose numbered chapters are ##.
    const md = '# Intro\n\na\n\n# Part I\n\nb\n\n## 1. One\n\nc\n\n### 1.1\n\nd\n\n## 3. Three\n\ne'
    const doc = parseDocument(md)
    const titles = doc.chapters.map((i) => doc.headingById.get(doc.sections[i].headingIds[0])?.text)
    expect(titles).toEqual(['Intro', 'Part I', '1. One', '3. Three'])
  })
})

describe('anchored positions', () => {
  it('survives a chapter being inserted before the saved place', () => {
    const before = parseDocument('# A\n\na\n\n# C\n\nc\n\n# D\n\nd')
    const saved = { ...anchorFor(before, 2), ratio: 0.4 } // inside "D"
    const after = parseDocument('# A\n\na\n\n# B\n\nb\n\n# C\n\nc\n\n# D\n\nd')
    expect(resolvePosition(after, saved)).toEqual({ section: 3, ratio: 0.4 })
  })
  it('falls back to the section index when the heading is gone', () => {
    const doc = parseDocument('# A\n\na\n\n# B\n\nb\n\n# C\n\nc')
    expect(resolvePosition(doc, { section: 1, ratio: 0.5, anchor: 'gone' })).toEqual({ section: 1, ratio: 0.5 })
    expect(resolvePosition(doc, { section: 99, ratio: 0.5 })).toEqual({ section: 2, ratio: 0.5 })
  })
  it('anchors size-based chunks to their chapter heading plus an offset', () => {
    const big = Array(12).fill('word '.repeat(2000)).join('\n\n')
    const doc = parseDocument(`# A\n\na\n\n# B\n\n${big}`)
    const last = doc.sections.length - 1
    const a = anchorFor(doc, last)
    expect(a.anchor).toBe('b')
    expect(a.offset).toBe(last - 1)
  })
})

describe('explicit chapter level', () => {
  const book = ['# Intro', 'a', '# Part I', 'b', '## 1. One', 'c', '## 2. Two', 'd', '# Part II', 'e', '## 3. Three', 'f'].join('\n\n')

  it('treats three part headings as chapters by default', () => {
    expect(parseDocument(book).chapters).toHaveLength(3)
  })

  it('stops at every heading down to the given level', () => {
    const doc = parseDocument(book, 'book.md', { chapterLevel: 2 })
    const titles = doc.chapters.map((i) => doc.headings.find((h) => h.section === i)?.text)
    expect(titles).toEqual(['Intro', 'Part I', '1. One', '2. Two', 'Part II', '3. Three'])
  })
})
