const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const C = require('../core.js');
const sampleData = (() => {
  const box = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('../sample-data.js'), 'utf8'), box);
  return box.TaskEffortSample;
})();
const fixture = JSON.parse(fs.readFileSync(require.resolve('./valid-import.json'), 'utf8'));

// Minimal DOM for import and state-machine event tests; full rendering & viewports are covered by ui-test.cjs.
function setup(options = {}) {
  const nodes = new Map(), readers = [], stored = new Map(), sessionStored = new Map();
  const timers = [];
  const clearedTimers = [];
  const winListeners = {};
  const docListeners = {};
  let nextTimerId = 1;

  function element() {
    const attrs = {};
    const cls = new Set();
    return {
      _value: '',
      get value() { return this._value; },
      set value(v) { this._value = String(v); },
      checked: false,
      hidden: true,
      disabled: false,
      files: [],
      listeners: {},
      children: [],
      attrs,
      classList: {
        toggle(name, on) { if (on) cls.add(name); else cls.delete(name); },
        contains(name) { return cls.has(name); }
      },
      setAttribute(k, v) { attrs[k] = String(v); },
      getAttribute(k) { return attrs[k] ?? null; },
      removeAttribute(k) { delete attrs[k]; },
      addEventListener(type, fn) { this.listeners[type] = fn; },
      append(...items) { this.children.push(...items); this.lastChild = items.at(-1); },
      appendChild(node) { this.append(node); },
      replaceChildren() { this.children = []; },
      focus() { document.activeElement = this; },
      reset() {
        ['name', 'type', 'model', 'acceptance', 'notes', 'api-amount', 'wage-amount', 'unit-label', 'usage-before', 'usage-after', 'window-label'].forEach(id => {
          if (nodes.has(id)) nodes.get(id).value = '';
        });
        ['api-known', 'usage-known', 'wage-known', 'usage-reset'].forEach(id => {
          if (nodes.has(id)) nodes.get(id).checked = false;
        });
      },
      scrollIntoView() {}
    };
  }

  const docEl = element();
  const document = {
    documentElement: docEl,
    activeElement: null,
    getElementById(id) { if (!nodes.has(id)) nodes.set(id, element()); return nodes.get(id); },
    createElement: element,
    querySelectorAll() { return []; },
    addEventListener(type, fn) { docListeners[type] = fn; }
  };
  document.getElementById('filter').value = 'all';
  document.getElementById('filter-type').value = 'all';
  document.getElementById('filter-model').value = 'all';
  document.getElementById('sort-by').value = 'date_desc';
  document.getElementById('page-size').value = '25';

  const storage = {
    getItem(key) {
      if (options.failGet) throw options.failGet(key);
      return stored.get(key) || null;
    },
    setItem(key, value) {
      if (options.failSet) throw options.failSet(key, value);
      stored.set(key, value);
    }
  };
  const sessionStorage = {
    getItem(key) { return sessionStored.get(key) || null; },
    setItem(key, value) { sessionStored.set(key, value); },
    removeItem(key) { sessionStored.delete(key); }
  };

  if (options.initial) stored.set('taskEffortLedger.v1', JSON.stringify(options.initial));
  if (options.initialDraft) sessionStored.set('taskEffortLedger.draft.v1', JSON.stringify(options.initialDraft));

  const windowObj = {
    addEventListener(type, fn) { winListeners[type] = fn; }
  };
  const navObj = { onLine: options.onLine !== undefined ? options.onLine : true };

  vm.runInNewContext(fs.readFileSync(require.resolve('../app.js'), 'utf8'), {
    TaskEffortCore: { ...C, MAX_TASKS: options.limit ?? C.MAX_TASKS },
    TaskEffortSample: sampleData,
    document,
    window: windowObj,
    navigator: navObj,
    localStorage: storage,
    sessionStorage,
    location: { search: options.search || '' },
    URLSearchParams,
    Date: options.Date || Date,
    setTimeout(fn, ms) {
      const id = nextTimerId++;
      timers.push({ id, fn, ms, cleared: false });
      return id;
    },
    clearTimeout(id) {
      clearedTimers.push(id);
      const t = timers.find(x => x.id === id);
      if (t) t.cleared = true;
    },
    FileReader: class {
      readAsText() { readers.push(this); }
      abort() { this.aborted = true; }
    }
  });

  function fire(id, type, event = {}) {
    const node = document.getElementById(id);
    const ev = Object.assign({ preventDefault() {} }, event);
    node.listeners[type].call(node, ev);
    return ev;
  }

  return {
    nodes, stored, sessionStored, readers, timers, clearedTimers, winListeners, docListeners, docEl, navObj,
    fire,
    node: id => document.getElementById(id),
    select(fileObj = {}) {
      nodes.get('import-file').files = [fileObj];
      fire('import-file', 'change');
      return readers.at(-1);
    },
    complete(reader, raw = JSON.stringify(fixture)) { reader.result = raw; reader.onload(); }
  };
}

