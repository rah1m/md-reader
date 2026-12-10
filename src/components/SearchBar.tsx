import { useEffect, useRef, useState } from 'react'
import { IconClose, IconDown, IconUp } from './Icons'

interface Props {
  focusKey: number
  onSearch(q: string): number
  onShow(i: number): void
  onClose(): void
}

export function SearchBar({ focusKey, onSearch, onShow, onClose }: Props) {
  const [query, setQuery] = useState('')
  const [count, setCount] = useState(0)
  const [current, setCurrent] = useState(0)
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [focusKey])

  useEffect(() => {
    if (query.trim().length < 2) {
      setCount(onSearch(''))
      return
    }
    setBusy(true)
    const t = window.setTimeout(() => {
      const n = onSearch(query)
      setCount(n)
      setCurrent(0)
      setBusy(false)
      if (n) onShow(0)
    }, 220)
    return () => window.clearTimeout(t)
  }, [query, onSearch, onShow])

  const go = (delta: number) => {
    if (!count) return
    const next = (current + delta + count) % count
    setCurrent(next)
    onShow(next)
  }

  return (
    <div
      role="search"
      className="fixed top-14 right-3 z-40 flex w-[min(22rem,calc(100vw-1.5rem))] items-center gap-1 rounded-xl border border-line bg-surface py-1 pr-1 pl-3 shadow-[0_8px_30px_rgba(0,0,0,0.08)]"
    >
      <input
        ref={inputRef}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            go(e.shiftKey ? -1 : 1)
          } else if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            onClose()
          }
        }}
        placeholder="Search in document"
        aria-label="Search in document"
        className="min-w-0 flex-1 bg-transparent py-1.5 text-[14px] text-ink outline-none placeholder:text-faint"
      />
      <span className="shrink-0 px-1 text-[12px] text-muted tabular-nums">
        {busy ? '…' : query.trim().length >= 2 ? (count ? `${current + 1} / ${count >= 5000 ? '5000+' : count}` : 'No results') : ''}
      </span>
      <button type="button" aria-label="Previous match" onClick={() => go(-1)} className="grid h-7 w-7 place-items-center rounded-md text-muted hover:bg-hover hover:text-ink">
        <IconUp width={15} height={15} />
      </button>
      <button type="button" aria-label="Next match" onClick={() => go(1)} className="grid h-7 w-7 place-items-center rounded-md text-muted hover:bg-hover hover:text-ink">
        <IconDown width={15} height={15} />
      </button>
      <button type="button" aria-label="Close search" onClick={onClose} className="grid h-7 w-7 place-items-center rounded-md text-muted hover:bg-hover hover:text-ink">
        <IconClose width={14} height={14} />
      </button>
    </div>
  )
}
