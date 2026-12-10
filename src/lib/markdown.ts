import GithubSlugger from 'github-slugger'

/**
 * Splits a Markdown document into independently renderable sections (chapters,
 * plus size-based chunks for very long chapters) and extracts the heading
 * outline. Rendering per section is what keeps books with hundreds of pages
 * fast: only sections near the viewport are parsed and mounted.
 */

export interface Heading {
  id: string
  text: string
  level: number
  /** Index of the section the heading lives in. */
  section: number
}

export interface Section {
  index: number
  /** Markdown handed to the renderer (body + shared link definitions). */
  markdown: string
  /** Size of the body, used for progress and height estimates. */
  chars: number
  lines: number
  /** Character offset of this section within the document. */
  offset: number
  /** True when the section starts with a chapter-level heading. */
  chapter: boolean
  /** Ids of the top-level headings in this section, in order. */
  headingIds: string[]
}

export interface ParsedDoc {
  title: string
  sections: Section[]
  headings: Heading[]
  headingById: Map<string, Heading>
  /** Section indexes that start a chapter. */
  chapters: number[]
  /** For each section, the id of the last heading in any earlier section. */
  lastHeadingBefore: (string | null)[]
  totalChars: number
}

export interface TocNode {
  heading: Heading
  children: TocNode[]
}

const MAX_SECTION_CHARS = 40_000
const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})/
const ATX = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/
const SETEXT = /^ {0,3}(=+|-+)[ \t]*$/
const LINK_DEF = /^ {0,3}\[[^\]]+\]:[ \t]*\S/
const NOT_PARAGRAPH = /^( {0,3}([>*+-]|\d{1,9}[.)])( |$)| {4}|\t| {0,3}<| {0,3}\|)/
const THEMATIC_BREAK = /^ {0,3}([-*_])([ \t]*\1){2,}[ \t]*$/
const FRONT_MATTER = /^---\n([\s\S]*?)\n(?:---|\.\.\.)[ \t]*(?:\n|$)/

