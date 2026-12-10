import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BottomBar } from './components/BottomBar'
import { Library } from './components/Library'
import { Reader, type ReaderHandle, type ReadingState } from './components/Reader'
import { SearchBar } from './components/SearchBar'
import { SettingsPanel } from './components/SettingsPanel'
import { Sidebar } from './components/Sidebar'
import { Toolbar } from './components/Toolbar'
import { usePrefs } from './hooks/usePrefs'
import { anchorFor, hashText, parseDocument, resolvePosition, type ParsedDoc } from './lib/markdown'
import { LIMITS, THEMES } from './lib/prefs'
import { bookAssetBase, bookDocId, listBooks, loadBookText, type BookManifest } from './lib/books'
import {
  getLastOpened,
  listRecent,
  loadDocument,
  loadPosition,
  removeDocument,
  saveDocument,
  savePosition,
  setBookmarks as persistBookmarks,
  setLastOpened,
  type Bookmark,
  type DocMeta,
  type Position,
} from './lib/storage'

interface OpenDoc {
  id: string
  name: string
  parsed: ParsedDoc
  initialPosition: Position | null
  assetBase?: string
  lang?: string
}

interface DocOptions {
  title?: string
  assetBase?: string
  lang?: string
  chapterLevel?: number
}

const ACCEPT = /\.(md|markdown|mdown|mkd|txt)$/i
const WIDE = () => window.matchMedia('(min-width: 1024px)').matches

