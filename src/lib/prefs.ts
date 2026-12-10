export type Theme = 'paper' | 'light' | 'dark'
export type FontKey = 'literata' | 'lora' | 'georgia' | 'charter' | 'sans'

export interface Prefs {
  theme: Theme
  font: FontKey
  fontSize: number
  lineHeight: number
  width: number
  /** Space after paragraphs, in em. */
  paragraphSpacing: number
  sidebarOpen: boolean
}

export const THEMES: { key: Theme; label: string; bg: string; fg: string }[] = [
  { key: 'paper', label: 'Paper', bg: '#F5F2E9', fg: '#292929' },
  { key: 'light', label: 'Light', bg: '#F7F7F5', fg: '#262626' },
  { key: 'dark', label: 'Dark', bg: '#1F1F1E', fg: '#D5D2CA' },
]

export const FONTS: Record<FontKey, { label: string; stack: string }> = {
  literata: { label: 'Literata', stack: "'Literata Variable', Literata, Georgia, serif" },
  lora: { label: 'Lora', stack: "'Lora Variable', Lora, Georgia, serif" },
  georgia: { label: 'Georgia', stack: "Georgia, 'Times New Roman', serif" },
  charter: { label: 'Charter', stack: "Charter, 'Bitstream Charter', 'Sitka Text', Cambria, serif" },
  sans: { label: 'Sans', stack: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" },
}

export const LIMITS = {
  fontSize: { min: 14, max: 28, step: 1 },
  lineHeight: { min: 1.3, max: 2.4, step: 0.05 },
  width: { min: 520, max: 1000, step: 20 },
  paragraphSpacing: { min: 0.4, max: 2.4, step: 0.1 },
} as const

export const DEFAULT_PREFS: Prefs = {
  theme: 'paper',
  font: 'literata',
  fontSize: 19,
  lineHeight: 1.8,
  width: 760,
  paragraphSpacing: 1.2,
  sidebarOpen: true,
}

const KEY = 'md-reader:prefs'

function num(v: unknown, key: keyof typeof LIMITS): number {
  const { min, max } = LIMITS[key]
  if (typeof v !== 'number' || !Number.isFinite(v)) return DEFAULT_PREFS[key]
  return Math.min(max, Math.max(min, v))
}

export function sanitizePrefs(raw: unknown): Prefs {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PREFS }
  const r = raw as Record<string, unknown>
  return {
    theme: THEMES.some((t) => t.key === r.theme) ? (r.theme as Theme) : DEFAULT_PREFS.theme,
    font: typeof r.font === 'string' && r.font in FONTS ? (r.font as FontKey) : DEFAULT_PREFS.font,
    fontSize: num(r.fontSize, 'fontSize'),
    lineHeight: num(r.lineHeight, 'lineHeight'),
    width: num(r.width, 'width'),
    paragraphSpacing: num(r.paragraphSpacing, 'paragraphSpacing'),
    sidebarOpen: typeof r.sidebarOpen === 'boolean' ? r.sidebarOpen : DEFAULT_PREFS.sidebarOpen,
  }
}

export function loadPrefs(): Prefs {
  try {
    return sanitizePrefs(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch {
    return { ...DEFAULT_PREFS }
  }
}

export function savePrefs(p: Prefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p))
  } catch {
    /* storage full or unavailable: preferences just won't persist */
  }
}
