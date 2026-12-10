/**
 * Books that ship with the site, listed in public/books/index.json. Each book
 * lives in public/books/<id>/ with its chapter files and an images/ folder;
 * relative image links in the chapters resolve against that folder.
 *
 * To add a chapter: drop the .md file into the book's folder and add its file
 * name to "chapters" in index.json, in reading order.
 */

export interface BookManifest {
  id: string
  title: string
  author?: string
  lang?: string
  chapters: string[]
  /** Heading level of chapters (1–6), when the automatic choice is wrong. */
  chapterLevel?: number
}

const isLevel = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 6

export function parseManifest(raw: unknown): BookManifest[] {
  if (!Array.isArray(raw)) return []
  const valid = raw.filter(
    (b): b is BookManifest =>
      !!b &&
      typeof b === 'object' &&
      typeof b.id === 'string' &&
      typeof b.title === 'string' &&
      Array.isArray(b.chapters) &&
      b.chapters.length > 0 &&
      b.chapters.every((c: unknown) => typeof c === 'string'),
  )
  return valid.map(({ chapterLevel, ...b }) => (isLevel(chapterLevel) ? { ...b, chapterLevel } : b))
}

export function bookAssetBase(id: string): string {
  return `books/${encodeURIComponent(id)}/`
}

export function joinChapters(texts: string[]): string {
  return texts.map((t) => t.trim()).join('\n\n') + '\n'
}

export const bookDocId = (id: string) => `book:${id}`

export async function listBooks(): Promise<BookManifest[]> {
  try {
    const res = await fetch('books/index.json', { cache: 'no-cache' })
    if (!res.ok) return []
    return parseManifest(await res.json())
  } catch {
    return []
  }
}

export async function loadBookText(book: BookManifest): Promise<string> {
  const base = bookAssetBase(book.id)
  const texts = await Promise.all(
    book.chapters.map(async (file) => {
      const res = await fetch(base + encodeURIComponent(file), { cache: 'no-cache' })
      if (!res.ok) throw new Error(`Could not load ${file}`)
      return res.text()
    }),
  )
  return joinChapters(texts)
}
