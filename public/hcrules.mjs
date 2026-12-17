// Rules for the harness zip a member drops on the Tải harness page ("Harness của cả đội có giống nhau không"). No DOM
// and no import: the page (harnesscheck.js) runs them on the zip's table of contents before sending, and the server
// (lib/harnesscheck.mjs) runs the same ones again on what arrives, so the two never disagree. Tests run this file as it is.

export const HC_ZIP_MAX = 3 * 1024 * 1024; // the zip as sent: base64 makes it 4 MB, under Vercel's 4,5 MB per request
export const HC_MAX_FILES = 2000; // files kept after the skips
export const HC_RAW_MAX = 40 * 1024 * 1024; // all kept files once unpacked (a zip bomb stops here)
export const HC_FILE_MAX = 8 * 1024 * 1024; // one kept file once unpacked
export const HC_DIFF_MAX = 256 * 1024; // a text file larger than this is compared by hash only

// Folders that never travel: version control, Python caches, run outputs, grader artefacts, installed packages.
const SKIP_DIRS = new Set(['.git', '__pycache__', 'runs', 'artifacts', 'node_modules', '__MACOSX']);

// A relative path inside the harness: forward slashes only (backslashes are turned into slashes before this), no
// climbing out, no absolute or drive path, no control characters, no empty or "." segments.
export function badPath(p) {
  if (typeof p !== 'string' || !p.length) return 'đường dẫn trống';
  if (p.length > 240) return 'đường dẫn dài quá 240 ký tự';
  if (p.includes('\\')) return 'có dấu \\ (chỉ nhận dấu /)';
  if (p.startsWith('/')) return 'bắt đầu bằng / (phải là đường dẫn tương đối)';
  if (/^[A-Za-z]:/.test(p)) return 'có ổ đĩa (C:...)';
  if (/[\u0000-\u001f\u007f]/.test(p)) return 'có ký tự điều khiển';
  const parts = p.split('/');
  if (parts.includes('..')) return 'có ".." (trèo ra ngoài thư mục)';
  if (parts.some((x) => x === '' || x === '.')) return 'có đoạn trống hay "."';
  return '';
}

// A file that holds (or usually holds) a key: the whole zip is refused when one is inside, so the member removes it
// and zips again. Checked on the file's own name.
export function secretName(base) {
  const b = String(base).toLowerCase();
  if (b.startsWith('.env') || b.endsWith('.env')) return 'tệp môi trường (.env)';
  if (b === 'config.json') return 'config.json (thường chứa khóa)';
  if (b.endsWith('.pem') || b.endsWith('.key')) return 'tệp khóa (.pem, .key)';
  if (/secret|token|credential/.test(b)) return 'tên có secret, token hay credential';
  return '';
}

// What happens to one entry of the zip (name as stored, backslashes already made slashes):
//   { act: 'dir' }                 a folder entry, nothing to do
//   { act: 'bad', why }            a path that is not safe: the zip is refused
//   { act: 'skip', why }           left out quietly (.git/, __pycache__/, *.pyc, runs/, artifacts/, hidden files)
//   { act: 'secret', why }         a key file: the zip is refused
//   { act: 'keep' }
// Order matters: a skipped folder is never stored, so a key inside it does not refuse the zip; a hidden key file
// (.env) is refused before the hidden-file skip would drop it.
export function entryRule(name) {
  if (name.endsWith('/')) return { act: 'dir' };
  const why = badPath(name);
  if (why) return { act: 'bad', why };
  const parts = name.split('/');
  const dir = parts.slice(0, -1).find((x) => SKIP_DIRS.has(x));
  if (dir) return { act: 'skip', why: `${dir}/` };
  const base = parts[parts.length - 1];
  const secret = secretName(base);
  if (secret) return { act: 'secret', why: secret };
  if (parts.some((x) => x.startsWith('.'))) return { act: 'skip', why: 'tệp ẩn' };
  if (/\.py[co]$/i.test(base)) return { act: 'skip', why: '*.pyc' };
  return { act: 'keep' };
}

// Sort a zip's names into what is kept, skipped and refused. entries: [{ name, size }]. The kept paths lose the one
// folder every kept file sits in (harness-x/…), so a zip of the folder and a zip of its content compare the same.
export function sortEntries(entries) {
  const keep = []; const skipped = []; const secrets = []; const bad = [];
  for (const e of entries) {
    const r = entryRule(e.name);
    if (r.act === 'dir') continue;
    if (r.act === 'keep') keep.push(e);
    else if (r.act === 'skip') skipped.push({ name: e.name, why: r.why });
    else if (r.act === 'secret') secrets.push({ name: e.name, why: r.why });
    else bad.push({ name: e.name, why: r.why });
  }
  const tops = new Set(keep.map((e) => e.name.split('/')[0]));
  const root = tops.size === 1 && keep.every((e) => e.name.includes('/')) ? `${[...tops][0]}/` : '';
  return { keep: keep.map((e) => ({ ...e, path: e.name.slice(root.length) })), skipped, secrets, bad, root };
}

// Why a sorted zip cannot be taken, in Vietnamese for the page ('' when it can). Names the files.
export function refusal(sorted, { list = 5 } = {}) {
  const names = (xs) => `${xs.slice(0, list).map((x) => x.name).join(', ')}${xs.length > list ? ` và ${xs.length - list} tệp khác` : ''}`;
  if (sorted.secrets.length) return `Gói có tệp khóa hay bí mật: ${names(sorted.secrets)}. Bỏ các tệp này ra khỏi thư mục nén rồi nén lại; web không nhận gói có khóa.`;
  if (sorted.bad.length) return `Gói có đường dẫn không an toàn (${sorted.bad[0].why}): ${names(sorted.bad)}. Nén lại từ trong thư mục harness.`;
  if (!sorted.keep.length) return 'Gói không còn tệp nào sau khi bỏ .git, __pycache__, runs, artifacts và tệp ẩn.';
  if (sorted.keep.length > HC_MAX_FILES) return `Gói có ${sorted.keep.length} tệp, quá ${HC_MAX_FILES}. Chỉ nén thư mục harness, không nén cả dự án.`;
  const raw = sorted.keep.reduce((s, e) => s + (Number(e.size) || 0), 0);
  if (raw > HC_RAW_MAX) return `Gói giải nén ra ${Math.round(raw / 1048576)} MB, quá ${HC_RAW_MAX / 1048576} MB.`;
  const huge = sorted.keep.find((e) => Number(e.size) > HC_FILE_MAX);
  if (huge) return `Tệp ${huge.name} nặng ${Math.round(huge.size / 1048576)} MB, quá ${HC_FILE_MAX / 1048576} MB một tệp.`;
  const seen = new Set();
  for (const e of sorted.keep) { if (seen.has(e.path)) return `Gói có hai tệp cùng đường dẫn: ${e.path}.`; seen.add(e.path); }
  return '';
}

// Text or not: no NUL byte and valid UTF-8. Text is hashed with its line endings made LF (CRLF and a lone CR), the way
// Run Insights hashes, so a Windows checkout and a Linux one give the same hash.
export function textOf(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (u8.includes(0)) return null;
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(u8); } catch { return null; }
}
export const normText = (s) => String(s).replace(/\r\n?/g, '\n');
