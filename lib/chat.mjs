// The team's shared chat ("Trao đổi chung", public/chat.js on Bàn của tôi): the pure rules, no file, no HTTP, so the
// tests run them as they are. A message is a comment of type 'team' on the one item 'team' in state.comments, so the
// @Tên mentions, the bell, the desk's "nhắc bạn" list and POST /api/comment-read work for it unchanged:
//   { id, type: 'team', item: 'team', by, text, at, mentions, read,
//     link?: 'https://…', file?: { key, name, size, ext }, reply?: '<id of the message it answers>', deleted?: true }
// Replies are one level deep: an answer to an answer hangs on the first message of the thread.
export const CHAT_TYPE = 'team';
export const CHAT_ITEM = 'team';
export const CHAT_TEXT_MAX = 2000;
export const CHAT_LINK_MAX = 500;
export const CHAT_FILE_MAX = 3 * 1024 * 1024;
// The state goes to every page whole: the chat keeps this many threads; older ones leave with their files.
export const CHAT_KEEP_THREADS = 200;

// Text as it is kept: line ends made plain, no control characters, trimmed, cut at CHAT_TEXT_MAX.
export function cleanText(v) {
  return String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, CHAT_TEXT_MAX);
}

// A link: empty is fine (none); otherwise an absolute http or https address, no login in it, at most CHAT_LINK_MAX.
export function cleanLink(v) {
  const s = String(v ?? '').trim();
  if (!s) return { link: '' };
  if (s.length > CHAT_LINK_MAX) return { error: `Link dài quá ${CHAT_LINK_MAX} ký tự` };
  let u;
  try { u = new URL(s); } catch { return { error: 'Link phải bắt đầu bằng http:// hay https://' }; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return { error: 'Link phải bắt đầu bằng http:// hay https://' };
  if (u.username || u.password) return { error: 'Link không được chứa tên đăng nhập hay mật khẩu' };
  return { link: u.href };
}

// The name a file is kept under: its last part only (no folder of the sender's disk), letters, digits and ._ - space.
export function safeFileName(v) {
  return String(v ?? '').replace(/\\/g, '/').split('/').pop().replace(/[^\p{L}\p{N}._ -]/gu, '_').replace(/^[.\s]+/, '').slice(0, 120);
}

// Files that hold keys or passwords, and programs that run when opened. The content is searched too (server.mjs,
// toolProblems): a zip is opened and each file in it is checked by name and by text.
const SECRET_NAME = /^(\.env.*|.*\.env|config\.json|local\.env|credentials?(\..*)?|.*credential.*\.json|.*\.(pem|key|p12|pfx|jks|keystore|kdbx|ppk)|id_(rsa|dsa|ecdsa|ed25519)(\.pub)?|\.npmrc|\.netrc|\.pgpass|\.git-credentials|service[-_]?account.*\.json)$/i;
const RUNS_ON_OPEN = new Set(['exe', 'msi', 'bat', 'cmd', 'com', 'scr', 'dll', 'vbs', 'vbe', 'jse', 'wsf', 'lnk', 'reg', 'hta', 'cpl', 'msp', 'apk', 'app', 'dmg', 'pkg', 'deb', 'rpm', 'jar']);
export const extOf = (name) => (String(name).includes('.') ? String(name).split('.').pop().toLowerCase() : '');

// Why a file cannot be sent, or '' when it can. size in bytes.
export function fileProblem(name, size) {
  const base = String(name ?? '').replace(/\\/g, '/').split('/').pop().trim();
  const n = safeFileName(name);
  if (!n) return 'Tệp không có tên';
  if (!size) return 'Tệp trống';
  if (size > CHAT_FILE_MAX) return 'Tệp quá 3 MB: gửi link (Drive, GitHub…) thay cho tệp';
  if (SECRET_NAME.test(base) || SECRET_NAME.test(n)) return `Không gửi ${base || n}: tệp này thường chứa khóa hay mật khẩu`;
  if (RUNS_ON_OPEN.has(extOf(n))) return `Không nhận tệp .${extOf(n)} (chạy được khi mở): nén vào .zip nếu thật cần gửi`;
  return '';
}

// Who may take a message back: its writer, or Châu for any.
export const canDelete = (by, msg) => !!msg && (by === 'chau' || msg.by === by);

// The messages of the chat in the comments list.
export const chatMessages = (comments) => (Array.isArray(comments) ? comments : []).filter((c) => c && c.type === CHAT_TYPE && c.item === CHAT_ITEM);

// The message a reply hangs on: the first message of the thread (one level), or null when there is none to answer.
export function replyRoot(comments, id) {
  if (!id) return null;
  const all = chatMessages(comments);
  let m = all.find((c) => c.id === id);
  if (m?.reply) m = all.find((c) => c.id === m.reply);
  return m && !m.deleted ? m : null;
}

// Threads, newest activity first: { root, replies (oldest first), last }. A reply whose first message is gone stands
// as its own thread.
export function threads(comments) {
  const all = chatMessages(comments);
  const ids = new Set(all.map((c) => c.id));
  const by = new Map();
  for (const c of all) if (!c.reply || !ids.has(c.reply)) by.set(c.id, { root: c, replies: [], last: c.at });
  for (const c of all) {
    const t = c.reply && by.get(c.reply);
    if (t && t.root !== c) { t.replies.push(c); if (String(c.at) > String(t.last)) t.last = c.at; }
  }
  for (const t of by.values()) t.replies.sort((a, b) => String(a.at).localeCompare(String(b.at)));
  return [...by.values()].sort((a, b) => String(b.last).localeCompare(String(a.last)) || String(b.root.at).localeCompare(String(a.root.at)));
}

// What taking a message back does to the list: a reply, or a first message nobody answered, leaves; a first message
// with answers stays as "Tin đã xóa" so the answers keep their place. files: the stored keys to delete afterwards.
export function deletePlan(comments, id) {
  const all = chatMessages(comments);
  const m = all.find((c) => c.id === id);
  if (!m) return null;
  const answered = !m.reply && all.some((c) => c.reply === m.id);
  return { msg: m, remove: !answered, files: m.file?.key ? [m.file.key] : [] };
}

// Threads past CHAT_KEEP_THREADS (by last activity): the ids of their messages and the stored keys of their files.
export function overflow(comments, keep = CHAT_KEEP_THREADS) {
  const old = threads(comments).slice(keep);
  const ids = new Set(); const files = [];
  for (const t of old) for (const c of [t.root, ...t.replies]) { ids.add(c.id); if (c.file?.key) files.push(c.file.key); }
  return { ids, files };
}

// A line for the activity log: who wrote what, short.
export const logLine = (text, file, isReply) => {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  const what = t ? `"${t.length > 60 ? `${t.slice(0, 60)}…` : t}"` : file ? `tệp ${file}` : 'một link';
  return `${isReply ? 'trả lời' : 'viết'} ở Trao đổi chung: ${what}${t && file ? ` kèm ${file}` : ''}`;
};
