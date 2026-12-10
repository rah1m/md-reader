import { bookDocId, type BookManifest } from '../lib/books'
import { loadPosition, type DocMeta } from '../lib/storage'
import { IconClose } from './Icons'

interface Props {
  recent: DocMeta[]
  books: BookManifest[]
  onOpenBook(book: BookManifest): void
  onOpenFile(): void
  onOpenRecent(id: string): void
  onRemove(id: string): void
}

function formatSize(chars: number) {
  const pages = Math.max(1, Math.round(chars / 2000))
  return `${pages} ${pages === 1 ? 'page' : 'pages'}`
}

function formatDate(t: number) {
  const days = Math.floor((Date.now() - t) / 86_400_000)
  if (days < 1) return 'Today'
  if (days < 2) return 'Yesterday'
  if (days < 7) return `${days} days ago`
  return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export function Library({ recent, books, onOpenBook, onOpenFile, onOpenRecent, onRemove }: Props) {
  return (
    <main className="mx-auto max-w-[34rem] px-6 pt-[18vh] pb-24 font-serif">
      <h1 className="text-[2rem] font-medium tracking-tight text-ink">Reader</h1>
      <p className="mt-3 text-[17px] leading-relaxed text-muted">
        A quiet place to read Markdown. Open a <span className="text-ink">.md</span> file, or drop one anywhere on this
        page. Your place, bookmarks and settings stay on this device.
      </p>
      <button
        type="button"
        onClick={onOpenFile}
        className="mt-8 rounded-lg border border-line px-5 py-2.5 font-ui text-[14px] text-ink transition-colors hover:border-faint hover:bg-hover"
      >
        Open a file…
      </button>

      {books.length > 0 && (
        <section className="mt-16">
          <h2 className="mb-2 font-ui text-[11px] tracking-wider text-faint uppercase">Bookshelf</h2>
          <ul className="border-t border-line">
            {books.map((b) => {
              const pct = Math.round((loadPosition(bookDocId(b.id))?.progress ?? 0) * 100)
              return (
                <li key={b.id} className="group border-b border-line">
                  <button type="button" onClick={() => onOpenBook(b)} className="w-full py-3.5 text-left">
                    <span className="block text-[17px] leading-snug text-ink group-hover:underline group-hover:decoration-faint group-hover:underline-offset-4">
                      {b.title}
                    </span>
                    <span className="mt-1 block font-ui text-[12px] text-muted">
                      {b.author ? `${b.author} · ` : ''}
                      {b.chapters.length} {b.chapters.length === 1 ? 'part' : 'parts'}
                      {pct > 0 ? ` · ${pct}% read` : ''}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {recent.length > 0 && (
        <section className="mt-16">
          <h2 className="mb-2 font-ui text-[11px] tracking-wider text-faint uppercase">Continue reading</h2>
          <ul className="border-t border-line">
            {recent.map((d) => {
              const pct = Math.round((loadPosition(d.id)?.progress ?? 0) * 100)
              return (
                <li key={d.id} className="group relative border-b border-line">
                  <button
                    type="button"
                    onClick={() => onOpenRecent(d.id)}
                    className="flex w-full items-baseline gap-3 py-3.5 pr-9 text-left"
                  >
                    <span className="min-w-0 flex-1 truncate text-[16px] text-ink group-hover:underline group-hover:decoration-faint group-hover:underline-offset-4">
                      {d.name.replace(/\.(md|markdown|mdown|mkd|txt)$/i, '')}
                    </span>
                    <span className="shrink-0 font-ui text-[12px] text-muted tabular-nums">
                      {pct}% · {formatSize(d.size)} · {formatDate(d.openedAt)}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${d.name} from library`}
                    onClick={() => onRemove(d.id)}
                    className="absolute top-1/2 right-0 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-md text-faint opacity-0 transition-opacity group-hover:opacity-100 hover:text-ink focus:opacity-100"
                  >
                    <IconClose width={14} height={14} />
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </main>
  )
}
