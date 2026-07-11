English | [中文](README.md)

# Black Cat Inbox

A desktop-pet-shaped local inbox. Capture fleeting ideas and ask the cat
to find them later — no account, no cloud sync, just a cat on your desktop.

![V1-A](https://img.shields.io/badge/version-0.2.0%20(V1--A)-teal)
![tests](https://img.shields.io/badge/tests-213%20passed-brightgreen)
![macOS](https://img.shields.io/badge/platform-macOS%20first-lightgrey)

## Features

- **Desktop pet** — a transparent floating black cat
- **Feed the cat** — type a thought and hand it over
- **Ask the cat** — type what you remember and the cat finds matching notes
- **Inbox** — browse, favorite, soft-delete, and restore notes in a
  three-column layout
- **Manual organization** — assign one topic and up to six tags to each note
- **Organization workbenches** — browse by topic or tag and organize the
  selected note from the cat-shaped dock
- **Editing and organization search** — edit raw text and find notes by raw
  text, topic names, or tag names
- **Global shortcuts** — `Cmd+Shift+I` to capture, `Cmd+Shift+K` to search
  from any application
- **Dock menu** — right-click the Dock icon to wake a hidden cat

## Quick Start

```bash
npm install
npm run tauri dev
```

Launches two windows — the inbox and the desktop pet. Requires Rust,
primarily supports macOS.

```bash
npm run dev       # browser-only fallback for UI debugging
npm run check          # tsc + vite build + cargo check
npm run check:quality  # check + rustfmt + clippy -D warnings
npm run test:all       # 125 Vitest tests + 88 Rust tests
```

## Tech Stack

| Layer | Technology |
|---|---|
| Shell | Tauri 2.x (Rust) |
| Frontend | React 18 + TypeScript + Vite 5 |
| Storage | SQLite (rusqlite bundled) |
| Search | SQLite FTS5 + custom multi-signal ranking |
| Native | tauri-nspanel (floating panel), tauri-plugin-global-shortcut |
| Testing | Vitest + React Testing Library + cargo test |
| CI | GitHub Actions (macOS) |

## Platform Notes

Black Cat Inbox is **macOS-first**. The desktop pet uses NSPanel for
true always-on-top, cross-Space behavior that other platforms cannot
replicate with standard window APIs.

- **macOS**: Full experience — floating pet, global shortcuts, Dock menu,
  IME candidate window support
- **Windows / Linux**: The app runs but the pet behaves as a regular
  transparent window (no cross-app floating or cross-Space following)

## V1-A Scope

What V1-A does:
- Capture notes, browse with filters (all/today/week/favorites/trash),
  full-text search
- Favorite, soft-delete, restore, and permanent trash cleanup
- Edit raw note text; search raw text, topic names, and tag names
- Create, rename, and delete topics and tags manually
- Assign one topic and up to six tags per note; unclassified and untagged
  notes remain valid
- Use dedicated topic/tag workbenches and the cat organization dock
- Desktop pet with drag, bubble, and context menu
- Global shortcuts and Dock menu integration

What V1-A intentionally leaves out:
- AI summaries, auto-tagging, and auto-classification
- Semantic search, RAG, and embeddings
- Cloud sync and multi-device support
- File attachments and OCR

## License

[MIT](LICENSE)
