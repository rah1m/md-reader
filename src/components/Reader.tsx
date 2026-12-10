import {
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type Ref,
} from 'react'
import { flushSync } from 'react-dom'
import Markdown, { defaultUrlTransform, type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeHighlight from 'rehype-highlight'
import { progressAt, type ParsedDoc, type Section } from '../lib/markdown'
import { FONTS, type Prefs } from '../lib/prefs'
import type { Position } from '../lib/storage'

/** Distance from the viewport top that counts as "the line being read". */
const THRESHOLD = 88
const MAX_MATCHES = 5000
const MOUNT_MARGIN = '1600px 0px'
const NATIVE_ANCHORING = typeof CSS !== 'undefined' && CSS.supports('overflow-anchor', 'auto')

export interface ReadingState {
  position: Position
  progress: number
  activeHeadingId: string | null
}

export interface ReaderHandle {
  goToAnchor(id: string): boolean
  goToSection(index: number): void
  goToPosition(p: Position): void
  getState(): ReadingState
  getExcerpt(): string
  search(query: string): number
  showMatch(i: number): void
  clearSearch(): void
}

interface Props {
  doc: ParsedDoc
  prefs: Prefs
  initialPosition: Position | null
  onState(state: ReadingState): void
  /** Folder that relative image paths resolve against (built-in books). */
  assetBase?: string
  /** Document language, for hyphenation and screen readers. */
  lang?: string
  ref?: Ref<ReaderHandle>
}

const ABSOLUTE_URL = /^([a-z][a-z0-9+.-]*:|\/|#)/i

type HastNode = { type: string; tagName?: string; properties?: Record<string, unknown>; children?: HastNode[] }

/** Gives top-level headings the ids computed by the parser, so the TOC and the DOM agree. */
function rehypeHeadingIds(options: { ids: string[] }) {
  return (tree: HastNode) => {
    let i = 0
    for (const node of tree.children ?? []) {
      if (node.type === 'element' && /^h[1-6]$/.test(node.tagName ?? '')) {
        const id = options.ids[i++]
        if (id) node.properties = { ...node.properties, id }
      }
    }
  }
}

const REMARK = [remarkGfm]

const COMPONENTS: Components = {
  a: ({ node: _node, href, children, ...rest }) => {
    const external = !!href && /^(https?:)?\/\//.test(href)
    return (
      <a href={href} {...rest} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
        {children}
      </a>
    )
  },
  img: ({ node: _node, alt, ...rest }) => <img alt={alt ?? ''} loading="lazy" decoding="async" {...rest} />,
  table: ({ node: _node, ...rest }) => (
    <div className="table-wrap">
      <table {...rest} />
    </div>
  ),
}

const SectionContent = memo(function SectionContent({ section, assetBase }: { section: Section; assetBase?: string }) {
  const urlTransform = useMemo(
    () => (url: string, key: string) => {
      const safe = defaultUrlTransform(url)
      return assetBase && key === 'src' && safe && !ABSOLUTE_URL.test(safe) ? assetBase + safe : safe
    },
    [assetBase],
  )
  const rehype = useMemo(
    () => [
      [rehypeHeadingIds, { ids: section.headingIds }],
      [rehypeHighlight, { detect: false }],
    ] as never,
    [section.headingIds],
  )
  return (
    <Markdown
      remarkPlugins={REMARK}
      rehypePlugins={rehype}
      remarkRehypeOptions={{ clobberPrefix: `s${section.index}-` }}
      components={COMPONENTS}
      urlTransform={urlTransform}
    >
      {section.markdown}
    </Markdown>
  )
})

const SectionBlock = memo(function SectionBlock({
  section,
  mounted,
  estimate,
  assetBase,
}: {
  section: Section
  mounted: boolean
  estimate: number
  assetBase?: string
}) {
  return (
    <section
      data-index={section.index}
      data-mounted={mounted || undefined}
      className="md-section"
      style={mounted ? undefined : { height: estimate }}
    >
      {mounted ? <SectionContent section={section} assetBase={assetBase} /> : null}
    </section>
  )
})

const ric: (cb: () => void) => number =
  typeof window !== 'undefined' && 'requestIdleCallback' in window
    ? (cb) => window.requestIdleCallback(cb, { timeout: 1500 })
    : (cb) => window.setTimeout(cb, 60)
const cancelRic: (id: number) => void =
  typeof window !== 'undefined' && 'cancelIdleCallback' in window
    ? (id) => window.cancelIdleCallback(id)
    : (id) => window.clearTimeout(id)

export function Reader({ doc, prefs, initialPosition, onState, assetBase, lang = 'en', ref }: Props) {
  const rootRef = useRef<HTMLDivElement>(null)
  const count = doc.sections.length

  const [mounted, setMounted] = useState<Uint8Array>(() => {
    const m = new Uint8Array(count)
    const c = initialPosition?.section ?? 0
    for (let i = c - 1; i <= c + 2; i++) if (i >= 0 && i < count) m[i] = 1
    return m
  })
  const mountedRef = useRef(mounted)
  mountedRef.current = mounted

  useLayoutEffect(() => {
    const a = anchorRef.current
    anchorRef.current = null
    if (!a) return
    const el = rootRef.current?.children[a.index]
    if (!el) return
    const delta = el.getBoundingClientRect().top - a.top
    if (Math.abs(delta) > 0.5) window.scrollBy(0, delta)
  }, [mounted])

  const stateRef = useRef<ReadingState>({
    position: initialPosition ?? { section: 0, ratio: 0 },
    progress: initialPosition ? progressAt(doc, initialPosition.section, initialPosition.ratio) : 0,
    activeHeadingId: null,
  })
  const onStateRef = useRef(onState)
  onStateRef.current = onState

  // Browsers without native scroll anchoring (Safari) get it by hand: remember
  // where the section being read sits, and put it back after sections mount.
  const anchorRef = useRef<{ index: number; top: number } | null>(null)
  const mount = useCallback((indices: number[]) => {
    if (!NATIVE_ANCHORING && !anchorRef.current) {
      const i = stateRef.current.position.section
      const el = rootRef.current?.children[i]
      if (el) anchorRef.current = { index: i, top: el.getBoundingClientRect().top }
    }
    setMounted((prev) => {
      if (indices.every((i) => prev[i] || i < 0 || i >= prev.length)) return prev
      const next = prev.slice()
      for (const i of indices) if (i >= 0 && i < next.length) next[i] = 1
      return next
    })
  }, [])

  /** Synchronously mounts sections (from event handlers) so they can be measured. */
  const ensureMounted = useCallback(
    (indices: number[]) => {
      if (indices.every((i) => mountedRef.current[i] || i < 0 || i >= count)) return
      flushSync(() => mount(indices))
    },
    [count, mount],
  )

  const sectionEl = useCallback(
    (i: number) => rootRef.current?.children[i] as HTMLElement | undefined,
    [],
  )

  // Rough height of an unmounted section, so the scrollbar is roughly right.
  const estimates = useMemo(() => {
    const charsPerLine = Math.max(30, prefs.width / (prefs.fontSize * 0.48))
    const lh = prefs.fontSize * prefs.lineHeight
    return doc.sections.map((s) => Math.max(lh * 2, (s.chars / charsPerLine + s.lines * 0.3) * lh * 1.25))
  }, [doc, prefs.width, prefs.fontSize, prefs.lineHeight])

  // ---------- Measuring the reading position ----------
  const measure = useCallback((): ReadingState => {
    const root = rootRef.current
    if (!root || !root.children.length) return stateRef.current
    const els = root.children
    let lo = 0
    let hi = els.length - 1
    let idx = 0
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      // Small tolerance: jumps land on fractional pixels just below the threshold line.
      if (els[mid].getBoundingClientRect().top <= THRESHOLD + 4) {
        idx = mid
        lo = mid + 1
      } else hi = mid - 1
    }
    const el = els[idx] as HTMLElement
    const r = el.getBoundingClientRect()
    const ratio = r.height > 0 ? Math.min(1, Math.max(0, (THRESHOLD - r.top) / r.height)) : 0
    const scroller = document.documentElement
    const atEnd = window.scrollY > 0 && window.innerHeight + window.scrollY >= scroller.scrollHeight - 4
    const progress = atEnd ? 1 : progressAt(doc, idx, ratio)

    let active: string | null = null
    if (mountedRef.current[idx]) {
      const hs = el.querySelectorAll<HTMLElement>(':scope > :is(h1,h2,h3,h4,h5,h6)[id]')
      for (const h of hs) {
        if (h.getBoundingClientRect().top <= THRESHOLD + 12) active = h.id
        else break
      }
    }
    active ??= doc.lastHeadingBefore[idx] ?? null

    return { position: { section: idx, ratio }, progress, activeHeadingId: active }
  }, [doc])

  const publish = useCallback(() => {
    const s = measure()
    const prev = stateRef.current
    stateRef.current = s
    if (
      s.activeHeadingId !== prev.activeHeadingId ||
      s.position.section !== prev.position.section ||
      Math.abs(s.progress - prev.progress) > 0.0004 ||
      Math.abs(s.position.ratio - prev.position.ratio) > 0.002
    ) {
      onStateRef.current(s)
    }
  }, [measure])

  useEffect(() => {
    let frame = 0
    const onScroll = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        publish()
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(frame)
    }
  }, [publish])

  // ---------- Navigation ----------
  const scrollToPosition = useCallback(
    (p: Position, settle = 2) => {
      const section = Math.min(Math.max(0, p.section), count - 1)
      ensureMounted([section - 1, section, section + 1])
      const el = sectionEl(section)
      if (!el) return
      const r = el.getBoundingClientRect()
      window.scrollTo({ top: window.scrollY + r.top - THRESHOLD + p.ratio * r.height + 1, behavior: 'instant' })
      // Layout of the target settles once it is on screen; refine the offset.
      if (settle > 0) requestAnimationFrame(() => scrollToPosition(p, settle - 1))
      else publish()
    },
    [count, ensureMounted, sectionEl, publish],
  )

  const scrollToElement = useCallback(
    (getEl: () => HTMLElement | null, settle = 2) => {
      const el = getEl()
      if (!el) return
      el.scrollIntoView({ block: 'start', behavior: 'instant' })
      if (settle > 0) requestAnimationFrame(() => scrollToElement(getEl, settle - 1))
      else publish()
    },
    [publish],
  )

  const goToAnchor = useCallback(
    (id: string) => {
      const heading = doc.headingById.get(id)
      if (heading) ensureMounted([heading.section - 1, heading.section, heading.section + 1])
      const el = document.getElementById(id)
      if (!el) return false
      const section = Number(el.closest<HTMLElement>('section[data-index]')?.dataset.index ?? -1)
      if (section >= 0) ensureMounted([section - 1, section + 1])
      scrollToElement(() => document.getElementById(id))
      return true
    },
    [doc, ensureMounted, scrollToElement],
  )

  // Restore the saved position on open, and keep it when typography changes.
  const firstLayout = useRef(true)
  useLayoutEffect(() => {
    if (firstLayout.current) {
      firstLayout.current = false
      if (initialPosition) scrollToPosition(initialPosition)
      else window.scrollTo({ top: 0, behavior: 'instant' })
      return
    }
    const p = stateRef.current.position
    requestAnimationFrame(() => scrollToPosition(p))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefs.fontSize, prefs.lineHeight, prefs.width, prefs.paragraphSpacing, prefs.font])

  // The column changes width when the sidebar opens/closes, in focus mode and on
  // window resize. Text reflows, so put the reader back on the same line.
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    let width = root.clientWidth
    let hold: Position | null = null
    let timer = 0
    const ro = new ResizeObserver(() => {
      const w = root.clientWidth
      if (w === width) return
      width = w
      hold ??= stateRef.current.position
      scrollToPosition(hold, 0)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => (hold = null), 500)
    })
    ro.observe(root)
    return () => {
      ro.disconnect()
      window.clearTimeout(timer)
    }
  }, [scrollToPosition])

  // Web fonts change line breaks once loaded; hold the position.
  useEffect(() => {
    const p = () => scrollToPosition(stateRef.current.position, 1)
    document.fonts?.addEventListener?.('loadingdone', p)
    return () => document.fonts?.removeEventListener?.('loadingdone', p)
  }, [scrollToPosition])

  // ---------- Lazy mounting ----------
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const io = new IntersectionObserver(
      (entries) => {
        const add: number[] = []
        for (const e of entries) if (e.isIntersecting) add.push(Number((e.target as HTMLElement).dataset.index))
        if (add.length) mount(add)
      },
      { rootMargin: MOUNT_MARGIN },
    )
    for (const el of root.children) io.observe(el)
    return () => io.disconnect()
  }, [doc, mount])

  // Mount the rest in idle time, nearest first, so search and Ctrl+F see everything.
  useEffect(() => {
    const cur = stateRef.current.position.section
    const todo: number[] = []
    for (let d = 0; d < count && todo.length < 3; d++) {
      if (cur + d < count && !mounted[cur + d]) todo.push(cur + d)
      if (d && cur - d >= 0 && !mounted[cur - d] && todo.length < 3) todo.push(cur - d)
    }
    if (!todo.length) return
    const id = ric(() => mount(todo))
    return () => cancelRic(id)
  }, [mounted, count, mount])

  // ---------- Search ----------
  const matchesRef = useRef<Range[]>([])
  const clearSearch = useCallback(() => {
    matchesRef.current = []
    if (typeof CSS !== 'undefined' && 'highlights' in CSS) {
      CSS.highlights.delete('search')
      CSS.highlights.delete('search-current')
    }
  }, [])

  const search = useCallback(
    (query: string) => {
      clearSearch()
      const q = query.trim().toLowerCase()
      const root = rootRef.current
      if (q.length < 2 || !root) return 0
      ensureMounted(Array.from({ length: count }, (_, i) => i))
      const ranges: Range[] = []
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      let node: Node | null
      while ((node = walker.nextNode()) && ranges.length < MAX_MATCHES) {
        const text = (node as Text).data.toLowerCase()
        let i = text.indexOf(q)
        while (i !== -1 && ranges.length < MAX_MATCHES) {
          const r = document.createRange()
          r.setStart(node, i)
          r.setEnd(node, i + q.length)
          ranges.push(r)
          i = text.indexOf(q, i + q.length)
        }
      }
      matchesRef.current = ranges
      if ('highlights' in CSS && ranges.length) CSS.highlights.set('search', new Highlight(...ranges))
      return ranges.length
    },
    [clearSearch, count, ensureMounted],
  )

  const showMatch = useCallback(
    (i: number) => {
      const range = matchesRef.current[i]
      if (!range) return
      if ('highlights' in CSS) CSS.highlights.set('search-current', new Highlight(range))
      const go = (settle: number) => {
        const rect = range.getBoundingClientRect()
        window.scrollTo({ top: window.scrollY + rect.top - window.innerHeight * 0.35, behavior: 'instant' })
        if (settle > 0) requestAnimationFrame(() => go(settle - 1))
        else publish()
      }
      go(2)
    },
    [publish],
  )

  useEffect(() => clearSearch, [clearSearch])

  useImperativeHandle(
    ref,
    () => ({
      goToAnchor,
      goToSection: (index) => {
        const id = doc.sections[index]?.headingIds[0]
        if (!(id && goToAnchor(id))) scrollToPosition({ section: index, ratio: 0 })
      },
      goToPosition: (p) => scrollToPosition(p),
      getState: () => measure(),
      getExcerpt: () => {
        const { position } = measure()
        const el = sectionEl(position.section)
        const text = (el?.textContent ?? '').replace(/\s+/g, ' ').trim()
        if (!text) return ''
        const start = Math.floor(text.length * position.ratio)
        const from = text.lastIndexOf(' ', start) + 1
        return text.slice(from, from + 140).trim()
      },
      search,
      showMatch,
      clearSearch,
    }),
    [doc, goToAnchor, scrollToPosition, measure, sectionEl, search, showMatch, clearSearch],
  )

  // Internal links (#anchors, footnotes) scroll within the document.
  const onClick = useCallback(
    (e: MouseEvent<HTMLDivElement>) => {
      const a = (e.target as HTMLElement).closest('a')
      const href = a?.getAttribute('href')
      if (!href?.startsWith('#')) return
      e.preventDefault()
      goToAnchor(decodeURIComponent(href.slice(1)))
    },
    [goToAnchor],
  )

  const style = {
    '--reader-font': FONTS[prefs.font].stack,
    '--reader-size': `${prefs.fontSize}px`,
    '--reader-lh': String(prefs.lineHeight),
    '--reader-width': `${prefs.width}px`,
    '--reader-ps': `${prefs.paragraphSpacing}em`,
  } as CSSProperties

  return (
    <article className="reader" style={style} lang={lang}>
      <div ref={rootRef} onClick={onClick}>
        {doc.sections.map((s) => (
          <SectionBlock
            key={s.index}
            section={s}
            mounted={!!mounted[s.index]}
            estimate={estimates[s.index]}
            assetBase={assetBase}
          />
        ))}
      </div>
    </article>
  )
}