export function stripInline(s: string): string {
  return s
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\[[^\]]*\]/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/(^|[^\w])_(.+?)_(?=[^\w]|$)/g, '$1$2')
    .replace(/~~(.+?)~~/g, '$1')
    .replace(/\\([\\`*_{}[\]()#+\-.!])/g, '$1')
    .trim()
}

function isFenceClose(line: string, fence: string): boolean {
  const m = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(line)
  return !!m && m[1][0] === fence[0] && m[1].length >= fence.length
}

/** A line that can safely begin a size-based chunk. */
function isSafeChunkStart(line: string | undefined): boolean {
  return (
    line !== undefined &&
    /^\S/.test(line) &&
    !/^([*+-]|\d{1,9}[.)])( |$)/.test(line) &&
    !SETEXT.test(line) &&
    !FENCE_OPEN.test(line)
  )
}

interface Mark {
  line: number
  level: number
  text: string
}

export interface ParseOptions {
  /** Every heading at this level or above is a chapter; overrides the automatic choice. */
  chapterLevel?: number
}

export function parseDocument(source: string, fileName = 'Untitled', options: ParseOptions = {}): ParsedDoc {
  let text = source.replace(/\r\n?/g, '\n').replace(/^﻿/, '')
  let frontTitle: string | undefined
  const fm = FRONT_MATTER.exec(text)
  if (fm && /^[\w-]+[ \t]*:/m.test(fm[1])) {
    const t = /^title:[ \t]*["']?(.+?)["']?[ \t]*$/m.exec(fm[1])
    if (t) frontTitle = t[1]
    text = text.slice(fm[0].length)
  }

  const lines = text.split('\n')
  const n = lines.length
  const inFence = new Uint8Array(n)
  const marks: Mark[] = []
  const defs: string[] = []

  // Pass 1: find headings, code fences and link definitions.
  let fence: string | null = null
  let prevParagraph = false
  for (let i = 0; i < n; i++) {
    const line = lines[i]
    if (fence) {
      inFence[i] = 1
      if (isFenceClose(line, fence)) fence = null
      prevParagraph = false
      continue
    }
    const open = FENCE_OPEN.exec(line)
    if (open) {
      fence = open[1]
      inFence[i] = 1
      prevParagraph = false
      continue
    }
    if (line.trim() === '') {
      prevParagraph = false
      continue
    }
    const atx = ATX.exec(line)
    if (atx) {
      marks.push({ line: i, level: atx[1].length, text: stripInline(atx[2] ?? '') })
      prevParagraph = false
      continue
    }
    const setext = SETEXT.exec(line)
    if (setext && prevParagraph) {
      marks.push({ line: i - 1, level: setext[1][0] === '=' ? 1 : 2, text: stripInline(lines[i - 1].trim()) })
      prevParagraph = false
      continue
    }
    if (LINK_DEF.test(line)) {
      defs.push(line.trim())
      prevParagraph = false
      continue
    }
    prevParagraph = !NOT_PARAGRAPH.test(line) && !THEMATIC_BREAK.test(line)
  }

  // Chapter level: the shallowest heading level that yields at least three
  // chapters (a lone book title, or a couple of "Part" headings, should not be
  // the only stops for chapter navigation). Never deeper than ###.
  let splitMax = 0
  if (options.chapterLevel) {
    splitMax = options.chapterLevel
  } else if (marks.length) {
    const counts = [0, 0, 0, 0, 0, 0, 0]
    for (const m of marks) counts[m.level]++
    let top = 1
    while (!counts[top]) top++
    splitMax = top
    let cumulative = 0
    for (let level = top; level <= 6; level++) {
      cumulative += counts[level]
      if (cumulative >= 3) {
        splitMax = Math.min(Math.max(level, top), Math.max(top, 3))
        break
      }
    }
  }

  const chapterLines = new Set<number>()
  const boundaries = new Set<number>([0])
  for (const m of marks) {
    if (m.level <= splitMax) {
      boundaries.add(m.line)
      chapterLines.add(m.line)
    }
  }

  // Pass 2: add size-based boundaries inside long chapters.
  const sorted = [...boundaries].sort((a, b) => a - b)
  const starts: number[] = []
  for (let s = 0; s < sorted.length; s++) {
    const from = sorted[s]
    const to = s + 1 < sorted.length ? sorted[s + 1] : n
    starts.push(from)
    let acc = 0
    for (let i = from; i < to; i++) {
      acc += lines[i].length + 1
      if (
        acc > MAX_SECTION_CHARS &&
        i + 1 < to &&
        !inFence[i] &&
        !inFence[i + 1] &&
        lines[i].trim() === '' &&
        isSafeChunkStart(lines[i + 1])
      ) {
        starts.push(i + 1)
        acc = 0
      }
    }
  }

  // Heading ids, unique across the whole document, GitHub style.
  const slugger = new GithubSlugger()
  const headings: Heading[] = marks.map((m) => ({
    id: slugger.slug(m.text || 'section'),
    text: m.text || 'Untitled section',
    level: m.level,
    section: 0,
  }))

  const sections: Section[] = []
  const chapters: number[] = []
  let offset = 0
  let markIdx = 0
  for (let k = 0; k < starts.length; k++) {
    const from = starts[k]
    const to = k + 1 < starts.length ? starts[k + 1] : n
    const body = lines.slice(from, to).join('\n')
    const isLast = k === starts.length - 1
    if (!body.trim() && !(isLast && sections.length === 0)) {
      while (markIdx < marks.length && marks[markIdx].line < to) markIdx++
      continue
    }
    const index = sections.length
    const headingIds: string[] = []
    while (markIdx < marks.length && marks[markIdx].line < to) {
      headings[markIdx].section = index
      headingIds.push(headings[markIdx].id)
      markIdx++
    }
    const chapter = chapterLines.has(from)
    if (chapter) chapters.push(index)
    const markdown = defs.length && body.includes('[') ? `${body}\n\n${defs.join('\n\n')}` : body
    sections.push({
      index,
      markdown,
      chars: body.length,
      lines: to - from,
      offset,
      chapter,
      headingIds,
    })
    offset += body.length
  }

  const lastHeadingBefore: (string | null)[] = []
  let last: string | null = null
  for (const s of sections) {
    lastHeadingBefore.push(last)
    if (s.headingIds.length) last = s.headingIds[s.headingIds.length - 1]
  }

  const firstH1 = headings.find((h) => h.level === 1)
  const title = frontTitle ?? firstH1?.text ?? fileName.replace(/\.(md|markdown|mdown|mkd|txt)$/i, '')

  return {
    title,
    sections,
    headings,
    headingById: new Map(headings.map((h) => [h.id, h])),
    chapters,
    lastHeadingBefore,
    totalChars: offset,
  }
}

/** Reading progress (0..1) at a position inside a section, weighted by characters. */
export function progressAt(doc: ParsedDoc, section: number, ratio: number): number {
  if (!doc.totalChars) return 0
  const s = doc.sections[section]
  if (!s) return 0
  const r = Math.min(1, Math.max(0, ratio))
  return Math.min(1, Math.max(0, (s.offset + s.chars * r) / doc.totalChars))
}

export function buildTocTree(headings: Heading[], maxLevel = 4): TocNode[] {
  const roots: TocNode[] = []
  const stack: TocNode[] = []
  for (const heading of headings) {
    if (heading.level > maxLevel) continue
    const node: TocNode = { heading, children: [] }
    while (stack.length && stack[stack.length - 1].heading.level >= heading.level) stack.pop()
    if (stack.length) stack[stack.length - 1].children.push(node)
    else roots.push(node)
    stack.push(node)
  }
  return roots
}

/** Fast 53-bit string hash (cyrb53) combined with length; identifies a document by content. */
export function hashText(str: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  const hash = 4294967296 * (2097151 & h2) + (h1 >>> 0)
  return `${hash.toString(36)}-${str.length.toString(36)}`
}

export interface AnchoredPosition {
  section: number
  ratio: number
  /** Id of the first heading of the nearest section at or before `section` that has one. */
  anchor?: string
  /** How many sections after the anchored one the position lies (size-based chunks). */
  offset?: number
}

/** Describes a section by a nearby heading, so saved places survive edits to the book. */
export function anchorFor(doc: ParsedDoc, section: number): { section: number; anchor?: string; offset?: number } {
  for (let i = Math.min(section, doc.sections.length - 1); i >= 0; i--) {
    const id = doc.sections[i].headingIds[0]
    if (id) return { section, anchor: id, offset: section - i }
  }
  return { section }
}

/** Turns a saved position back into a section index for the current document. */
export function resolvePosition(doc: ParsedDoc, p: AnchoredPosition): { section: number; ratio: number } {
  const last = Math.max(0, doc.sections.length - 1)
  const heading = p.anchor ? doc.headingById.get(p.anchor) : undefined
  const section = heading ? heading.section + (p.offset ?? 0) : p.section
  return { section: Math.min(last, Math.max(0, section)), ratio: p.ratio }
}