test('导入确认拒绝未保存草稿，重置后可以确认', () => {
  const app=setup(); app.complete(app.select());
  app.fire('task-form','input'); app.fire('import-confirm','click');
  assert.equal(app.stored.size,0); assert.match(app.nodes.get('form-error').textContent,/未保存/);
  assert.equal(app.nodes.get('import-panel').hidden,false);
  app.fire('reset-form','click'); app.fire('import-confirm','click');
  assert.equal(JSON.parse(app.stored.get('taskEffortLedger.v1')).tasks[0].name,fixture.tasks[0].name);
});

test('新文件作废旧预览，过期读取和取消后的读取不能重新显示预览', () => {
  const app=setup(); const first=app.select(), second=app.select();
  app.complete(second); app.complete(first,'invalid JSON');
  assert.equal(app.nodes.get('status')?.hidden ?? true,true);
  assert.equal(app.nodes.get('import-panel').hidden,false);
  const third=app.select(); assert.equal(app.nodes.get('import-panel').hidden,true);
  app.fire('import-confirm','click'); assert.equal(app.stored.size,0);
  app.complete(third); app.fire('import-cancel','click'); app.complete(third);
  assert.equal(app.nodes.get('import-panel').hidden,true);
});

test('读取失败显示错误且旧备份不可再确认', () => {
  const app=setup(); app.complete(app.select()); const reader=app.select();
  reader.onerror(); assert.match(app.nodes.get('status').textContent,/导入失败/);
  app.fire('import-confirm','click'); assert.equal(app.stored.size,0);
});

test('打开清空确认后开始的草稿会阻止破坏性操作', () => {
  const app=setup(); app.fire('clear-all','click'); app.fire('task-form','input'); app.fire('confirm-yes','click');
  assert.equal(app.stored.size,0); assert.match(app.nodes.get('form-error').textContent,/未保存/);
});

test('默认日期使用本地日历日而非 UTC 日期', () => {
  class LocalDate extends Date {
    getFullYear() { return 2026; } getMonth() { return 10; } getDate() { return 10; }
    toISOString() { return '2026-11-09T16:30:00.000Z'; }
  }
  assert.equal(setup({Date:LocalDate}).node('date').value,'2026-11-10');
});

test('录入上限与导入上限一致，拒绝新增但允许编辑', () => {
  const app=setup({initial:fixture,limit:1}); const before=app.stored.get('taskEffortLedger.v1');
  for (const id of ['name','type','model','acceptance']) app.node(id).value='新任务';
  app.node('outcome').value='passed'; app.fire('task-form','submit');
  assert.equal(app.stored.get('taskEffortLedger.v1'),before);
  assert.match(app.node('form-error').textContent,/上限/);
  const card=app.node('task-list').children[0];
  card.children[0].children[1].children[0].listeners.click();
  app.node('name').value='编辑现有任务'; app.fire('task-form','submit');
  assert.equal(JSON.parse(app.stored.get('taskEffortLedger.v1')).tasks[0].name,'编辑现有任务');
});

test('提交表单时执行 cleanTask 清理空格，"HTML" 与 "HTML " 不分裂为两个分组', () => {
  const app = setup();
  app.node('name').value = '  任务一  '; app.node('type').value = 'HTML'; app.node('model').value = 'Model A'; app.node('acceptance').value = 'ok'; app.node('outcome').value = 'passed'; app.node('work-minutes').value = '20'; app.node('rework-minutes').value = '0';
  app.fire('task-form', 'submit');
  app.node('name').value = '任务二'; app.node('type').value = 'HTML '; app.node('model').value = 'Model A'; app.node('acceptance').value = 'ok'; app.node('outcome').value = 'passed'; app.node('work-minutes').value = '40'; app.node('rework-minutes').value = '0';
  app.fire('task-form', 'submit');
  const saved = JSON.parse(app.stored.get('taskEffortLedger.v1'));
  assert.equal(saved.tasks.length, 2);
  assert.equal(saved.tasks[0].name, '任务一');
  assert.equal(saved.tasks[0].type, 'HTML');
  assert.equal(saved.tasks[1].type, 'HTML');
  assert.notEqual(saved.tasks[0].id, saved.tasks[1].id);
  const summary = C.summarize(saved);
  assert.equal(summary.comparisons.length, 1);
  assert.equal(summary.comparisons[0].medianPassedMinutes, 30);
});

