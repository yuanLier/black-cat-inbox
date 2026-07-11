[English](README_en.md) | 中文

# 黑猫纸条箱

一个桌宠形态的本地灵感纸条箱。想到东西就喂给猫猫，想找东西就问它——不需要账号，不需要云同步，桌面上只有一只猫。

![V1-A](https://img.shields.io/badge/version-0.2.0%20(V1--A)-teal)
![tests](https://img.shields.io/badge/tests-213%20passed-brightgreen)
![macOS](https://img.shields.io/badge/platform-macOS%20first-lightgrey)

## 功能

- **黑猫桌宠** — 透明悬浮黑猫桌宠
- **喂猫猫** — 输入文字交给猫猫保存
- **问猫猫** — 输入记得的关键词，猫猫帮你找到对应纸条
- **纸条箱后台** — 三栏布局浏览、收藏、软删除、恢复纸条
- **手动整理** — 每张纸条可归入一个主题、添加最多 6 个标签
- **整理工作台** — 按主题或标签集中查看纸条，并用猫猫整理 Dock 快速调整
- **原文编辑与整理检索** — 编辑纸条原文，或通过原文、主题名和标签名找回纸条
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
npm run check          # tsc + vite build + cargo check
npm run check:quality  # check + rustfmt + clippy -D warnings
npm run test:all       # vitest 125 项 + cargo test 88 项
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

## V1-A 范围

V1-A 已实现：
- 喂纸条、三栏浏览（全部/今天/本周/收藏/回收站）、全文搜索
- 收藏、软删除、恢复、回收站清空
- 编辑纸条原文；搜索可命中原文、主题名和标签名
- 手动创建、重命名、删除主题与标签
- 每张纸条最多归入一个主题、添加 6 个标签；没有主题或标签也是合法状态
- 独立的主题/标签整理工作台与猫猫整理 Dock
- 静态黑猫桌宠（拖拽、气泡、右键菜单）
- 全局快捷键和 Dock 菜单唤醒

V1-A 明确不包含：
- AI 摘要、自动标签、自动分类
- 语义搜索、RAG、向量检索
- 云同步和多设备支持
- 附件与 OCR

## 协议

[MIT](LICENSE)
