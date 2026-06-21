[English](README_en.md) | 中文

# 黑猫纸条箱

一个桌宠形态的本地灵感纸条箱。想到东西就喂给猫猫，想找东西就问它——不需要账号，不需要云同步，桌面上只有一只猫。

![V0](https://img.shields.io/badge/version-0.1.0-teal)
![tests](https://img.shields.io/badge/tests-115%20passed-brightgreen)
![macOS](https://img.shields.io/badge/platform-macOS%20first-lightgrey)

## 功能

- **黑猫桌宠** — 透明悬浮黑猫桌宠
- **喂猫猫** — 输入文字交给猫猫保存
- **问猫猫** — 输入记得的关键词，猫猫帮你找到对应纸条
- **纸条箱后台** — 三栏布局浏览、收藏、软删除、恢复纸条
- **全局快捷键** — 在任何应用中 `Cmd+Shift+I` 喂猫猫、`Cmd+Shift+K` 问猫猫
- **Dock 菜单** — 右键 Dock 图标唤醒隐藏的猫猫

## 快速开始

```bash
npm install
npm run tauri dev
```

启动后会打开两个窗口——纸条箱后台和黑猫桌宠。需要 Rust 环境，主要支持 macOS 平台。

```bash
npm run dev       # 纯浏览器模式，仅用于 UI 调试
npm run check     # tsc + vite build + cargo check
npm run test:all  # vitest + cargo test（115 个测试）
```

## 技术栈

| 层 | 技术 |
|---|---|
| 桌面壳 | Tauri 2.x (Rust) |
| 前端 | React 18 + TypeScript + Vite 5 |
| 存储 | SQLite (rusqlite bundled) |
| 搜索 | SQLite FTS5 + 自定义加权排序 |
| 原生能力 | tauri-nspanel (悬浮面板)、tauri-plugin-global-shortcut |
| 测试 | Vitest + React Testing Library + cargo test |
| CI | GitHub Actions (macOS) |

## 平台说明

黑猫纸条箱是 **macOS-first** 的应用。桌宠的悬浮置顶、跨 Space 常驻、IME 候选窗跟随等特性依赖 macOS NSPanel，其他平台无法用标准窗口 API 完全复现。

- **macOS**：完整体验——悬浮桌宠、全局快捷键、Dock 菜单、输入法候选窗支持
- **Windows / Linux**：可运行，但桌宠表现为普通透明窗口（无跨应用悬浮和跨桌面跟随）

## V0 范围

V0 已实现：
- 喂纸条、三栏浏览（全部/今天/本周/收藏/回收站）、全文搜索
- 收藏、软删除、恢复、回收站清空
- 静态黑猫桌宠（拖拽、气泡、右键菜单）
- 全局快捷键和 Dock 菜单唤醒

V0 明确不包含：
- AI 摘要、自动标签、自动分类
- 语义搜索、RAG、向量检索
- 云同步和多设备支持
- 附件与 OCR

## 协议

[MIT](LICENSE)
