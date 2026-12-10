import { createStore, del, get, set, update } from 'idb-keyval'

/**
 * Persistence. Document text and bookmarks live in IndexedDB; the reading
 * position lives in localStorage so it can be written synchronously on every
 * scroll pause and when the page is closed.
 */

export interface Position {
  section: number
  /** 0..1 offset inside the section. */
  ratio: number
  /** Nearest heading id (see anchorFor); lets a saved place survive added chapters. */
  anchor?: string
  offset?: number
}

export interface Bookmark {
  id: string
  position: Position
  progress: number
  label: string
  excerpt: string
  createdAt: number
}

export interface DocMeta {
  id: string
  name: string
  size: number
  openedAt: number
  bookmarks: Bookmark[]
}

export interface SavedPosition {
  position: Position
  progress: number
  savedAt: number
}

export const MAX_DOCS = 25
const INDEX_KEY = 'index'
const textKey = (id: string) => `doc:${id}`
const posKey = (id: string) => `md-reader:pos:${id}`
const LAST_KEY = 'md-reader:last'

let store: ReturnType<typeof createStore> | null = null
const db = () => (store ??= createStore('md-reader', 'kv'))

export async function saveDocument(doc: { id: string; name: string; text: string }): Promise<DocMeta> {
  let meta!: DocMeta
  let evicted: DocMeta[] = []
  await set(textKey(doc.id), doc.text, db())
  await update<DocMeta[]>(
    INDEX_KEY,
    (list = []) => {
      const prev = list.find((m) => m.id === doc.id)
      meta = {
        id: doc.id,
        name: doc.name,
        size: doc.text.length,
        openedAt: Date.now(),
        bookmarks: prev?.bookmarks ?? [],
      }
      const next = [meta, ...list.filter((m) => m.id !== doc.id)]
      evicted = next.slice(MAX_DOCS)
      return next.slice(0, MAX_DOCS)
    },
    db(),
  )
  for (const e of evicted) await forget(e.id)
  return meta
}

async function forget(id: string) {
  await del(textKey(id), db())
  try {
    localStorage.removeItem(posKey(id))
  } catch {
    /* ignore */
  }
}

export async function listRecent(): Promise<DocMeta[]> {
  const list = (await get<DocMeta[]>(INDEX_KEY, db())) ?? []
  return [...list].sort((a, b) => b.openedAt - a.openedAt)
}

export async function getMeta(id: string): Promise<DocMeta | undefined> {
  return (await listRecent()).find((m) => m.id === id)
}

export async function loadDocument(id: string): Promise<{ meta: DocMeta; text: string } | undefined> {
  const [text, meta] = await Promise.all([get<string>(textKey(id), db()), getMeta(id)])
  if (text === undefined || !meta) return undefined
  return { meta, text }
}

export async function setBookmarks(id: string, bookmarks: Bookmark[]): Promise<void> {
  await update<DocMeta[]>(
    INDEX_KEY,
    (list = []) => list.map((m) => (m.id === id ? { ...m, bookmarks } : m)),
    db(),
  )
}

export async function removeDocument(id: string): Promise<void> {
  await update<DocMeta[]>(INDEX_KEY, (list = []) => list.filter((m) => m.id !== id), db())
  await forget(id)
}

export function savePosition(id: string, position: Position, progress: number): void {
  try {
    const value: SavedPosition = { position, progress, savedAt: Date.now() }
    localStorage.setItem(posKey(id), JSON.stringify(value))
  } catch {
    /* ignore */
  }
}

export function loadPosition(id: string): SavedPosition | null {
  try {
    const v = JSON.parse(localStorage.getItem(posKey(id)) ?? 'null') as SavedPosition | null
    if (!v || typeof v.position?.section !== 'number' || typeof v.position?.ratio !== 'number') return null
    return v
  } catch {
    return null
  }
}

export function getLastOpened(): string | null {
  try {
    return localStorage.getItem(LAST_KEY)
  } catch {
    return null
  }
}

export function setLastOpened(id: string | null): void {
  try {
    if (id) localStorage.setItem(LAST_KEY, id)
    else localStorage.removeItem(LAST_KEY)
  } catch {
    /* ignore */
  }
}
