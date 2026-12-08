// Accounts for the web on Vercel (on the machine the page keeps "Xem như" and needs no login). Same design as
// hackathon/team-web docs/SPEC.md §4: scrypt passwords, a signed HttpOnly cookie, a temporary password must be changed
// at the first login, 5 wrong passwords lock that name for 15 minutes. Accounts are made by tools/sync-vercel.mjs on
// Châu's machine (the temporary passwords show only there); Châu can give a member a new temporary password on the web.
import { scrypt, randomBytes, timingSafeEqual, createHmac } from 'node:crypto';
import { promisify } from 'node:util';

const scryptP = promisify(scrypt);
const SCRYPT = { N: 16384, r: 8, p: 1 };
export const USERS = ['chau', 'phuong', 'hoc', 'tuan', 'hung'];
export const MIN_PASSWORD = 10;
const COOKIE = 'ple_s';
const MAX_AGE = 14 * 24 * 3600;
const LOCK = { tries: 5, secs: 15 * 60 };

export async function hashPassword(pw) {
  const salt = randomBytes(16);
  const key = await scryptP(String(pw), salt, 64, SCRYPT);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}
export async function checkPassword(pw, rec) {
  const [kind, s, k] = String(rec || '').split('$');
  if (kind !== 'scrypt' || !s || !k) return false;
  const want = Buffer.from(k, 'base64');
  const got = await scryptP(String(pw), Buffer.from(s, 'base64'), want.length, SCRYPT);
  return got.length === want.length && timingSafeEqual(got, want);
}
// Easy to read out and type: no 0/o, 1/l/i. 12 letters from 31 (about 59 bits), shown as xxxx-xxxx-xxxx.
export function tempPassword() {
  const A = 'abcdefghjkmnpqrstuvwxyz23456789';
  return [...randomBytes(12)].map((x) => A[x % A.length]).join('').replace(/(.{4})(?=.)/g, '$1-');
}
export async function newAccount() {
  const temp = tempPassword();
  return { temp, rec: { pw: await hashPassword(temp), tv: 1, mustChange: true, at: new Date().toISOString() } };
}

// The signing key is made once in the store (never in the repo, never an env var to copy by hand).
let SECRET = null;
async function secret(kv) {
  if (SECRET) return SECRET;
  await kv.setIfMissing('plews:secret', randomBytes(32).toString('base64'));
  SECRET = await kv.get('plews:secret');
  return SECRET;
}
const b64u = (b) => Buffer.from(b).toString('base64url');
const mac = (key, payload) => createHmac('sha256', key).update(payload).digest('base64url');
function cookieOf(req) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE) return v.join('=');
  }
  return '';
}
function setCookie(req, res, value, age) {
  const secure = String(req.headers['x-forwarded-proto'] || '').includes('https') ? '; Secure' : '';
  res.setHeader('set-cookie', `${COOKIE}=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${age}${secure}`);
}
async function signIn(req, res, kv, id, tv) {
  const payload = b64u(JSON.stringify({ u: id, tv, exp: Date.now() + MAX_AGE * 1000 }));
  setCookie(req, res, `${payload}.${mac(await secret(kv), payload)}`, MAX_AGE);
}

// Who sent this request: { id, mustChange } or null. A password change or reset bumps tv, which logs out old cookies.
export async function sessionUser(req, kv) {
  const [payload, sig] = cookieOf(req).split('.');
  if (!payload || !sig) return null;
  const want = Buffer.from(mac(await secret(kv), payload)); const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  let s;
  try { s = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')); } catch { return null; }
  if (!s || !USERS.includes(s.u) || !(s.exp > Date.now())) return null;
  const rec = (await kv.get('plews:users'))?.[s.u];
  if (!rec || rec.tv !== s.tv) return null;
  return { id: s.u, mustChange: !!rec.mustChange };
}

// GET/POST /api/auth and POST /api/users. Returns true when it answered the request.
export async function authRoute({ req, res, path, body, kv, send }) {
  const users = await kv.get('plews:users');
  const me = await sessionUser(req, kv);
  if (path === '/api/auth' && req.method === 'GET') {
    return send(res, 200, { hosted: true, me: me?.id || null, mustChange: !!me?.mustChange, setupNeeded: !users }), true;
  }
  if (req.method !== 'POST') return send(res, 404, { error: 'không có' }), true;
  const b = body;
  if (path === '/api/auth' && b.action === 'login') {
    const id = String(b.user || '');
    if (!users) return send(res, 503, { error: 'Web chưa có tài khoản: Châu chạy node tools/sync-vercel.mjs trên máy.', setupNeeded: true }), true;
    if (!USERS.includes(id) || !users[id]) return send(res, 401, { error: 'Sai tên hay mật khẩu' }), true;
    const failKey = `plews:fail:${id}`;
    if (Number(await kv.get(failKey)) >= LOCK.tries) return send(res, 429, { error: `Sai mật khẩu ${LOCK.tries} lần: tên này bị khóa 15 phút. Hỏi Châu cấp mật khẩu tạm mới nếu quên.` }), true;
    if (!(await checkPassword(String(b.password || ''), users[id].pw))) {
      const n = await kv.bump(failKey, LOCK.secs);
      return send(res, 401, { error: n >= LOCK.tries ? `Sai mật khẩu ${LOCK.tries} lần: tên này bị khóa 15 phút.` : `Sai tên hay mật khẩu (còn ${LOCK.tries - n} lần thử)` }), true;
    }
    await kv.del(failKey);
    await signIn(req, res, kv, id, users[id].tv);
    return send(res, 200, { me: id, mustChange: !!users[id].mustChange }), true;
  }
  if (path === '/api/auth' && b.action === 'logout') {
    setCookie(req, res, '', 0);
    return send(res, 200, { ok: true }), true;
  }
  if (!me) return send(res, 401, { error: 'Cần đăng nhập', login: true }), true;
  if (path === '/api/auth' && b.action === 'password') {
    const next = String(b.next || '');
    if (!(await checkPassword(String(b.current || ''), users[me.id].pw))) return send(res, 400, { error: 'Mật khẩu hiện tại không đúng' }), true;
    if (next.length < MIN_PASSWORD) return send(res, 400, { error: `Mật khẩu mới cần ít nhất ${MIN_PASSWORD} ký tự` }), true;
    if (next === String(b.current)) return send(res, 400, { error: 'Mật khẩu mới phải khác mật khẩu tạm' }), true;
    const rec = { ...users[me.id], pw: await hashPassword(next), tv: users[me.id].tv + 1, mustChange: false, changedAt: new Date().toISOString() };
    await kv.set('plews:users', { ...users, [me.id]: rec });
    await signIn(req, res, kv, me.id, rec.tv);
    return send(res, 200, { me: me.id, mustChange: false }), true;
  }
  if (path === '/api/users' && b.action === 'reset') {
    if (me.id !== 'chau' || me.mustChange) return send(res, 403, { error: 'Chỉ Châu cấp lại mật khẩu' }), true;
    const id = String(b.id || '');
    if (!USERS.includes(id) || id === 'chau') return send(res, 400, { error: 'Chọn một thành viên (Châu tự đổi mật khẩu của mình)' }), true;
    const { temp, rec } = await newAccount();
    await kv.set('plews:users', { ...users, [id]: { ...rec, tv: (users[id]?.tv || 0) + 1 } });
    await kv.del(`plews:fail:${id}`);
    return send(res, 200, { id, tempPassword: temp }), true;
  }
  return send(res, 404, { error: 'không có' }), true;
}