export default function App() {
  const [prefs, updatePrefs] = usePrefs()
  const [doc, setDoc] = useState<OpenDoc | null>(null)
  const [reading, setReading] = useState<ReadingState | null>(null)
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([])
  const [recent, setRecent] = useState<DocMeta[]>([])
  const [books, setBooks] = useState<BookManifest[]>([])
  const [sidebarOpen, setSidebarOpen] = useState(() => prefs.sidebarOpen && WIDE())
  const [tab, setTab] = useState<'toc' | 'bookmarks'>('toc')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchFocusKey, setSearchFocusKey] = useState(0)
  const [focus, setFocus] = useState(false)
  const [reveal, setReveal] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const readerRef = useRef<ReaderHandle>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const flash = useCallback((msg: string) => {
    setNotice(msg)
    window.setTimeout(() => setNotice((m) => (m === msg ? null : m)), 3200)
  }, [])

  const refreshRecent = useCallback(() => {
    listRecent()
      .then(setRecent)
      .catch(() => setRecent([]))
  }, [])

  // ---------- Theme ----------
  useEffect(() => {
    document.documentElement.dataset.theme = prefs.theme
    const bg = THEMES.find((t) => t.key === prefs.theme)?.bg
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg ?? '#F5F2E9')
  }, [prefs.theme])

  const cycleTheme = useCallback(() => {
    const i = THEMES.findIndex((t) => t.key === prefs.theme)
    updatePrefs({ theme: THEMES[(i + 1) % THEMES.length].key })
  }, [prefs.theme, updatePrefs])

  // ---------- Opening documents ----------
  const showDoc = useCallback((id: string, name: string, text: string, marks: Bookmark[], opts: DocOptions = {}) => {
    const base = parseDocument(text, name, { chapterLevel: opts.chapterLevel })
    const parsed = opts.title ? { ...base, title: opts.title } : base
    const saved = loadPosition(id)
    setSearchOpen(false)
    setSettingsOpen(false)
    setReading(null)
    setBookmarks(marks)
    setDoc({
      id,
      name,
      parsed,
      initialPosition: saved ? resolvePosition(parsed, saved.position) : null,
      assetBase: opts.assetBase,
      lang: opts.lang,
    })
    setLastOpened(id)
    document.title = `${parsed.title} · Reader`
  }, [])

  const openFile = useCallback(
    async (file: File) => {
      if (!ACCEPT.test(file.name)) {
        flash('Only .md and .markdown files can be opened.')
        return
      }
      setLoading(true)
      try {
        const text = await file.text()
        const id = hashText(text)
        let marks: Bookmark[] = []
        try {
          marks = (await saveDocument({ id, name: file.name, text })).bookmarks
        } catch {
          flash('This browser is not keeping files offline, so only your reading position is saved.')
        }
        showDoc(id, file.name, text, marks)
      } catch {
        flash(`Could not read ${file.name}.`)
      } finally {
        setLoading(false)
      }
    },
    [flash, showDoc],
  )

  const openRecent = useCallback(
    async (id: string) => {
      const found = await loadDocument(id).catch(() => undefined)
      if (!found) {
        flash('That document is no longer stored. Please open the file again.')
        refreshRecent()
        return
      }
      saveDocument({ id, name: found.meta.name, text: found.text }).catch(() => {})
      showDoc(id, found.meta.name, found.text, found.meta.bookmarks)
    },
    [flash, refreshRecent, showDoc],
  )

  const closeDoc = useCallback(() => {
    setDoc(null)
    setFocus(false)
    setLastOpened(null)
    document.title = 'Reader'
    refreshRecent()
    window.scrollTo({ top: 0 })
  }, [refreshRecent])

  // Books that ship with the site always load fresh from it, so newly added
  // chapters appear; the stored copy only keeps their bookmarks.
  const openBook = useCallback(
    async (book: BookManifest) => {
      setLoading(true)
      try {
        const text = await loadBookText(book)
        const id = bookDocId(book.id)
        const marks = await saveDocument({ id, name: book.title, text })
          .then((m) => m.bookmarks)
          .catch(() => [] as Bookmark[])
        showDoc(id, book.title, text, marks, {
          title: book.title,
          assetBase: bookAssetBase(book.id),
          lang: book.lang,
          chapterLevel: book.chapterLevel,
        })
      } catch {
        flash('Could not load this book. Check your connection and try again.')
      } finally {
        setLoading(false)
      }
    },
    [flash, showDoc],
  )

  // Continue where you left off.
  useEffect(() => {
    const last = getLastOpened()
    listBooks().then((list) => {
      setBooks(list)
      const book = last?.startsWith('book:') ? list.find((b) => bookDocId(b.id) === last) : undefined
      if (book) openBook(book).finally(refreshRecent)
      else if (last && !last.startsWith('book:')) openRecent(last).finally(refreshRecent)
      else refreshRecent()
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---------- Reading position ----------
  const docId = doc?.id
  const parsedRef = useRef<ParsedDoc | null>(null)
  parsedRef.current = doc?.parsed ?? null
  const lastSaved = useRef(0)
  const pendingSave = useRef<ReadingState | null>(null)
  const flushSave = useCallback(() => {
    if (docId && pendingSave.current) {
      const { position, progress } = pendingSave.current
      savePosition(docId, { ...position, ...(parsedRef.current ? anchorFor(parsedRef.current, position.section) : {}) }, progress)
      pendingSave.current = null
      lastSaved.current = Date.now()
    }
  }, [docId])

  const onState = useCallback(
    (s: ReadingState) => {
      setReading(s)
      pendingSave.current = s
      if (Date.now() - lastSaved.current > 600) flushSave()
    },
    [flushSave],
  )

  useEffect(() => {
    const t = window.setInterval(flushSave, 1000)
    const onHide = () => flushSave()
    window.addEventListener('pagehide', onHide)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.clearInterval(t)
      window.removeEventListener('pagehide', onHide)
      document.removeEventListener('visibilitychange', onHide)
      flushSave()
    }
  }, [flushSave])

  // ---------- Chapters ----------
  const chapterNav = useMemo(() => {
    if (!doc || !reading) return { prev: null as number | null, next: null as number | null }
    const { chapters } = doc.parsed
    const { section, ratio } = reading.position
    let ci = -1
    for (let i = 0; i < chapters.length; i++) if (chapters[i] <= section) ci = i
    const next = ci + 1 < chapters.length ? chapters[ci + 1] : null
    let prev: number | null = null
    if (ci >= 0 && (section > chapters[ci] || ratio > 0.03)) prev = chapters[ci]
    else if (ci > 0) prev = chapters[ci - 1]
    return { prev, next }
  }, [doc, reading])

  const chapterLabel = (i: number | null) => {
    if (i === null || !doc) return null
    const id = doc.parsed.sections[i]?.headingIds[0]
    return (id && doc.parsed.headingById.get(id)?.text) || `Section ${i + 1}`
  }

  const goPrev = useCallback(() => {
    if (chapterNav.prev !== null) readerRef.current?.goToSection(chapterNav.prev)
  }, [chapterNav.prev])
  const goNext = useCallback(() => {
    if (chapterNav.next !== null) readerRef.current?.goToSection(chapterNav.next)
  }, [chapterNav.next])

  const navigate = useCallback((id: string) => {
    readerRef.current?.goToAnchor(id)
    if (!WIDE()) setSidebarOpen(false)
  }, [])

  // ---------- Bookmarks ----------
  const progress = reading?.progress ?? 0
  const currentBookmark = useMemo(
    () => bookmarks.find((b) => Math.abs(b.progress - progress) < 0.002),
    [bookmarks, progress],
  )

  const saveMarks = useCallback(
    (next: Bookmark[]) => {
      setBookmarks(next)
      if (docId) persistBookmarks(docId, next).catch(() => {})
    },
    [docId],
  )

  const toggleBookmark = useCallback(() => {
    const r = readerRef.current
    if (!doc || !r) return
    if (currentBookmark) {
      saveMarks(bookmarks.filter((b) => b.id !== currentBookmark.id))
      return
    }
    const s = r.getState()
    const label =
      (s.activeHeadingId && doc.parsed.headingById.get(s.activeHeadingId)?.text) || doc.parsed.title
    saveMarks([
      ...bookmarks,
      {
        id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
        position: { ...s.position, ...anchorFor(doc.parsed, s.position.section) },
        progress: s.progress,
        label,
        excerpt: r.getExcerpt(),
        createdAt: Date.now(),
      },
    ])
    flash('Bookmarked')
  }, [doc, bookmarks, currentBookmark, saveMarks, flash])

  const openBookmark = useCallback(
    (b: Bookmark) => {
      if (doc) readerRef.current?.goToPosition(resolvePosition(doc.parsed, b.position))
      if (!WIDE()) setSidebarOpen(false)
    },
    [doc],
  )

  const removeBookmark = useCallback((id: string) => saveMarks(bookmarks.filter((b) => b.id !== id)), [bookmarks, saveMarks])

  // ---------- Sidebar, search, settings ----------
  const toggleSidebar = useCallback(() => {
    setSidebarOpen(!sidebarOpen)
    if (WIDE()) updatePrefs({ sidebarOpen: !sidebarOpen })
  }, [sidebarOpen, updatePrefs])

  const openSearch = useCallback(() => {
    setSettingsOpen(false)
    setSearchOpen(true)
    setSearchFocusKey((k) => k + 1)
  }, [])
  const closeSearch = useCallback(() => {
    setSearchOpen(false)
    readerRef.current?.clearSearch()
  }, [])
  const doSearch = useCallback((q: string) => readerRef.current?.search(q) ?? 0, [])
  const showMatch = useCallback((i: number) => readerRef.current?.showMatch(i), [])

  // ---------- Focus mode ----------
  const toggleFocus = useCallback(() => {
    const next = !focus
    setFocus(next)
    if (next) {
      setSettingsOpen(false)
      document.documentElement.requestFullscreen?.().catch(() => {})
    } else if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {})
    }
  }, [focus])

  useEffect(() => {
    const onFs = () => {
      if (!document.fullscreenElement) setFocus(false)
    }
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [])

  useEffect(() => {
    if (!focus) {
      setReveal(false)
      return
    }
    const onMove = (e: MouseEvent) => setReveal(e.clientY < 56 || e.clientY > window.innerHeight - 52)
    window.addEventListener('mousemove', onMove)
    return () => window.removeEventListener('mousemove', onMove)
  }, [focus])

  // ---------- Keyboard ----------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      const typing = !!target.closest('input, textarea, select, [contenteditable="true"]')
      const mod = e.metaKey || e.ctrlKey
      const key = e.key

      if (mod && key.toLowerCase() === 'o') {
        e.preventDefault()
        fileInput.current?.click()
        return
      }
      if (!doc) return
      if (mod && key.toLowerCase() === 'f') {
        e.preventDefault()
        openSearch()
        return
      }
      if (key === 'Escape') {
        if (searchOpen) closeSearch()
        else if (settingsOpen) setSettingsOpen(false)
        else if (sidebarOpen && !WIDE()) setSidebarOpen(false)
        else if (focus) toggleFocus()
        return
      }
      if (typing || mod || e.altKey) return

      switch (key) {
        case ' ':
          e.preventDefault()
          window.scrollBy({ top: (e.shiftKey ? -1 : 1) * (window.innerHeight - 140), behavior: 'smooth' })
          break
        case 'ArrowRight':
        case ']':
          e.preventDefault()
          goNext()
          break
        case 'ArrowLeft':
        case '[':
          e.preventDefault()
          goPrev()
          break
        case 'j':
          window.scrollBy({ top: 120, behavior: 'smooth' })
          break
        case 'k':
          window.scrollBy({ top: -120, behavior: 'smooth' })
          break
        case '/':
          e.preventDefault()
          openSearch()
          break
        case 'f':
          toggleFocus()
          break
        case 't':
          toggleSidebar()
          break
        case 'b':
          toggleBookmark()
          break
        case ',':
          setSettingsOpen((o) => !o)
          break
        case '=':
        case '+':
          updatePrefs({ fontSize: Math.min(LIMITS.fontSize.max, prefs.fontSize + 1) })
          break
        case '-':
          updatePrefs({ fontSize: Math.max(LIMITS.fontSize.min, prefs.fontSize - 1) })
          break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [
    doc,
    searchOpen,
    settingsOpen,
    sidebarOpen,
    focus,
    prefs.fontSize,
    openSearch,
    closeSearch,
    toggleFocus,
    toggleSidebar,
    toggleBookmark,
    goNext,
    goPrev,
    updatePrefs,
  ])

  // ---------- Drag and drop ----------
  useEffect(() => {
    let depth = 0
    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
    const onEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth++
      setDragging(true)
    }
    const onOver = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault()
    }
    const onLeave = () => {
      depth = Math.max(0, depth - 1)
      if (!depth) setDragging(false)
    }
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth = 0
      setDragging(false)
      const file = e.dataTransfer?.files[0]
      if (file) openFile(file)
    }
    window.addEventListener('dragenter', onEnter)
    window.addEventListener('dragover', onOver)
    window.addEventListener('dragleave', onLeave)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragenter', onEnter)
      window.removeEventListener('dragover', onOver)
      window.removeEventListener('dragleave', onLeave)
      window.removeEventListener('drop', onDrop)
    }
  }, [openFile])

  const chromeHidden = focus && !reveal
  const minutesLeft = doc ? ((1 - progress) * doc.parsed.totalChars) / 5.5 / 230 : 0

  return (
    <div className="min-h-screen">
      <input
        ref={fileInput}
        type="file"
        accept=".md,.markdown,.mdown,.mkd,.txt,text/markdown"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) openFile(f)
          e.target.value = ''
        }}
      />

      <Toolbar
        title={doc ? doc.parsed.title : null}
        hidden={chromeHidden}
        sidebarOpen={sidebarOpen}
        searchOpen={searchOpen}
        settingsOpen={settingsOpen}
        bookmarked={!!currentBookmark}
        focus={focus}
        onToggleSidebar={toggleSidebar}
        onLibrary={closeDoc}
        onSearch={searchOpen ? closeSearch : openSearch}
        onBookmark={toggleBookmark}
        onSettings={() => {
          setSearchOpen(false)
          setSettingsOpen((o) => !o)
        }}
        onCycleTheme={cycleTheme}
        onFocus={toggleFocus}
        onOpen={() => fileInput.current?.click()}
      />

      {doc ? (
        <>
          <Sidebar
            doc={doc.parsed}
            open={sidebarOpen}
            hidden={focus}
            activeId={reading?.activeHeadingId ?? null}
            bookmarks={bookmarks}
            tab={tab}
            onTab={setTab}
            onNavigate={navigate}
            onBookmark={openBookmark}
            onRemoveBookmark={removeBookmark}
            onClose={() => setSidebarOpen(false)}
          />
          <main
            className={`pt-24 pb-[40vh] transition-[padding] duration-300 ${
              sidebarOpen && !focus ? 'lg:pl-[19rem]' : ''
            }`}
          >
            <Reader
              key={doc.id}
              ref={readerRef}
              doc={doc.parsed}
              prefs={prefs}
              initialPosition={doc.initialPosition}
              onState={onState}
              assetBase={doc.assetBase}
              lang={doc.lang}
            />
            <div className="mx-auto mt-24 max-w-[760px] px-7 text-center font-serif text-[15px] text-faint">
              ⁂
            </div>
          </main>
          <BottomBar
            progress={progress}
            minutesLeft={minutesLeft}
            prevLabel={chapterLabel(chapterNav.prev)}
            nextLabel={chapterLabel(chapterNav.next)}
            hidden={chromeHidden}
            onPrev={goPrev}
            onNext={goNext}
          />
          {searchOpen && (
            <SearchBar focusKey={searchFocusKey} onSearch={doSearch} onShow={showMatch} onClose={closeSearch} />
          )}
          {settingsOpen && (
            <SettingsPanel prefs={prefs} onChange={updatePrefs} onClose={() => setSettingsOpen(false)} />
          )}
        </>
      ) : (
        <div className="pt-12">
          <Library
            recent={recent.filter((d) => !d.id.startsWith('book:'))}
            books={books}
            onOpenBook={openBook}
            onOpenFile={() => fileInput.current?.click()}
            onOpenRecent={openRecent}
            onRemove={(id) => removeDocument(id).finally(refreshRecent)}
          />
        </div>
      )}

      {dragging && (
        <div className="pointer-events-none fixed inset-3 z-50 grid place-items-center rounded-2xl border border-dashed border-faint bg-paper/85 backdrop-blur-[2px]">
          <p className="font-serif text-[20px] text-muted">Drop to open</p>
        </div>
      )}

      {(notice || loading) && (
        <div
          role="status"
          className="fixed bottom-16 left-1/2 z-50 -translate-x-1/2 rounded-full border border-line bg-surface px-4 py-2 text-[13px] text-muted shadow-sm"
        >
          {loading ? 'Opening…' : notice}
        </div>
      )}
    </div>
  )
}
