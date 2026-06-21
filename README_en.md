English | [中文](README.md)

# Black Cat Inbox

A desktop-pet-shaped local inbox. Capture fleeting ideas and ask the cat
to find them later — no account, no cloud sync, just a cat on your desktop.

![V0](https://img.shields.io/badge/version-0.1.0-teal)
![tests](https://img.shields.io/badge/tests-115%20passed-brightgreen)
![macOS](https://img.shields.io/badge/platform-macOS%20first-lightgrey)

## Features

- **Desktop pet** — a transparent floating black cat
- **Feed the cat** — type a thought and hand it over
- **Ask the cat** — type what you remember and the cat finds matching notes
- **Inbox** — browse, favorite, soft-delete, and restore notes in a
  three-column layout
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
npm run check     # tsc + vite build + cargo check
npm run test:all  # vitest + cargo test (115 tests)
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

## V0 Scope

What V0 does:
- Capture notes, browse with filters (all/today/week/favorites/trash),
  full-text search
- Favorite, soft-delete, restore, and permanent trash cleanup
- Desktop pet with drag, bubble, and context menu
- Global shortcuts and Dock menu integration

What V0 intentionally leaves out:
- AI summaries, auto-tagging, and auto-classification
- Semantic search, RAG, and embeddings
- Cloud sync and multi-device support
- File attachments and OCR

## License

[MIT](LICENSE)