test('同毫秒连续提交生成无冲突 ID，不会互相覆盖', () => {
  class FixedDate extends Date {
    static now() { return 1760000000000; }
    getFullYear() { return 2026; } getMonth() { return 9; } getDate() { return 29; }
  }
  const app = setup({ Date: FixedDate });
  for (let i = 1; i <= 5; i++) {
    app.node('name').value = 'Task ' + i;
    app.node('type').value = 'Coding';
    app.node('model').value = 'M1';
    app.node('acceptance').value = 'Pass ' + i;
    app.node('outcome').value = 'passed';
    app.fire('task-form', 'submit');
  }
  const saved = JSON.parse(app.stored.get('taskEffortLedger.v1'));
  assert.equal(saved.tasks.length, 5);
  assert.equal(new Set(saved.tasks.map(t => t.id)).size, 5);
});

test('删除正在编辑中的任务时自动调用 resetForm 清理编辑态', () => {
  const app = setup({ initial: fixture });
  const card = app.node('task-list').children[0];
  card.children[0].children[1].children[0].listeners.click(); // Edit
  assert.equal(app.node('cancel-edit').hidden, false);
  assert.equal(app.node('name').value, fixture.tasks[0].name);
  card.children[0].children[1].children[1].listeners.click(); // Delete
  app.fire('confirm-yes', 'click');
  assert.equal(app.node('cancel-edit').hidden, true);
  assert.equal(app.node('name').value, '');
  assert.equal(JSON.parse(app.stored.get('taskEffortLedger.v1')).tasks.length, 0);
});

test('save() 失败时，删除 / 载入示例 / 清空 / 导入均不误报成功', () => {
  let shouldFail = false;
  const app = setup({
    initial: fixture,
    failSet(key) { if (shouldFail && key === 'taskEffortLedger.v1') return new Error('QuotaExceededError'); }
  });
  shouldFail = true;

  // Delete fails storage -> warns memory-only
  const card = app.node('task-list').children[0];
  card.children[0].children[1].children[1].listeners.click();
  app.fire('confirm-yes', 'click');
  assert.match(app.node('status').textContent, /仅保留在当前页面内存/);

  // Load sample fails storage -> warns memory-only
  app.fire('load-sample', 'click');
  app.fire('confirm-yes', 'click');
  assert.match(app.node('status').textContent, /仅保留在当前页面内存/);

  // Clear all fails storage -> warns memory-only
  app.fire('clear-all', 'click');
  app.fire('confirm-yes', 'click');
  assert.match(app.node('status').textContent, /仅保留在当前页面内存/);

  // Import confirm fails storage -> warns memory-only
  app.complete(app.select());
  app.fire('import-confirm', 'click');
  assert.match(app.node('status').textContent, /仅保留在当前页面内存/);
});

test('导入超过 10MB 文件在 FileReader.readAsText 前被拦截并保留原数据', () => {
  const app = setup({ initial: fixture });
  const beforeCount = app.readers.length;
  app.select({ size: C.MAX_IMPORT_BYTES + 1, name: 'huge.json' });
  assert.equal(app.readers.length, beforeCount, 'FileReader.readAsText must not be invoked for >10MB files');
  assert.match(app.node('status').textContent, /10 MB/);
  assert.equal(JSON.parse(app.stored.get('taskEffortLedger.v1')).tasks.length, 1);
});

test('flash() 触发新提示前通过 clearTimeout 清理旧计时器', () => {
  const app = setup();
  app.fire('task-form', 'input');
  app.fire('reset-form', 'click');
  const firstId = app.timers.at(-1).id;
  app.fire('task-form', 'input');
  app.fire('reset-form', 'click');
  assert.ok(app.clearedTimers.includes(firstId), 'Prior flash timer must be cleared via clearTimeout');
});

