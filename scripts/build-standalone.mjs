#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');

function readNormalized(relPath) {
  return fs.readFileSync(path.join(root, relPath), 'utf8').replace(/\r\n/g, '\n');
}

function writeAtomic(targetPath, content) {
  const tmpPath = `${targetPath}.tmp.${process.pid}`;
  fs.writeFileSync(tmpPath, content, 'utf8');
  fs.renameSync(tmpPath, targetPath);
}

export function buildStandaloneHtml() {
  const indexHtml = readNormalized('index.html');
  const stylesCss = readNormalized('styles.css').trim();
  const coreJs = readNormalized('core.js').trim();
  const sampleJs = readNormalized('sample-data.js').trim();
  const appJs = readNormalized('app.js').trim();

  if (/<\/style>/i.test(stylesCss)) {
    throw new Error('styles.css contains a literal </style> sequence that would break inline bundling.');
  }
  for (const [name, src] of [['core.js', coreJs], ['sample-data.js', sampleJs], ['app.js', appJs]]) {
    if (/<\/script>/i.test(src)) {
      throw new Error(`${name} contains a literal </script> sequence that would break inline bundling.`);
    }
  }

  const styleLinkRe = /<link\s+rel="stylesheet"\s+href="styles\.css"\s*\/?>/;
  if (!styleLinkRe.test(indexHtml)) {
    throw new Error('index.html is missing <link rel="stylesheet" href="styles.css">.');
  }

  const scriptsRe = /<script\s+src="core\.js"><\/script>\s*<script\s+src="sample-data\.js"><\/script>\s*<script\s+src="app\.js"><\/script>/;
  if (!scriptsRe.test(indexHtml)) {
    throw new Error('index.html is missing the expected core.js + sample-data.js + app.js <script> tags.');
  }

  let bundled = indexHtml.replace(styleLinkRe, () => `<style>\n${stylesCss}\n</style>`);
  bundled = bundled.replace(
    scriptsRe,
    () => `<script>\n${coreJs}\n</script>\n<script>\n${sampleJs}\n</script>\n<script>\n${appJs}\n</script>`
  );

  if (/<link\s+[^>]*rel="stylesheet"/i.test(bundled) || /<script\s+[^>]*src=/i.test(bundled)) {
    throw new Error('Bundled HTML still references external stylesheet or script assets.');
  }

  return bundled.endsWith('\n') ? bundled : `${bundled}\n`;
}

if (path.resolve(process.argv[1] || '') === __filename) {
  const html = buildStandaloneHtml();
  const targets = ['standalone.html', '单文件入口.html'];
  for (const rel of targets) {
    writeAtomic(path.join(root, rel), html);
  }
  const bytes = Buffer.byteLength(html, 'utf8');
  console.log(`Built deterministic offline bundles (${bytes} bytes): ${targets.join(', ')}`);
}
