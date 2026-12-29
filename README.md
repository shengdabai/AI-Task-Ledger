# AI Task Ledger · AI 单任务投入账本

**A 100% offline, zero-network browser ledger for measuring real AI task effort, rework minutes, multi-currency API spend, subscription quota windows, and verifiable acceptance outcomes.**

一次 AI 任务到底花了多少人工时间、多少返工、多少 API 费用？这个零联网本机账本让你按严格统计口径记录每项任务，支持 **EN / 中文** 即时切换、深浅色编辑主题、300+ 条大列表检索分页与防注入 JSON / CSV / Markdown 导出。

[Quick Start / 快速开始](#quick-start--快速开始) · [Accounting Rules / 统计口径](#accounting-rules--统计口径) · [Offline Reliability / 离线与 10 态可靠性](#offline-reliability--离线与-10-态可靠性) · [Development & CI / 开发与验证](#development--ci--开发与验证) · [Pro Companion Kit](#pro-companion-kit) · [License](#license)

## Quick Start / 快速开始

1. Download or clone the repository and open [`index.html`](index.html), or download the single-file offline bundle [`standalone.html`](standalone.html) (synced with legacy [`单文件入口.html`](单文件入口.html)).
2. Switch between **EN / 中文** and **Light / Dark** theme anytime in the header — zero reload, zero external network requests.
3. Log a completed AI task with separate **Work Minutes** and **Rework Minutes** plus observable acceptance criteria. Leave API cost unchecked if unbilled/unknown (never enter `0`).
4. Export a **JSON** full backup (or formula-safe **CSV** / sanitized **Markdown** report) whenever migrating browsers or moving local files.

Pin a reproducible reference date in the URL if needed: `index.html?today=2026-10-29&lang=en`.

## Accounting Rules / 统计口径

- **Work vs. Rework**: Work minutes cover initial execution; rework minutes cover fixes, redos, and re-verification only (never double-counted).
- **Unknown != Zero**: Unknown API costs are stored as `null` and tracked with an explicit unknown count rather than silently zeroed.
- **Multi-Currency Separation**: Default currency is `USD` (editable with `USD` / `CNY` / `EUR` / `GBP` presets or any 3-letter ISO code). Totals remain strictly separated by currency with zero automatic FX conversion.
- **Subscription Quota Isolation**: Percentage points, tokens, requests, credits, and minutes are never converted into currency. Deltas are rounded cleanly (`62.3 -> 57.1` displays `-5.2`) and omitted whenever a window is reset or incomparable.
- **Descriptive Peer Median**: Peer task groups report total count, passed count, and median total minutes of `passed` personal records only. Synthetic samples are always labeled per record and excluded from personal KPIs.

## Offline Reliability / 离线与 10 态可靠性

- **Zero-Network Local Engine**: Works completely offline with live `navigator.onLine` status awareness and zero third-party CDNs, fonts, or telemetry.
- **Full 10-State Coverage**: First-run empty CTA card, loading & cancellable file read indicator, populated KPI + list view, partial-field badges, alert error handling preserving typed drafts, disabled-action hints, offline pill, dedicated storage `SecurityError` permission-denied recovery banner (distinct from `QuotaExceededError` / corrupt JSON recovery), 300+ task search/filter/sort/pagination without losing input focus or breaking CJK IME composition, and interrupted-session draft auto-save/restore (`sessionStorage` + `beforeunload` + undoable reset + guarded cancel-edit).
- **Data Integrity & Export Safety**:
  - Trimmed canonical task normalization (`cleanTask`) so `"HTML"` and `"HTML "` never split summary groups.
  - Collision-free task IDs (`crypto.randomUUID()` with counter fallback).
  - Storage persistence verified before confirming success; deleting an edited task resets form cleanly.
  - Strict `<= 10 MB` JSON import file-size cap enforced before reading.
  - CSV formula-injection neutralization (`=`, `+`, `-`, `@`, `|`, leading whitespace/control chars, `\t`, `\r`) and Markdown HTML/link/`javascript:` sanitization.

## Directory Structure / 目录结构

| Path | Purpose |
| --- | --- |
| [`index.html`](index.html) | Multi-file browser entry (`styles.css`, `core.js`, `sample-data.js`, `app.js`) with SEO & JSON-LD metadata |
| [`standalone.html`](standalone.html) | Deterministic single-file offline bundle |
| [`单文件入口.html`](单文件入口.html) | Byte-identical legacy single-file offline entry (kept in sync by `npm run build`) |
| [`scripts/build-standalone.mjs`](scripts/build-standalone.mjs) | Deterministic in-repo bundler compiling source assets into both single-file bundles |
| [`core.js`](core.js) | Pure validation, `cleanTask`, collision-free IDs, per-currency summaries, median, and safe CSV/Markdown exporters |
| [`app.js`](app.js) | Bilingual EN/ZH UI, theme switcher, 10-state lifecycle, CJK IME guards, pagination/search, and resilient storage recovery |
| [`sample-data.js`](sample-data.js) | Synthetic sample dataset demonstrating multi-currency separation, unknown cost, and exact decimal quota deltas |
| [`styles.css`](styles.css) | Editorial light/dark design tokens, WCAG focus/dialog styling, responsive `1440px` / `768px` / `390px` / `320px` layouts |
| [`tests/`](tests/) | Unit (`core.test.cjs`, `app.test.cjs`, `bundle.test.cjs`) and Playwright multi-viewport E2E (`ui-test.cjs`) tests |
| [`llms.txt`](llms.txt), [`robots.txt`](robots.txt), [`sitemap.xml`](sitemap.xml) | Machine-readable GEO & search indexing assets |
| [`.github/workflows/ci.yml`](.github/workflows/ci.yml) | Automated build parity, syntax, unit, and Playwright UI verification |

## Development & CI / 开发与验证

Offline usage requires no build step. For development and automated verification (Node.js 20+):

```bash
git clone https://github.com/shengdabai/AI-Task-Ledger.git
cd AI-Task-Ledger

# Rebuild deterministic single-file bundles (standalone.html & 单文件入口.html)
npm run build

# Syntax checks & unit + bundle parity tests (no browser required)
npm run check
npm test

# Install Playwright and run multi-viewport E2E tests (1440px, 390px, 320px)
npm ci
npx playwright install chromium-headless-shell
npm run test:ui
node tests/ui-test.cjs standalone.html
```

## Pro Companion Kit

The offline core ledger is **100% free, open-source (MIT), and local-only forever** with zero feature paywalls or nags.

If you want ready-to-use multi-month baseline benchmark sheets, team acceptance QA checklists, and prompt-rework audit playbooks as a one-time pure-digital download (no subscription):

- **AI Task Ledger Pro Companion Kit ($19 one-time)**: [zturnsgo.com/pricing?pack=ai-task-ledger-pro](https://zturnsgo.com/pricing?pack=ai-task-ledger-pro&utm_source=ai-task-ledger)

## Contact & License

- Built by [Z-Turns](https://zturnsgo.com) · Contact: `tony@zturnsgo.com`
- Licensed under the [MIT License](LICENSE).