test('SecurityError 触发独立的权限不足横幅，与存储配额错误区分', () => {
  const secErr = new Error('Storage access denied');
  secErr.name = 'SecurityError';
  const app = setup({ failGet() { return secErr; } });
  assert.equal(app.node('permission-denied-banner').hidden, false);
  assert.equal(app.node('storage-warning').hidden, true);
  assert.match(app.node('permission-denied-text').textContent, /权限/);
});

test('空账本禁用导出与清空并说明原因，新增任务后解除禁用', () => {
  const app = setup();
  assert.equal(app.node('clear-all').disabled, true);
  assert.equal(app.node('export-json').disabled, true);
  assert.equal(app.node('export-csv').disabled, true);
  assert.equal(app.node('export-md').disabled, true);
  assert.equal(app.node('toolbar-disabled-hint').hidden, false);

  app.node('name').value = 'Task 1'; app.node('type').value = 'Audit'; app.node('model').value = 'M1'; app.node('acceptance').value = 'Done'; app.node('outcome').value = 'passed';
  app.fire('task-form', 'submit');
  assert.equal(app.node('clear-all').disabled, false);
  assert.equal(app.node('export-json').disabled, false);
  assert.equal(app.node('toolbar-disabled-hint').hidden, true);
});

test('320 条大数据分页、搜索与 CJK IME 保护生效', () => {
  const bigTasks = Array.from({ length: 320 }, (_, i) => ({
    id: 'bulk_' + i,
    synthetic: false,
    name: 'Benchmark Task #' + String(i + 1).padStart(3, '0'),
    type: i % 2 === 0 ? 'Code Review' : 'Writing',
    date: '2026-10-' + String((i % 28) + 1).padStart(2, '0'),
    model: i % 3 === 0 ? 'Model A' : 'Model B',
    acceptance: 'All checks green',
    outcome: i % 3 === 0 ? 'passed' : 'pending',
    workMinutes: 10 + (i % 40),
    reworkMinutes: i % 10,
    api: null,
    subscriptionUsage: null,
    wage: null,
    notes: ''
  }));
  const app = setup({ initial: { version: 1, synthetic: false, tasks: bigTasks } });
  assert.equal(app.node('task-list').children.length, 25);
  assert.equal(app.node('pagination-bar').hidden, false);
  assert.match(app.node('page-info').textContent, /1 \/ 13/);

  app.fire('page-next', 'click');
  assert.match(app.node('page-info').textContent, /2 \/ 13/);

  // CJK IME composition blocks intermediate search updates until compositionend
  app.fire('search-input', 'compositionstart');
  app.node('search-input').value = '#042';
  app.fire('search-input', 'input', { isComposing: true });
  assert.equal(app.node('task-list').children.length, 25, 'Input during IME composition should not re-filter prematurely');
  app.fire('search-input', 'compositionend');
  assert.equal(app.node('task-list').children.length, 1);

  // Enter during IME composition inside form prevents accidental submission
  app.fire('task-form', 'compositionstart');
  let prevented = false;
  app.fire('task-form', 'keydown', { key: 'Enter', keyCode: 229, isComposing: true, preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
});

test('EN / 中文即时切换与默认 USD 币种', () => {
  const app = setup();
  assert.equal(app.node('api-currency').value, 'USD');
  assert.equal(app.node('wage-currency').value, 'USD');
  assert.equal(app.docEl.getAttribute('lang'), 'zh-CN');

  app.fire('lang-toggle', 'click');
  assert.equal(app.docEl.getAttribute('lang'), 'en');
  assert.equal(app.node('form-title').textContent, 'Add Task');
  assert.equal(app.stored.get('taskEffortLedger.lang.v1'), 'en');

  app.fire('lang-toggle', 'click');
  assert.equal(app.docEl.getAttribute('lang'), 'zh-CN');
  assert.equal(app.node('form-title').textContent, '新增任务');
});

test('会话草稿自动保存、中断恢复与 beforeunload 拦截', () => {
  const app = setup();
  app.node('name').value = '未提交草稿';
  app.fire('task-form', 'input');
  assert.ok(app.sessionStored.has('taskEffortLedger.draft.v1'));

  let unloadPrevented = false;
  const ev = { preventDefault() { unloadPrevented = true; }, returnValue: undefined };
  app.winListeners.beforeunload(ev);
  assert.equal(unloadPrevented, true);

  // Reopen with saved session draft -> automatically restored
  const savedDraft = JSON.parse(app.sessionStored.get('taskEffortLedger.draft.v1'));
  const reopened = setup({ initialDraft: savedDraft });
  assert.equal(reopened.node('name').value, '未提交草稿');
  assert.equal(reopened.node('draft-restored-banner').hidden, false);
});

test('表单有未保存草稿时点击编辑不会静默覆盖草稿', () => {
  const app = setup({ initial: fixture });
  app.node('name').value = '正在编写的草稿';
  app.fire('task-form', 'input');
  const card = app.node('task-list').children[0];
  card.children[0].children[1].children[0].listeners.click(); // Edit button
  assert.equal(app.node('name').value, '正在编写的草稿');
  assert.equal(app.node('cancel-edit').hidden, true);
  assert.match(app.node('form-error').textContent, /未保存/);
});

test('fillForm 切换到可选字段为 null 的任务时清空旧输入值并恢复默认 USD 币种', () => {
  const twoTasks = {
    version: 1,
    synthetic: false,
    tasks: [
      {
        id: 't_full', synthetic: false, name: 'Full Task', type: 'Code', date: '2026-10-29', model: 'M1',
        acceptance: 'ok', outcome: 'passed', workMinutes: 30, reworkMinutes: 5,
        api: { currency: 'EUR', amountCents: 1234 },
        subscriptionUsage: { unit: 'other', unitLabel: 'units', before: 50, after: 40, windowLabel: 'Win1', comparable: false, reset: true },
        wage: { currency: 'GBP', centsPerHour: 9500 },
        notes: 'filled'
      },
      {
        id: 't_empty', synthetic: false, name: 'Minimal Task', type: 'Code', date: '2026-10-28', model: 'M2',
        acceptance: 'ok', outcome: 'pending', workMinutes: 10, reworkMinutes: 0,
        api: null, subscriptionUsage: null, wage: null, notes: ''
      }
    ]
  };
  const app = setup({ initial: twoTasks });
  const cards = app.node('task-list').children;
  // Edit t_full first (sorted newest first -> cards[0])
  cards[0].children[0].children[1].children[0].listeners.click();
  assert.equal(app.node('api-amount').value, '12.34');
  assert.equal(app.node('api-currency').value, 'EUR');
  assert.equal(app.node('wage-amount').value, '95.00');
  assert.equal(app.node('wage-currency').value, 'GBP');
  assert.equal(app.node('usage-before').value, '50');
  assert.equal(app.node('window-label').value, 'Win1');

  // Switch to editing t_empty (cards[1]) -> optional inputs must be cleared & currency reset to USD
  cards[1].children[0].children[1].children[0].listeners.click();
  assert.equal(app.node('api-known').checked, false);
  assert.equal(app.node('api-amount').value, '');
  assert.equal(app.node('api-currency').value, 'USD');
  assert.equal(app.node('usage-known').checked, false);
  assert.equal(app.node('usage-unit').value, 'percentage_points');
  assert.equal(app.node('unit-label').value, '');
  assert.equal(app.node('usage-before').value, '');
  assert.equal(app.node('usage-after').value, '');
  assert.equal(app.node('window-label').value, '');
  assert.equal(app.node('usage-comparable').checked, true);
  assert.equal(app.node('usage-reset').checked, false);
  assert.equal(app.node('wage-known').checked, false);
  assert.equal(app.node('wage-amount').value, '');
  assert.equal(app.node('wage-currency').value, 'USD');
});

test('?lang=en 模式下空表提交、非法导入与损坏存储横幅均无中文残留', () => {
  const cjk = /[\u4e00-\u9fff]/;
  const app = setup({ search: '?lang=en' });
  // Empty submit
  app.fire('task-form', 'submit');
  assert.equal(app.node('form-error').hidden, false);
  assert.equal(cjk.test(app.node('form-error').textContent), false, 'EN form validation must not contain Chinese');

  // Invalid JSON import
  app.complete(app.select(), '{not-json');
  assert.equal(app.node('status').hidden, false);
  assert.match(app.node('status').textContent, /Import failed/);
  assert.equal(cjk.test(app.node('status').textContent), false, 'EN import error must not contain Chinese');

  // Corrupt storage banner on load in ?lang=en
  const corruptApp = setup({ search: '?lang=en', initial: { version: 99, synthetic: false, tasks: [] } });
  assert.equal(corruptApp.node('storage-warning').hidden, false);
  assert.match(corruptApp.node('storage-warning-text').textContent, /Unsupported schema version/);
  assert.equal(cjk.test(corruptApp.node('storage-warning-text').textContent), false, 'EN storage warning must not contain Chinese');
});
