# 黑猫纸条箱 V0 技术交付说明

技术栈：Tauri + React + TypeScript + SQLite + SQLite FTS5。

前端入口：

- `src/app/App.tsx`：应用状态、快捷键和主流程。
- `src/components/notes`：后台纸条箱三栏界面。
- `src/components/capture`：喂猫猫输入浮层。
- `src/components/search`：问猫猫搜索浮层。
- `src/components/pet`：静态黑猫桌宠、气泡和右键菜单。
- `src/modules/notes`、`src/modules/search`：Tauri API 与浏览器 localStorage fallback。

后端入口：

- `src-tauri/src/core/note_repository.rs`：纸条仓储。
- `src-tauri/src/core/search_engine.rs`：LIKE、FTS5、字符相似度和时间加权搜索。
- `src-tauri/src/commands`：Tauri commands。
- `src-tauri/src/db/migrations/001_init.sql`：SQLite schema。

保留未来扩展位置：

- `digest_engine.rs`：V0 为 Noop，不调用 AI。
- `job_queue.rs`：V0 空实现，用于后续消化、embedding、OCR 等任务。
