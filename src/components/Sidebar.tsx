import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { buildTocTree, type ParsedDoc, type TocNode } from '../lib/markdown'
import type { Bookmark } from '../lib/storage'
import { IconChevron, IconClose } from './Icons'

interface Props {
  doc: ParsedDoc
  open: boolean
  hidden: boolean
  activeId: string | null
  bookmarks: Bookmark[]
  tab: 'toc' | 'bookmarks'
  onTab(tab: 'toc' | 'bookmarks'): void
  onNavigate(id: string): void
  onBookmark(b: Bookmark): void
  onRemoveBookmark(id: string): void
  onClose(): void
}

export const Sidebar = memo(function Sidebar(p: Props) {
  return (
    <>
      {/* Backdrop on narrow screens */}
      <div
        className={`fixed inset-0 z-20 bg-black/10 transition-opacity lg:hidden ${
          p.open && !p.hidden ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        onClick={p.onClose}
      />
      <aside
        aria-label="Table of contents"
        className={`fixed top-12 bottom-0 left-0 z-20 flex w-[19rem] max-w-[85vw] flex-col border-r border-line bg-paper transition-[transform,opacity] duration-300 ${
          p.open && !p.hidden ? 'translate-x-0' : 'pointer-events-none -translate-x-full opacity-0'
        }`}
      >
        <div className="flex items-center gap-1 px-4 pt-3 pb-2 text-[12px] tracking-wide">
          {(['toc', 'bookmarks'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => p.onTab(t)}
              className={`rounded-md px-2.5 py-1 transition-colors ${
                p.tab === t ? 'bg-hover text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              {t === 'toc' ? 'Contents' : `Bookmarks${p.bookmarks.length ? ` · ${p.bookmarks.length}` : ''}`}
            </button>
          ))}
          <button
            type="button"
            aria-label="Close sidebar"
            onClick={p.onClose}
            className="ml-auto grid h-7 w-7 place-items-center rounded-md text-muted hover:bg-hover hover:text-ink lg:hidden"
          >
            <IconClose width={16} height={16} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-8">
          {p.tab === 'toc' ? (
            <Toc doc={p.doc} activeId={p.activeId} onNavigate={p.onNavigate} />
          ) : (
            <Bookmarks items={p.bookmarks} onOpen={p.onBookmark} onRemove={p.onRemoveBookmark} />
          )}
        </div>
      </aside>
    </>
  )
})

function Toc({ doc, activeId, onNavigate }: { doc: ParsedDoc; activeId: string | null; onNavigate(id: string): void }) {
  const tree = useMemo(() => {
    const t = buildTocTree(doc.headings)
    // A lone book title would hide every chapter beneath it; lift the chapters up.
    if (t.length === 1 && t[0].children.length) return [{ heading: t[0].heading, children: [] }, ...t[0].children]
    return t
  }, [doc])
  const big = doc.headings.length > 60
  const [toggled, setToggled] = useState<Map<string, boolean>>(new Map())

  // Ancestors of the active heading are always expanded unless explicitly closed.
  const ancestors = useMemo(() => {
    const set = new Set<string>()
    const walk = (nodes: TocNode[], path: string[]): boolean => {
      for (const n of nodes) {
        if (n.heading.id === activeId) {
          path.forEach((id) => set.add(id))
          return true
        }
        if (walk(n.children, [...path, n.heading.id])) return true
      }
      return false
    }
    walk(tree, [])
    return set
  }, [tree, activeId])

  const listRef = useRef<HTMLUListElement>(null)
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>('[aria-current="location"]')
    el?.scrollIntoView({ block: 'nearest' })
  }, [activeId])

  if (!tree.length) return <p className="px-3 py-2 text-[13px] text-muted">This document has no headings.</p>

  const render = (nodes: TocNode[], depth: number) =>
    nodes.map((n) => {
      const id = n.heading.id
      const hasKids = n.children.length > 0
      const open = toggled.get(id) ?? (ancestors.has(id) || (depth === 0 && (!big || tree.length <= 6)))
      const active = id === activeId
      return (
        <li key={id}>
          <div className="group flex items-start">
            {hasKids ? (
              <button
                type="button"
                aria-label={open ? 'Collapse' : 'Expand'}
                aria-expanded={open}
                onClick={() => setToggled((m) => new Map(m).set(id, !open))}
                className="mt-[5px] grid h-5 w-5 shrink-0 place-items-center rounded text-faint hover:text-ink"
              >
                <IconChevron width={12} height={12} className={`transition-transform ${open ? 'rotate-90' : ''}`} />
              </button>
            ) : (
              <span className="w-5 shrink-0" />
            )}
            <a
              href={`#${id}`}
              aria-current={active ? 'location' : undefined}
              onClick={(e) => {
                e.preventDefault()
                onNavigate(id)
              }}
              className={`block min-w-0 flex-1 rounded-md px-2 py-[5px] font-serif text-[14px] leading-snug transition-colors ${
                active ? 'bg-hover text-ink' : 'text-muted hover:text-ink'
              } ${depth === 0 ? 'font-medium' : ''}`}
            >
              {n.heading.text}
            </a>
          </div>
          {hasKids && open && <ul className="ml-3 border-l border-line pl-1">{render(n.children, depth + 1)}</ul>}
        </li>
      )
    })

  return (
    <nav>
      <ul ref={listRef} className="space-y-px">
        {render(tree, 0)}
      </ul>
    </nav>
  )
}

function Bookmarks({
  items,
  onOpen,
  onRemove,
}: {
  items: Bookmark[]
  onOpen(b: Bookmark): void
  onRemove(id: string): void
}) {
  if (!items.length)
    return (
      <p className="px-3 py-2 text-[13px] leading-relaxed text-muted">
        No bookmarks yet. Press <kbd className="rounded border border-line px-1">B</kbd> to mark the place you are
        reading.
      </p>
    )
  const sorted = [...items].sort((a, b) => a.progress - b.progress)
  return (
    <ul className="space-y-px">
      {sorted.map((b) => (
        <li key={b.id} className="group relative">
          <button
            type="button"
            onClick={() => onOpen(b)}
            className="block w-full rounded-md px-3 py-2 pr-8 text-left transition-colors hover:bg-hover"
          >
            <span className="flex items-baseline gap-2 text-[13px] text-ink">
              <span className="truncate font-serif">{b.label}</span>
              <span className="ml-auto shrink-0 text-[11px] text-faint tabular-nums">{Math.round(b.progress * 100)}%</span>
            </span>
            {b.excerpt && (
              <span className="mt-0.5 line-clamp-2 font-serif text-[12.5px] leading-snug text-muted">{b.excerpt}</span>
            )}
          </button>
          <button
            type="button"
            aria-label="Remove bookmark"
            onClick={() => onRemove(b.id)}
            className="absolute top-2 right-1.5 grid h-6 w-6 place-items-center rounded text-faint opacity-0 transition-opacity group-hover:opacity-100 hover:text-ink focus:opacity-100"
          >
            <IconClose width={13} height={13} />
          </button>
        </li>
      ))}
    </ul>
  )
}
