const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function launchBrowser() {
  const envPath = process.env.CHROMIUM_EXECUTABLE || process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  if (envPath && fs.existsSync(envPath)) {
    return chromium.launch({ headless: true, executablePath: envPath });
  }
  return chromium.launch({ headless: true });
}

function attachNetworkAndErrorGuards(page, errors, externalRequests) {
  page.on('console', m => {
    if (m.type() === 'error') errors.push('console: ' + m.text());
  });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('request', req => {
    const u = req.url();
    if (!u.startsWith('file:') && !u.startsWith('data:') && !u.startsWith('blob:')) {
      externalRequests.push(u);
    }
  });
}

(async () => {
  const browser = await launchBrowser();
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = [];
    const externalRequests = [];
    attachNetworkAndErrorGuards(page, errors, externalRequests);

    const entryFile = process.argv[2] || 'index.html';
    const url = pathToFileURL(path.resolve(__dirname, '..', entryFile)).href + '?today=2026-10-29';
    await page.goto(url);

    // 1. Reference date banner, empty state, disabled buttons, and hidden button display:none
    if (!await page.getByText('基准日 2026-10-29（由地址参数固定）').isVisible()) {
      throw new Error('?today 标记未显示');
    }
    if (!await page.locator('.empty-state').isVisible()) {
      throw new Error('空账本未渲染 empty-state 卡片');
    }
    for (const id of ['#clear-all', '#export-json', '#export-csv', '#export-md']) {
      if (!await page.locator(id).isDisabled()) {
        throw new Error(`空账本下 ${id} 应处于 disabled 状态`);
      }
    }
    if (!await page.locator('#toolbar-disabled-hint').isVisible()) {
      throw new Error('空账本禁用按钮缺少原因说明');
    }
    const hiddenDisplays = await page.evaluate(() => {
      return ['#cancel-edit', '#export-corrupt', '#undo-reset-btn', '#confirm-panel', '#import-panel'].map(sel => ({
        sel,
        display: getComputedStyle(document.querySelector(sel)).display
      }));
    });
    for (const item of hiddenDisplays) {
      if (item.display !== 'none') {
        throw new Error(`隐藏元素 ${item.sel} 的 computed display 不是 none，而是 ${item.display}`);
      }
    }

    // 2. Dialog a11y: aria-modal="true", Escape closes confirm dialog & restores focus
    await page.locator('#load-sample').focus();
    await page.locator('#load-sample').click();
    if (await page.locator('#confirm-panel').getAttribute('aria-modal') !== 'true') {
      throw new Error('#confirm-panel 缺少 aria-modal="true"');
    }
    await page.keyboard.press('Escape');
    if (await page.locator('#confirm-panel').isVisible()) {
      throw new Error('按 Escape 未关闭确认对话框');
    }
    const focusedAfterEsc = await page.evaluate(() => document.activeElement && document.activeElement.id);
    if (focusedAfterEsc !== 'load-sample') {
      throw new Error(`关闭对话框后焦点未回到触发按钮，当前焦点为 ${focusedAfterEsc}`);
    }

    // 3. Load sample -> verify 3 tasks, decimal -5.2 quota delta, partial badges, enabled buttons
    await page.getByRole('button', { name: '载入合成示例' }).first().click();
    await page.getByRole('button', { name: '确认' }).click();
    if (await page.locator('.task').count() !== 3) throw new Error('示例没有载入 3 条');
    if (!await page.getByText(/账本中含合成示例/).isVisible()) throw new Error('示例身份未显示');
    if (!await page.getByText(/-5\.2 百分点/).isVisible()) throw new Error('小数额度差值 62.3 -> 57.1 未精确显示为 -5.2');
    if (await page.locator('.badge-partial').count() < 1) throw new Error('缺失可选字段的任务未展示部分字段标签');
    if (await page.locator('#clear-all').isDisabled()) throw new Error('载入任务后清空按钮仍被禁用');

    // 4. Add personal task (XSS payload + trailing whitespace in type) & second task without trailing space
    await page.locator('#name').fill('<img src=x onerror=alert(1)>');
    await page.locator('#type').fill('HTML 交付 ');
    await page.locator('#model').fill('Model C');
    await page.locator('#acceptance').fill('320px/390px 无横向溢出');
    await page.locator('#outcome').selectOption('passed');
    await page.locator('#work-minutes').fill('40');
    await page.locator('#rework-minutes').fill('8');
    await page.locator('#api-known').check();
    await page.locator('#api-amount').fill('0.25');
    await page.locator('#api-currency').fill('USD');
    await page.locator('#usage-known').check();
    await page.locator('#usage-unit').selectOption('percentage_points');
    await page.locator('#usage-before').fill('62.3');
    await page.locator('#usage-after').fill('57.1');
    await page.locator('#window-label').fill('同一周窗口');
    await page.getByRole('button', { name: '保存任务' }).click();
    if (await page.locator('.task').count() !== 4) throw new Error('新增任务未出现');
    if (await page.locator('img').count() !== 0) throw new Error('用户文本被解析为 HTML');
    if (!await page.getByText(/账本中含合成示例/).isVisible()) throw new Error('新增本人记录后其余示例身份被错误清除');
    if (await page.locator('.task dd', { hasText: /^合成示例$/ }).count() !== 3 || await page.locator('.task dd', { hasText: /^本人记录$/ }).count() !== 1) {
      throw new Error('混合数据没有逐条保留身份');
    }

    // Add second task with "HTML 交付" (no trailing space) -> verify cleanTask merges into 1 summary group
    await page.locator('#name').fill('Unbroken URL Task');
    await page.locator('#type').fill('HTML 交付');
    await page.locator('#model').fill('Model C');
    await page.locator('#acceptance').fill('https://example.invalid/super-long-unbroken-url-segment-without-any-spaces-for-320px-narrow-viewport-overflow-verification-0123456789abcdef0123456789abcdef');
    await page.locator('#outcome').selectOption('passed');
    await page.locator('#work-minutes').fill('20');
    await page.locator('#rework-minutes').fill('2');
    await page.getByRole('button', { name: '保存任务' }).click();

    const htmlGroupCount = await page.locator('#summary p', { hasText: /^HTML 交付：/ }).count();
    if (htmlGroupCount !== 1) {
      throw new Error(`"HTML 交付 " 与 "HTML 交付" 分裂为 ${htmlGroupCount} 个分组`);
    }

    // 5. Deleting a task that is currently being edited resets the form cleanly,
    // and editing with unsaved draft is blocked without losing typed input; switching to null-optional task clears stale fields.
    const sampleCard = page.locator('.task').filter({ hasText: '合成示例：响应式 HTML 验收' });
    await sampleCard.getByRole('button', { name: '编辑' }).click();
    if (!await page.locator('#cancel-edit').isVisible()) throw new Error('进入编辑态后未显示取消编辑按钮');
    if (await page.locator('#wage-amount').inputValue() !== '85.00') throw new Error('编辑示例任务未正确填充时薪');
    // Switch to task without wage/usage/api -> optional inputs must clear cleanly
    const bareCard = page.locator('.task').filter({ hasText: 'Unbroken URL Task' });
    await bareCard.getByRole('button', { name: '编辑' }).click();
    if (await page.locator('#wage-amount').inputValue() !== '' || await page.locator('#usage-before').inputValue() !== '') {
      throw new Error('切换到无可选字段的任务时残留了上一条任务的输入值');
    }
    // Type unsaved draft -> clicking Edit on another card must block & preserve draft
    await page.locator('#name').fill('草稿不得被编辑按钮覆盖');
    await sampleCard.getByRole('button', { name: '编辑' }).click();
    if (await page.locator('#name').inputValue() !== '草稿不得被编辑按钮覆盖' || !await page.locator('#form-error').isVisible()) {
      throw new Error('未保存草稿在点击编辑按钮时被静默覆盖');
    }
    await page.locator('#reset-form').click();

    await sampleCard.getByRole('button', { name: '编辑' }).click();
    await sampleCard.getByRole('button', { name: '删除' }).click();
    await page.getByRole('button', { name: '确认' }).click();
    if (await page.locator('#cancel-edit').isVisible()) throw new Error('删除正在编辑的任务后未调用 resetForm 退出编辑态');
    if (await page.locator('#stat-tasks').textContent() !== '2 / 4' || await page.locator('#stat-passed').textContent() !== '2') {
      throw new Error('合成示例进入了本人指标');
    }

    // 6. Reload persistence & outcome filter
    await page.reload();
    if (await page.locator('.task').count() !== 4) throw new Error('刷新后数据未保留');
    await page.locator('#filter').selectOption('pending');
    if (await page.locator('.task').count() !== 1) throw new Error('结果筛选错误');
    await page.locator('#filter').selectOption('all');

    // 7. Interrupted draft auto-save/restore across reload
    await page.locator('#name').fill('刷新前未提交的草稿');
    await page.reload();
    if (!await page.locator('#draft-restored-banner').isVisible()) throw new Error('中断未提交的表单草稿未在刷新后恢复提示');
    if (await page.locator('#name').inputValue() !== '刷新前未提交的草稿') throw new Error('刷新后未恢复表单草稿内容');
    await page.locator('#discard-restored-draft').click();
    if (await page.locator('#name').inputValue() !== '') throw new Error('丢弃恢复草稿未清空表单');

    // 8. Responsive viewports: 1440x900, 768x900, 390x844, AND 320x568 (with long unbroken URL task!)
    const screenshotDir = process.env.LEDGER_SCREENSHOT_DIR || path.join(os.tmpdir(), 'ai-task-ledger-screenshots');
    fs.mkdirSync(screenshotDir, { recursive: true });
    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 768, height: 900 },
      { width: 390, height: 844 },
      { width: 320, height: 568 }
    ]) {
      await page.setViewportSize(viewport);
      const metrics = await page.evaluate(() => {
        const visibleButtons = Array.from(document.querySelectorAll('button')).filter(x => x.offsetParent !== null);
        const toolbarButtons = Array.from(document.querySelectorAll('.toolbar button')).filter(x => x.offsetParent !== null);
        const toolbarTops = new Set(toolbarButtons.map(b => Math.round(b.getBoundingClientRect().top)));
        const firstDl = document.querySelector('.task dl');
        const dlCols = firstDl ? getComputedStyle(firstDl).gridTemplateColumns.split(' ').filter(Boolean).length : 0;
        return {
          scroll: document.documentElement.scrollWidth,
          inner: window.innerWidth,
          minButton: Math.min(...visibleButtons.map(x => x.getBoundingClientRect().height)),
          toolbarRows: toolbarTops.size,
          dlCols
        };
      });
      if (metrics.scroll > metrics.inner) {
        throw new Error(`${viewport.width}px 横向溢出：${metrics.scroll} > ${metrics.inner}`);
      }
      if (metrics.minButton < 36) {
        throw new Error(`${viewport.width}px 按钮触控高度小于 36px：${metrics.minButton}`);
      }
      if (viewport.width === 1440 && metrics.toolbarRows !== 1) {
        throw new Error(`1440px 桌面工具栏未保持单行，实际换行数为 ${metrics.toolbarRows}`);
      }
      if (viewport.width === 320 && metrics.dlCols !== 1) {
        throw new Error(`320px 下 .task dl 应为单列，实际为 ${metrics.dlCols} 列`);
      }
      await page.screenshot({ path: path.join(screenshotDir, `ledger-${viewport.width}.png`), fullPage: true });
      console.log(`viewport ${viewport.width}x${viewport.height}: scrollWidth=${metrics.scroll}, minButton=${Math.round(metrics.minButton)}, dlCols=${metrics.dlCols}, toolbarRows=${metrics.toolbarRows}`);
    }

    // 9. Dark/Light theme toggle (verify zero white button background AND zero reload FOUC) & EN/ZH switcher
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('#theme-toggle').click();
    const darkCheck = await page.evaluate(() => ({
      theme: document.documentElement.getAttribute('data-theme'),
      resetBg: getComputedStyle(document.getElementById('reset-form')).backgroundColor,
      bodyBg: getComputedStyle(document.body).backgroundColor
    }));
    if (darkCheck.theme !== 'dark') throw new Error('深色模式未生效');
    if (darkCheck.resetBg === 'rgb(255, 255, 255)') throw new Error('深色模式下按钮出现白色背景闪白');
    await page.screenshot({ path: path.join(screenshotDir, 'ledger-1440-dark.png'), fullPage: false });

    // Verify zero dark-mode FOUC across full reload lifecycle (loading -> interactive -> complete)
    const foucContext = await browser.newContext();
    await foucContext.addInitScript(() => {
      try { localStorage.setItem('taskEffortLedger.theme.v1', 'dark'); } catch (e) {}
      window.__themeTrace = { sawLight: false, states: [] };
      const record = (phase) => {
        const dt = document.documentElement ? document.documentElement.getAttribute('data-theme') : null;
        if (dt === 'light') window.__themeTrace.sawLight = true;
        window.__themeTrace.states.push({ phase, readyState: document.readyState, dataTheme: dt });
      };
      record('init');
      const obs = new MutationObserver(() => record('mutation'));
      if (document.documentElement) obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
      document.addEventListener('DOMContentLoaded', () => {
        record('dcl');
        window.__themeTrace.bgAtDcl = getComputedStyle(document.documentElement).backgroundColor;
      });
      window.addEventListener('load', () => {
        record('load');
        window.__themeTrace.bgAtLoad = getComputedStyle(document.documentElement).backgroundColor;
      });
    });
    const foucPage = await foucContext.newPage();
    attachNetworkAndErrorGuards(foucPage, errors, externalRequests);
    await foucPage.goto(url);
    await foucPage.reload();
    const foucTrace = await foucPage.evaluate(() => window.__themeTrace);
    if (foucTrace.sawLight) throw new Error('深色模式刷新过程出现 data-theme="light" FOUC 闪白: ' + JSON.stringify(foucTrace));
    if (foucTrace.bgAtDcl === 'rgb(244, 247, 247)' || foucTrace.bgAtLoad === 'rgb(244, 247, 247)') {
      throw new Error('深色模式刷新出现浅色背景闪白: ' + JSON.stringify(foucTrace));
    }
    if (await foucPage.evaluate(() => document.documentElement.getAttribute('data-theme')) !== 'dark') {
      throw new Error('深色模式刷新后未保持 data-theme="dark"');
    }
    await foucContext.close();

    await page.locator('#theme-toggle').click();

    await page.locator('#lang-toggle').click();
    if (await page.evaluate(() => document.documentElement.getAttribute('lang')) !== 'en') {
      throw new Error('EN 切换未更新 html[lang]');
    }
    if (await page.locator('#form-title').textContent() !== 'Add Task') {
      throw new Error('EN 切换未更新界面文案');
    }
    await page.locator('#lang-toggle').click();
    if (await page.evaluate(() => document.documentElement.getAttribute('lang')) !== 'zh-CN') {
      throw new Error('切回中文失败');
    }

    // 9b. Dedicated ?lang=en audit: zero Chinese leakage in aria-labels, empty-form validation, invalid import, and corrupt storage
    const enContext = await browser.newContext();
    const enPage = await enContext.newPage();
    attachNetworkAndErrorGuards(enPage, errors, externalRequests);
    const enUrl = pathToFileURL(path.resolve(__dirname, '..', entryFile)).href + '?today=2026-10-29&lang=en';
    await enPage.goto(enUrl);
    const cjkAria = await enPage.evaluate(() => {
      const re = /[\u4e00-\u9fff]/;
      return Array.from(document.querySelectorAll('[aria-label]'))
        .map(el => ({ id: el.id || el.className, label: el.getAttribute('aria-label') || '' }))
        .filter(x => re.test(x.label));
    });
    if (cjkAria.length) throw new Error('EN 模式下 aria-label 仍泄漏中文: ' + JSON.stringify(cjkAria));

    await enPage.locator('#save-task').click();
    const enFormErr = await enPage.locator('#form-error').textContent();
    if (!enFormErr || /[\u4e00-\u9fff]/.test(enFormErr)) throw new Error('EN 模式下空表提交校验报错泄漏中文: ' + enFormErr);

    await enPage.locator('#import-file').setInputFiles(path.join(__dirname, 'invalid-import.json'));
    await enPage.locator('#status').waitFor({ state: 'visible', timeout: 5000 });
    const enImportErr = await enPage.locator('#status').textContent();
    if (!/Import failed/i.test(enImportErr) || /[\u4e00-\u9fff]/.test(enImportErr)) {
      throw new Error('EN 模式下非法导入报错泄漏中文: ' + enImportErr);
    }
    await enContext.close();

    const enCorruptContext = await browser.newContext();
    await enCorruptContext.addInitScript(() => localStorage.setItem('taskEffortLedger.v1', '{broken-en'));
    const enCorruptPage = await enCorruptContext.newPage();
    attachNetworkAndErrorGuards(enCorruptPage, errors, externalRequests);
    await enCorruptPage.goto(enUrl);
    const enCorruptText = await enCorruptPage.locator('#storage-warning-text').textContent();
    if (!/Invalid JSON/i.test(enCorruptText) || /[\u4e00-\u9fff]/.test(enCorruptText)) {
      throw new Error('EN 模式下损坏存储横幅泄漏中文: ' + enCorruptText);
    }
    await enCorruptContext.close();

    // 10. Offline state via browser network toggle
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    if (!await page.locator('#offline-badge').evaluate(el => el.classList.contains('is-offline'))) {
      throw new Error('离线状态徽章未响应 offline 事件');
    }
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));

    // 11. Invalid & valid atomic import
    await page.locator('#import-file').setInputFiles(path.join(__dirname, 'invalid-import.json'));
    await page.getByText(/导入失败/).waitFor({ state: 'visible', timeout: 5000 });
    if (await page.locator('.task').count() !== 4) throw new Error('非法导入改变了当前数据');
    await page.locator('#import-file').setInputFiles(path.join(__dirname, 'valid-import.json'));
    await page.getByText(/备份包含 1 条任务/).waitFor({ state: 'visible', timeout: 5000 });
    if (await page.locator('.task').count() !== 4) throw new Error('确认前导入已改变数据');
    await page.locator('#name').fill('导入预览后开始的草稿');
    await page.getByRole('button', { name: '确认替换当前数据' }).click();
    if (await page.locator('.task').count() !== 4 || await page.locator('#name').inputValue() !== '导入预览后开始的草稿') {
      throw new Error('导入确认丢弃了未保存草稿');
    }
    await page.locator('#reset-form').click();
    await page.getByRole('button', { name: '确认替换当前数据' }).click();
    if (await page.locator('.task').count() !== 1 || !await page.getByText('导入验收任务').isVisible()) {
      throw new Error('确认导入后数据不正确');
    }

    // 12. 320-task large-data pagination + multi-char search focus retention + CJK IME composition
    await page.evaluate(() => {
      const bulk = Array.from({ length: 320 }, (_, i) => ({
        id: 'bulk_' + i,
        synthetic: false,
        name: 'Benchmark-' + String(i + 1).padStart(3, '0') + (i === 41 ? ' 中文测试' : ''),
        type: i % 2 === 0 ? 'Code' : 'Docs',
        date: '2026-10-' + String((i % 28) + 1).padStart(2, '0'),
        model: i % 3 === 0 ? 'Model A' : 'Model B',
        acceptance: 'Passes deterministic checks',
        outcome: i % 2 === 0 ? 'passed' : 'pending',
        workMinutes: 15 + (i % 30),
        reworkMinutes: i % 8,
        api: i % 4 === 0 ? { currency: 'USD', amountCents: 120 } : null,
        subscriptionUsage: null,
        wage: null,
        notes: ''
      }));
      localStorage.setItem('taskEffortLedger.v1', JSON.stringify({ version: 1, synthetic: false, tasks: bulk }));
    });
    await page.reload();
    if (await page.locator('.task').count() !== 25) throw new Error('320 条大数据分页未按默认 25 条渲染');
    if (!await page.locator('#pagination-bar').isVisible()) throw new Error('大数据未显示分页控件');
    await page.locator('#page-next').click();
    if (!await page.locator('#page-info').textContent().then(t => t.includes('2 / 13'))) {
      throw new Error('分页下一页切换失败');
    }
    const searchBox = page.locator('#search-input');
    await searchBox.focus();
    for (const ch of 'Benchmark-042') {
      await page.keyboard.type(ch);
      const activeId = await page.evaluate(() => document.activeElement && document.activeElement.id);
      if (activeId !== 'search-input') {
        throw new Error(`多字符搜索输入 "${ch}" 后搜索框丢失焦点，当前焦点：${activeId}`);
      }
    }
    if (await page.locator('.task').count() !== 1) throw new Error('搜索 Benchmark-042 未精准匹配 1 条任务');

    // Verify CJK IME composition on search input does not lose focus or filter prematurely
    await searchBox.fill('');
    await page.evaluate(() => {
      const el = document.getElementById('search-input');
      el.focus();
      el.dispatchEvent(new CompositionEvent('compositionstart', { data: '' }));
      el.value = '中文测试';
      el.dispatchEvent(new InputEvent('input', { isComposing: true, data: '中文测试' }));
    });
    if (await page.locator('.task').count() !== 25) throw new Error('IME 组合输入期间不应提前重排任务列表');
    await page.evaluate(() => {
      const el = document.getElementById('search-input');
      el.dispatchEvent(new CompositionEvent('compositionend', { data: '中文测试' }));
    });
    if (await page.locator('.task').count() !== 1) throw new Error('IME compositionend 后未更新筛选结果');

    // 13. FileReader race condition guard
    const raceContext = await browser.newContext();
    await raceContext.addInitScript(() => {
      window.readers = [];
      window.FileReader = class {
        readAsText() { window.readers.push(this); }
        abort() { this.aborted = true; }
      };
    });
    const race = await raceContext.newPage();
    attachNetworkAndErrorGuards(race, errors, externalRequests);
    await race.goto(url);
    const upload = () => race.locator('#import-file').setInputFiles(path.join(__dirname, 'valid-import.json'));
    const rawImport = fs.readFileSync(path.join(__dirname, 'valid-import.json'), 'utf8');
    await upload();
    if (!await race.locator('#loading-indicator').isVisible()) throw new Error('读取导入文件期间未显示 loading 指示器');
    await upload();
    await race.evaluate(raw => { readers[1].result = raw; readers[1].onload(); }, rawImport);
    await race.evaluate(() => { readers[0].result = 'invalid JSON'; readers[0].onload(); });
    if (await race.locator('#status').isVisible() || !await race.locator('#import-panel').isVisible()) {
      throw new Error('过期文件读取覆盖了最新导入结果');
    }
    await upload();
    if (await race.locator('#import-panel').isVisible()) throw new Error('新文件读取期间仍能确认旧备份');
    await race.evaluate(() => readers[2].onerror());
    if (!await race.getByText(/导入失败/).isVisible()) throw new Error('文件读取失败没有提示');
    await race.evaluate(() => document.getElementById('import-confirm').click());
    if (await race.locator('.task').count()) throw new Error('读取失败后仍能确认旧备份');
    await upload();
    await race.evaluate(raw => { readers[3].result = raw; readers[3].onload(); }, rawImport);
    await race.locator('#import-cancel').click();
    await race.evaluate(raw => { readers[3].result = raw; readers[3].onload(); }, rawImport);
    if (await race.locator('#import-panel').isVisible()) throw new Error('取消导入后过期读取重新显示了预览');
    await raceContext.close();

    // 14. Storage QuotaExceededError recovery flow
    const brokenContext = await browser.newContext({ acceptDownloads: true });
    await brokenContext.addInitScript(() => {
      Storage.prototype.setItem = function () {
        const err = new Error('synthetic quota failure');
        err.name = 'QuotaExceededError';
        throw err;
      };
    });
    const broken = await brokenContext.newPage();
    attachNetworkAndErrorGuards(broken, errors, externalRequests);
    await broken.goto(url);
    await broken.locator('#name').fill('存储失败恢复测试');
    await broken.locator('#type').fill('测试');
    await broken.locator('#model').fill('Model');
    await broken.locator('#acceptance').fill('保存失败后仍能导出当前内存数据');
    await broken.locator('#work-minutes').fill('1');
    await broken.locator('#rework-minutes').fill('0');
    await broken.getByRole('button', { name: '保存任务' }).click();
    if (!await broken.locator('#storage-warning').isVisible()) throw new Error('存储失败未显示恢复提示');
    if (await broken.locator('#permission-denied-banner').isVisible()) throw new Error('QuotaExceededError 不应误显示权限不足横幅');
    if (!await broken.getByText(/仅保留在当前页面内存/).isVisible()) throw new Error('存储失败仍错误宣称已保存到浏览器');
    await broken.locator('#name').fill('有效未提交草稿');
    await broken.locator('#type').fill('测试');
    await broken.locator('#model').fill('Model Draft');
    await broken.locator('#acceptance').fill('恢复备份包含这条草稿');
    await broken.locator('#work-minutes').fill('2');
    await broken.locator('#rework-minutes').fill('0');
    const download = await Promise.all([
      broken.waitForEvent('download'),
      broken.locator('#export-recovery').click()
    ]).then(x => x[0]);
    const backup = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
    if (backup.tasks.length !== 2 || !backup.tasks.some(t => t.name === '存储失败恢复测试') || !backup.tasks.some(t => t.name === '有效未提交草稿')) {
      throw new Error('存储失败后的备份未包含已保存内存数据和有效草稿');
    }
    await brokenContext.close();

    // 15. Dedicated SecurityError permission-denied state
    const secContext = await browser.newContext({ acceptDownloads: true });
    await secContext.addInitScript(() => {
      const secErr = () => new DOMException('Storage blocked by browser policy', 'SecurityError');
      Storage.prototype.getItem = function () { throw secErr(); };
      Storage.prototype.setItem = function () { throw secErr(); };
    });
    const secPage = await secContext.newPage();
    attachNetworkAndErrorGuards(secPage, errors, externalRequests);
    await secPage.goto(url);
    if (!await secPage.locator('#permission-denied-banner').isVisible()) throw new Error('SecurityError 未显示专属权限不足横幅');
    if (await secPage.locator('#storage-warning').isVisible()) throw new Error('SecurityError 不应与普通存储警告混用');
    await secPage.locator('#name').fill('沙盒内存任务');
    await secPage.locator('#type').fill('测试');
    await secPage.locator('#model').fill('Model');
    await secPage.locator('#acceptance').fill('权限受限时可导出内存恢复备份');
    await secPage.getByRole('button', { name: '保存任务' }).click();
    const secDl = await Promise.all([
      secPage.waitForEvent('download'),
      secPage.locator('#export-permission-recovery').click()
    ]).then(x => x[0]);
    if (JSON.parse(fs.readFileSync(await secDl.path(), 'utf8')).tasks.length !== 1) {
      throw new Error('权限受限态导出的内存恢复备份缺失任务');
    }
    await secContext.close();

    // 16. Corrupt storage archival & archive-failure preservation
    const corruptContext = await browser.newContext();
    await corruptContext.addInitScript(() => localStorage.setItem('taskEffortLedger.v1', '{broken-original'));
    const corrupt = await corruptContext.newPage();
    attachNetworkAndErrorGuards(corrupt, errors, externalRequests);
    await corrupt.goto(url);
    if (!await corrupt.getByRole('button', { name: '下载损坏的原始存储文本' }).isVisible()) {
      throw new Error('损坏存储没有暴露原始文本恢复入口');
    }
    await corrupt.locator('#name').fill('损坏存储后的新任务');
    await corrupt.locator('#type').fill('恢复测试');
    await corrupt.locator('#model').fill('Model');
    await corrupt.locator('#acceptance').fill('先归档原始损坏文本再写入');
    await corrupt.getByRole('button', { name: '保存任务' }).click();
    if (!await corrupt.getByText(/已保存到浏览器/).isVisible()) throw new Error('成功归档损坏原文后未正常保存');
    const archived = await corrupt.evaluate(() => ({
      main: localStorage.getItem('taskEffortLedger.v1'),
      backups: Object.keys(localStorage).filter(k => k.startsWith('taskEffortLedger.corruptBackup.v1.')).map(k => localStorage.getItem(k))
    }));
    if (!archived.backups.includes('{broken-original') || !JSON.parse(archived.main).tasks.length) {
      throw new Error('损坏原文未先归档或有效状态未写入');
    }
    await corruptContext.close();

    const failArchiveContext = await browser.newContext({ acceptDownloads: true });
    await failArchiveContext.addInitScript(() => {
      localStorage.setItem('taskEffortLedger.v1', '{broken-must-stay');
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) {
        if (String(k).startsWith('taskEffortLedger.corruptBackup.v1.')) throw new Error('archive blocked');
        return original.call(this, k, v);
      };
    });
    const failArchive = await failArchiveContext.newPage();
    attachNetworkAndErrorGuards(failArchive, errors, externalRequests);
    await failArchive.goto(url);
    await failArchive.locator('#name').fill('只能留在内存');
    await failArchive.locator('#type').fill('恢复测试');
    await failArchive.locator('#model').fill('Model');
    await failArchive.locator('#acceptance').fill('归档失败不得覆盖原始损坏值');
    await failArchive.getByRole('button', { name: '保存任务' }).click();
    if (!await failArchive.getByText(/仅保留在当前页面内存/).isVisible()) throw new Error('归档失败没有内存提示');
    const originalStillThere = await failArchive.evaluate(() => localStorage.getItem('taskEffortLedger.v1'));
    if (originalStillThere !== '{broken-must-stay') throw new Error('归档失败后覆盖了原始损坏值');
    const rawDownload = await Promise.all([
      failArchive.waitForEvent('download'),
      failArchive.getByRole('button', { name: '下载损坏的原始存储文本' }).click()
    ]).then(x => x[0]);
    if (fs.readFileSync(await rawDownload.path(), 'utf8') !== '{broken-must-stay') {
      throw new Error('原始损坏文本下载不精确');
    }
    const memoryDownload = await Promise.all([
      failArchive.waitForEvent('download'),
      failArchive.locator('#export-recovery').click()
    ]).then(x => x[0]);
    if (JSON.parse(fs.readFileSync(await memoryDownload.path(), 'utf8')).tasks.length !== 1) {
      throw new Error('归档失败后当前有效内存备份缺失');
    }
    await failArchiveContext.close();

    if (externalRequests.length) {
      throw new Error('Detected forbidden external network requests:\n' + externalRequests.join('\n'));
    }
    if (errors.length) {
      throw new Error('Detected console/page errors:\n' + errors.join('\n'));
    }

    console.log(`UI flow PASS (${entryFile}): 10 UI states, 1440/768/390/320 viewports, 320-task search+IME+pagination, EN/ZH, Dark/Light, SecurityError/Quota/Corrupt recovery, 0 errors, 0 external requests.`);
  } finally {
    await browser.close();
  }
})().catch(e => {
  console.error(e.stack || e);
  process.exit(1);
});
