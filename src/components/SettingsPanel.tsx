import { useEffect, useRef } from 'react'
import { DEFAULT_PREFS, FONTS, LIMITS, THEMES, type FontKey, type Prefs } from '../lib/prefs'

interface Props {
  prefs: Prefs
  onChange(patch: Partial<Prefs>): void
  onClose(): void
}

const SHORTCUTS: [string, string][] = [
  ['← →', 'Previous / next chapter'],
  ['Space', 'Next page (⇧ previous)'],
  ['/  ⌘F', 'Search'],
  ['T', 'Contents'],
  ['B', 'Bookmark'],
  ['F', 'Focus mode'],
  ['+ −', 'Font size'],
  ['Esc', 'Close / exit focus'],
]

export function SettingsPanel({ prefs, onChange, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement
      if (!ref.current?.contains(t) && !t.closest('[data-settings-toggle]')) onClose()
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [onClose])

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="Reading settings"
      className="fixed top-14 right-3 z-40 max-h-[calc(100vh-7rem)] w-[19rem] overflow-y-auto rounded-xl border border-line bg-surface p-4 text-[13px] text-ink shadow-[0_8px_30px_rgba(0,0,0,0.08)]"
    >
      <Group label="Theme">
        <div className="grid grid-cols-3 gap-2">
          {THEMES.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => onChange({ theme: t.key })}
              aria-pressed={prefs.theme === t.key}
              className={`rounded-lg border py-2.5 font-serif text-[13px] transition-colors ${
                prefs.theme === t.key ? 'border-muted' : 'border-line hover:border-faint'
              }`}
              style={{ background: t.bg, color: t.fg }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </Group>

      <Group label="Typeface">
        <div className="grid grid-cols-2 gap-1">
          {(Object.keys(FONTS) as FontKey[]).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => onChange({ font: k })}
              aria-pressed={prefs.font === k}
              className={`rounded-md px-2.5 py-1.5 text-left text-[15px] transition-colors ${
                prefs.font === k ? 'bg-hover text-ink' : 'text-muted hover:text-ink'
              }`}
              style={{ fontFamily: FONTS[k].stack }}
            >
              {FONTS[k].label}
            </button>
          ))}
        </div>
      </Group>

      <Group label="Font size" value={`${prefs.fontSize}px`}>
        <div className="flex items-center gap-2">
          <Step label="Smaller" onClick={() => onChange({ fontSize: Math.max(LIMITS.fontSize.min, prefs.fontSize - 1) })}>
            <span className="font-serif text-[13px]">A</span>
          </Step>
          <Slider k="fontSize" prefs={prefs} onChange={onChange} />
          <Step label="Larger" onClick={() => onChange({ fontSize: Math.min(LIMITS.fontSize.max, prefs.fontSize + 1) })}>
            <span className="font-serif text-[19px]">A</span>
          </Step>
        </div>
      </Group>

      <Group label="Line height" value={prefs.lineHeight.toFixed(2)}>
        <Slider k="lineHeight" prefs={prefs} onChange={onChange} />
      </Group>
      <Group label="Content width" value={`${prefs.width}px`}>
        <Slider k="width" prefs={prefs} onChange={onChange} />
      </Group>
      <Group label="Paragraph spacing" value={`${prefs.paragraphSpacing.toFixed(1)}em`}>
        <Slider k="paragraphSpacing" prefs={prefs} onChange={onChange} />
      </Group>

      <button
        type="button"
        onClick={() => {
          const { sidebarOpen: _s, ...rest } = DEFAULT_PREFS
          onChange(rest)
        }}
        className="mt-1 text-[12px] text-muted underline decoration-faint underline-offset-2 hover:text-ink"
      >
        Reset to defaults
      </button>

      <div className="mt-4 border-t border-line pt-3">
        <div className="mb-2 text-[11px] tracking-wider text-faint uppercase">Keyboard</div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[12px]">
          {SHORTCUTS.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="font-mono text-ink">{k}</dt>
              <dd className="text-muted">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  )
}

function Group({ label, value, children }: { label: string; value?: string; children: React.ReactNode }) {
  return (
    <div className="mb-4">
      <div className="mb-1.5 flex items-baseline text-[11px] tracking-wider text-faint uppercase">
        <span>{label}</span>
        {value && <span className="ml-auto tracking-normal normal-case tabular-nums">{value}</span>}
      </div>
      {children}
    </div>
  )
}

function Step({ label, onClick, children }: { label: string; onClick(): void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted hover:bg-hover hover:text-ink"
    >
      {children}
    </button>
  )
}

function Slider({
  k,
  prefs,
  onChange,
}: {
  k: keyof typeof LIMITS
  prefs: Prefs
  onChange(patch: Partial<Prefs>): void
}) {
  const { min, max, step } = LIMITS[k]
  return (
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={prefs[k]}
      aria-label={k}
      onChange={(e) => onChange({ [k]: Number(e.target.value) })}
    />
  )
}
