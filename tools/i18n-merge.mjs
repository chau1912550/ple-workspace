#!/usr/bin/env node
// Adds English translations to public/i18n-en.json, the dictionary of the web's English layer (public/i18n.js).
//
//   node tools/i18n-merge.mjs tools/i18n/en-*.json        each file: { "<Vietnamese text>": "<English>" }
//
// The kind of each text (exact or pattern) comes from tools/i18n/todo.json (tools/i18n-extract.mjs). A translation is
// refused, and listed, when it is empty, when its {n} are not the same set as the Vietnamese text's, or when it still
// holds a Vietnamese letter outside a person's name. Existing entries are replaced by new ones of the same text.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const NAMES = /Châu|Phương|Học|Tuấn|Hưng|Việt/g;
const VI = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
const holes = (s) => [...s.matchAll(/\{(\d+)\}/g)].map((m) => m[1]).sort().join(',');

const todo = JSON.parse(readFileSync(join(ROOT, 'tools', 'i18n', 'todo.json'), 'utf8'));
const kinds = JSON.parse(readFileSync(join(ROOT, 'tools', 'i18n', 'kinds.json'), 'utf8'));
const kind = new Map([...Object.entries(kinds), ...todo.map((x) => [x.vi, x.kind])]);
const file = join(ROOT, 'public', 'i18n-en.json');
const dict = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { exact: {}, patterns: {} };
dict.pieces ||= {};
// Sort what is there by kind: a piece found as a piece only belongs in "pieces".
for (const [vi, en] of Object.entries(dict.exact)) if (kinds[vi] === 'piece') { dict.pieces[vi] = en; delete dict.exact[vi]; }
const bad = []; let added = 0;
for (const f of process.argv.slice(2)) {
  const tr = JSON.parse(readFileSync(f, 'utf8'));
  for (const [vi, en] of Object.entries(tr)) {
    const k = kind.get(vi) || (/\{\d+\}/.test(vi) ? 'pattern' : 'exact');
    const why = typeof en !== 'string' || !en.trim() ? 'empty'
      : holes(vi) !== holes(en) ? `placeholders ${holes(vi)} ≠ ${holes(en)}`
        : VI.test(en.replace(NAMES, '')) ? 'still Vietnamese' : '';
    if (why) { bad.push({ vi, en, why }); continue; }
    (k === 'pattern' ? dict.patterns : k === 'piece' ? dict.pieces : dict.exact)[vi] = en;
    added++;
  }
}
const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(file, JSON.stringify({ exact: sorted(dict.exact), patterns: sorted(dict.patterns), pieces: sorted(dict.pieces) }, null, 1) + '\n');
const missing = todo.filter((x) => ({ pattern: dict.patterns, piece: dict.pieces }[x.kind] || dict.exact)[x.vi] === undefined);
writeFileSync(join(ROOT, 'tools', 'i18n', 'refused.json'), JSON.stringify(bad, null, 1) + '\n');
console.log(`added ${added}; refused ${bad.length} (tools/i18n/refused.json); still missing ${missing.length} of ${todo.length}`);
