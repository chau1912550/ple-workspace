#!/usr/bin/env node
// Finds every Vietnamese word of the web's interface in its code, for the English layer (public/i18n.js).
//
//   node tools/i18n-extract.mjs [--ts <path to typescript.js>]       writes tools/i18n/todo.json, prints counts
//
// Reads public/*.js, public/*.mjs, public/index.html and server.mjs (the messages the server sends to the page). Parses
// the code with the TypeScript compiler (any copy; default: the one in ../run-insights/frontend), so strings, templates
// and the parts between ${...} are found exactly. For each:
//   - a plain string is one entry, or, when it holds HTML, one entry per text run and per aria-label/title/placeholder/alt;
//   - a template becomes patterns: each ${...} is {0}, {1}… ("Harness của {0}"); its pieces between the ${...} are kept too,
//     for the page where a ${...} is an element and splits the text in two.
// An entry is kept when it has a Vietnamese letter. Whitespace is collapsed, HTML entities decoded, so the text matches
// what the page shows. public/i18n-en.json holds the English; todo.json lists the entries it does not have yet.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const TS = resolve(arg('--ts', join(ROOT, '..', 'run-insights', 'frontend', 'node_modules', 'typescript', 'lib', 'typescript.js')));
if (!existsSync(TS)) { console.error(`no TypeScript at ${TS}; pass --ts <path to typescript.js>`); process.exit(2); }
const ts = createRequire(import.meta.url)(TS);

export const VI = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
const MARK = '\u0001';
const ENT = { '&lt;': '<', '&gt;': '>', '&amp;': '&', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ', '&middot;': '·', '&rarr;': '→', '&larr;': '←', '&hellip;': '…', '&ndash;': '–', '&mdash;': '—' };
const decode = (s) => s.replace(/&[a-z]+;|&#\d+;/g, (e) => ENT[e] ?? e);
const norm = (s) => decode(s).replace(/\s+/g, ' ').trim();
const ATTR = /\b(?:aria-label|title|placeholder|alt|data-tip)="([^"]*)"/g;

const out = new Map(); // text → { kind: 'exact' | 'pattern' | 'piece', where: Set }
function add(text, kind, where) {
  const t = norm(text);
  if (!t || !VI.test(t) || t.length > 600) return;
  // A pattern with no words around its {n} is not worth a rule.
  if (kind === 'pattern' && !VI.test(t.replace(/\{\d+\}/g, ''))) return;
  const old = out.get(t);
  if (old) { old.where.add(where); if (kind === 'exact' || (kind === 'pattern' && old.kind === 'piece')) old.kind = kind; return; }
  out.set(t, { kind, where: new Set([where]) });
}
// Text with markers (\u0001 for each ${...}) → entries: text runs between tags, attribute values.
function harvest(raw, where, templated) {
  const s = raw.replace(/<!--[\s\S]*?-->/g, ' ');
  for (const m of s.matchAll(ATTR)) emit(m[1], where, templated);
  // Text runs: what is outside tags. A tag split by a marker (`<a href="${x}">`) still ends at '>'.
  for (const run of s.replace(/<[^>]*>/g, '\u0002').split('\u0002')) emit(run, where, templated);
}
function emit(run, where, templated) {
  if (!templated || !run.includes(MARK)) { add(run.split(MARK).join(' '), 'exact', where); return; }
  let n = 0;
  add(run.replace(new RegExp(MARK, 'g'), () => `{${n++}}`), 'pattern', where);
  for (const piece of run.split(MARK)) add(piece, 'piece', where);
}

function skip(node) {
  // Not words a reader sees: imports, object keys, console lines, regular expressions' sources, comparisons.
  const p = node.parent;
  if (!p) return false;
  if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p)) return true;
  if (ts.isPropertyAssignment(p) && p.name === node) return true;
  if (ts.isElementAccessExpression(p) && p.argumentExpression === node) return true;
  if (ts.isBinaryExpression(p) && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken].includes(p.operatorToken.kind)) return true;
  if (ts.isCallExpression(p) && /^console\./.test(p.expression.getText())) return true;
  return false;
}
function walk(file, text) {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const visit = (node) => {
    const where = `${file}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}`;
    if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && !skip(node)) harvest(node.text, where, false);
    else if (ts.isTemplateExpression(node)) {
      harvest(node.head.text + node.templateSpans.map((sp) => MARK + sp.literal.text).join(''), where, true);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

const files = [...readdirSync(join(ROOT, 'public')).filter((f) => /\.m?js$/.test(f)).map((f) => join('public', f)), 'server.mjs'];
for (const f of files) walk(f, readFileSync(join(ROOT, f), 'utf8'));
harvest(readFileSync(join(ROOT, 'public', 'index.html'), 'utf8').replace(/<script[\s\S]*?<\/script>/g, ' '), 'public/index.html', false);

const dictFile = join(ROOT, 'public', 'i18n-en.json');
const dict = existsSync(dictFile) ? JSON.parse(readFileSync(dictFile, 'utf8')) : { exact: {}, patterns: {} };
const todo = [];
for (const [vi, e] of out) {
  const have = e.kind === 'pattern' ? dict.patterns[vi] : (dict.exact[vi] ?? (dict.pieces || {})[vi]);
  if (have === undefined && (dict.pieces || {})[vi] === undefined) todo.push({ vi, kind: e.kind, where: [...e.where].slice(0, 2).join(', ') });
}
// Every text with its kind, for tools/i18n-merge.mjs: a piece (part of a template cut by its ${...}) goes to "pieces",
// which the page uses only when nothing whole matches.
writeFileSync(join(ROOT, 'tools', 'i18n', 'kinds.json'), JSON.stringify(Object.fromEntries([...out].map(([vi, e]) => [vi, e.kind]))) + '\n');
mkdirSync(join(ROOT, 'tools', 'i18n'), { recursive: true });
writeFileSync(join(ROOT, 'tools', 'i18n', 'todo.json'), JSON.stringify(todo, null, 1) + '\n');
const count = (k) => [...out.values()].filter((e) => e.kind === k).length;
console.log(`found ${out.size} (exact ${count('exact')}, pattern ${count('pattern')}, piece ${count('piece')}); `
  + `English has ${Object.keys(dict.exact).length} exact + ${Object.keys(dict.patterns).length} patterns + ${Object.keys(dict.pieces || {}).length} pieces; todo ${todo.length} → tools/i18n/todo.json`);
