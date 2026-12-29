(function (root) {
  'use strict';
  var VERSION = 1;
  var OUTCOMES = ['pending', 'passed', 'failed'];
  var USAGE_UNITS = ['percentage_points', 'tokens', 'requests', 'credits', 'minutes', 'other'];
  var CURRENCIES = ['USD', 'CNY', 'EUR', 'GBP'];
  var MAX_TEXT = 1000;
  var MAX_TASKS = 10000;
  var MAX_IMPORT_BYTES = 10 * 1024 * 1024;
  var MAX_MINUTES = 1000000;
  var MAX_CENTS = 1000000000000;
  var idCounter = 0;

  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function obj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function isEn(lang) { return lang === 'en'; }
  function validDate(v) {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
    var p = v.split('-').map(Number), d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    return d.getUTCFullYear() === p[0] && d.getUTCMonth() === p[1] - 1 && d.getUTCDate() === p[2];
  }
  function text(v, label, max, empty, lang) {
    var en = isEn(lang);
    if (typeof v !== 'string') return en ? (label + ' must be text') : (label + '必须是文本');
    if (!empty && !v.trim()) return en ? (label + ' is required') : (label + '不能为空');
    if (v.length > max) return en ? (label + ' cannot exceed ' + max + ' characters') : (label + '不能超过 ' + max + ' 个字符');
    return null;
  }
  function validId(v) { return typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(v); }
  function validCurrency(v) { return typeof v === 'string' && /^[A-Z]{3}$/.test(v); }
  function validMinutes(v) { return Number.isInteger(v) && v >= 0 && v <= MAX_MINUTES; }
  function validFinite(v) { return typeof v === 'number' && Number.isFinite(v); }

  function generateTaskId(existingIds) {
    var seen = existingIds instanceof Set ? existingIds : (Array.isArray(existingIds) ? new Set(existingIds) : null);
    for (var attempt = 0; attempt < 100; attempt++) {
      var candidate;
      if (typeof crypto !== 'undefined' && crypto && typeof crypto.randomUUID === 'function') {
        candidate = 'task_' + crypto.randomUUID().replace(/-/g, '');
      } else {
        idCounter += 1;
        candidate = 'task_' + Date.now().toString(36) + '_' + idCounter.toString(36) + '_' + Math.random().toString(36).slice(2, 8);
      }
      if (!seen || !seen.has(candidate)) return candidate;
    }
    idCounter += 1;
    return 'task_' + Date.now().toString(36) + '_' + idCounter.toString(36);
  }

  function validateApi(api, lang) {
    var en = isEn(lang);
    if (api === null) return null;
    if (!obj(api)) return en ? 'API cost must be null or an object' : 'API 费用必须为空或对象';
    if (!validCurrency(api.currency)) return en ? 'API currency must be 3 uppercase letters' : 'API 费用币种必须是 3 位大写字母';
    if (!Number.isSafeInteger(api.amountCents) || api.amountCents < 0 || api.amountCents > MAX_CENTS) {
      return en ? 'API cost must be a non-negative finite integer in cents' : 'API 费用必须是非负、有限且以分为单位的整数';
    }
    return null;
  }
  function validateWage(wage, lang) {
    var en = isEn(lang);
    if (wage === null) return null;
    if (!obj(wage)) return en ? 'Hourly wage must be null or an object' : '人工时薪必须为空或对象';
    if (!validCurrency(wage.currency)) return en ? 'Hourly wage currency must be 3 uppercase letters' : '人工时薪币种必须是 3 位大写字母';
    if (!Number.isSafeInteger(wage.centsPerHour) || wage.centsPerHour < 0 || wage.centsPerHour > MAX_CENTS) {
      return en ? 'Hourly wage must be a non-negative finite integer in cents' : '人工时薪必须是非负、有限且以分为单位的整数';
    }
    return null;
  }
  function validateUsage(u, lang) {
    var en = isEn(lang);
    if (u === null) return null;
    if (!obj(u)) return en ? 'Subscription usage must be null or an object' : '订阅额度观察必须为空或对象';
    if (USAGE_UNITS.indexOf(u.unit) < 0) return en ? 'Unsupported subscription usage unit' : '订阅额度单位不支持';
    if (!validFinite(u.before) || !validFinite(u.after) || u.before < 0 || u.after < 0) {
      return en ? 'Subscription usage before/after values must be non-negative finite numbers' : '订阅额度前后值必须是非负有限数字';
    }
    if (typeof u.comparable !== 'boolean' || typeof u.reset !== 'boolean') {
      return en ? 'Subscription usage comparable and reset flags must be booleans' : '订阅额度的可比和重置标记必须是布尔值';
    }
    var e = text(u.windowLabel, en ? 'Quota window' : '额度窗口', 200, false, lang); if (e) return e;
    var unitLabelValue = own(u, 'unitLabel') && u.unitLabel !== undefined ? u.unitLabel : '';
    e = text(unitLabelValue, en ? 'Custom unit' : '自定义单位', 80, u.unit !== 'other', lang); if (e) return e;
    return null;
  }
  function validateTask(t, lang) {
    var en = isEn(lang);
    if (!obj(t)) return en ? 'Task must be an object' : '任务必须是对象';
    if (own(t, 'synthetic') && typeof t.synthetic !== 'boolean') return en ? 'synthetic must be a boolean' : 'synthetic 必须是布尔值';
    if (!validId(t.id)) return en ? 'id must be 1–64 letters, digits, underscores, or hyphens' : 'id 必须是 1–64 位字母、数字、下划线或连字符';
    var e = text(t.name, en ? 'Task name' : '任务名', 200, false, lang); if (e) return e;
    e = text(t.type, en ? 'Task type' : '任务类型', 120, false, lang); if (e) return e;
    e = text(t.model, en ? 'Model' : '模型', 120, false, lang); if (e) return e;
    e = text(t.acceptance, en ? 'Acceptance criteria' : '验收条件', MAX_TEXT, false, lang); if (e) return e;
    var notesValue = own(t, 'notes') && t.notes !== undefined ? t.notes : '';
    e = text(notesValue, en ? 'Notes' : '备注', MAX_TEXT, true, lang); if (e) return e;
    if (!validDate(t.date)) return en ? 'Date must be a valid calendar date (YYYY-MM-DD)' : '日期必须是真实存在的 YYYY-MM-DD';
    if (OUTCOMES.indexOf(t.outcome) < 0) return en ? 'Outcome must be pending, passed, or failed' : '结果必须是 pending / passed / failed';
    if (!validMinutes(t.workMinutes) || !validMinutes(t.reworkMinutes)) {
      return en ? ('Work and rework minutes must be integers between 0 and ' + MAX_MINUTES) : ('工作和返工分钟必须是 0–' + MAX_MINUTES + ' 的整数');
    }
    e = validateApi(t.api, lang); if (e) return e;
    e = validateWage(t.wage, lang); if (e) return e;
    e = validateUsage(t.subscriptionUsage, lang); if (e) return e;
    return null;
  }
  function cleanTask(t) {
    return {
      id: t.id, name: t.name.trim(), type: t.type.trim(), date: t.date, model: t.model.trim(),
      acceptance: t.acceptance.trim(), outcome: t.outcome, workMinutes: t.workMinutes,
      reworkMinutes: t.reworkMinutes, api: t.api === null ? null : { currency: t.api.currency.trim().toUpperCase(), amountCents: t.api.amountCents },
      subscriptionUsage: t.subscriptionUsage === null ? null : {
        unit: t.subscriptionUsage.unit, unitLabel: (typeof t.subscriptionUsage.unitLabel === 'string' ? t.subscriptionUsage.unitLabel : '').trim(),
        before: t.subscriptionUsage.before, after: t.subscriptionUsage.after,
        windowLabel: t.subscriptionUsage.windowLabel.trim(), comparable: t.subscriptionUsage.comparable,
        reset: t.subscriptionUsage.reset
      },
      wage: t.wage === null ? null : { currency: t.wage.currency.trim().toUpperCase(), centsPerHour: t.wage.centsPerHour },
      notes: (typeof t.notes === 'string' ? t.notes : '').trim(), synthetic: own(t, 'synthetic') ? t.synthetic : false
    };
  }
  function emptyState() { return { version: VERSION, synthetic: false, tasks: [] }; }
  function validateState(raw, lang) {
    var en = isEn(lang);
    if (!obj(raw)) return { ok: false, error: en ? 'Backup payload must be an object' : '备份内容必须是对象' };
    if (raw.version !== VERSION) return { ok: false, error: en ? 'Unsupported schema version' : '不支持的版本号' };
    if (typeof raw.synthetic !== 'boolean') return { ok: false, error: en ? 'synthetic must be a boolean' : 'synthetic 必须是布尔值' };
    if (!Array.isArray(raw.tasks) || raw.tasks.length > MAX_TASKS) {
      return { ok: false, error: en ? ('tasks must be an array of at most ' + MAX_TASKS + ' items') : ('tasks 必须是最多 ' + MAX_TASKS + ' 条的数组') };
    }
    var ids = new Set(), tasks = [];
    for (var i = 0; i < raw.tasks.length; i++) {
      var e = validateTask(raw.tasks[i], lang);
      if (e) return { ok: false, error: en ? ('Task #' + (i + 1) + ': ' + e) : ('任务 #' + (i + 1) + '：' + e) };
      if (ids.has(raw.tasks[i].id)) return { ok: false, error: en ? ('Task #' + (i + 1) + ': duplicate id') : ('任务 #' + (i + 1) + '：id 重复') };
      ids.add(raw.tasks[i].id);
      var cleaned = cleanTask(raw.tasks[i]);
      if (!own(raw.tasks[i], 'synthetic')) cleaned.synthetic = raw.synthetic;
      tasks.push(cleaned);
    }
    return { ok: true, data: { version: VERSION, synthetic: tasks.some(function (t) { return t.synthetic; }), tasks: tasks } };
  }
  function validateImport(input, lang) {
    var raw = input;
    if (typeof input === 'string') {
      try {
        raw = JSON.parse(input);
      } catch (e) {
        return { ok: false, error: isEn(lang) ? ('Invalid JSON: ' + e.message) : ('不是合法 JSON：' + e.message) };
      }
    }
    return validateState(raw, lang);
  }
  function median(xs) {
    if (!xs.length) return null;
    var a = xs.slice().sort(function (x, y) { return x - y; }), m = Math.floor(a.length / 2);
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  }
  function summarize(state) {
    var cost = new Map(), unknownApi = 0, human = new Map(), unknownWage = 0, groups = new Map(), partialTasks = 0;
    var real = state.tasks.filter(function (t) { return !t.synthetic; });
    real.forEach(function (t) {
      if (t.api === null) unknownApi++; else cost.set(t.api.currency, (cost.get(t.api.currency) || 0) + t.api.amountCents);
      if (t.wage !== null) {
        var hc = Math.round((t.workMinutes + t.reworkMinutes) * t.wage.centsPerHour / 60);
        human.set(t.wage.currency, (human.get(t.wage.currency) || 0) + hc);
      } else unknownWage++;
      if (t.api === null || t.wage === null || t.subscriptionUsage === null) partialTasks++;
      var typeKey = typeof t.type === 'string' ? t.type.trim() : t.type;
      if (!groups.has(typeKey)) groups.set(typeKey, { type: typeKey, total: 0, passed: 0, minutes: [] });
      var g = groups.get(typeKey); g.total++;
      if (t.outcome === 'passed') { g.passed++; g.minutes.push(t.workMinutes + t.reworkMinutes); }
    });
    function list(map) { return Array.from(map).sort().map(function (x) { return { currency: x[0], cents: x[1] }; }); }
    return {
      tasks: state.tasks.length, realTasks: real.length, syntheticTasks: state.tasks.length - real.length,
      passed: real.filter(function (t) { return t.outcome === 'passed'; }).length,
      partialTasks: partialTasks,
      apiByCurrency: list(cost), unknownApi: unknownApi, humanByCurrency: list(human), unknownWage: unknownWage,
      comparisons: Array.from(groups.values()).sort(function (a, b) { return a.type.localeCompare(b.type, 'zh-CN'); }).map(function (g) {
        return { type: g.type, total: g.total, passed: g.passed, medianPassedMinutes: median(g.minutes) };
      })
    };
  }
  function usageDelta(u) {
    if (!u) return { status: 'unknown', delta: null };
    if (u.reset) return { status: 'reset', delta: null };
    if (!u.comparable) return { status: 'incomparable', delta: null };
    var raw = Number((u.after - u.before).toFixed(6));
    var delta = raw === 0 ? 0 : raw;
    return { status: 'observed', delta: delta, unit: u.unit, unitLabel: u.unitLabel || '' };
  }
  function csvSafe(v) {
    var s = String(v === null || v === undefined ? '' : v);
    if (/^(?:[\s\u0000-\u001f]*[=+\-@|\uff1d\uff0b\uff0d\uff20\uff5c]|[\t\r])/.test(s) && s !== '-' && s !== '+') {
      s = "'" + s;
    }
    return '"' + s.replace(/"/g, '""') + '"';
  }
  function exportCsv(state, lang) {
    var en = lang === 'en';
    var header = en
      ? ['Task ID','Record Identity','Task Name','Type','Date','Model','Acceptance Criteria','Outcome','Work Minutes','Rework Minutes','API Cost','API Currency','Usage Unit','Usage Before','Usage After','Usage Window','Usage Comparable','Usage Reset','Hourly Wage','Wage Currency','Notes']
      : ['任务ID','示例身份','任务名','类型','日期','模型','验收条件','结果','工作分钟','返工分钟','API费用','API币种','额度单位','额度前值','额度后值','额度窗口','额度可比','额度重置','人工时薪','时薪币种','备注'];
    var rows = [header];
    state.tasks.forEach(function (t) { rows.push([
      t.id,
      t.synthetic ? (en ? 'Synthetic Sample' : '合成示例') : (en ? 'Personal Record' : '本人记录'),
      t.name,t.type,t.date,t.model,t.acceptance,t.outcome,t.workMinutes,t.reworkMinutes,
      t.api === null ? (en ? 'Unknown' : '未知') : (t.api.amountCents / 100).toFixed(2),
      t.api === null ? '' : t.api.currency,
      t.subscriptionUsage ? (t.subscriptionUsage.unit === 'other' ? t.subscriptionUsage.unitLabel : t.subscriptionUsage.unit) : '',
      t.subscriptionUsage ? t.subscriptionUsage.before : '', t.subscriptionUsage ? t.subscriptionUsage.after : '',
      t.subscriptionUsage ? t.subscriptionUsage.windowLabel : '', t.subscriptionUsage ? t.subscriptionUsage.comparable : '',
      t.subscriptionUsage ? t.subscriptionUsage.reset : '', t.wage ? (t.wage.centsPerHour / 100).toFixed(2) : '',
      t.wage ? t.wage.currency : '', t.notes
    ]); });
    return '\ufeff' + rows.map(function (r) { return r.map(csvSafe).join(','); }).join('\n');
  }
  function markdownText(value) {
    return String(value)
      .replace(/[\\`*_{}\[\]()#!|~]/g, '\\$&')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\b(javascript|vbscript|data)\s*:/gi, '$1\\:')
      .replace(/[\r\n\u2028\u2029]+/g, ' ');
  }
  function exportMarkdown(state, lang) {
    var en = lang === 'en';
    var s = summarize(state);
    if (en) {
      var outEn = ['# AI Task Effort Ledger Report', '',
        state.synthetic ? '> Includes synthetic sample tasks; each task carries its own identity label.' : '> Local manual ledger report.', '',
        '- Personal records: ' + s.realTasks + '; Synthetic samples: ' + s.syntheticTasks,
        '- Passed personal records: ' + s.passed,
        '- Unknown API cost (personal): ' + s.unknownApi,
        '- Methodology: API cost, human estimate, and subscription quota are independent metrics and are never converted into each other.', '',
        '## Totals by Currency', ''];
      if (!s.apiByCurrency.length) outEn.push('- No known API costs recorded.');
      s.apiByCurrency.forEach(function (x) { outEn.push('- API ' + x.currency + ' ' + (x.cents / 100).toFixed(2)); });
      s.humanByCurrency.forEach(function (x) { outEn.push('- Human estimate ' + x.currency + ' ' + (x.cents / 100).toFixed(2)); });
      outEn.push('- Unknown hourly wage: ' + s.unknownWage);
      outEn.push('', '## Peer Task Comparison', '', '> Median total minutes of passed tasks only. Descriptive only; does not prove causal AI savings.');
      s.comparisons.forEach(function (g) {
        outEn.push('- ' + markdownText(g.type) + ': total ' + g.total + ', passed ' + g.passed + '; passed median total minutes ' + (g.medianPassedMinutes === null ? 'N/A' : g.medianPassedMinutes + ' min'));
      });
      outEn.push('', '## Task Details', '');
      state.tasks.forEach(function (t) {
        var u = usageDelta(t.subscriptionUsage);
        outEn.push('### ' + markdownText(t.name), '',
          '- Identity: ' + (t.synthetic ? 'Synthetic Sample' : 'Personal Record'),
          '- Date: ' + t.date,
          '- Type: ' + markdownText(t.type),
          '- Model: ' + markdownText(t.model),
          '- Acceptance Criteria: ' + markdownText(t.acceptance),
          '- Outcome: ' + t.outcome,
          '- Work / Rework: ' + t.workMinutes + ' / ' + t.reworkMinutes + ' min',
          '- API Cost: ' + (t.api ? t.api.currency + ' ' + (t.api.amountCents / 100).toFixed(2) : 'Unknown'),
          '- Quota Observation: ' + (u.status === 'observed' ? String(u.delta) + ' ' + markdownText(u.unit === 'percentage_points' ? 'percentage points' : (u.unitLabel || u.unit)) : (u.status === 'unknown' ? 'Not recorded' : (u.status === 'reset' ? 'Window reset, not comparable' : 'Not comparable'))),
          '- Notes: ' + markdownText(t.notes || 'None'), '');
      });
      return outEn.join('\n');
    }
    var out = ['# AI 单任务投入报告','', state.synthetic ? '> 报告含合成示例；每条任务单独标记身份。' : '> 本报告来自本机手工记录。', '',
      '- 本人记录：' + s.realTasks + ' 项；合成示例：' + s.syntheticTasks + ' 项', '- 本人记录中验收通过：' + s.passed, '- 本人记录中 API 费用未知：' + s.unknownApi + ' 项',
      '- 说明：API 费用、人工估算和订阅额度是三种独立口径，不互相换算。', '', '## 按币种汇总', ''];
    if (!s.apiByCurrency.length) out.push('- 没有已知 API 费用。');
    s.apiByCurrency.forEach(function (x) { out.push('- API ' + x.currency + ' ' + (x.cents / 100).toFixed(2)); });
    s.humanByCurrency.forEach(function (x) { out.push('- 人工估算 ' + x.currency + ' ' + (x.cents / 100).toFixed(2)); });
    out.push('- 人工时薪未知：' + s.unknownWage + ' 项');
    out.push('', '## 同类任务观察', '', '> 仅统计验收通过任务的总耗时中位数。这是描述性记录，不证明 AI 造成了节省。');
    s.comparisons.forEach(function (g) { out.push('- ' + markdownText(g.type) + '：全部 ' + g.total + ' 项，通过 ' + g.passed + ' 项；通过样本中位总耗时 ' + (g.medianPassedMinutes === null ? '无法计算' : g.medianPassedMinutes + ' 分钟')); });
    out.push('', '## 任务明细', '');
    state.tasks.forEach(function (t) {
      var u = usageDelta(t.subscriptionUsage);
      out.push('### ' + markdownText(t.name), '', '- 身份：' + (t.synthetic ? '合成示例' : '本人记录'), '- 日期：' + t.date, '- 类型：' + markdownText(t.type), '- 模型：' + markdownText(t.model),
        '- 验收条件：' + markdownText(t.acceptance), '- 结果：' + t.outcome, '- 工作 / 返工：' + t.workMinutes + ' / ' + t.reworkMinutes + ' 分钟',
        '- API 费用：' + (t.api ? t.api.currency + ' ' + (t.api.amountCents / 100).toFixed(2) : '未知'),
        '- 额度观察：' + (u.status === 'observed' ? String(u.delta) + ' ' + markdownText(u.unit === 'percentage_points' ? '百分点' : (u.unitLabel || u.unit)) : (u.status === 'unknown' ? '未记录' : (u.status === 'reset' ? '窗口已重置，不可比较' : '窗口不可比'))),
        '- 备注：' + markdownText(t.notes || '无'), '');
    });
    return out.join('\n');
  }
  function parseMoney(v) {
    var s = String(v).trim(); if (!/^\d+(?:\.\d{1,2})?$/.test(s)) return null;
    var cents = Math.round(Number(s) * 100); return Number.isSafeInteger(cents) && cents <= MAX_CENTS ? cents : null;
  }
  var api = {
    VERSION: VERSION,
    MAX_TASKS: MAX_TASKS,
    MAX_IMPORT_BYTES: MAX_IMPORT_BYTES,
    OUTCOMES: OUTCOMES,
    USAGE_UNITS: USAGE_UNITS,
    CURRENCIES: CURRENCIES,
    emptyState: emptyState,
    validDate: validDate,
    generateTaskId: generateTaskId,
    cleanTask: cleanTask,
    validateApi: validateApi,
    validateWage: validateWage,
    validateUsage: validateUsage,
    validateTask: validateTask,
    validateState: validateState,
    validateImport: validateImport,
    summarize: summarize,
    usageDelta: usageDelta,
    csvSafe: csvSafe,
    markdownText: markdownText,
    exportCsv: exportCsv,
    exportMarkdown: exportMarkdown,
    parseMoney: parseMoney,
    median: median
  };
  root.TaskEffortCore = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
