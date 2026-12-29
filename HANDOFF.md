# AI Task Ledger — Engineering Handoff

## Entry Points & Deterministic Offline Build

- **Multi-file source entry**: `index.html` (loads `styles.css`, `core.js`, `sample-data.js`, `app.js`).
- **Single-file offline entries**: `standalone.html` and legacy-compatible synced `单文件入口.html`.
- **In-repo deterministic bundler**: run `npm run build` (`node scripts/build-standalone.mjs`) after modifying `index.html`, `styles.css`, `core.js`, `sample-data.js`, or `app.js`. Both `standalone.html` and `单文件入口.html` are regenerated atomically with identical bytes.
- **Storage note**: Browsers isolate `localStorage` by origin and file path. Export a JSON backup before switching entry files or moving the directory.

## Core Accounting Invariants

- Work minutes and rework minutes are recorded separately; total task minutes add each once.
- Unknown API cost stays `null` and is counted separately — never coerced to `0`.
- Known API costs and optional human wage estimates are aggregated per 3-letter ISO currency (`USD` default, editable `USD`/`CNY`/`EUR`/`GBP` or any 3-letter ISO code) with zero automatic FX conversion.
- Subscription quota observations record raw before/after readings within a labeled window; rounded cleanly (`toFixed(6)` -> numeric) only when comparable and not reset, and never converted into currency.
- Peer task comparisons compute median total minutes on `passed` personal records only (synthetic samples are always excluded from personal KPIs) with explicit total and passed sample counts.
- JSON import enforces `<= 10 MB` size cap before reading, validates atomically, previews counts/identities, and blocks while unsaved form drafts exist.
- CSV export neutralizes formula injection (`=`, `+`, `-`, `@`, `|`, leading whitespace/control chars, `\t`, `\r`); Markdown export escapes HTML/Markdown syntax and neutralizes `javascript:` / `vbscript:` / `data:` schemes.

## Verification Commands

```bash
npm run build
npm run check
npm test
npm run test:ui
```

To verify the standalone offline bundle directly in Playwright:

```bash
node tests/ui-test.cjs standalone.html
```

## Boundaries & Non-Goals

- 100% client-side offline ledger with zero network requests, zero telemetry, and zero account/billing API integration.
- Descriptive effort ledger only — does not assert causal AI time savings without an external non-AI baseline.
- Public contact: [Z-Turns](https://zturnsgo.com) (`tony@zturnsgo.com`).
