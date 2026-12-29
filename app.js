(function () {
  'use strict';
  var C = globalThis.TaskEffortCore;
  var KEY = 'taskEffortLedger.v1';
  var RECOVERY_PREFIX = 'taskEffortLedger.corruptBackup.v1.';
  var DRAFT_KEY = 'taskEffortLedger.draft.v1';
  var LANG_KEY = 'taskEffortLedger.lang.v1';
  var THEME_KEY = 'taskEffortLedger.theme.v1';
  var win = typeof window !== 'undefined' ? window : null;
  var nav = typeof navigator !== 'undefined' ? navigator : null;
  var docEl = document.documentElement || null;

  var state = C.emptyState();
  var editingId = null;
  var draftTaskId = null;
  var pendingImport = null;
  var importSequence = 0;
  var activeReader = null;
  var pendingAction = null;
  var dirty = false;
  var corruptRaw = null;
  var flashTimer = null;
  var isLoading = false;
  var loadingCancelFn = null;
  var lastFocusBeforeDialog = null;
  var lastClearedDraft = null;
  var isComposingForm = false;
  var isComposingSearch = false;
  var searchQuery = '';
  var currentPage = 1;
  var currentLang = 'zh';
  var currentTheme = 'light';
  var lastStorageBlocked = false;

  var I18N = {
    zh: {
      skipToMain: '跳到主要内容',
      kicker: '本机记录 · 不联网',
      appTitle: 'AI 单任务投入账本',
      heroLead: '把人工时间、返工、API 费用和订阅额度分开记录。第一步：新增一个已做过的任务，写清可观察的验收条件。',
      offlineOn: '离线模式 · 100% 本机运行正常',
      offlineLocal: '本机离线架构 · 零网络请求',
      themeToDark: '深色模式',
      themeToLight: '浅色模式',
      loadSample: '载入合成示例',
      exportJson: '导出 JSON 备份',
      importJson: '导入 JSON 备份',
      clearAll: '清空全部任务',
      loadingDefault: '处理中，请稍候…',
      loadingImport: '正在读取并校验 JSON 备份…',
      loadingExport: '正在生成导出文件…',
      cancelOperation: '取消操作',
      sampleBanner: '账本中含合成示例。每条任务会单独标记身份，导出文件会保留该标记。',
      exportCorrupt: '下载损坏的原始存储文本',
      exportRecovery: '导出当前内存与有效草稿 JSON 备份',
      draftRestored: '检测到上次未提交的表单草稿（部分完成），已自动恢复。',
      discardDraft: '丢弃草稿',
      undoReset: '撤销刚才的表单重置',
      confirmYes: '确认',
      confirmNo: '取消',
      importHeading: '确认导入 JSON 备份',
      importConfirm: '确认替换当前数据',
      importCancel: '取消导入',
      statTasksLabel: '本人 / 全部任务',
      statTasksHint: '合成示例不进入指标',
      statPassedLabel: '本人记录验收通过',
      statPassedHint: '结果为“通过”',
      statUnknownLabel: '本人记录 API 费用未知',
      statUnknownHint: '未知不会按 0 计算',
      statMinutesLabel: '本人记录总分钟',
      statMinutesHint: '工作 + 返工',
      formTitleAdd: '新增任务',
      formTitleEdit: '编辑任务',
      formSubtitle: '返工分钟只填修复、重做和复验，不要重复计入工作分钟。',
      resetForm: '重置表单',
      fieldName: '任务名',
      fieldType: '任务类型',
      placeholderType: '例如：HTML 交付',
      fieldDate: '日期',
      fieldModel: '使用的模型',
      fieldAcceptance: '可观察的验收条件',
      fieldOutcome: '结果',
      outcomePending: '待验收',
      outcomePassed: '通过',
      outcomeFailed: '未通过',
      fieldWorkMinutes: '工作分钟',
      fieldReworkMinutes: '返工分钟',
      legendApi: 'API 费用',
      hintApi: '没有账单或无法确认时选“未知”。未知不会被计为 0。',
      checkApiKnown: '我知道这项任务的 API 费用',
      fieldApiAmount: '费用金额',
      fieldCurrency: '币种',
      legendUsage: '订阅额度观察',
      hintUsage: '只记录页面显示的前后值。百分点、token、请求数和金额不是同一种单位，账本不会自动换算。',
      checkUsageKnown: '我记录了同一额度窗口的前后值',
      fieldUsageUnit: '单位',
      unitPct: '百分点',
      unitTokens: 'token',
      unitRequests: '请求数',
      unitCredits: '额度点数',
      unitMinutes: '分钟',
      unitOther: '其他',
      fieldUnitLabel: '自定义单位',
      fieldUsageBefore: '观察前',
      fieldUsageAfter: '观察后',
      fieldWindowLabel: '额度窗口',
      placeholderWindow: '例如：2026-10-29 当日窗口',
      checkComparable: '前后值来自可比较的同一窗口',
      checkReset: '观察期间窗口发生重置',
      legendWage: '人工成本估算（可选）',
      hintWage: '时薪必须由你明确填写。账本只计算同币种金额，不自动换汇。',
      checkWageKnown: '使用人工时薪估算',
      fieldWageAmount: '时薪金额',
      fieldNotes: '备注',
      dirtyNote: '表单有未保存内容（已自动暂存本会话草稿）。导入、载入示例和导出前请先保存或重置。',
      saveTask: '保存任务',
      saveEdit: '保存修改',
      cancelEdit: '取消编辑',
      recordsTitle: '任务记录',
      recordsSubtitle: '筛选、搜索与分页只改变屏幕显示，不改变导出内容。',
      resetFilters: '重置筛选',
      searchLabel: '搜索任务',
      searchPlaceholder: '按名称、类型、模型、验收条件或备注搜索…',
      filterOutcome: '筛选结果',
      filterAll: '全部',
      filterType: '任务类型',
      filterAllTypes: '全部类型',
      filterModel: '模型',
      filterAllModels: '全部模型',
      sortBy: '排序',
      sortDateDesc: '日期：新到旧',
      sortDateAsc: '日期：旧到新',
      sortMinutesDesc: '总耗时：高到低',
      sortReworkDesc: '返工分钟：高到低',
      sortNameAsc: '任务名：A → Z',
      pageSizeLabel: '每页显示',
      pagePrev: '上一页',
      pageNext: '下一页',
      summaryTitle: '费用与同类任务观察',
      summaryHint: '同类任务只统计“验收通过”记录的总耗时中位数，并显示样本数。这是描述性结果，不证明 AI 造成了节省。',
      exportTitle: '导出报告',
      exportSubtitle: 'JSON 用于完整备份；CSV 用于表格分析（已防公式注入）；Markdown 保留口径、样本数和任务明细。',
      exportCsv: '导出任务明细 CSV',
      exportMd: '导出任务成本报告 Markdown',
      proBadge: '离线核心永久免费 · 可选纯数字扩展包',
      proTitle: 'AI Task Ledger Pro Companion Kit（$19 买断）',
      proDesc: '当前离线单任务账本 100% 免费、零联网、无账号限制。如需跨月基线复盘表、团队验收清单模板与提示词返工审计手册，可选购一次性纯数字下载包（无订阅）。',
      proCta: '查看 Pro 扩展包（$19）',
      footerPledge: '100% 本地浏览器运行 · 零远端请求 · 数据始终由你自己掌握。',
      footerSource: 'GitHub 开源仓库 (MIT)',
      disabledEmptyHint: '当前尚无任务记录，导出与清空按钮已禁用；请先新增任务、载入示例或导入备份。',
      disabledBusyHint: '正在执行导入或导出任务，相关按钮已暂时禁用。',
      emptyTitle: '还没有任务记录',
      emptyBody: '先记录一项刚完成的 AI 任务（含工作与返工分钟及可观察验收条件），或载入 3 条合成示例体验完整流程。',
      emptyCtaNew: '新增第一条任务',
      emptyFilteredTitle: '当前筛选或搜索没有匹配任务',
      emptyFilteredBody: '试试调整关键词、结果、类型或模型条件，导出仍会包含全部已保存记录。',
      editBtn: '编辑',
      deleteBtn: '删除',
      identitySynthetic: '合成示例',
      identityReal: '本人记录',
      labelIdentity: '身份',
      labelModel: '模型',
      labelMinutes: '工作 / 返工',
      labelApi: 'API 费用',
      labelWage: '人工时薪',
      minuteUnit: '分钟',
      unknownApiText: '未知（未计为 0）',
      acceptancePrefix: '验收条件：',
      notesPrefix: '备注：',
      usagePrefix: '订阅额度：',
      usageWindowPrefix: '；窗口：',
      usageNoConvert: '。此数值不换算成金额。',
      usageReset: '窗口已重置，不比较',
      usageIncomparable: '窗口不可比，不比较',
      partialPrefix: '部分字段未填：',
      partialApi: 'API 费用',
      partialWage: '人工时薪',
      partialUsage: '订阅额度',
      summaryCostTitle: '费用汇总（按币种分开）',
      summaryNoApi: '没有已知 API 费用；未知项保持未知。',
      summaryHumanPrefix: '人工估算 ',
      summaryCompTitle: '同类任务通过样本',
      summaryNoComp: '还没有可比较记录。',
      summaryUnavailable: '无法计算',
      statusSaved: '任务已保存到浏览器。',
      statusMemoryOnly: '任务仅保留在当前页面内存，请立即导出恢复 JSON。',
      statusDeleted: '已删除任务。',
      statusSampleLoaded: '已载入合成示例。',
      statusCleared: '已清空全部任务。',
      statusImported: '导入完成。',
      statusImportCancelled: '已取消导入读取。',
      statusResetDone: '已重置表单。',
      statusUndoDone: '已恢复刚才重置的表单草稿。',
      errDirty: '表单有未保存内容。请先保存或重置表单。',
      errImportTooLarge: '导入失败：文件超过 10 MB 上限，当前数据保持不变。',
      errImportRead: '导入失败：无法读取所选文件，请重新选择。',
      errPermissionDenied: '浏览器存储权限不足（无权限访问 localStorage，可能处于隐私/沙盒模式）。当前页面继续在内存中运行，请及时导出 JSON 备份。',
      confirmDiscardEdit: '当前编辑内容尚未保存，确认放弃修改并退出编辑？',
      todayBannerPrefix: '基准日 ',
      todayBannerSuffix: '（由地址参数固定）',
      docTitle: 'AI 单任务投入账本 · AI Task Ledger',
      ariaInterfaceSettings: '界面设置',
      ariaLangToggle: '切换中英文界面',
      ariaDataActions: '数据操作',
      ariaLedgerStats: '账本总览',
      ariaFilterBar: '任务搜索、筛选与分页',
      ariaPagination: '任务分页导航',
      ariaFooterLinks: '项目与联系链接'
    },
    en: {
      skipToMain: 'Skip to main content',
      kicker: 'Local-Only · Zero Network',
      appTitle: 'AI Task Ledger',
      heroLead: 'Track human work minutes, rework, API spend, and subscription quota separately. Step 1: log one completed task with observable acceptance criteria.',
      offlineOn: 'Offline Mode · 100% Local & Ready',
      offlineLocal: 'Local-Only Engine · Zero Network Requests',
      themeToDark: 'Dark Mode',
      themeToLight: 'Light Mode',
      loadSample: 'Load Sample',
      exportJson: 'Export JSON',
      importJson: 'Import JSON',
      clearAll: 'Clear All',
      loadingDefault: 'Working, please wait…',
      loadingImport: 'Reading and validating JSON backup…',
      loadingExport: 'Generating export file…',
      cancelOperation: 'Cancel',
      sampleBanner: 'Synthetic sample tasks are present. Each record keeps its own identity label in exports and is excluded from personal KPIs.',
      exportCorrupt: 'Download Raw Corrupt Storage',
      exportRecovery: 'Export In-Memory & Valid Draft JSON Backup',
      draftRestored: 'Restored an interrupted, unsaved form draft (partial) from this session.',
      discardDraft: 'Discard Draft',
      undoReset: 'Undo Form Reset',
      confirmYes: 'Confirm',
      confirmNo: 'Cancel',
      importHeading: 'Confirm JSON Backup Import',
      importConfirm: 'Confirm Replace Data',
      importCancel: 'Cancel Import',
      statTasksLabel: 'Personal / All Tasks',
      statTasksHint: 'Synthetic samples excluded',
      statPassedLabel: 'Passed Personal Tasks',
      statPassedHint: 'Outcome is "Passed"',
      statUnknownLabel: 'Unknown API Cost',
      statUnknownHint: 'Unknown is never treated as 0',
      statMinutesLabel: 'Personal Total Minutes',
      statMinutesHint: 'Work + Rework',
      formTitleAdd: 'Add Task',
      formTitleEdit: 'Edit Task',
      formSubtitle: 'Log only fixes, redos, and re-checks in Rework minutes; never double-count them in Work minutes.',
      resetForm: 'Reset Form',
      fieldName: 'Task Name',
      fieldType: 'Task Type',
      placeholderType: 'e.g. HTML Delivery',
      fieldDate: 'Date',
      fieldModel: 'Model Used',
      fieldAcceptance: 'Observable Acceptance Criteria',
      fieldOutcome: 'Outcome',
      outcomePending: 'Pending',
      outcomePassed: 'Passed',
      outcomeFailed: 'Failed',
      fieldWorkMinutes: 'Work Minutes',
      fieldReworkMinutes: 'Rework Minutes',
      legendApi: 'API Cost',
      hintApi: 'Leave unchecked when unbilled or unknown. Unknown values are never counted as 0.',
      checkApiKnown: 'I know the API cost for this task',
      fieldApiAmount: 'Cost Amount',
      fieldCurrency: 'Currency',
      legendUsage: 'Subscription Quota Observation',
      hintUsage: 'Record raw before/after readings only. Percentage points, tokens, requests, and money are never auto-converted.',
      checkUsageKnown: 'I observed before/after readings in the same quota window',
      fieldUsageUnit: 'Unit',
      unitPct: 'Percentage points',
      unitTokens: 'Tokens',
      unitRequests: 'Requests',
      unitCredits: 'Credits',
      unitMinutes: 'Minutes',
      unitOther: 'Other',
      fieldUnitLabel: 'Custom Unit',
      fieldUsageBefore: 'Before',
      fieldUsageAfter: 'After',
      fieldWindowLabel: 'Quota Window',
      placeholderWindow: 'e.g. 2026-10-29 Daily Window',
      checkComparable: 'Readings come from the same comparable window',
      checkReset: 'Quota window reset during observation',
      legendWage: 'Human Cost Estimate (Optional)',
      hintWage: 'Enter an explicit hourly rate. Totals stay separated by currency without FX conversion.',
      checkWageKnown: 'Estimate human cost with hourly rate',
      fieldWageAmount: 'Hourly Rate',
      fieldNotes: 'Notes',
      dirtyNote: 'Unsaved form draft (auto-saved for this session). Save or reset before importing, loading samples, or exporting.',
      saveTask: 'Save Task',
      saveEdit: 'Save Changes',
      cancelEdit: 'Cancel Edit',
      recordsTitle: 'Task Records',
      recordsSubtitle: 'Search, filters, sorting, and pagination only change on-screen view; exports always include all records.',
      resetFilters: 'Reset Filters',
      searchLabel: 'Search Tasks',
      searchPlaceholder: 'Search by name, type, model, criteria, or notes…',
      filterOutcome: 'Outcome',
      filterAll: 'All',
      filterType: 'Task Type',
      filterAllTypes: 'All Types',
      filterModel: 'Model',
      filterAllModels: 'All Models',
      sortBy: 'Sort By',
      sortDateDesc: 'Date: Newest First',
      sortDateAsc: 'Date: Oldest First',
      sortMinutesDesc: 'Total Minutes: High to Low',
      sortReworkDesc: 'Rework Minutes: High to Low',
      sortNameAsc: 'Task Name: A → Z',
      pageSizeLabel: 'Per Page',
      pagePrev: 'Previous',
      pageNext: 'Next',
      summaryTitle: 'Cost & Peer Task Summary',
      summaryHint: 'Peer task groups report the median total minutes of Passed tasks only with sample counts. Descriptive only; does not prove causal AI savings.',
      exportTitle: 'Export Reports',
      exportSubtitle: 'JSON for full backup; CSV for spreadsheet analysis (formula-injection safe); Markdown for methodology-aware reports.',
      exportCsv: 'Export CSV Details',
      exportMd: 'Export Markdown Report',
      proBadge: 'Free Offline Core Forever · Optional Pure-Digital Pack',
      proTitle: 'AI Task Ledger Pro Companion Kit ($19 One-Time)',
      proDesc: 'The offline core ledger stays 100% free and local forever. Want multi-month baseline review sheets, team QA checklists, and prompt-rework audit playbooks? Grab the one-time digital pack (no subscription).',
      proCta: 'Get Pro Companion Kit ($19)',
      footerPledge: '100% client-side in your browser · Zero remote requests · You own your ledger.',
      footerSource: 'GitHub Repository (MIT)',
      disabledEmptyHint: 'Export and Clear are disabled while the ledger is empty. Add a task, load sample data, or import a JSON backup.',
      disabledBusyHint: 'Data actions are temporarily disabled while an import or export is in progress.',
      emptyTitle: 'No tasks recorded yet',
      emptyBody: 'Log your first completed AI task with work/rework minutes and observable criteria, or load 3 synthetic sample tasks to inspect the workflow.',
      emptyCtaNew: 'Log First Task',
      emptyFilteredTitle: 'No tasks match your current filters',
      emptyFilteredBody: 'Adjust your search query, outcome, type, or model filter. Exports still include every saved task.',
      editBtn: 'Edit',
      deleteBtn: 'Delete',
      identitySynthetic: 'Synthetic Sample',
      identityReal: 'Personal Record',
      labelIdentity: 'Identity',
      labelModel: 'Model',
      labelMinutes: 'Work / Rework',
      labelApi: 'API Cost',
      labelWage: 'Hourly Rate',
      minuteUnit: 'min',
      unknownApiText: 'Unknown (not 0)',
      acceptancePrefix: 'Acceptance: ',
      notesPrefix: 'Notes: ',
      usagePrefix: 'Subscription quota: ',
      usageWindowPrefix: '; Window: ',
      usageNoConvert: '. Never converted to currency.',
      usageReset: 'Window reset, not comparable',
      usageIncomparable: 'Incomparable window',
      partialPrefix: 'Partial · Omitted: ',
      partialApi: 'API cost',
      partialWage: 'Hourly wage',
      partialUsage: 'Quota',
      summaryCostTitle: 'Cost Totals (Separated by Currency)',
      summaryNoApi: 'No known API costs recorded; unknown entries stay unknown.',
      summaryHumanPrefix: 'Human estimate ',
      summaryCompTitle: 'Peer Task Passed Samples',
      summaryNoComp: 'No comparable personal records yet.',
      summaryUnavailable: 'N/A',
      statusSaved: 'Task saved to browser storage.',
      statusMemoryOnly: 'Saved in memory only; storage failed. Export a recovery JSON backup now.',
      statusDeleted: 'Task deleted.',
      statusSampleLoaded: 'Synthetic sample tasks loaded.',
      statusCleared: 'All tasks cleared.',
      statusImported: 'Import complete.',
      statusImportCancelled: 'Import read cancelled.',
      statusResetDone: 'Form reset.',
      statusUndoDone: 'Restored cleared form draft.',
      errDirty: 'Form has unsaved changes. Save or reset the form first.',
      errImportTooLarge: 'Import failed: file exceeds the 10 MB limit. Existing data was not changed.',
      errImportRead: 'Import failed: could not read the selected file. Please try again.',
      errPermissionDenied: 'Storage permission denied (localStorage blocked by browser privacy or sandbox policy). The app continues safely in memory — export a JSON backup to keep your work.',
      confirmDiscardEdit: 'You have unsaved edits. Discard changes and cancel editing?',
      todayBannerPrefix: 'Reference date ',
      todayBannerSuffix: ' (pinned via URL parameter)',
      docTitle: 'AI Task Ledger — Offline AI Task Effort, Cost & Quota Tracker',
      ariaInterfaceSettings: 'Interface settings',
      ariaLangToggle: 'Switch interface language between English and Chinese',
      ariaDataActions: 'Data actions',
      ariaLedgerStats: 'Ledger overview',
      ariaFilterBar: 'Task search, filters, sorting, and pagination',
      ariaPagination: 'Task pagination',
      ariaFooterLinks: 'Project and contact links'
    }
  };

  function tr(key) {
    var dict = I18N[currentLang] || I18N.zh;
    return dict[key] !== undefined ? dict[key] : (I18N.zh[key] || key);
  }

  function $(id) { return document.getElementById(id); }
  function setAttr(node, name, value) {
    if (node && typeof node.setAttribute === 'function') node.setAttribute(name, value);
  }
  function removeAttr(node, name) {
    if (node && typeof node.removeAttribute === 'function') node.removeAttribute(name);
  }
  function toggleClass(node, cls, on) {
    if (!node) return;
    if (node.classList && typeof node.classList.toggle === 'function') {
      node.classList.toggle(cls, !!on);
    }
  }
  function queryAll(selector) {
    return typeof document.querySelectorAll === 'function' ? Array.from(document.querySelectorAll(selector)) : [];
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function isPermissionDeniedError(e) {
    if (!e) return false;
    var name = String(e.name || '');
    var msg = String(e.message || '');
    if (name === 'SecurityError') return true;
    return /security\s*error|permission[\s_-]?denied|access is denied|storage.*denied|operation is insecure/i.test(msg);
  }

  function getSessionStorage() {
    try {
      return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
    } catch (e) {
      return null;
    }
  }

  function safeStorageGet(key) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function safeStorageSet(key, val) {
    try {
      localStorage.setItem(key, val);
      return true;
    } catch (e) {
      return false;
    }
  }

  function today() {
    var q = new URLSearchParams(location.search).get('today');
    if (q && C.validDate(q)) {
      $('today-banner').textContent = tr('todayBannerPrefix') + q + tr('todayBannerSuffix');
      $('today-banner').hidden = false;
      return q;
    }
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function showPermissionDenied(msg) {
    lastStorageBlocked = true;
    $('permission-denied-text').textContent = msg || tr('errPermissionDenied');
    $('permission-denied-banner').hidden = false;
    if (corruptRaw === null) $('storage-warning').hidden = true;
  }

  function warnStorage(msg) {
    $('storage-warning-text').textContent = msg;
    $('export-corrupt').hidden = corruptRaw === null;
    $('storage-warning').hidden = false;
  }

  function clearStorageBanners() {
    lastStorageBlocked = false;
    $('permission-denied-banner').hidden = true;
    $('storage-warning').hidden = true;
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return;
      var v = C.validateImport(raw, currentLang);
      if (!v.ok) {
        corruptRaw = raw;
        throw new Error(v.error);
      }
      state = v.data;
    } catch (e) {
      if (isPermissionDeniedError(e)) {
        showPermissionDenied(tr('errPermissionDenied'));
      } else {
        warnStorage(currentLang === 'en'
          ? ('Saved browser data could not be read: ' + e.message + '. Current in-memory data can still be exported.')
          : ('浏览器中的已保存数据无法读取：' + e.message + '。当前内存数据仍可导出。'));
      }
    }
  }

  function syncSynthetic() {
    state.synthetic = state.tasks.some(function (t) { return t.synthetic === true; });
  }

  function save() {
    syncSynthetic();
    try {
      if (corruptRaw !== null) localStorage.setItem(RECOVERY_PREFIX + Date.now(), corruptRaw);
      localStorage.setItem(KEY, JSON.stringify(state));
      corruptRaw = null;
      clearStorageBanners();
      return true;
    } catch (e) {
      if (isPermissionDeniedError(e)) {
        showPermissionDenied(tr('errPermissionDenied'));
      } else {
        warnStorage(currentLang === 'en'
          ? ('Save failed: ' + e.message + '. Export a JSON backup immediately; valid in-memory data will be exported cleanly.')
          : ('保存失败：' + e.message + '。请立即导出 JSON 备份；当前内存中的有效数据仍会完整导出。'));
      }
      return false;
    }
  }

  function flash(msg, kind) {
    if (flashTimer !== null && typeof clearTimeout === 'function') {
      clearTimeout(flashTimer);
      flashTimer = null;
    }
    var statusEl = $('status');
    statusEl.textContent = msg;
    statusEl.className = kind === 'error' ? 'banner danger' : 'banner';
    statusEl.hidden = false;
    flashTimer = setTimeout(function () {
      statusEl.hidden = true;
      flashTimer = null;
    }, 4000);
  }

  function setLoading(active, text, onCancel) {
    isLoading = !!active;
    loadingCancelFn = active && typeof onCancel === 'function' ? onCancel : null;
    $('loading-text').textContent = text || tr('loadingDefault');
    $('cancel-loading').hidden = !loadingCancelFn;
    $('loading-indicator').hidden = !isLoading;
    setAttr($('loading-indicator'), 'aria-busy', isLoading ? 'true' : 'false');
    setAttr($('task-list'), 'aria-busy', isLoading ? 'true' : 'false');
    updateDisabledStates();
  }

  function updateDisabledStates() {
    var empty = state.tasks.length === 0;
    var disableData = empty || isLoading;
    ['export-json', 'clear-all', 'export-csv', 'export-md'].forEach(function (id) {
      var btn = $(id);
      btn.disabled = disableData;
      setAttr(btn, 'aria-disabled', disableData ? 'true' : 'false');
    });
    ['load-sample', 'pick-import'].forEach(function (id) {
      var btn = $(id);
      btn.disabled = isLoading;
      setAttr(btn, 'aria-disabled', isLoading ? 'true' : 'false');
    });
    var reason = isLoading ? tr('disabledBusyHint') : (empty ? tr('disabledEmptyHint') : '');
    $('toolbar-disabled-hint').textContent = reason;
    $('toolbar-disabled-hint').hidden = !reason;
    $('export-disabled-hint').textContent = reason;
    $('export-disabled-hint').hidden = !reason;
  }

  function updateOfflineBadge() {
    var offline = nav && nav.onLine === false;
    var badge = $('offline-badge');
    badge.textContent = offline ? tr('offlineOn') : tr('offlineLocal');
    toggleClass(badge, 'is-offline', offline);
  }

  function captureFormSnapshot() {
    return {
      editingId: editingId,
      name: $('name').value,
      type: $('type').value,
      date: $('date').value,
      model: $('model').value,
      acceptance: $('acceptance').value,
      outcome: $('outcome').value,
      workMinutes: $('work-minutes').value,
      reworkMinutes: $('rework-minutes').value,
      apiKnown: $('api-known').checked,
      apiAmount: $('api-amount').value,
      apiCurrency: $('api-currency').value,
      usageKnown: $('usage-known').checked,
      usageUnit: $('usage-unit').value,
      unitLabel: $('unit-label').value,
      usageBefore: $('usage-before').value,
      usageAfter: $('usage-after').value,
      windowLabel: $('window-label').value,
      usageComparable: $('usage-comparable').checked,
      usageReset: $('usage-reset').checked,
      wageKnown: $('wage-known').checked,
      wageAmount: $('wage-amount').value,
      wageCurrency: $('wage-currency').value,
      notes: $('notes').value
    };
  }

  function applyFormSnapshot(snap) {
    editingId = snap.editingId || null;
    $('name').value = snap.name || '';
    $('type').value = snap.type || '';
    $('date').value = snap.date || today();
    $('model').value = snap.model || '';
    $('acceptance').value = snap.acceptance || '';
    $('outcome').value = snap.outcome || 'pending';
    $('work-minutes').value = snap.workMinutes !== undefined ? String(snap.workMinutes) : '0';
    $('rework-minutes').value = snap.reworkMinutes !== undefined ? String(snap.reworkMinutes) : '0';
    $('api-known').checked = !!snap.apiKnown;
    $('api-amount').value = snap.apiAmount || '';
    $('api-currency').value = snap.apiCurrency || 'USD';
    $('usage-known').checked = !!snap.usageKnown;
    $('usage-unit').value = snap.usageUnit || 'percentage_points';
    $('unit-label').value = snap.unitLabel || '';
    $('usage-before').value = snap.usageBefore || '';
    $('usage-after').value = snap.usageAfter || '';
    $('window-label').value = snap.windowLabel || '';
    $('usage-comparable').checked = snap.usageComparable !== false;
    $('usage-reset').checked = !!snap.usageReset;
    $('wage-known').checked = !!snap.wageKnown;
    $('wage-amount').value = snap.wageAmount || '';
    $('wage-currency').value = snap.wageCurrency || 'USD';
    $('notes').value = snap.notes || '';
    toggleFields();
    $('form-title').textContent = editingId ? tr('formTitleEdit') : tr('formTitleAdd');
    $('save-task').textContent = editingId ? tr('saveEdit') : tr('saveTask');
    $('cancel-edit').hidden = !editingId;
  }

  function persistDraft() {
    var ss = getSessionStorage();
    if (!ss) return;
    try {
      if (!dirty) {
        ss.removeItem(DRAFT_KEY);
      } else {
        ss.setItem(DRAFT_KEY, JSON.stringify(captureFormSnapshot()));
      }
    } catch (e) {
      if (isPermissionDeniedError(e)) showPermissionDenied(tr('errPermissionDenied'));
    }
  }

  function restoreDraftIfAny() {
    var ss = getSessionStorage();
    if (!ss) return;
    try {
      var raw = ss.getItem(DRAFT_KEY);
      if (!raw) return;
      var snap = JSON.parse(raw);
      if (!snap || typeof snap !== 'object') return;
      var hasContent = Boolean((snap.name && snap.name.trim()) || (snap.type && snap.type.trim()) ||
        (snap.model && snap.model.trim()) || (snap.acceptance && snap.acceptance.trim()) || (snap.notes && snap.notes.trim()));
      if (!hasContent) {
        ss.removeItem(DRAFT_KEY);
        return;
      }
      applyFormSnapshot(snap);
      dirty = true;
      $('dirty-note').hidden = false;
      $('draft-restored-banner').hidden = false;
    } catch (e) {
      // Ignore corrupt session draft safely
    }
  }

  function setDirty(v, skipDraftPersist) {
    dirty = v;
    $('dirty-note').hidden = !v;
    if (!v) $('draft-restored-banner').hidden = true;
    if (!skipDraftPersist) persistDraft();
  }

  function money(cents) { return (cents / 100).toFixed(2); }
  function unitName(u) {
    var map = {
      percentage_points: tr('unitPct'),
      tokens: tr('unitTokens'),
      requests: tr('unitRequests'),
      credits: tr('unitCredits'),
      minutes: tr('unitMinutes'),
      other: u.unitLabel
    };
    return map[u.unit] || u.unit;
  }
  function outcomeName(x) {
    return { pending: tr('outcomePending'), passed: tr('outcomePassed'), failed: tr('outcomeFailed') }[x] || x;
  }
  function requiredNumber(id) { var v = $(id).value.trim(); return v === '' ? NaN : Number(v); }
  function blockIfDirty() { if (!dirty) return false; showError(tr('errDirty')); return true; }
  function showError(msg) { $('form-error').textContent = msg; $('form-error').hidden = false; $('form-error').focus(); }
  function hideError() { $('form-error').hidden = true; }

  function openDialog(panelId, focusId) {
    if (document.activeElement && document.activeElement !== document.body) {
      lastFocusBeforeDialog = document.activeElement;
    }
    $(panelId).hidden = false;
    $(focusId).focus();
  }

  function restoreDialogFocus() {
    var target = lastFocusBeforeDialog;
    lastFocusBeforeDialog = null;
    if (target && typeof target.focus === 'function' && (target.isConnected === undefined || target.isConnected)) {
      target.focus();
    }
  }

  function ask(text, action) {
    pendingAction = action;
    $('confirm-text').textContent = text;
    openDialog('confirm-panel', 'confirm-yes');
  }
  function closeAsk() {
    var wasOpen = !$('confirm-panel').hidden;
    pendingAction = null;
    $('confirm-panel').hidden = true;
    if (wasOpen) restoreDialogFocus();
  }

  function cancelImport() {
    var wasOpen = !$('import-panel').hidden;
    importSequence++;
    pendingImport = null;
    if (activeReader) {
      var readerToAbort = activeReader;
      activeReader = null;
      if (typeof readerToAbort.abort === 'function') {
        try { readerToAbort.abort(); } catch (e) {}
      }
    }
    if (isLoading) setLoading(false);
    $('import-panel').hidden = true;
    if (wasOpen) restoreDialogFocus();
  }

  function download(name, content, type) {
    setLoading(true, tr('loadingExport'));
    try {
      var a = document.createElement('a');
      var url = URL.createObjectURL(new Blob([content], { type: type }));
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 0);
    } finally {
      setLoading(false);
    }
  }

  function syncDynamicFilterSelects() {
    var typeSel = $('filter-type');
    var modelSel = $('filter-model');
    var prevType = typeSel.value || 'all';
    var prevModel = modelSel.value || 'all';
    var types = Array.from(new Set(state.tasks.map(function (t) { return t.type; }))).sort(function (a, b) {
      return a.localeCompare(b, currentLang === 'en' ? 'en' : 'zh-CN');
    });
    var models = Array.from(new Set(state.tasks.map(function (t) { return t.model; }))).sort(function (a, b) {
      return a.localeCompare(b, currentLang === 'en' ? 'en' : 'zh-CN');
    });

    typeSel.replaceChildren();
    var allTypeOpt = el('option', '', tr('filterAllTypes'));
    allTypeOpt.value = 'all';
    typeSel.appendChild(allTypeOpt);
    types.forEach(function (tp) {
      var o = el('option', '', tp);
      o.value = tp;
      typeSel.appendChild(o);
    });
    typeSel.value = types.indexOf(prevType) >= 0 ? prevType : 'all';

    modelSel.replaceChildren();
    var allModelOpt = el('option', '', tr('filterAllModels'));
    allModelOpt.value = 'all';
    modelSel.appendChild(allModelOpt);
    models.forEach(function (m) {
      var o = el('option', '', m);
      o.value = m;
      modelSel.appendChild(o);
    });
    modelSel.value = models.indexOf(prevModel) >= 0 ? prevModel : 'all';
  }

  function getFilteredSortedTasks() {
    var outcomeFilter = $('filter').value || 'all';
    var typeFilter = $('filter-type').value || 'all';
    var modelFilter = $('filter-model').value || 'all';
    var sortBy = $('sort-by').value || 'date_desc';
    var q = searchQuery.trim().toLowerCase();

    var filtered = state.tasks.filter(function (t) {
      if (outcomeFilter !== 'all' && t.outcome !== outcomeFilter) return false;
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (modelFilter !== 'all' && t.model !== modelFilter) return false;
      if (q) {
        var hay = (t.name + ' ' + t.type + ' ' + t.model + ' ' + t.acceptance + ' ' + (t.notes || '')).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });

    return filtered.slice().sort(function (a, b) {
      if (sortBy === 'date_asc') return a.date.localeCompare(b.date) || a.id.localeCompare(b.id);
      if (sortBy === 'minutes_desc') return (b.workMinutes + b.reworkMinutes) - (a.workMinutes + a.reworkMinutes) || b.date.localeCompare(a.date);
      if (sortBy === 'rework_desc') return b.reworkMinutes - a.reworkMinutes || b.date.localeCompare(a.date);
      if (sortBy === 'name_asc') return a.name.localeCompare(b.name, currentLang === 'en' ? 'en' : 'zh-CN');
      return b.date.localeCompare(a.date) || b.id.localeCompare(a.id);
    });
  }

  function hasActiveFilters() {
    var outcomeFilter = $('filter').value || 'all';
    var typeFilter = $('filter-type').value || 'all';
    var modelFilter = $('filter-model').value || 'all';
    return outcomeFilter !== 'all' || typeFilter !== 'all' || modelFilter !== 'all' || searchQuery.trim() !== '';
  }

  function resetAllFilters() {
    searchQuery = '';
    $('search-input').value = '';
    $('filter').value = 'all';
    $('filter-type').value = 'all';
    $('filter-model').value = 'all';
    currentPage = 1;
    renderListOnly();
  }

  function renderListOnly() {
    var list = $('task-list');
    var filtered = getFilteredSortedTasks();
    var pageSize = parseInt($('page-size').value, 10) || 25;
    var totalFiltered = filtered.length;
    var totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;

    var startIdx = (currentPage - 1) * pageSize;
    var pageItems = filtered.slice(startIdx, startIdx + pageSize);

    $('reset-filters').hidden = !hasActiveFilters();

    if (totalFiltered === 0) {
      $('list-meta').textContent = state.tasks.length === 0
        ? (currentLang === 'en' ? '0 tasks in ledger' : '账本共 0 条任务')
        : (currentLang === 'en' ? ('0 matching of ' + state.tasks.length + ' total tasks') : ('匹配 0 条 / 共 ' + state.tasks.length + ' 条任务'));
      $('pagination-bar').hidden = true;
    } else {
      var from = startIdx + 1;
      var to = startIdx + pageItems.length;
      $('list-meta').textContent = currentLang === 'en'
        ? ('Showing ' + from + '–' + to + ' of ' + totalFiltered + ' matching (' + state.tasks.length + ' total)')
        : ('显示第 ' + from + '–' + to + ' 条，共匹配 ' + totalFiltered + ' 条（总计 ' + state.tasks.length + ' 条）');
      $('pagination-bar').hidden = totalPages <= 1;
      $('page-info').textContent = currentLang === 'en'
        ? ('Page ' + currentPage + ' / ' + totalPages)
        : ('第 ' + currentPage + ' / ' + totalPages + ' 页');
      $('page-prev').disabled = currentPage <= 1;
      $('page-next').disabled = currentPage >= totalPages;
    }

    list.replaceChildren();
    if (!pageItems.length) {
      var emptyBox = el('div', 'empty-state');
      if (state.tasks.length === 0) {
        emptyBox.append(el('h3', '', tr('emptyTitle')), el('p', '', tr('emptyBody')));
        var ctaRow = el('div', 'actions');
        var newBtn = el('button', '', tr('emptyCtaNew'));
        newBtn.type = 'button';
        newBtn.addEventListener('click', function () {
          $('name').focus();
          if (typeof $('form-title').scrollIntoView === 'function') $('form-title').scrollIntoView({ behavior: 'smooth' });
        });
        var sampleBtn = el('button', '', tr('loadSample'));
        sampleBtn.type = 'button';
        sampleBtn.addEventListener('click', triggerLoadSample);
        ctaRow.append(newBtn, sampleBtn);
        emptyBox.appendChild(ctaRow);
      } else {
        emptyBox.append(el('h3', '', tr('emptyFilteredTitle')), el('p', '', tr('emptyFilteredBody')));
        var resetRow = el('div', 'actions');
        var clearFilterBtn = el('button', '', tr('resetFilters'));
        clearFilterBtn.type = 'button';
        clearFilterBtn.addEventListener('click', resetAllFilters);
        resetRow.appendChild(clearFilterBtn);
        emptyBox.appendChild(resetRow);
      }
      list.appendChild(emptyBox);
      return;
    }

    var cards = pageItems.map(function (t) { return taskCard(t); });
    cards.forEach(function (card) { list.appendChild(card); });
  }

  function render() {
    var s = C.summarize(state);
    $('stat-tasks').textContent = s.realTasks + ' / ' + s.tasks;
    $('stat-passed').textContent = String(s.passed);
    $('stat-unknown').textContent = String(s.unknownApi);
    $('stat-minutes').textContent = String(state.tasks.filter(function (t) { return !t.synthetic; }).reduce(function (n, t) {
      return n + t.workMinutes + t.reworkMinutes;
    }, 0));
    $('sample-banner').hidden = !state.synthetic;
    syncDynamicFilterSelects();
    renderListOnly();
    renderSummary(s);
    updateDisabledStates();
  }

  function taskCard(t) {
    var a = el('article', 'task');
    var h = el('header');
    var title = el('div');
    title.append(el('h3', '', t.name), el('span', 'hint', t.date + ' · ' + t.type + ' · ' + outcomeName(t.outcome)));

    var badgeRow = el('div', 'badge-row');
    if (t.synthetic) badgeRow.appendChild(el('span', 'badge badge-synthetic', tr('identitySynthetic')));
    var outcomeBadgeCls = t.outcome === 'passed' ? 'badge badge-passed' : (t.outcome === 'failed' ? 'badge badge-failed' : 'badge');
    badgeRow.appendChild(el('span', outcomeBadgeCls, outcomeName(t.outcome)));

    var missingOptional = [];
    if (t.api === null) missingOptional.push(tr('partialApi'));
    if (t.wage === null) missingOptional.push(tr('partialWage'));
    if (t.subscriptionUsage === null) missingOptional.push(tr('partialUsage'));
    if (missingOptional.length > 0) {
      badgeRow.appendChild(el('span', 'badge badge-partial', tr('partialPrefix') + missingOptional.join(' / ')));
    }
    title.appendChild(badgeRow);
    h.appendChild(title);

    var btns = el('div', 'actions');
    var edit = el('button', '', tr('editBtn'));
    var del = el('button', 'danger', tr('deleteBtn'));
    edit.type = del.type = 'button';
    edit.addEventListener('click', function () {
      if (blockIfDirty()) return;
      fillForm(t);
    });
    del.addEventListener('click', function () {
      if (blockIfDirty()) return;
      var confirmMsg = currentLang === 'en'
        ? ('Delete "' + t.name + '"? Time, cost, and quota observations for this task will be removed.')
        : ('删除“' + t.name + '”？该任务的时间、费用和额度观察会一并删除。');
      ask(confirmMsg, function () {
        var wasEditing = editingId === t.id;
        state.tasks = state.tasks.filter(function (x) { return x.id !== t.id; });
        if (wasEditing) resetForm();
        var persisted = save();
        render();
        flash(persisted ? tr('statusDeleted') : tr('statusMemoryOnly'), persisted ? 'ok' : 'error');
      });
    });
    btns.append(edit, del);
    h.appendChild(btns);
    a.appendChild(h);

    var dl = el('dl');
    var metaRows = [
      [tr('labelIdentity'), t.synthetic ? tr('identitySynthetic') : tr('identityReal')],
      [tr('labelModel'), t.model],
      [tr('labelMinutes'), t.workMinutes + ' / ' + t.reworkMinutes + ' ' + tr('minuteUnit')],
      [tr('labelApi'), t.api ? t.api.currency + ' ' + money(t.api.amountCents) : tr('unknownApiText')]
    ];
    if (t.wage) {
      metaRows.push([tr('labelWage'), t.wage.currency + ' ' + money(t.wage.centsPerHour) + '/h']);
    }
    metaRows.forEach(function (x) {
      var d = el('div');
      d.append(el('dt', '', x[0]), el('dd', '', x[1]));
      dl.appendChild(d);
    });
    a.append(dl, el('p', 'acceptance', tr('acceptancePrefix') + t.acceptance));
    if (t.subscriptionUsage) {
      var u = C.usageDelta(t.subscriptionUsage);
      var value = u.status === 'observed'
        ? String(u.delta) + ' ' + unitName(t.subscriptionUsage)
        : (u.status === 'reset' ? tr('usageReset') : tr('usageIncomparable'));
      a.appendChild(el('p', 'hint', tr('usagePrefix') + value + tr('usageWindowPrefix') + t.subscriptionUsage.windowLabel + tr('usageNoConvert')));
    }
    if (t.notes) a.appendChild(el('p', 'hint', tr('notesPrefix') + t.notes));
    return a;
  }

  function renderSummary(s) {
    var root = $('summary');
    root.replaceChildren();
    var grid = el('div', 'summary-grid');
    var cost = el('article', 'summary-card');
    var comp = el('article', 'summary-card');

    cost.appendChild(el('h3', '', tr('summaryCostTitle')));
    if (!s.apiByCurrency.length) cost.appendChild(el('p', 'hint', tr('summaryNoApi')));
    s.apiByCurrency.forEach(function (x) { cost.appendChild(el('p', '', 'API ' + x.currency + ' ' + money(x.cents))); });
    s.humanByCurrency.forEach(function (x) { cost.appendChild(el('p', '', tr('summaryHumanPrefix') + x.currency + ' ' + money(x.cents))); });
    cost.appendChild(el('p', 'hint', currentLang === 'en'
      ? ('Personal records counted: ' + s.realTasks + ' (plus ' + s.syntheticTasks + ' synthetic excluded). Unknown API cost: ' + s.unknownApi + '; unknown hourly wage: ' + s.unknownWage + '. Known amounts stay separated by currency and unknown values are never defaulted to 0.')
      : ('以下只统计 ' + s.realTasks + ' 条本人记录；另有 ' + s.syntheticTasks + ' 条合成示例不进入指标。API 费用未知 ' + s.unknownApi + ' 项；人工时薪未知 ' + s.unknownWage + ' 项。已知金额按币种分别显示，不把未知补成 0。')));

    comp.appendChild(el('h3', '', tr('summaryCompTitle')));
    if (!s.comparisons.length) comp.appendChild(el('p', 'hint', tr('summaryNoComp')));
    s.comparisons.forEach(function (g) {
      var txt = currentLang === 'en'
        ? (g.type + ': total ' + g.total + ', passed ' + g.passed + '; passed median total minutes ' + (g.medianPassedMinutes === null ? tr('summaryUnavailable') : g.medianPassedMinutes + ' min'))
        : (g.type + '：全部 ' + g.total + ' 项，通过 ' + g.passed + ' 项；通过样本总耗时中位数 ' + (g.medianPassedMinutes === null ? tr('summaryUnavailable') : g.medianPassedMinutes + ' 分钟'));
      comp.appendChild(el('p', '', txt));
    });
    grid.append(cost, comp);
    root.appendChild(grid);
  }

  function allocateNewId() {
    if (!draftTaskId) {
      var existingIds = new Set(state.tasks.map(function (t) { return t.id; }));
      draftTaskId = typeof C.generateTaskId === 'function'
        ? C.generateTaskId(existingIds)
        : ('task_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8));
    }
    return draftTaskId;
  }

  function formValue() {
    var id = editingId || allocateNewId();
    var api = null, usage = null, wage = null;
    if ($('api-known').checked) {
      api = { amountCents: C.parseMoney($('api-amount').value), currency: $('api-currency').value.trim().toUpperCase() };
    }
    if ($('usage-known').checked) {
      usage = {
        unit: $('usage-unit').value,
        unitLabel: $('unit-label').value,
        before: requiredNumber('usage-before'),
        after: requiredNumber('usage-after'),
        windowLabel: $('window-label').value,
        comparable: $('usage-comparable').checked,
        reset: $('usage-reset').checked
      };
    }
    if ($('wage-known').checked) {
      wage = { centsPerHour: C.parseMoney($('wage-amount').value), currency: $('wage-currency').value.trim().toUpperCase() };
    }
    var existing = editingId ? state.tasks.find(function (t) { return t.id === editingId; }) : null;
    return {
      id: id,
      synthetic: existing ? existing.synthetic === true : false,
      name: $('name').value,
      type: $('type').value,
      date: $('date').value,
      model: $('model').value,
      acceptance: $('acceptance').value,
      outcome: $('outcome').value,
      workMinutes: requiredNumber('work-minutes'),
      reworkMinutes: requiredNumber('rework-minutes'),
      api: api,
      subscriptionUsage: usage,
      wage: wage,
      notes: $('notes').value
    };
  }

  function recoveryState() {
    var copy = JSON.parse(JSON.stringify(state));
    if (dirty) {
      var draft = formValue();
      var err = C.validateTask(draft, currentLang);
      if (!err) {
        var cleanedDraft = typeof C.cleanTask === 'function' ? C.cleanTask(draft) : draft;
        var i = copy.tasks.findIndex(function (t) { return t.id === cleanedDraft.id; });
        if (i >= 0) copy.tasks[i] = cleanedDraft; else copy.tasks.push(cleanedDraft);
      }
    }
    copy.synthetic = copy.tasks.some(function (t) { return t.synthetic === true; });
    var checked = C.validateState(copy, currentLang);
    return checked.ok ? checked.data : state;
  }

  function resetForm(options) {
    var opts = options || {};
    if (opts.allowUndo && dirty) {
      lastClearedDraft = captureFormSnapshot();
      $('undo-reset-btn').hidden = false;
    } else if (!opts.keepUndo) {
      lastClearedDraft = null;
      $('undo-reset-btn').hidden = true;
    }
    editingId = null;
    draftTaskId = null;
    $('task-form').reset();
    $('date').value = today();
    $('work-minutes').value = '0';
    $('rework-minutes').value = '0';
    $('api-currency').value = 'USD';
    $('wage-currency').value = 'USD';
    $('usage-comparable').checked = true;
    toggleFields();
    $('form-title').textContent = tr('formTitleAdd');
    $('save-task').textContent = tr('saveTask');
    $('cancel-edit').hidden = true;
    hideError();
    setDirty(false, !!opts.skipDraftClear);
  }

  function fillForm(t) {
    editingId = t.id;
    draftTaskId = null;
    lastClearedDraft = null;
    $('undo-reset-btn').hidden = true;
    $('name').value = t.name;
    $('type').value = t.type;
    $('date').value = t.date;
    $('model').value = t.model;
    $('acceptance').value = t.acceptance;
    $('outcome').value = t.outcome;
    $('work-minutes').value = String(t.workMinutes);
    $('rework-minutes').value = String(t.reworkMinutes);
    $('api-known').checked = !!t.api;
    if (t.api) {
      $('api-amount').value = money(t.api.amountCents);
      $('api-currency').value = t.api.currency;
    } else {
      $('api-amount').value = '';
      $('api-currency').value = 'USD';
    }
    $('usage-known').checked = !!t.subscriptionUsage;
    if (t.subscriptionUsage) {
      $('usage-unit').value = t.subscriptionUsage.unit;
      $('unit-label').value = t.subscriptionUsage.unitLabel;
      $('usage-before').value = String(t.subscriptionUsage.before);
      $('usage-after').value = String(t.subscriptionUsage.after);
      $('window-label').value = t.subscriptionUsage.windowLabel;
      $('usage-comparable').checked = t.subscriptionUsage.comparable;
      $('usage-reset').checked = t.subscriptionUsage.reset;
    } else {
      $('usage-unit').value = 'percentage_points';
      $('unit-label').value = '';
      $('usage-before').value = '';
      $('usage-after').value = '';
      $('window-label').value = '';
      $('usage-comparable').checked = true;
      $('usage-reset').checked = false;
    }
    $('wage-known').checked = !!t.wage;
    if (t.wage) {
      $('wage-amount').value = money(t.wage.centsPerHour);
      $('wage-currency').value = t.wage.currency;
    } else {
      $('wage-amount').value = '';
      $('wage-currency').value = 'USD';
    }
    $('notes').value = t.notes;
    toggleFields();
    $('form-title').textContent = tr('formTitleEdit');
    $('save-task').textContent = tr('saveEdit');
    $('cancel-edit').hidden = false;
    hideError();
    setDirty(false);
    if (typeof $('form-title').scrollIntoView === 'function') $('form-title').scrollIntoView({ behavior: 'smooth' });
  }

  function toggleFields() {
    $('api-fields').hidden = !$('api-known').checked;
    $('usage-fields').hidden = !$('usage-known').checked;
    $('wage-fields').hidden = !$('wage-known').checked;
    $('unit-label-wrap').hidden = $('usage-unit').value !== 'other';
  }

  function triggerLoadSample() {
    if (blockIfDirty()) return;
    var promptText = currentLang === 'en'
      ? ('Loading 3 synthetic sample tasks will replace your current ' + state.tasks.length + ' task(s).')
      : ('载入 3 条合成示例会替换当前 ' + state.tasks.length + ' 条任务。');
    ask(promptText, function () {
      var v = C.validateState(globalThis.TaskEffortSample, currentLang);
      if (!v.ok) {
        flash((currentLang === 'en' ? 'Sample load failed: ' : '示例载入失败：') + v.error, 'error');
        return;
      }
      state = v.data;
      currentPage = 1;
      var persisted = save();
      resetForm();
      render();
      flash(persisted ? tr('statusSampleLoaded') : tr('statusMemoryOnly'), persisted ? 'ok' : 'error');
    });
  }

  function applyTheme(theme, persist) {
    currentTheme = theme === 'dark' ? 'dark' : 'light';
    if (docEl) {
      var prevTheme = typeof docEl.getAttribute === 'function' ? docEl.getAttribute('data-theme') : null;
      if (prevTheme !== currentTheme) {
        toggleClass(docEl, 'theme-switching', true);
        setAttr(docEl, 'data-theme', currentTheme);
        if (typeof docEl.offsetHeight === 'number') void docEl.offsetHeight;
        toggleClass(docEl, 'theme-switching', false);
      }
    }
    var btn = $('theme-toggle');
    btn.textContent = currentTheme === 'dark' ? tr('themeToLight') : tr('themeToDark');
    setAttr(btn, 'aria-pressed', currentTheme === 'dark' ? 'true' : 'false');
    if (persist) safeStorageSet(THEME_KEY, currentTheme);
  }

  function applyLanguage(lang, persist) {
    currentLang = lang === 'en' ? 'en' : 'zh';
    if (docEl) setAttr(docEl, 'lang', currentLang === 'en' ? 'en' : 'zh-CN');
    if (typeof document.title === 'string') document.title = tr('docTitle');
    queryAll('[data-i18n]').forEach(function (node) {
      var key = node.getAttribute('data-i18n');
      if (key && I18N[currentLang][key] !== undefined) node.textContent = I18N[currentLang][key];
    });
    queryAll('[data-i18n-placeholder]').forEach(function (node) {
      var key = node.getAttribute('data-i18n-placeholder');
      if (key && I18N[currentLang][key] !== undefined) node.setAttribute('placeholder', I18N[currentLang][key]);
    });
    queryAll('[data-i18n-aria-label]').forEach(function (node) {
      var key = node.getAttribute('data-i18n-aria-label');
      if (key && I18N[currentLang][key] !== undefined) node.setAttribute('aria-label', I18N[currentLang][key]);
    });
    $('form-title').textContent = editingId ? tr('formTitleEdit') : tr('formTitleAdd');
    $('save-task').textContent = editingId ? tr('saveEdit') : tr('saveTask');
    $('theme-toggle').textContent = currentTheme === 'dark' ? tr('themeToLight') : tr('themeToDark');
    $('lang-toggle').textContent = currentLang === 'en' ? '中文 / EN' : 'EN / 中文';
    updateOfflineBadge();
    if (lastStorageBlocked) $('permission-denied-text').textContent = tr('errPermissionDenied');
    if (corruptRaw !== null && !$('storage-warning').hidden) {
      var recheck = C.validateImport(corruptRaw, currentLang);
      var reason = recheck.ok ? '' : recheck.error;
      $('storage-warning-text').textContent = currentLang === 'en'
        ? ('Saved browser data could not be read: ' + reason + '. Current in-memory data can still be exported.')
        : ('浏览器中的已保存数据无法读取：' + reason + '。当前内存数据仍可导出。');
    }
    today();
    render();
    if (persist) safeStorageSet(LANG_KEY, currentLang);
  }

  // Form events (with CJK IME protection)
  $('task-form').addEventListener('compositionstart', function () { isComposingForm = true; });
  $('task-form').addEventListener('compositionend', function () { isComposingForm = false; });
  $('task-form').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && (e.isComposing || isComposingForm || e.keyCode === 229)) {
      e.preventDefault();
    }
  });
  $('task-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var raw = formValue();
    var err = C.validateTask(raw, currentLang);
    if (err) {
      showError(err);
      return;
    }
    var cleaned = typeof C.cleanTask === 'function' ? C.cleanTask(raw) : raw;
    var i = state.tasks.findIndex(function (x) { return x.id === cleaned.id; });
    if (i < 0 && state.tasks.length >= C.MAX_TASKS) {
      showError(currentLang === 'en'
        ? ('Task limit of ' + C.MAX_TASKS + ' reached. Export a backup and remove old tasks first.')
        : ('任务数量已达 ' + C.MAX_TASKS + ' 条上限。请先导出备份并删除不再需要的任务。'));
      return;
    }
    if (i >= 0) state.tasks[i] = cleaned;
    else state.tasks.push(cleaned);
    var persisted = save();
    resetForm();
    render();
    flash(persisted ? tr('statusSaved') : tr('statusMemoryOnly'), persisted ? 'ok' : 'error');
  });
  $('task-form').addEventListener('input', function () {
    lastClearedDraft = null;
    $('undo-reset-btn').hidden = true;
    setDirty(true);
    toggleFields();
  });

  $('reset-form').addEventListener('click', function () {
    var hadDirty = dirty;
    resetForm({ allowUndo: hadDirty });
    if (hadDirty) flash(tr('statusResetDone'));
  });
  $('undo-reset-btn').addEventListener('click', function () {
    if (!lastClearedDraft) return;
    var snap = lastClearedDraft;
    lastClearedDraft = null;
    $('undo-reset-btn').hidden = true;
    applyFormSnapshot(snap);
    setDirty(true);
    flash(tr('statusUndoDone'));
  });
  $('discard-restored-draft').addEventListener('click', function () {
    resetForm();
  });
  $('cancel-edit').addEventListener('click', function () {
    if (dirty) {
      var discardAction = function () { resetForm(); };
      discardAction._allowWhileDirty = true;
      ask(tr('confirmDiscardEdit'), discardAction);
    } else {
      resetForm();
    }
  });

  // Search, filter, sort, pagination events (search input stays mounted outside #task-list!)
  $('search-input').addEventListener('compositionstart', function () { isComposingSearch = true; });
  $('search-input').addEventListener('compositionend', function () {
    isComposingSearch = false;
    searchQuery = $('search-input').value;
    currentPage = 1;
    renderListOnly();
  });
  $('search-input').addEventListener('input', function (e) {
    if ((e && e.isComposing) || isComposingSearch) return;
    searchQuery = $('search-input').value;
    currentPage = 1;
    renderListOnly();
  });
  $('search-input').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      if (e.isComposing || isComposingSearch || e.keyCode === 229) return;
      e.preventDefault();
      searchQuery = $('search-input').value;
      currentPage = 1;
      renderListOnly();
    }
  });
  $('filter').addEventListener('change', function () { currentPage = 1; renderListOnly(); });
  $('filter-type').addEventListener('change', function () { currentPage = 1; renderListOnly(); });
  $('filter-model').addEventListener('change', function () { currentPage = 1; renderListOnly(); });
  $('sort-by').addEventListener('change', function () { currentPage = 1; renderListOnly(); });
  $('page-size').addEventListener('change', function () { currentPage = 1; renderListOnly(); });
  $('reset-filters').addEventListener('click', resetAllFilters);
  $('page-prev').addEventListener('click', function () { if (currentPage > 1) { currentPage--; renderListOnly(); } });
  $('page-next').addEventListener('click', function () { currentPage++; renderListOnly(); });

  // Confirmation & toolbar actions
  $('confirm-yes').addEventListener('click', function () {
    var allowDirty = pendingAction && pendingAction._allowWhileDirty === true;
    if (!allowDirty && blockIfDirty()) return;
    var f = pendingAction;
    closeAsk();
    if (f) f();
  });
  $('confirm-no').addEventListener('click', closeAsk);
  $('cancel-loading').addEventListener('click', function () {
    if (typeof loadingCancelFn === 'function') loadingCancelFn();
  });

  $('load-sample').addEventListener('click', triggerLoadSample);
  $('clear-all').addEventListener('click', function () {
    if (blockIfDirty()) return;
    var msg = currentLang === 'en'
      ? ('Clear all ' + state.tasks.length + ' task(s)? Export a JSON backup first if needed.')
      : ('清空全部 ' + state.tasks.length + ' 条任务？请先导出 JSON 备份。');
    ask(msg, function () {
      state = C.emptyState();
      currentPage = 1;
      var persisted = save();
      resetForm();
      render();
      flash(persisted ? tr('statusCleared') : tr('statusMemoryOnly'), persisted ? 'ok' : 'error');
    });
  });

  $('export-json').addEventListener('click', function () {
    if (blockIfDirty()) return;
    download('ai-task-effort-ledger.json', JSON.stringify(state, null, 2), 'application/json');
  });
  $('export-csv').addEventListener('click', function () {
    if (blockIfDirty()) return;
    download('ai-task-effort-ledger.csv', C.exportCsv(state, currentLang), 'text/csv;charset=utf-8');
  });
  $('export-md').addEventListener('click', function () {
    if (blockIfDirty()) return;
    download('ai-task-effort-report.md', C.exportMarkdown(state, currentLang), 'text/markdown;charset=utf-8');
  });
  $('export-corrupt').addEventListener('click', function () {
    if (corruptRaw !== null) download('ai-task-effort-ledger-corrupt-raw.txt', corruptRaw, 'text/plain;charset=utf-8');
  });
  $('export-recovery').addEventListener('click', function () {
    download('ai-task-effort-ledger-recovery.json', JSON.stringify(recoveryState(), null, 2), 'application/json');
  });
  $('export-permission-recovery').addEventListener('click', function () {
    download('ai-task-effort-ledger-recovery.json', JSON.stringify(recoveryState(), null, 2), 'application/json');
  });

  // Import flow with <= 10MB cap, race guard, and loading/cancel support
  $('pick-import').addEventListener('click', function () {
    if (blockIfDirty()) return;
    $('import-file').click();
  });
  $('import-file').addEventListener('change', function () {
    var file = this.files[0];
    this.value = '';
    if (!file) return;
    cancelImport();
    if (blockIfDirty()) return;
    if (typeof file.size === 'number' && file.size > C.MAX_IMPORT_BYTES) {
      flash(tr('errImportTooLarge'), 'error');
      return;
    }
    var sequence = importSequence;
    var r = new FileReader();
    activeReader = r;
    setLoading(true, tr('loadingImport'), function () {
      if (sequence === importSequence) {
        cancelImport();
        flash(tr('statusImportCancelled'));
      }
    });
    r.onload = function () {
      if (sequence !== importSequence) return;
      activeReader = null;
      setLoading(false);
      var v = C.validateImport(String(r.result), currentLang);
      if (!v.ok) {
        flash((currentLang === 'en' ? 'Import failed: ' : '导入失败：') + v.error, 'error');
        return;
      }
      pendingImport = v.data;
      $('import-preview').textContent = currentLang === 'en'
        ? ('Backup contains ' + v.data.tasks.length + ' task(s) (' + (v.data.synthetic ? 'includes synthetic samples' : 'all personal records') + '). Confirming replaces your current ' + state.tasks.length + ' task(s).')
        : ('备份包含 ' + v.data.tasks.length + ' 条任务，' + (v.data.synthetic ? '其中含合成示例' : '全部为本人记录') + '。确认后会替换当前 ' + state.tasks.length + ' 条任务。');
      openDialog('import-panel', 'import-confirm');
    };
    r.onerror = r.onabort = function () {
      if (sequence === importSequence) {
        activeReader = null;
        cancelImport();
        flash(tr('errImportRead'), 'error');
      }
    };
    r.readAsText(file);
  });
  $('import-confirm').addEventListener('click', function () {
    if (!pendingImport || blockIfDirty()) return;
    state = pendingImport;
    currentPage = 1;
    cancelImport();
    var persisted = save();
    resetForm();
    render();
    flash(persisted ? tr('statusImported') : tr('statusMemoryOnly'), persisted ? 'ok' : 'error');
  });
  $('import-cancel').addEventListener('click', cancelImport);

  // Language & Theme toggles
  $('lang-toggle').addEventListener('click', function () {
    applyLanguage(currentLang === 'en' ? 'zh' : 'en', true);
  });
  $('theme-toggle').addEventListener('click', function () {
    applyTheme(currentTheme === 'dark' ? 'light' : 'dark', true);
  });

  // Global keyboard & lifecycle listeners (Escape dialogs, Tab trap, offline, beforeunload)
  if (typeof document.addEventListener === 'function') {
    document.addEventListener('keydown', function (e) {
      var confirmOpen = !$('confirm-panel').hidden;
      var importOpen = !$('import-panel').hidden;
      if (!confirmOpen && !importOpen) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        if (confirmOpen) closeAsk();
        else if (importOpen) cancelImport();
        return;
      }
      if (e.key === 'Tab') {
        var activePanel = confirmOpen ? $('confirm-panel') : $('import-panel');
        var focusables = typeof activePanel.querySelectorAll === 'function'
          ? Array.from(activePanel.querySelectorAll('button:not([disabled]):not([hidden])'))
          : [];
        if (focusables.length >= 2) {
          var first = focusables[0];
          var last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    });
  }

  if (win && typeof win.addEventListener === 'function') {
    win.addEventListener('online', updateOfflineBadge);
    win.addEventListener('offline', updateOfflineBadge);
    win.addEventListener('beforeunload', function (e) {
      if (dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
  }

  // Initialization
  (function init() {
    var qLang = new URLSearchParams(location.search).get('lang');
    var savedLang = qLang === 'en' || qLang === 'zh' ? qLang : safeStorageGet(LANG_KEY);
    if (savedLang === 'en' || savedLang === 'zh') currentLang = savedLang;
    var savedTheme = safeStorageGet(THEME_KEY);
    applyTheme(savedTheme === 'dark' ? 'dark' : 'light', false);
    load();
    resetForm({ skipDraftClear: true });
    restoreDraftIfAny();
    applyLanguage(currentLang, false);
  })();
})();
