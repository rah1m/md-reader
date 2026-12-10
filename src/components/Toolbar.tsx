import { memo } from 'react'
import { IconButton } from './IconButton'
import {
  IconBookmark,
  IconFocus,
  IconLibrary,
  IconOpen,
  IconSearch,
  IconSidebar,
  IconTheme,
  IconType,
} from './Icons'

interface Props {
  title: string | null
  hidden: boolean
  sidebarOpen: boolean
  searchOpen: boolean
  settingsOpen: boolean
  bookmarked: boolean
  focus: boolean
  onToggleSidebar(): void
  onLibrary(): void
  onSearch(): void
  onBookmark(): void
  onSettings(): void
  onCycleTheme(): void
  onFocus(): void
  onOpen(): void
}

export const Toolbar = memo(function Toolbar(p: Props) {
  const hasDoc = p.title !== null
  return (
    <header
      className={`fixed inset-x-0 top-0 z-30 flex h-12 items-center gap-1 border-b border-line bg-paper/92 px-2 backdrop-blur-sm transition-[opacity,transform] duration-300 sm:px-3 ${
        p.hidden ? 'pointer-events-none -translate-y-2 opacity-0' : ''
      }`}
    >
      {hasDoc && (
        <>
          <IconButton label="Contents" shortcut="T" active={p.sidebarOpen} onClick={p.onToggleSidebar}>
            <IconSidebar />
          </IconButton>
          <IconButton label="Library" onClick={p.onLibrary}>
            <IconLibrary />
          </IconButton>
        </>
      )}

      <div className="min-w-0 flex-1 truncate px-2 text-center text-[13px] tracking-wide text-muted">
        {p.title}
      </div>

      {hasDoc && (
        <>
          <IconButton label="Search" shortcut="/" active={p.searchOpen} onClick={p.onSearch}>
            <IconSearch />
          </IconButton>
          <IconButton
            label={p.bookmarked ? 'Remove bookmark' : 'Bookmark this place'}
            shortcut="B"
            onClick={p.onBookmark}
          >
            <IconBookmark filled={p.bookmarked} />
          </IconButton>
          <IconButton
            label="Reading settings"
            shortcut=","
            active={p.settingsOpen}
            onClick={p.onSettings}
            data-settings-toggle
          >
            <IconType />
          </IconButton>
        </>
      )}
      <IconButton label="Change theme" onClick={p.onCycleTheme}>
        <IconTheme />
      </IconButton>
      {hasDoc && (
        <IconButton label="Focus mode" shortcut="F" active={p.focus} onClick={p.onFocus} className="max-sm:hidden">
          <IconFocus />
        </IconButton>
      )}
      <IconButton label="Open file" shortcut="⌘O" onClick={p.onOpen}>
        <IconOpen />
      </IconButton>
    </header>
  )
})
