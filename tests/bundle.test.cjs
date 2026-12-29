const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

function normalizeNewlines(s) {
  return s.replace(/\r\n/g, '\n');
}

function extractBareScripts(html) {
  return Array.from(html.matchAll(/<script>\s*([\s\S]*?)<\/script>/g), m => m[1].trim());
}

function extractJsonLd(html) {
  return Array.from(html.matchAll(/<script\s+type="application\/ld\+json">\s*([\s\S]*?)<\/script>/g), m => m[1].trim());
}

function extractStyle(html) {
  const matches = Array.from(html.matchAll(/<style>\s*([\s\S]*?)<\/style>/g), m => m[1].trim());
  assert.equal(matches.length, 1, 'Expected exactly one inline <style> block');
  return matches[0];
}

function extractBodyWithoutScripts(html) {
  const bodyMatch = html.match(/<body>([\s\S]*?)<\/body>/);
  assert.ok(bodyMatch, 'Expected <body> element');
  return bodyMatch[1]
    .replace(/<script\s+src="[^"]+"><\/script>/g, '')
    .replace(/<script>[\s\S]*?<\/script>/g, '')
    .trim();
}

test('单文件入口嵌入的脚本与源码一致', () => {
  const bundle = normalizeNewlines(fs.readFileSync(path.join(root, '单文件入口.html'), 'utf8'));
  const scripts = extractBareScripts(bundle);
  assert.equal(scripts.length, 3);
  ['core.js', 'sample-data.js', 'app.js'].forEach((name, i) => {
    assert.equal(scripts[i], normalizeNewlines(fs.readFileSync(path.join(root, name), 'utf8')).trim(), name);
  });
});

test('standalone.html 与 单文件入口.html 字节完全一致且无外链资源', () => {
  const standalone = normalizeNewlines(fs.readFileSync(path.join(root, 'standalone.html'), 'utf8'));
  const legacy = normalizeNewlines(fs.readFileSync(path.join(root, '单文件入口.html'), 'utf8'));
  assert.equal(standalone, legacy, 'standalone.html and 单文件入口.html must be byte-identical');
  assert.equal(/<link\s+[^>]*rel="stylesheet"/i.test(standalone), false, 'Bundle must not link external stylesheets');
  assert.equal(/<script\s+[^>]*src=/i.test(standalone), false, 'Bundle must not load external scripts');
  assert.ok(Buffer.byteLength(standalone, 'utf8') < 512 * 1024, 'Bundle should stay well under 512 KiB');
});

test('index.html、standalone.html、单文件入口.html 的样式、HTML 主体、JSON-LD 与脚本完全一致', () => {
  const indexHtml = normalizeNewlines(fs.readFileSync(path.join(root, 'index.html'), 'utf8'));
  const expectedCss = normalizeNewlines(fs.readFileSync(path.join(root, 'styles.css'), 'utf8')).trim();
  const expectedBody = extractBodyWithoutScripts(indexHtml);
  const expectedJsonLd = extractJsonLd(indexHtml);
  assert.equal(expectedJsonLd.length, 2, 'index.html should contain SoftwareApplication + FAQPage JSON-LD');
  expectedJsonLd.forEach(raw => assert.doesNotThrow(() => JSON.parse(raw)));

  for (const target of ['standalone.html', '单文件入口.html']) {
    const html = normalizeNewlines(fs.readFileSync(path.join(root, target), 'utf8'));
    assert.equal(extractStyle(html), expectedCss, `${target} inline <style> must match styles.css`);
    assert.equal(extractBodyWithoutScripts(html), expectedBody, `${target} <body> HTML must match index.html`);
    assert.deepEqual(extractJsonLd(html), expectedJsonLd, `${target} JSON-LD must match index.html`);

    const scripts = extractBareScripts(html);
    assert.equal(scripts.length, 3, `${target} must embed 3 bare <script> blocks`);
    ['core.js', 'sample-data.js', 'app.js'].forEach((name, i) => {
      assert.equal(scripts[i], normalizeNewlines(fs.readFileSync(path.join(root, name), 'utf8')).trim(), `${target}:${name}`);
    });
  }
});

test('首屏同步主题初始化脚本位于样式之前，且三入口完全一致、无硬编码 light 闪白属性', () => {
  const indexHtml = normalizeNewlines(fs.readFileSync(path.join(root, 'index.html'), 'utf8'));
  const themeInitRe = /<script\s+id="theme-init">([\s\S]*?)<\/script>/;
  const indexMatch = indexHtml.match(themeInitRe);
  assert.ok(indexMatch, 'index.html must include <script id="theme-init">');
  assert.equal(/<html[^>]*data-theme="light"/i.test(indexHtml), false, 'index.html must not hardcode data-theme="light"');
  assert.ok(indexHtml.indexOf('id="theme-init"') < indexHtml.indexOf('href="styles.css"'), 'theme-init must run before styles.css');

  for (const target of ['standalone.html', '单文件入口.html']) {
    const html = normalizeNewlines(fs.readFileSync(path.join(root, target), 'utf8'));
    const m = html.match(themeInitRe);
    assert.ok(m, `${target} must include <script id="theme-init">`);
    assert.equal(m[1], indexMatch[1], `${target} theme-init script must match index.html`);
    assert.ok(html.indexOf('id="theme-init"') < html.indexOf('<style>'), `${target} theme-init must run before inline <style>`);
  }
});
