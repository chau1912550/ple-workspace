// "Harness của cả đội có giống nhau không" (section on the Tải harness page, public/harnesscheck.js). Each member drops
// a .zip of their harness folder on their own card; the server keeps a cleaned copy (only the files the rules in
// public/hcrules.mjs keep) and a small record of the sha256 of every file. The page shows each member against the base
// (Châu's harness unless another member is picked) and, file by file, the lines that differ.
// Pure logic, no HTTP and no store, so the tests run it directly:
// - readHarnessZip(): check a zip, hash its files, build the cleaned zip;
// - canFile(): who may send or remove whose zip;
// - compareHarness(): the comparison the page shows;
// - harnessFile(): one file of a stored zip, as text for the line diff or as a hash only;
// - cleanAbout(): the name and the description a member writes on their card.
import { createHash } from 'node:crypto';
import { zipEntries, zipRead, zipBuild } from './zip.mjs';
import { HC_ZIP_MAX, HC_FILE_MAX, HC_DIFF_MAX, sortEntries, refusal, badPath, textOf, normText } from '../public/hcrules.mjs';

export { HC_ZIP_MAX, badPath };
export const HC_CAP = 300; // files listed per member; the totals are always given
export const HC_LABEL_MAX = 80;
export const HC_NOTE_MAX = 4000;

