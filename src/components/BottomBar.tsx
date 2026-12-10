import { memo } from 'react'
import { IconChevron } from './Icons'

interface Props {
  progress: number
  minutesLeft: number
  prevLabel: string | null
  nextLabel: string | null
  hidden: boolean
  onPrev(): void
  onNext(): void
}

function formatLeft(min: number) {
  if (min < 1) return 'less than a minute left'
  if (min < 60) return `${Math.round(min)} min left`
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  return `${h} h ${m ? `${m} min ` : ''}left`
}

export const BottomBar = memo(function BottomBar(p: Props) {
  const pct = Math.round(p.progress * 100)
  return (
    <footer
      className={`fixed inset-x-0 bottom-0 z-30 bg-paper/92 backdrop-blur-sm transition-[opacity,transform] duration-300 ${
        p.hidden ? 'pointer-events-none translate-y-2 opacity-0' : ''
      }`}
    >
      <div
        className="h-px bg-line"
        role="progressbar"
        aria-label="Reading progress"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className="h-px bg-muted transition-[width] duration-200" style={{ width: `${p.progress * 100}%` }} />
      </div>
      <div className="flex h-10 items-center gap-2 px-3 text-[12px] text-muted">
        <button
          type="button"
          onClick={p.onPrev}
          disabled={!p.prevLabel}
          title="Previous chapter (←)"
          className="flex min-w-0 flex-1 items-center gap-1 rounded-md py-1 pr-2 text-left transition-colors hover:text-ink disabled:invisible"
        >
          <IconChevron width={14} height={14} className="shrink-0 rotate-180" />
          <span className="truncate">{p.prevLabel}</span>
        </button>
        <div className="shrink-0 text-center tabular-nums">
          <span className="text-ink">{pct}%</span>
          <span className="max-sm:hidden"> · {formatLeft(p.minutesLeft)}</span>
        </div>
        <button
          type="button"
          onClick={p.onNext}
          disabled={!p.nextLabel}
          title="Next chapter (→)"
          className="flex min-w-0 flex-1 items-center justify-end gap-1 rounded-md py-1 pl-2 text-right transition-colors hover:text-ink disabled:invisible"
        >
          <span className="truncate">{p.nextLabel}</span>
          <IconChevron width={14} height={14} className="shrink-0" />
        </button>
      </div>
    </footer>
  )
})
