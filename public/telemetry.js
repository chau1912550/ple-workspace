// "Sức khỏe Tool & Skill" (#/harness?tab=suc-khoe, the fifth sub-page of Harness & Tool): what the run logs say about
// the team's notes and tools. The counting is on the server (lib/telemetry.mjs, GET /api/telemetry?disc=), from the run
// digests; here the page: a discipline filter, four cards, the notes never opened, the notes used, a tool table to sort,
// and four ways of working set against the scores (with what such a comparison can and cannot say).
// Every value goes into the page through h`` (escaped).
import { h, api, render, actions, DISC } from './core.js';
import { TASK_DISCS } from './progress.js';

const CACHE = new Map(); // discipline → { loading } | { data } | { error }
const SORT = { key: 'calls', dir: -1 };
const onPage = () => /^#\/harness\?(.*&)?tab=suc-khoe(&|$)/.test(location.hash || '');
function load(disc, fresh = false) {
  const had = CACHE.get(disc);
  if (had && !fresh) return had; // an error stays until "Tính lại": no loop of failing calls
  CACHE.set(disc, { loading: true, data: had?.data });
  const q = new URLSearchParams(); if (disc) q.set('disc', disc); if (fresh) q.set('fresh', '1');
  api(`/api/telemetry${q.toString() ? `?${q}` : ''}`).then((data) => { CACHE.set(disc, { data }); if (onPage()) render(); },
    (e) => { CACHE.set(disc, { error: e.message, data: had?.data }); if (onPage()) render(); });
  return CACHE.get(disc);
}
const discOf = (q) => (TASK_DISCS.includes(q.get('nganh')) ? q.get('nganh') : '');
actions['tele-reload'] = () => { load(discOf(new URLSearchParams(location.hash.split('?')[1] || '')), true); render(); };
actions['tele-sort'] = (el) => {
  const k = el.dataset.key;
  if (SORT.key === k) SORT.dir = -SORT.dir; else { SORT.key = k; SORT.dir = k === 'name' ? 1 : -1; }
  render();
  setTimeout(() => document.querySelector(`[data-act="tele-sort"][data-key="${k}"]`)?.focus(), 0);
};

const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const int = (x) => (isNum(x) ? x.toLocaleString('vi-VN') : '—');
const dec = (x, d = 3) => (isNum(x) ? x.toFixed(d).replace('.', ',') : '—');
const pct = (x) => (isNum(x) ? `${(x * 100).toFixed(x < 0.1 && x > 0 ? 1 : 0).replace('.', ',')} %` : '—');
const signed = (x) => (!isNum(x) ? '—' : `${x > 0 ? '+' : x < 0 ? '−' : '±'}${dec(Math.abs(x))}`);
const day = (s) => (s ? `${String(s).slice(8, 10)}/${String(s).slice(5, 7)}` : '');

export const HEALTH_LEAD = 'Note và tool của đội được dùng ra sao trong các lượt đã chạy: note nào chưa từng được mở, tool nào hay lỗi, cách làm nào đi cùng điểm cao hơn.';
export const healthButton = () => h`<button class="btn primary" data-act="tele-reload">Tính lại số liệu</button>`;

export function tabHealth(q) {
  const disc = discOf(q);
  const c = load(disc);
  const filter = h`<div class="row hz-filter" role="group" aria-label="Lọc theo ngành">${[['', 'Mọi ngành'], ...TASK_DISCS.map((k) => [k, DISC[k] || k])]
    .map(([k, label]) => h`<a class="chip hz-f" href="#/harness?tab=suc-khoe${k ? `&nganh=${k}` : ''}" ${disc === k ? h`aria-current="true"` : ''}>${label}</a>`)}</div>`;
  if (!c.data) {
    return h`${filter}${c.error ? h`<div class="empty stack"><p>Không tính được số liệu: ${c.error}</p><div><button class="btn" data-act="tele-reload">Thử lại</button></div></div>`
      : h`<p class="empty" role="status">Đang tính số liệu từ nhật ký các lượt…</p>`}`;
  }
  const t = c.data;
  const m = t.meta;
  if (!m.runs) return h`${filter}<p class="empty">Chưa có lượt nào có nhật ký từng bước${disc ? ` ở ngành ${DISC[disc] || disc}` : ''}. Số liệu ở đây đếm từ nhật ký các lượt (bản tóm tắt log), nên cần ít nhất một lượt.</p>`;
  return h`${filter}
    ${c.loading ? h`<p class="small muted" role="status">Đang tính lại…</p>` : c.error ? h`<p class="small tag-bad">Lần tính lại vừa rồi lỗi: ${c.error}. Đang hiện số của lần trước.</p>` : ''}
    ${cardsHtml(t)}
    ${unusedHtml(t)}
    ${toolsHtml(t)}
    ${signalsHtml(t)}
    ${skillsHtml(t)}
    <p class="small muted">Tính lúc ${String(t.at || '').slice(11, 16)} ${day(String(t.at || '').slice(0, 10))}${t.cached ? ' (lưu tạm trên máy chủ 2 phút)' : ''}. Đếm từ ${int(m.runs)} lượt có nhật ký, ${int(m.steps)} bước; không đọc output của bộ chấm.</p>`;
}

