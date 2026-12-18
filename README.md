# AI 单任务投入账本

一次 AI 任务到底用了多少人工时间？有多少是返工？这个离线账本让你把时间、费用、额度观察和验收结果记在一起，不登录，也不连接账单 API。

[快速开始](#快速开始) · [统计口径](#统计口径) · [数据与导出](#数据与导出) · [目录结构](#目录结构) · [开发与验证](#开发与验证) · [许可](#许可)

## 快速开始

1. 从 GitHub 的 **Code → Download ZIP** 下载并解压，用浏览器打开目录中的 `index.html`。也可以单独下载并打开 [单文件入口.html](单文件入口.html)。
2. 记录一条刚完成的任务。例如，整理资料花了 20 分钟，修订和复验花了 10 分钟，请分别填写工作和返工时间。
3. 不知道 API 花费就记为未知，不要填 `0`。保存验收结果后，导出 JSON 留一份备份。

建议在空账本里载入示例。载入示例会在确认后替换整个账本；如果已有记录，先导出 JSON。示例不计入个人总览。

浏览器可能为两个本地入口分配不同的存储。更换入口或移动文件前，从原入口导出 JSON，再从新入口导入。需要复现特定日期时，在 `index.html` 地址后加 `?today=2026-10-29`。

## 统计口径

- 工作分钟是第一次完成任务的人工时间；返工分钟是修复、重做和复验，不应重复计入工作分钟。
- API 费用可明确选择未知。未知值不进入金额合计，也不显示为 0。
- 已知 API 费用和人工成本按币种分别合计。账本不换汇。
- 订阅额度只记录页面观察值。百分点、token、请求数、额度点数和金额互不换算。窗口重置或不可比时不计算差值。
- 人工成本只在使用者填写时薪后估算。
- 同类任务只显示验收通过样本的总耗时中位数、全部样本数和通过样本数。这是描述性记录，没有“未使用 AI 的同类基线”时不能解释为因果节省。

## 数据与导出

数据保存在浏览器 `localStorage` 的 `taskEffortLedger.v1`。提供 JSON 完整备份、CSV 任务明细和 Markdown 报告。JSON 导入先整份校验，再显示数量和示例身份，最后由使用者确认替换。

载入示例后，每条示例会持续标记为“合成示例”并进入导出。新增本人记录不会改变其余示例的身份；编辑示例也保留其原始身份。总览指标只统计本人记录。

## 项目状态

这是供个人试用的原型。示例只用于演示流程，不是实际使用或付费验证。

## 已知限制

- 时间、时薪、费用和验收结果都由使用者手工填写。
- 不自动读取模型用量和账单；浏览器清除站点数据会删除记录，因此需要定期导出 JSON。
- 不计算统计显著性，也不评价模型优劣。
- “其他”额度单位由使用者自行定义，仍只用于观察。

## 目录结构

| 路径 | 用途 |
| --- | --- |
| [`index.html`](index.html) | 多文件版浏览器入口（加载 `styles.css`、`core.js`、`sample-data.js`、`app.js`） |
| [`单文件入口.html`](单文件入口.html) | 可独立下载打开的单文件离线入口 |
| [`app.js`](app.js) | 表单录入、筛选视图、导入导出交互与 `localStorage` 管理 |
| [`core.js`](core.js) | 记录校验、币种分计、中位数统计与 JSON/CSV/Markdown 导出逻辑 |
| [`sample-data.js`](sample-data.js) | 合成示例数据与身份标记 |
| [`styles.css`](styles.css) | 响应式页面样式（桌面 / 平板 / 手机） |
| [`package.json`](package.json) | 校验与测试脚本（`check`、`test`、`test:ui`） |
| [`tests/`](tests/) | 核心与界面测试（`core.test.cjs`、`app.test.cjs`、`bundle.test.cjs`、`ui-test.cjs` 及导入样例） |
| [`screenshots/`](screenshots/) | 1440 / 768 / 390 视口参考截图 |
| [`SPEC.md`](SPEC.md)、[`HANDOFF.md`](HANDOFF.md) | 规格说明与交接记录 |

## 开发与验证

### 安装、本地预览与测试命令

离线使用无需构建；开发或运行自动化测试需要 Node.js（推荐 Node.js 20+）：

```bash
git clone https://github.com/shengdabai/AI-Task-Ledger.git
cd AI-Task-Ledger

# 可选：启动本机静态预览（也可直接用浏览器打开 index.html）
python3 -m http.server 8000

# 语法检查与核心/单文件打包测试（无需安装浏览器）
npm run check
npm test

# 安装依赖与浏览器后运行 Playwright 界面测试
npm ci
npx playwright install chromium-headless-shell
npm run test:ui
```

- [app.js](app.js) 负责表单、筛选和浏览器存储交互；[core.js](core.js) 负责记录校验、计算和导出。
- [核心测试](tests/core.test.cjs) 不依赖浏览器；[界面测试](tests/ui-test.cjs) 需要 Playwright。

以下是 2026-10-29 的历史验收记录。

- `node --check core.js && node --check app.js && node --check sample-data.js`
- `node --test tests/core.test.cjs`：22/22 通过。
- 浏览器测试先运行 `npm ci --registry=https://registry.npmjs.org` 和 `npx --registry=https://registry.npmjs.org playwright install chromium-headless-shell`，再运行 `node tests/ui-test.cjs`（单文件入口用 `node tests/ui-test.cjs 单文件入口.html`）。原验收覆盖混合示例身份、录入、XSS 文本、刷新持久化、筛选、非法导入原子拒绝、合法导入预览确认、存储失败后的内存与有效草稿备份、损坏原始存储的归档或精确下载。
- 三视口：1440、768、390 像素均无横向溢出；可见按钮最小高度 44 像素。

## 许可

本项目采用 [MIT License](LICENSE) 开源许可。