// The name of a harness ("hermes-bundle của Học") and a description of what it holds and how it differs, written on
// the card by its member or Châu. Plain text: control characters other than the line break go, runs of blank lines are
// cut to one, both are trimmed and capped. The page shows them escaped (h``), line breaks kept.
export function cleanAbout({ label, note } = {}) {
  const tidy = (v, max, lines) => {
    let t = String(v ?? '').replace(/\r\n?/g, '\n').replace(lines ? /[\u0000-\u0009\u000b-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g, lines ? '' : ' ');
    if (lines) t = t.split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').replace(/\n{3,}/g, '\n\n');
    return t.trim().slice(0, max);
  };
  return { label: tidy(label, HC_LABEL_MAX, false), note: tidy(note, HC_NOTE_MAX, true) };
}

const fail = (error) => ({ error });
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const sha = (b) => createHash('sha256').update(b).digest('hex');
const byPath = ([a], [b]) => (a < b ? -1 : a > b ? 1 : 0);

// The hash of one file: text with its line endings made LF, anything else as it is.
export function fileHash(bytes) {
  const text = textOf(bytes);
  return text === null ? { sha256: sha(bytes), text: false } : { sha256: sha(Buffer.from(normText(text), 'utf8')), text: true };
}

// The overall hash of a harness: sha256 of the lines "path<TAB>sha256\n" over the paths sorted by UTF-16 code unit.
// Paths cannot hold a tab or a newline (control characters are refused), so the text is unambiguous.
export function overallOf(files) {
  return sha(Object.entries(files).sort(byPath).map(([p, f]) => `${p}\t${f[0]}\n`).join(''));
}

// Check a zip as sent and keep what the comparison needs. Returns { error } (Vietnamese, names the files) or
// { value: { record, zip } }: record = { files: { path: [sha256, size, isText 0|1] }, files_count, skipped, root, overall },
// zip = the cleaned zip (kept files only, the shared top folder taken off), the one the server stores.
export function readHarnessZip(buf) {
  if (!Buffer.isBuffer(buf) || !buf.length) return fail('Chưa có tệp zip.');
  if (buf.length > HC_ZIP_MAX) return fail(`Gói nặng ${(buf.length / 1048576).toFixed(1).replace('.', ',')} MB, quá ${HC_ZIP_MAX / 1048576} MB. Bỏ .git, runs, artifacts và tệp lớn rồi nén lại.`);
  let entries;
  try { entries = zipEntries(buf); } catch (e) { return fail(`Không đọc được tệp zip: ${e.message}.`); }
  const sorted = sortEntries(entries);
  const why = refusal(sorted);
  if (why) return fail(why);
  const files = Object.create(null); const out = [];
  for (const e of sorted.keep) {
    if (e.csize === 0xffffffff || e.size === 0xffffffff) return fail(`Tệp ${e.name}: zip64 chưa hỗ trợ, nén lại bằng công cụ zip thường.`);
    let data;
    try { data = zipRead(buf, e, HC_FILE_MAX); } catch (x) { return fail(`Không mở được ${e.name}: ${x.message}.`); }
    if (data.length !== e.size) return fail(`Tệp ${e.name} hỏng (dung lượng không khớp mục lục zip).`);
    const h = fileHash(data);
    files[e.path] = [h.sha256, data.length, h.text ? 1 : 0];
    out.push({ name: e.path, data: Buffer.from(data) });
  }
  out.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const record = { files, files_count: out.length, skipped: sorted.skipped.length, root: sorted.root.slice(0, -1), overall: overallOf(files) };
  return { value: { record, zip: zipBuild(out) } };
}

// Who may send or remove whose zip: anyone their own; Châu (chau) anyone's. Returns '' or the refusal.
export function canFile(by, target, users) {
  if (!users.includes(by)) return 'Chọn người ở ô "Xem như" trước';
  if (!users.includes(target)) return 'Không có thành viên này';
  if (by !== target && by !== 'chau') return 'Chỉ Châu gửi hay gỡ harness thay người khác';
  return '';
}

// The files of one member against the base: changed, only in the member's, only in the base. Listed by path, capped.
function diffOf(mine, base) {
  const a = isObj(mine.files) ? mine.files : {}; const b = isObj(base.files) ? base.files : {};
  const items = [];
  for (const [p, f] of Object.entries(a)) {
    if (!Object.hasOwn(b, p)) items.push({ path: p, kind: 'only_member', size: f[1], text: !!f[2] });
    else if (b[p][0] !== f[0]) {
      const both = !!(f[2] && b[p][2]);
      items.push({ path: p, kind: 'changed', size: f[1], base_size: b[p][1], text: both, diffable: both && f[1] <= HC_DIFF_MAX && b[p][1] <= HC_DIFF_MAX });
    }
  }
  for (const [p, f] of Object.entries(b)) if (!Object.hasOwn(a, p)) items.push({ path: p, kind: 'only_base', base_size: f[1], text: !!f[2] });
  items.sort((x, y) => (x.path < y.path ? -1 : x.path > y.path ? 1 : 0));
  const count = (k) => items.filter((x) => x.kind === k).length;
  return { total: items.length, changed: count('changed'), only_member: count('only_member'), only_base: count('only_base'),
    items: items.slice(0, HC_CAP), truncated: items.length > HC_CAP };
}

const joinNames = (list) => (list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} và ${list[list.length - 1]}`);

// The comparison. records: { <member>: stored record + { at, by, name, bytes } } (members who sent nothing are absent).
// opts: { users: [...ids in display order], names: { id: 'Tên' }, base: <member> } (default chau). Each row:
//   status 'missing' (sent nothing), 'base' (the base itself), 'same', 'differs' (with diff), 'nobase' (the base sent
//   nothing yet, so nothing to compare with).
export function compareHarness(records, { users, names = {}, base = 'chau' } = {}) {
  const nm = (u) => names[u] || u;
  const recs = isObj(records) ? records : {};
  const has = (u) => isObj(recs[u]) && isObj(recs[u].files) && typeof recs[u].overall === 'string';
  const pick = users.includes(base) ? base : 'chau';
  const baseRec = has(pick) ? recs[pick] : null;
  const rows = users.map((u) => {
    if (!has(u)) return { member: u, status: 'missing' };
    const r = recs[u];
    const row = { member: u, at: r.at || '', by: r.by || '', name: r.name || '', bytes: r.bytes || 0, files_count: r.files_count || 0,
      skipped: r.skipped || 0, root: r.root || '', overall: r.overall, label: r.label || '', note: r.note || '', about_by: r.about_by || '', about_at: r.about_at || '' };
    if (u === pick) return { ...row, status: 'base' };
    if (!baseRec) return { ...row, status: 'nobase' };
    if (r.overall === baseRec.overall) return { ...row, status: 'same' };
    return { ...row, status: 'differs', diff: diffOf(r, baseRec) };
  });
  const filed = rows.filter((r) => r.status !== 'missing');
  const same = rows.filter((r) => r.status === 'same').length;
  const differs = rows.filter((r) => r.status === 'differs');
  const missing = rows.filter((r) => r.status === 'missing' && r.member !== pick).map((r) => nm(r.member));
  let text;
  if (!filed.length) text = 'Chưa ai gửi harness. Bấm "Chép prompt", dán cho AI agent trên máy bạn, rồi kéo tệp zip nó tạo vào thẻ của bạn.';
  else if (!baseRec) text = `${nm(pick)} (bản gốc) chưa gửi harness nên chưa so được. Chọn bản gốc khác ở ô "So với".`;
  else if (filed.length === users.length && !differs.length) text = `Cả ${users.length} người trùng với bản của ${nm(pick)}.`;
  else {
    const others = filed.length - 1;
    const head = others ? `${same}/${others} người đã gửi trùng với bản của ${nm(pick)}.` : `Mới có ${nm(pick)} gửi harness.`;
    const bits = differs.map((r) => `${nm(r.member)} lệch ${r.diff.total} tệp`);
    if (missing.length) bits.push(`${joinNames(missing)} chưa gửi`);
    const tail = bits.join('; ');
    text = tail ? `${head} ${tail[0].toUpperCase()}${tail.slice(1)}.` : head;
  }
  return {
    members: users, names: Object.fromEntries(users.map((u) => [u, nm(u)])),
    base: { member: pick, filed: !!baseRec, overall: baseRec ? baseRec.overall : null },
    verdict: { filed: filed.length, total: users.length, same, differs: differs.length, all_same: !!baseRec && filed.length === users.length && !differs.length, text },
    rows, cap: HC_CAP, diff_max: HC_DIFF_MAX,
  };
}

// One file of a stored (cleaned) zip. Returns { error, code } or { value: { path, size, sha256, text | null, why } }:
// text is the content (line endings made LF) when the file is text and at most HC_DIFF_MAX bytes; otherwise null and
// why says it is binary or too big, so the page shows the hash only.
export function harnessFile(zip, path) {
  const why = typeof path === 'string' ? badPath(path) : 'đường dẫn trống';
  if (why) return { error: `Đường dẫn không nhận được (${why}).`, code: 400 };
  let entries;
  try { entries = zipEntries(zip); } catch (e) { return { error: `Gói đã lưu hỏng: ${e.message}.`, code: 500 }; }
  const e = entries.find((x) => x.name === path);
  if (!e) return { error: 'Không có tệp này trong harness đã gửi.', code: 404 };
  let data;
  try { data = zipRead(zip, e, HC_FILE_MAX); } catch (x) { return { error: `Không mở được tệp: ${x.message}.`, code: 500 }; }
  const h = fileHash(data);
  const base = { path, size: data.length, sha256: h.sha256 };
  if (!h.text) return { value: { ...base, text: null, why: 'tệp nhị phân' } };
  if (data.length > HC_DIFF_MAX) return { value: { ...base, text: null, why: `tệp lớn hơn ${HC_DIFF_MAX / 1024} KB` } };
  return { value: { ...base, text: normText(textOf(data)), why: '' } };
}