function cardsHtml(t) {
  const m = t.meta;
  const ranked = t.tools.list.filter((x) => x.errors > 0);
  const enough = ranked.filter((x) => x.calls >= 5);
  const worst = (enough.length ? enough : ranked).sort((a, b) => b.errorRate - a.errorRate || b.errors - a.errors)[0];
  return h`<div class="tm-cards">
    <div class="card tm-card"><span class="tm-k">Lượt có nhật ký</span><p class="tm-v">${int(m.runs)}</p><p class="small muted">${int(m.scored)} lượt có điểm hợp lệ · ${int(m.tasks)} bài${m.from ? ` · ${day(m.from)}–${day(m.to)}` : ''}</p></div>
    <div class="card tm-card"><span class="tm-k">Note đã dùng</span><p class="tm-v">${int(t.skills.used)}/${int(t.skills.total)}</p><p class="small muted">vào prompt hay được agent tự mở ít nhất một lần</p></div>
    <div class="card tm-card"><span class="tm-k">Tool lỗi nhiều nhất</span>${worst ? h`<p class="tm-v mono">${worst.name}</p><p class="small muted">${pct(worst.errorRate)} lỗi (${int(worst.errors)}/${int(worst.calls)} lần gọi)</p>`
      : h`<p class="tm-v">Không có</p><p class="small muted">không bước nào báo lỗi</p>`}</div>
    <div class="card tm-card"><span class="tm-k">Chưa từng được mở</span><p class="tm-v">${int(t.skills.unused.length)}</p><p class="small muted">note chưa vào prompt và chưa được agent mở</p></div></div>`;
}

function unusedHtml(t) {
  const list = t.skills.unused;
  return h`<section class="card stack"><h2>Note chưa từng được mở · ${list.length}</h2>
    ${list.length ? h`<p class="small muted">Trong ${int(t.meta.runs)} lượt, các note này chưa vào prompt lần nào và agent cũng chưa tự mở. Xem lại dòng "Use when" của note, hay luật chọn note của harness.</p>
      <div class="row tm-chips">${list.map((n) => h`<a class="chip mono" href="#/skill/${n}">${n}</a>`)}</div>`
      : h`<p class="small">Mọi note đều đã được dùng ít nhất một lần.</p>`}</section>`;
}

