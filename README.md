# Reader

A quiet, offline-first Markdown reader for long documents and technical books.
It is a reader, not an editor: no split preview and no toolbars full of buttons.

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # unit tests (parser, preferences, storage)
npm run build    # static site in dist/, deployable anywhere
```

## Features

- Open `.md` / `.markdown` files with the button, ⌘O, or by dropping them on the page.
- GitHub Flavored Markdown: tables, task lists, footnotes, strikethrough and autolinks, plus monochrome code highlighting.
- Collapsible table of contents that follows where you are reading.
- Previous/next chapter navigation, progress percentage and time left.
- Reading position saved continuously and restored when you reopen a file, including after a reload.
- Bookmarks for individual places in a document.
- Search within the document, with highlighted matches.
- Focus mode (fullscreen, chrome hidden; move the mouse to the top or bottom edge to reveal it).
- Paper / Light / Dark themes, five typefaces, and settings for size, line height, width and paragraph spacing.
- Works offline after the first visit (service worker) and can be installed as an app.

## Keyboard

| Key | Action |
|---|---|
| ← → or [ ] | Previous / next chapter |
| Space / ⇧Space | Next / previous page |
| j / k | Scroll a little |
| / or ⌘F | Search (Enter / ⇧Enter between matches) |
| t | Contents sidebar |
| b | Bookmark this place (again to remove it) |
| f | Focus mode |
| + / − | Font size |
| , | Reading settings |
| Esc | Close panel, or leave focus mode |

## How it handles very large files

`src/lib/markdown.ts` splits the document into sections at chapter headings. It
also cuts chapters longer than about 40k characters, at safe blank lines and
never inside code blocks. Only sections near the viewport are parsed and
mounted. The rest mount in idle time, so the first screen appears quickly even
for books of several hundred pages. Positions are stored as section plus offset
rather than pixels, so they survive changes to font, width and window size.

## Storage

Everything stays in the browser:

- **localStorage:** preferences and reading positions.
- **IndexedDB:** the text of the last 25 documents, with their bookmarks, so
  they open again offline from the library screen.

## Built-in books

Books in `public/books/` show up on the library's Bookshelf and load from the
site, so newly added chapters appear on the next visit. To add a chapter, put
the `.md` file in the book's folder (`public/books/<book-id>/`) and add its file
name to that book's `chapters` list in `public/books/index.json`, in reading
order. Images referenced as `images/...` resolve against the book's `images/`
folder. Saved reading positions are tied to chapter headings, so inserting a
chapter does not move readers to the wrong place.
# md-reader
