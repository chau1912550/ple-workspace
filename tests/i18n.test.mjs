// The English layer (public/i18n.js) and its dictionary (public/i18n-en.json, tools/i18n-extract.mjs + i18n-merge.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { setDictionary, translate, lang } from '../public/i18n.js';

const ROOT = join(import.meta.dirname, '..');
const holes = (s) => [...s.matchAll(/\{(\d+)\}/g)].map((m) => m[1]).sort().join(',');

test('translate: exact texts, patterns with their values, outer spaces kept, unknown text left alone', () => {
  setDictionary({ exact: { 'Bảng điểm': 'Scoreboard', 'Điện': 'Electrical' },
    patterns: { 'Hồ sơ bài {0}': 'Task dossier {0}', 'Harness của {0}': "{0}'s harness", '{0} lượt · {1} bài': '{1} tasks · {0} runs', 'Ngành {0}': '{0} discipline' } });
  assert.equal(translate('Bảng điểm'), 'Scoreboard');
  assert.equal(translate('  Bảng   điểm \n'), ' Scoreboard ', 'whitespace collapsed inside, one space kept outside');
  assert.equal(translate('Hồ sơ bài demo-01'), 'Task dossier demo-01');
  assert.equal(translate('Harness của Châu'), "Châu's harness");
  assert.equal(translate('12 lượt · 3 bài'), '3 tasks · 12 runs', 'the values follow their {n}, not their place');
  assert.equal(translate('Ngành Điện'), 'Electrical discipline', 'a value that is itself a known text is translated');
  assert.equal(translate('Ghi chú của Phương về cáp ngầm'), null, 'a person\'s own words stay');
  assert.equal(translate('Local'), null, 'no Vietnamese letter: nothing to do');
  setDictionary({ exact: { 'Trường nhóm': 'Team lead', 'Điện': 'Electrical', 'Người duyệt': 'Reviewer', '1 việc đang mở': '1 open item' }, patterns: {} });
  assert.equal(translate('Trường nhóm, Điện, người duyệt. 1 việc đang mở.'), 'Team lead, electrical, reviewer. 1 open item.', 'a sentence put together from known pieces');
  assert.equal(translate('01 · Điện ·'), '01 · Electrical ·', 'after · a capital stays');
  assert.equal(translate('Trường nhóm, việc lạ'), null, 'one unknown piece: left as it is, never half English');
  assert.equal(lang(), 'vi', 'Vietnamese unless the switch says English');
});

test('the dictionary: valid, every {n} kept, no Vietnamese left in the English', async () => {
  const d = JSON.parse(await readFile(join(ROOT, 'public', 'i18n-en.json'), 'utf8'));
  assert.ok(Object.keys(d.exact).length > 1000 && Object.keys(d.patterns).length > 300, 'the whole web, not a sample');
  for (const [vi, en] of Object.entries(d.patterns)) assert.equal(holes(en), holes(vi), vi);
  const VI = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
  for (const en of [...Object.values(d.exact), ...Object.values(d.patterns)]) assert.ok(!VI.test(en.replace(/Châu|Phương|Học|Tuấn|Hưng|Việt/g, '')), en);
});

test('the page wiring: the switch in the top bar, the layer loaded, Run Insights left to itself', async () => {
  const html = await readFile(join(ROOT, 'public', 'index.html'), 'utf8');
  assert.match(html, /<button id="lang-btn"[^>]*data-no-i18n/);
  assert.ok(html.indexOf('id="lang-btn"') < html.indexOf('id="help-btn"'), 'beside the other top-bar tools');
  assert.match(html, /<script type="module" src="\/i18n\.js"><\/script>/);
  const js = await readFile(join(ROOT, 'public', 'i18n.js'), 'utf8');
  for (const skip of ['code', 'pre', 'textarea', '[data-no-i18n]']) assert.ok(js.includes(skip), skip);
  // Every helper the layer calls is defined (the page has no other way to tell: a missing one stops all translation).
  const code = js.replace(/\/\/.*$/gm, '');
  for (const [, fn] of code.matchAll(/\b(do[A-Z]\w*|translate\w*|compile|paintButton|start)\(/g)) assert.match(code, new RegExp(`function ${fn}\\(`), fn);
});

// Every interface text the code holds has its English (run where tools/i18n-extract.mjs finds TypeScript).
const TS = join(ROOT, '..', 'run-insights', 'frontend', 'node_modules', 'typescript', 'lib', 'typescript.js');
test('coverage: the dictionary has the English of the texts in the code', { skip: !existsSync(TS) && 'no TypeScript to read the code with' }, () => {
  const out = execFileSync(process.execPath, [join(ROOT, 'tools', 'i18n-extract.mjs')], { encoding: 'utf8' });
  const m = out.match(/found (\d+) .*todo (\d+)/);
  assert.ok(m, out);
  const [found, todo] = [Number(m[1]), Number(m[2])];
  assert.ok(todo / found < 0.03, `${todo} of ${found} texts have no English: node tools/i18n-extract.mjs, translate tools/i18n/todo.json, node tools/i18n-merge.mjs`);
});