const COLS = [['name', 'Tool'], ['calls', 'Lần gọi'], ['errors', 'Lỗi'], ['errorRate', 'Tỉ lệ lỗi'], ['avgSecs', 'Giây TB'], ['secs', 'Tổng giây'], ['runs', 'Số lượt']];
function toolsHtml(t) {
  const key = SORT.key; const dir = SORT.dir;
  const val = (x) => (key === 'name' ? x.name : x[key] ?? -1);
  const rows = [...t.tools.list].sort((a, b) => { const p = val(a); const q = val(b); return (typeof p === 'string' ? p.localeCompare(q) : p - q) * dir || b.calls - a.calls; });
  const th = ([k, label]) => h`<th scope="col" class="${k === 'name' ? '' : 'num'}" aria-sort="${key === k ? (dir > 0 ? 'ascending' : 'descending') : 'none'}">
    <button class="tm-sort" data-act="tele-sort" data-key="${k}">${label}<span aria-hidden="true">${key === k ? (dir > 0 ? ' ↑' : ' ↓') : ''}</span></button></th>`;
  return h`<section class="card stack"><h2>Tool · ${rows.length}</h2>
    <p class="small muted">Bấm tên cột để xếp. Lệnh chỉ ghi tên chương trình đứng đầu (python3, sed…) hay tên tool của đội; lệnh khác gom vào "khác". Lỗi: bước báo ERROR hay lệnh thoát với mã khác 0 (grep không tìm thấy gì cũng thoát mã 1).</p>
    <div class="tm-tw"><table class="tbl tm-tools"><thead><tr>${COLS.map(th)}<th scope="col">Lượt lỗi nhiều nhất</th></tr></thead><tbody>
      ${rows.map((x) => h`<tr><th scope="row"><span class="mono">${x.name}</span>${x.team ? h` <span class="chip tm-team">tool đội</span>` : x.step ? h` <span class="chip">bước</span>` : ''}${x.label && x.label !== x.name ? h`<div class="small muted">${x.label}</div>` : ''}</th>
        <td class="num">${int(x.calls)}</td><td class="num">${int(x.errors)}</td><td class="num ${x.errorRate >= 0.2 && x.calls >= 5 ? 'tag-bad' : ''}">${pct(x.errorRate)}</td>
        <td class="num">${dec(x.avgSecs, 1)}</td><td class="num">${dec(x.secs, 0)}</td><td class="num">${int(x.runs)}</td>
        <td class="small">${x.worstRuns.length ? x.worstRuns.map((w, i) => h`${i ? ', ' : ''}<a class="mono" href="#/luot/${w.trace}">${w.task}</a> (${w.errors})`) : h`<span class="muted">—</span>`}</td></tr>`)}</tbody></table></div>
    ${t.tools.harness.length ? h`<p class="small muted"><b>Theo tên tool của harness:</b> ${t.tools.harness.map((x) => `${x.name} ${int(x.calls)}`).join(' · ')}</p>` : ''}</section>`;
}

function signalsHtml(t) {
  const side = (s) => (s.n ? h`${int(s.n)} lượt · TB ${dec(s.mean)} · trung vị ${dec(s.median)}${s.lowSample ? h` <span class="chip tm-small">mẫu nhỏ</span>` : ''}` : h`<span class="muted">không có lượt</span>`);
  return h`<section class="card stack"><h2>Cách làm và điểm</h2>
    <p class="small">Đây là <b>tương quan</b> trên ${int(t.meta.scored)} lượt có điểm hợp lệ, không phải nhân quả: bài khó và bài dễ khác nhau, và một lượt có thể làm nhiều việc cùng lúc. Nhóm dưới ${t.meta.smallSample} lượt chỉ để tham khảo.</p>
    <div class="tm-tw"><table class="tbl tm-sig"><thead><tr><th scope="col">Cách làm</th><th scope="col">Lượt có làm</th><th scope="col">Lượt không làm</th><th scope="col" class="num">Chênh điểm TB</th></tr></thead><tbody>
      ${t.signals.map((s) => h`<tr><th scope="row">${s.label}</th><td>${side(s.yes)}</td><td>${side(s.no)}</td><td class="num">${signed(s.delta)}</td></tr>`)}</tbody></table></div></section>`;
}

function skillsHtml(t) {
  const used = t.skills.list.filter((s) => s.runs);
  return h`<section class="card stack"><h2>Note đã dùng · ${used.length}</h2>
    ${used.length ? h`<div class="tm-tw"><table class="tbl tm-skills"><thead><tr><th scope="col">Note</th><th scope="col">Ngành</th><th scope="col" class="num">Vào prompt</th><th scope="col" class="num">Agent tự mở</th><th scope="col" class="num">Điểm TB khi dùng</th></tr></thead><tbody>
      ${used.map((s) => h`<tr><th scope="row"><a class="mono" href="#/skill/${s.name}">${s.name}</a></th><td>${DISC[s.disc] || (s.disc === 'G' ? 'Chung' : s.disc)}</td>
        <td class="num">${int(s.pushed)}</td><td class="num">${int(s.opened)}</td><td class="num">${s.scored ? h`${dec(s.avgScore)} <span class="small muted">(${s.scored})</span>` : h`<span class="muted">—</span>`}</td></tr>`)}</tbody></table></div>
      <p class="small muted">Số trong ngoặc: số lượt có điểm hợp lệ đã dùng note đó. Note luôn vào prompt thì điểm TB gần bằng điểm TB chung.</p>`
      : h`<p class="empty">Chưa note nào được dùng trong các lượt này.</p>`}</section>`;
}
