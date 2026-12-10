import { beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_PREFS, sanitizePrefs } from './prefs'
import {
  getMeta,
  listRecent,
  loadDocument,
  loadPosition,
  removeDocument,
  saveDocument,
  savePosition,
  setBookmarks,
  MAX_DOCS,
} from './storage'

class MemoryStorage {
  private m = new Map<string, string>()
  getItem(k: string) {
    return this.m.get(k) ?? null
  }
  setItem(k: string, v: string) {
    this.m.set(k, v)
  }
  removeItem(k: string) {
    this.m.delete(k)
  }
}

beforeEach(() => {
  ;(globalThis as { localStorage?: unknown }).localStorage = new MemoryStorage()
})

describe('sanitizePrefs', () => {
  it('returns defaults for garbage', () => {
    expect(sanitizePrefs(null)).toEqual(DEFAULT_PREFS)
    expect(sanitizePrefs('x')).toEqual(DEFAULT_PREFS)
  })
  it('clamps numbers and rejects unknown enums', () => {
    const p = sanitizePrefs({ fontSize: 99, lineHeight: 'big', theme: 'neon', font: 'lora', width: 600 })
    expect(p.fontSize).toBe(28)
    expect(p.lineHeight).toBe(DEFAULT_PREFS.lineHeight)
    expect(p.theme).toBe('paper')
    expect(p.font).toBe('lora')
    expect(p.width).toBe(600)
  })
  it('uses the specified reading defaults', () => {
    expect(DEFAULT_PREFS).toMatchObject({ theme: 'paper', fontSize: 19, lineHeight: 1.8, width: 760 })
  })
})

describe('storage', () => {
  it('saves, lists and reloads documents', async () => {
    await saveDocument({ id: 'a', name: 'a.md', text: '# A' })
    await saveDocument({ id: 'b', name: 'b.md', text: '# B' })
    const recent = await listRecent()
    expect(recent.map((r) => r.id)).toEqual(['b', 'a'])
    const loaded = await loadDocument('a')
    expect(loaded?.text).toBe('# A')
  })

  it('keeps bookmarks when a document is reopened', async () => {
    await saveDocument({ id: 'c', name: 'c.md', text: 'x' })
    await setBookmarks('c', [{ id: '1', position: { section: 0, ratio: 0.5 }, progress: 0.5, label: 'L', excerpt: 'E', createdAt: 1 }])
    await saveDocument({ id: 'c', name: 'c.md', text: 'x' })
    expect((await getMeta('c'))?.bookmarks).toHaveLength(1)
  })

  it('evicts the oldest documents beyond the limit', async () => {
    for (let i = 0; i < MAX_DOCS + 2; i++) await saveDocument({ id: `d${i}`, name: `${i}.md`, text: String(i) })
    const recent = await listRecent()
    expect(recent.length).toBeLessThanOrEqual(MAX_DOCS)
    expect(await loadDocument('d0')).toBeUndefined()
  })

  it('removes documents', async () => {
    await saveDocument({ id: 'r', name: 'r.md', text: 'r' })
    await removeDocument('r')
    expect((await listRecent()).find((d) => d.id === 'r')).toBeUndefined()
    expect(await loadDocument('r')).toBeUndefined()
  })

  it('stores reading positions synchronously', () => {
    expect(loadPosition('z')).toBeNull()
    savePosition('z', { section: 3, ratio: 0.25 }, 0.4)
    expect(loadPosition('z')).toMatchObject({ position: { section: 3, ratio: 0.25 }, progress: 0.4 })
  })
})
