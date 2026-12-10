// Reader support (public/reader.js, public/glossary.js) and the "work first, reference last" page order (2026-12-09).
// The helpers of glossary.js have no DOM, so they run here as they are; the rest is checked on the source text, and the
// server is started once on a temporary PLE_DATA_DIR to see that it serves the two new files.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GLOSSARY, termOf, termMatcher, splitTerms, tocLabel, fold } from '../public/glossary.js';

const src = (name) => readFile(join(process.cwd(), 'public', name), 'utf8');

test('glossary: id-safe unique keys, plain short explanations, no two terms share a spelling', () => {
  assert.ok(GLOSSARY.length >= 30);
  const keys = new Set(); const forms = new Map();
  for (const g of GLOSSARY) {
    assert.match(g.k, /^[a-z][a-z0-9-]*$/, `key ${g.k}`);
    assert.ok(!keys.has(g.k), `duplicate key ${g.k}`); keys.add(g.k);
    assert.equal(termOf(g.k), g);
    assert.ok(g.t && g.d, `term ${g.k} has a name and an explanation`);
    assert.ok(g.d.length <= 200, `explanation of ${g.k} is short (${g.d.length})`);
    assert.doesNotMatch(g.t + g.d, /[<>]/, `no markup in ${g.k}`);
    if (g.href) assert.match(g.href, /^#\/[\w?=&/-]+$/, `href of ${g.k}`);
    if (!g.auto) continue;
    for (const f of [g.t, ...(g.also || [])]) {
      const low = f.toLowerCase();
      assert.ok(!forms.has(low), `"${f}" is a spelling of both ${forms.get(low)} and ${g.k}`);
      forms.set(low, g.k);
    }
  }
  // A word with a second everyday meaning on this web is never explained automatically.
  for (const k of ['vong', 'buoc']) assert.ok(!termOf(k).auto, `${k} stays in the dictionary only`);
});

test('splitTerms: whole words, each term once a page, code names left alone', () => {
  const m = termMatcher(); const seen = new Set();
  const a = splitTerms('Chạy trên máy bằng Hermes, đọc log.', seen, m);
  assert.deepEqual(a, ['Chạy trên máy bằng ', { k: 'hermes', text: 'Hermes' }, ', đọc log.']);
  // Second use on the same page: no hint again.
  assert.equal(splitTerms('Hermes gọi model qua API.', seen, m), null);
  // "hermes-harness" is a code name, not the two terms; the bare word after it is the term.
  const b = splitTerms('Gói hermes-harness là harness của đội.', new Set(), m);
  assert.deepEqual(b, ['Gói hermes-harness là ', { k: 'harness', text: 'harness' }, ' của đội.']);
  // Plurals and longer words do not match; the longest spelling wins; "bộ ẩn" is another spelling of "bài ẩn".
  assert.equal(splitTerms('notes tokens skills cached harnesses', new Set(), m), null);
  const c = splitTerms('29 bài dev và 56 bài ẩn.', new Set(), m);
  assert.deepEqual(c.filter((x) => typeof x === 'object').map((x) => x.k), ['bai-dev', 'bai-an']);
  assert.deepEqual(splitTerms('Chấm trên bộ ẩn.', new Set(), m).find((x) => typeof x === 'object'), { k: 'bai-an', text: 'bộ ẩn' });
  // Words kept out of the automatic hints stay plain text.
  assert.equal(splitTerms('Làm theo 4 bước; Vòng 2 của cuộc thi.', new Set(), m), null);
  // Joined back, the pieces are the original text.
  const text = 'Giám khảo đọc lời đáp cuối; script kiểm chấm tệp nộp theo rubric.';
  assert.equal(splitTerms(text, new Set(), m).map((x) => (typeof x === 'string' ? x : x.text)).join(''), text);
});

test('tocLabel and fold', () => {
  assert.equal(tocLabel('Điện · Châu · 9 bài · 1 đã có lượt'), 'Điện');
  assert.equal(tocLabel('  Lượt có log tóm tắt · 3 '), 'Lượt có log tóm tắt');
  assert.equal(tocLabel('Cách chấm'), 'Cách chấm');
  assert.equal(tocLabel('A · rất ngắn'), 'A · rất ngắn');
  assert.equal(fold('Giám khảo Đường biên'), 'giam khao duong bien');
});

test('shell: the reader controls exist, have names, and run after every paint', async () => {
  const html = await src('index.html');
  assert.match(html, /<button id="help-btn"[^>]*aria-label="Trợ giúp"/);
  assert.match(html, /<button id="view-btn"[^>]*popovertarget="view-pop"[^>]*aria-label="[^"]+"/);
  assert.match(html, /<nav id="toc-rail"[^>]*aria-label="Trên trang này"[^>]*hidden/);
  assert.match(html, /<button id="toc-pill"[^>]*popovertarget="toc-pop"[^>]*hidden/);
  for (const id of ['toc-pop', 'view-pop', 'bell-pop']) assert.match(html, new RegExp(`<div id="${id}"[^>]* popover[ >]`), `${id} is a popover`);
  // The display choice is applied before the first paint, with the same key reader.js writes.
  assert.match(html, /localStorage\.getItem\('ws\.view'\)/);
  const reader = await src('reader.js');
  assert.match(reader, /const VIEW_KEY = 'ws\.view';/);
  const ws = await src('ws.js');
  assert.match(ws, /decorateHead\(\);\s*enhancePage\(\);/, 'enhancePage runs right after the view is painted');
  assert.match(ws, /out\.push\(\.\.\.helpEntries\(\)\);/, 'Help and the dictionary are in the command palette');
});

test('reader.js: page text only reaches the DOM escaped or as text nodes', async () => {
  const reader = await src('reader.js');
  const sets = [...reader.matchAll(/innerHTML\s*=\s*([^;]+);/g)].map((x) => x[1].trim());
  assert.ok(sets.length >= 4);
  // Every innerHTML is the escaping template h`…`, a string built by it, or empty.
  for (const rhs of sets) assert.match(rhs, /^(h`|list$|''$|dictRows\(q\)\.s$|pop\.innerHTML = list$)/, `innerHTML = ${rhs.slice(0, 60)}`);
  assert.match(reader, /const list = h`/);
  // Term hints are built with DOM calls (textContent, append), never from a string of markup.
  const hint = reader.slice(reader.indexOf('function termNodes'), reader.indexOf('function markTerms'));
  assert.doesNotMatch(hint, /innerHTML|insertAdjacentHTML/);
  assert.match(hint, /b\.textContent = p\.text;/);
  // Both triggers of a toggletip, and the open state kept in step from the popover's own toggle event (capturing).
  assert.match(hint, /setAttribute\('interestfor', id\)/);
  assert.match(hint, /setAttribute\('popovertargetaction', 'show'\)/);
  assert.match(reader, /document\.addEventListener\('toggle', [\s\S]+?, true\);/);
});

test('css: a closed popover stays closed, and the head is the compact one', async () => {
  const css = await src('ws.css');
  // An author "display" on a popover class would show it while closed (the UA rule is not !important).
  // Only a selector whose subject is the popover itself counts (".term-pop b" styles a child and is fine).
  let seen = 0;
  for (const rule of css.matchAll(/(?:^|[{}])\s*([^{}@]*\.(?:pop|term-pop|view-pop|toc-pop|bell-pop)\b[^{}]*)\{([^}]*)\}/g)) {
    for (const sel of rule[1].split(',')) {
      const subject = sel.trim().split(/[\s>+~]+/).pop();
      if (!/\.(?:pop|term-pop|view-pop|toc-pop|bell-pop)(?![\w-])/.test(subject) || /:popover-open/.test(subject)) continue;
      seen++;
      assert.doesNotMatch(rule[2], /(?:^|;)\s*display\s*:/, `display on ${sel.trim()}`);
    }
  }
  assert.ok(seen >= 5, `popover rules found: ${seen}`);
  // inset and margin are reset only inside a branch that also places the popover.
  assert.match(css, /@supports \(position-area: block-end\) \{[\s\S]*?\.pop \{ inset: auto; margin: 6px 0; \}/);
  assert.match(css, /@supports not \(position-area: block-end\) \{ \.pop \{ position: fixed; inset: auto; margin: 0; \} \}/);
  const base = await src('base.css');
  const h1 = base.match(/\.ph\.hero h1 \{ font-size: clamp\((\d+)px, [\d.]+vw, (\d+)px\)/);
  assert.ok(h1 && Number(h1[2]) <= 32, 'the page title is an app header, not a poster');
  // No coloured bar on one side of a block (design rule of the web).
  assert.doesNotMatch(css + base, /border-(left|top)(-color)?: *[2-4]px|inset [2-4]px 0 0|inset 0 -[2-4]px/);
});

test('page order: the work first, reference last; the harness is named plainly', async () => {
  const board = await src('scoreboard.js');
  const view = board.slice(board.indexOf('export function viewScoreboard'));
  const at = (s) => { const i = view.indexOf(s); assert.ok(i > 0, `missing ${s}`); return i; };
  assert.ok(at('>Lượt của đội</h2>') < at('>Bảng công khai</h2>') && at('>Bảng công khai</h2>') < at('>Cách chấm</h2>'));
  const runs = await src('runs.js');
  // The run kit is the first tab of a task dossier: facts, then the task's brief, then the 4 steps, then the public bar.
  // The task's runs moved to the dossier's tab "Nhật ký từng bước" (kitRuns), after the kit.
  const kit = runs.slice(runs.indexOf('export function runKit'), runs.indexOf('export function kitRuns'));
  const k = (s) => { const i = kit.indexOf(s); assert.ok(i > 0, `missing ${s}`); return i; };
  assert.ok(k('kit-facts') < k('${brief}') && k('${brief}') < k('kit-steps') && k('kit-steps') < k('${benchCard(t)}'));
  assert.ok(runs.slice(runs.indexOf('export function kitRuns'), runs.indexOf("actions['kit-prompt']")).includes('Lượt đã có của bài này'));
  const list = runs.slice(runs.indexOf("if (tab === 'bai')"), runs.indexOf("if (tab === 'bai-lam')"));
  assert.ok(list.indexOf('kit-grid') > 0 && list.indexOf('kit-grid') < list.indexOf('${assignment()}'), 'the task list comes before the assignment card');
  // The team runs Gemini 4 Neon; "hermes-opus" is only the kit's sample folder and is said so where it appears on the page.
  assert.doesNotMatch(runs, /name: 'Hermes \(mẫu hermes-opus\)'/);
  assert.match(runs, /hermes: \{ name: 'Hermes',/);
  assert.match(runs, /hermes-opus<\/span>: đó chỉ là tên thư mục/);
});

test('server: the two new modules are served as JavaScript', async () => {
  const port = 5296;
  const dir = await mkdtemp(join(tmpdir(), 'ple-ws-reader-'));
  const child = spawn(process.execPath, ['server.mjs'], { cwd: process.cwd(), env: { ...process.env, PORT: String(port), PLE_DATA_DIR: dir }, stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('server start timeout')), 9000);
      child.stdout.on('data', (d) => { if (String(d).includes(`http://localhost:${port}`)) { clearTimeout(t); resolve(); } });
      child.on('exit', (code) => { clearTimeout(t); reject(new Error(`server exited ${code}`)); });
    });
    for (const f of ['reader.js', 'glossary.js']) {
      const r = await fetch(`http://localhost:${port}/${f}`);
      assert.equal(r.status, 200, f);
      assert.match(r.headers.get('content-type') || '', /javascript/);
      assert.ok((await r.text()).length > 500);
    }
  } finally {
    child.kill();
    await new Promise((r) => setTimeout(r, 300));
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
});
