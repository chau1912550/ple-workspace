// Bảng điểm (#/bang-diem): how the organisers score, the public leaderboard, and the team's own runs with their cost.
// Two sources, both read-only:
// - /leaderboard.json: a static copy of the public leaderboard (tools/pull-leaderboard.mjs; public data, kept in git);
// - /api/metrics: the team's runs, from results/_compare/run-metrics.json of the hackathon project (lib/backend.mjs).
// Every text taken from either source goes through h`` (escaped); a link is used only when it is a plain https address.
import { S, h, raw, render, api, copy, toast, actions, when, taskHref } from './core.js';
import { viewCompare } from './compare.js';

const TEAM_MODEL = 'Gemini 4 Neon';
const TEAM_HARNESS = { hermes: 'đội dùng', agy: 'đối chứng' };
const SOURCE = 'https://ple-bench.com/leaderboard';
const SETS = { dev: ['Dev', 'bộ dev'], test: ['Ẩn', 'bộ ẩn'], all: ['Cả', 'cả hai bộ'] };
const DOMS = { overall: 'Tổng', structural: 'Kết cấu', civil: 'Xây dựng', electrical: 'Điện', mechanical: 'Cơ khí' };
const METRICS = { score: 'Điểm', cost: 'Chi phí mỗi bài', min: 'Phút mỗi bài' };
const ROUTE = { plan: 'Gói', api: 'API' };
const CACHE_WORD = { bad: 'kém', warn: 'cần xem', ok: 'tốt' };

// Numbers the Vietnamese way: decimal comma, a dot between thousands. Anything that is not a finite number is a dash.
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const dec = (x, d = 3) => (isNum(x) ? x.toFixed(d).replace('.', ',') : '—');
const whole = (x) => (isNum(x) ? Math.round(x).toLocaleString('vi-VN') : '—');
const usd = (x) => (isNum(x) ? `$${dec(x, 2)}` : '—');
const mins = (x) => (isNum(x) ? (Number.isInteger(x) ? String(x) : dec(x, 1)) : '—');
const teamTag = (k) => (Object.hasOwn(TEAM_HARNESS, k) ? TEAM_HARNESS[k] : '');
const safeUrl = (u) => (typeof u === 'string' && /^https:\/\/[\w.-]+(?:\/[\w./?=&%-]*)?$/.test(u) ? u : SOURCE);
// Below 50% bad, 50 to 80% worth a look, above 80% good.
const cacheLevel = (x) => (!isNum(x) ? '' : x < 0.5 ? 'bad' : x <= 0.8 ? 'warn' : 'ok');

const view = () => (S.bd ||= { set: 'test', dom: 'overall', metric: 'score', neon: false });
const here = () => (location.hash || '').split('?')[0] === '#/bang-diem';
// Loaded once per page load; null → { loading } → { data } or { error }. The run metrics have a "Tải lại" button.
let LB = null;
let MT = null;
// Paint again when a load ends, only if this page is still the one shown. The focus stays where the person left it:
// on the page title after arriving, on "Tải lại" after pressing it (refocus).
let refocus = '';
function repaint() {
  if (!here()) return;
  const back = refocus || (document.activeElement?.matches?.('#main h1') ? '#main h1' : '');
  refocus = '';
  render();
  if (back) document.querySelector(back)?.focus({ preventScroll: true });
}
function leaderboard() {
  if (!LB) {
    LB = { loading: true };
    fetch('/leaderboard.json').then((r) => (r.ok ? r.json() : Promise.reject(new Error(`máy chủ trả mã ${r.status}`))))
      .then((d) => {
        if (!Object.keys(SETS).every((k) => Array.isArray(d?.sets?.[k]?.domains?.overall?.rows))) throw new Error('tệp không đúng dạng (thiếu bộ dev, ẩn hay cả hai)');
        LB = { data: d };
      })
      .catch((e) => { LB = { error: e.message }; })
      .then(repaint);
  }
  return LB;
}
function metrics() {
  if (!MT) {
    MT = { loading: true };
    api('/api/metrics').then((d) => { MT = { data: { updated: d.updated || null, price: d.price || null, runs: (Array.isArray(d.runs) ? d.runs : []).filter((r) => r && typeof r === 'object') } }; })
      .catch((e) => { MT = { error: e.message }; })
      .then(repaint);
  }
  return MT;
}
// The hero's numbers (ws.js HERO_FACTS).
// The runs the page shows (Châu, 2026-12-10): the team's main harness, Hermes on the paid API, and the free comparison
// agy-v3 on the Antigravity plan. Rehearsal runs on other harness names stay in the metrics file and are not listed.
const SHOWN = (r) => (/hermes/i.test(r.harness || '') && r.route === 'api') || r.harness === 'agy-v3';
const shownRuns = (runs) => runs.filter(SHOWN);
export const scoreboardFacts = () => [['85', 'bài: 29 dev và 56 ẩn', ''], ...(MT?.data ? [[String(shownRuns(MT.data.runs).length), 'lượt của đội có số liệu', '']] : [])];

// ---------- the chosen table of the leaderboard ----------
function tableOf(lb, v) {
  const set = lb.sets[v.set] || lb.sets.test;
  const dom = set.domains?.[v.dom] || set.domains.overall;
  const cols = (Array.isArray(set.harnesses) ? set.harnesses : []).filter((x) => typeof x === 'string');
  const rows = (Array.isArray(dom.rows) ? dom.rows : []).filter((r) => r && typeof r === 'object' && r.cells && typeof r.cells === 'object');
  return { set, dom, cols, rows };
}
// "Ẩn 56 bài" on a button, "bộ ẩn 56 bài" in a sentence; the count comes from the file.
const setLabel = (lb, k, i = 0) => { const n = lb.sets[k]?.domains?.overall?.tasks; return `${SETS[k][i]}${isNum(n) ? ` ${n} bài` : ''}`; };
const better = { score: (a, b) => a > b, cost: (a, b) => a < b, min: (a, b) => a < b };
// The best number of a row: highest score, lowest cost, fewest minutes. A row with one number has no best.
function bestOf(cells, metric) {
  const list = Object.values(cells).map((c) => c?.[metric]).filter(isNum);
  return list.length > 1 ? list.reduce((a, b) => (better[metric](b, a) ? b : a)) : null;
}
// One number of the table. The slot for the native dot is always there, so digits line up down a column.
function cell(c, metric, best) {
  const x = c?.[metric];
  if (!isNum(x)) return h`<span class="muted" title="Bảng công khai không có số này">—</span><i class="bd-nat"></i>`;
  const top = best !== null && x === best;
  const native = c.native === true;
  const sub = metric === 'score' ? (isNum(c.spread) ? h`<span class="bd-sub" title="Độ lệch giữa các lượt chạy">±${dec(c.spread)}</span>` : '')
    : metric === 'cost' && c.cost_est === true ? h`<span class="bd-sub">ước tính</span>` : '';
  return h`<span class="bd-v${top ? ' best' : ''}">${metric === 'score' ? dec(x) : metric === 'cost' ? usd(x) : mins(x)}</span><i class="bd-nat${native ? ' on' : ''}"${native ? raw(' title="Harness gốc của model này"') : ''}></i>${top ? h`<span class="sr"> (tốt nhất hàng)</span>` : ''}${native ? h`<span class="sr"> (harness gốc)</span>` : ''}${sub}`;
}
function boardTable(lb, v) {
  const { dom, cols, rows } = tableOf(lb, v);
  const shown = v.neon ? rows.filter((r) => r.model === TEAM_MODEL) : rows;
  if (!shown.length) return h`<p class="empty">Bảng này không có hàng nào${v.neon ? ` của ${TEAM_MODEL}` : ''}.</p>`;
  // A few models also ran on their maker's own harness, which is not one of the shared columns.
  const extra = shown.some((r) => Object.keys(r.cells).some((k) => !cols.includes(k)));
  const col = (k) => `num${teamTag(k) ? ' tc' : ''}`;
  const head = h`<tr><th scope="col" class="m">Model</th>${cols.map((k) => h`<th scope="col" class="${col(k)}">${k}${teamTag(k) ? h`<span class="bd-sub">${teamTag(k)}</span>` : ''}</th>`)}${extra ? h`<th scope="col" class="num" title="Harness của chính hãng làm model, không nằm trong các harness chung">Harness riêng</th>` : ''}</tr>`;
  const body = shown.map((r) => {
    const team = r.model === TEAM_MODEL;
    const best = bestOf(r.cells, v.metric);
    const own = Object.keys(r.cells).filter((k) => !cols.includes(k));
    return h`<tr${team ? raw(' class="tr"') : ''}><th scope="row" class="m"><span class="bd-rk">${isNum(r.rank) ? r.rank : ''}</span>${r.model}${team ? h` <span class="bd-tag">model của đội</span>` : ''}</th>${cols.map((k) => h`<td class="${col(k)}">${cell(r.cells[k], v.metric, best)}</td>`)}${extra ? h`<td class="num">${own.map((k) => h`<span class="bd-own">${k}</span>${cell(r.cells[k], v.metric, best)}`)}</td>` : ''}</tr>`;
  });
  const avg = dom.avg && typeof dom.avg === 'object' ? dom.avg : null;
  const foot = avg ? h`<tfoot><tr><th scope="row" class="m"><span class="bd-rk"></span>Trung bình các model</th>${cols.map((k) => h`<td class="${col(k)}">${cell(avg[k], v.metric, null)}</td>`)}${extra ? h`<td></td>` : ''}</tr></tfoot>` : '';
  return h`<div class="bd-scroll" tabindex="0" role="region" aria-label="Bảng công khai, ${METRICS[v.metric]}. Cuộn ngang được."><table class="tbl bd-tbl bd-lb"><thead>${head}</thead><tbody>${body}</tbody>${foot}</table></div>`;
}

// ---------- Gemini 4 Neon by harness: the trade-off at a glance ----------
function neonList(lb, v) {
  const neon = tableOf(lb, v).rows.find((r) => r.model === TEAM_MODEL);
  if (!neon) return [];
  return Object.entries(neon.cells).filter(([, c]) => c && typeof c === 'object').map(([k, c]) => ({ k, score: c.score, spread: c.spread, cost: c.cost, est: c.cost_est === true, min: c.min, native: c.native === true }))
    .sort((a, b) => (isNum(b.score) ? b.score : -1) - (isNum(a.score) ? a.score : -1));
}
// hermes against agy in words: is the score gap larger than the run-to-run spread, and what does it cost.
function tradeoff(list) {
  const hm = list.find((x) => x.k === 'hermes'); const ag = list.find((x) => x.k === 'agy');
  if (!hm || !ag || !isNum(hm.score) || !isNum(ag.score)) return '';
  const gap = Math.round((hm.score - ag.score) * 1000);
  const band = Math.max(isNum(hm.spread) ? hm.spread : 0, isNum(ag.spread) ? ag.spread : 0);
  const score = gap === 0 ? 'hermes bằng điểm agy' : `hermes ${gap > 0 ? 'hơn' : 'kém'} agy ${dec(Math.abs(gap) / 1000)} điểm`;
  const within = gap === 0 || !band ? '' : Math.abs(gap) <= Math.round(band * 1000)
    ? `, nằm trong độ lệch giữa các lượt (±${dec(band)}): hai harness chưa thật sự khác nhau`
    : `, lớn hơn độ lệch giữa các lượt (±${dec(band)})`;
  const ratio = isNum(hm.cost) && isNum(ag.cost) && ag.cost > 0 ? hm.cost / ag.cost : null;
  const cost = ratio === null ? '' : ` Chi phí ${usd(hm.cost)} so với ${usd(ag.cost)} mỗi bài: ${ratio >= 1 ? 'gấp' : 'bằng'} ${dec(ratio, 2)} lần.`;
  return `${score}${within}.${cost}`;
}
function neonCard(lb, v) {
  const list = neonList(lb, v);
  const where = `${setLabel(lb, v.set)} · ${DOMS[v.dom]}`;
  if (!list.length) return h`<section class="card stack"><h3>${TEAM_MODEL} theo harness <span class="bd-scope">${where}</span></h3><p class="empty">Bảng này không có hàng của ${TEAM_MODEL}.</p></section>`;
  const ag = list.find((x) => x.k === 'agy');
  const ratio = (x) => (ag && isNum(ag.cost) && ag.cost > 0 && isNum(x.cost) ? x.cost / ag.cost : null);
  const words = tradeoff(list);
  return h`<section class="card stack"><h3>${TEAM_MODEL} theo harness <span class="bd-scope">${where}</span></h3>
    <div class="bd-scroll" tabindex="0" role="region" aria-label="${TEAM_MODEL} theo harness. Cuộn ngang được."><table class="tbl bd-tbl">
      <thead><tr><th scope="col" class="m">Harness</th><th scope="col" class="num">Điểm</th><th scope="col" class="num">± giữa các lượt</th><th scope="col" class="num">$ mỗi bài</th><th scope="col" class="num">Phút mỗi bài</th><th scope="col" class="num">Chi phí so với agy</th></tr></thead>
      <tbody>${list.map((x, i) => h`<tr${teamTag(x.k) ? raw(' class="tr"') : ''}><th scope="row" class="m"><span class="bd-rk">${i + 1}</span>${x.k}${teamTag(x.k) ? h` <span class="bd-tag">${teamTag(x.k)}</span>` : ''}${x.native ? h` <span class="bd-tag quiet">harness gốc</span>` : ''}</th>
        <td class="num"><span class="bd-v${i === 0 && isNum(x.score) ? ' best' : ''}">${dec(x.score)}</span></td><td class="num">${isNum(x.spread) ? `±${dec(x.spread)}` : '—'}</td>
        <td class="num">${usd(x.cost)}${x.est ? h`<span class="bd-sub">ước tính</span>` : ''}</td><td class="num">${mins(x.min)}</td>
        <td class="num">${x.k === 'agy' ? h`<span class="muted">mốc so</span>` : ratio(x) === null ? '—' : `×${dec(ratio(x), 2)}`}</td></tr>`)}</tbody></table></div>
    ${words ? h`<p class="bd-take"><b>hermes so với agy:</b> ${words}</p>` : ''}</section>`;
}
// The leaderboard gives one cost and one time per set: a discipline's table repeats the set's numbers.
function sameCostAsOverall(lb, v) {
  if (v.dom === 'overall') return false;
  const { rows } = tableOf(lb, v);
  const all = tableOf(lb, { ...v, dom: 'overall' }).rows;
  return rows.length > 0 && rows.every((r) => { const o = all.find((x) => x.model === r.model); return !!o && Object.entries(r.cells).every(([k, c]) => c?.cost === o.cells[k]?.cost && c?.min === o.cells[k]?.min); });
}

// ---------- the three sections (shown in the order: team runs, public board, how scoring works) ----------
function howCard() {
  return h`<section class="card stack"><dl class="bd-facts">
    <div><dt>Bộ bài</dt><dd><b>85 bài</b>: 29 bài dev công khai và 56 bài ẩn, thuộc 4 ngành (Kết cấu, Xây dựng, Điện, Cơ khí). Mỗi bài chạy trong container riêng, không có mạng, tối đa 6 giờ.</dd></div>
    <div><dt>Điểm một bài</dt><dd>Từ <b>0 đến 1</b>. Script tự động kiểm phần định lượng (con số, tệp, CAD/IFC, ràng buộc). Giám khảo LLM (Claude Opus 5.5) chấm phần viết mở (bản ghi nhớ, thư trả lời, bản nhận xét, tin nhắn cuối) theo thang điểm của chuyên gia. Có bài dùng cả hai.</dd></div>
    <div><dt>Điểm trên bảng</dt><dd>Mỗi cặp model × harness chạy <b>3 lượt</b>, lấy trung bình. Số “± x” là độ lệch giữa các lượt. Hai harness cùng model chênh nhau trong khoảng đó thì chưa thật sự khác nhau: ban tổ chức tự ghi chú rằng trên Gemini 4 Neon, codex 0,593 và agy 0,591 nằm trong dao động giữa các lượt.</dd></div>
    <div><dt>Chi phí một bài</dt><dd>Số token đã dùng nhân với giá niêm yết, tính cả phần đọc từ cache. Mỗi model chạy ở mức suy luận cao nhất của nó (Gemini 4 Neon: mức <b>XHIGH</b>).</dd></div>
    <div><dt>Vòng 2 của cuộc thi</dt><dd>Chấm trên <b>56 bài ẩn</b>, mỗi bài 3 lượt. Giải trao cho 3 hệ thống có điểm trung bình cao nhất trong số các hệ thống nằm trên đường biên Pareto giữa điểm và chi phí, nên chi phí mỗi bài cũng quyết định, không chỉ điểm. Điểm trung bình tối thiểu <b>0,138</b>.</dd></div>
    <div><dt>Đội mình</dt><dd>Model <b>Gemini 4 Neon</b> mức XHIGH. Harness <b>Hermes</b> (<code>hermes-harness</code>) cùng skill và công cụ của đội. <code>agy-harness</code> chạy trên gói Antigravity, giữ làm bản đối chứng miễn phí.</dd></div>
  </dl>
  <p class="bd-src">Nguồn: <a href="${SOURCE}" target="_blank" rel="noopener noreferrer">ple-bench.com/leaderboard</a> (đọc ngày 08/12/2026) và trang Overview của cuộc thi trên Kaggle.</p></section>`;
}
const pills = (act, cur, list) => list.map(([k, label]) => h`<button type="button" class="kb-pill all" data-act="${act}" data-v="${k}" aria-pressed="${String(k) === String(cur)}">${label}</button>`);
function boardSection() {
  const lb = leaderboard();
  if (lb.loading) return h`<section class="card"><p class="muted">Đang tải bảng công khai…</p></section>`;
  if (lb.error) return h`<section class="card stack"><p class="note-bad">Không tải được bảng công khai: ${lb.error}. Tệp public/leaderboard.json do tools/pull-leaderboard.mjs chép vào.</p><div><button class="btn sm" data-act="bd-retry">Thử lại</button></div></section>`;
  const v = view(); const d = lb.data;
  const { set, dom } = tableOf(d, v);
  const group = (label, body) => h`<div class="g" role="group" aria-label="${label}"><span class="gl">${label}</span><div class="gp">${body}</div></div>`;
  return h`<section class="card bd-ctl">
      ${group('Bộ bài', pills('bd-set', v.set, Object.keys(SETS).map((k) => [k, setLabel(d, k)])))}
      ${group('Ngành', pills('bd-dom', v.dom, Object.entries(DOMS).map(([k, l]) => [k, isNum(set.domains?.[k]?.tasks) && k !== 'overall' ? h`${l} <span class="cnt">${set.domains[k].tasks}</span>` : l])))}
      ${group('Số đo', pills('bd-metric', v.metric, Object.entries(METRICS)))}
      ${group('Model', pills('bd-neon', v.neon ? '1' : '0', [['0', 'Mọi model'], ['1', `Chỉ ${TEAM_MODEL}`]]))}
    </section>
    ${neonCard(d, v)}
    <section class="card stack">
      <h3>${METRICS[v.metric]} theo model và harness <span class="bd-scope">${setLabel(d, v.set)} · ${DOMS[v.dom]}${isNum(dom.tasks) ? ` · ${dom.tasks} bài` : ''}</span></h3>
      ${boardTable(d, v)}
      <ul class="bd-legend">
        <li><span><b>Chữ đậm</b>: ${v.metric === 'score' ? 'điểm cao nhất' : v.metric === 'cost' ? 'chi phí thấp nhất' : 'ít phút nhất'} trong hàng</span></li>
        <li><i class="bd-nat on"></i>harness gốc của model</li>
        <li><i class="bd-sw"></i>của đội: model ${TEAM_MODEL}, harness hermes (đội dùng) và agy (đối chứng)</li>
        ${v.metric === 'score' ? h`<li>± là độ lệch giữa các lượt chạy</li>` : ''}
      </ul>
      ${v.metric !== 'score' && sameCostAsOverall(d, v) ? h`<p class="small muted">Chi phí và phút là số của cả bộ bài: bảng công khai không tách hai số này theo ngành.</p>` : ''}
      <p class="bd-src">Nguồn: <a href="${safeUrl(set.url)}" target="_blank" rel="noopener noreferrer">ple-bench.com/leaderboard</a> · lấy lúc ${when(d.fetched)}${d.judge ? ` · giám khảo ${d.judge}` : ''} · thứ hạng theo bảng công khai</p>
    </section>`;
}
function runRow(r) {
  const known = (S.d.tasks || []).some((t) => t.id === r.task);
  // A share of nothing is not 0%: a run whose log recorded no input tokens has no cache-hit rate.
  const share = r.prompt_mtok === 0 ? null : r.cache_share;
  const level = cacheLevel(share);
  const tokens = [isNum(r.out_ktok) ? `Token ra: ${dec(r.out_ktok, 1)} nghìn` : '', isNum(r.think_ktok) ? `token suy nghĩ: ${dec(r.think_ktok, 1)} nghìn` : ''].filter(Boolean).join(' · ');
  return h`<tr><th scope="row" class="m" title="${r.run}">${known ? h`<a class="mono task-link" href="${taskHref(r.task)}">${r.task}</a>` : h`<span class="mono">${r.task || '—'}</span>`}
      <span class="bd-sub">${r.started ? when(r.started) : 'chưa rõ giờ'}${r.status === 'running' ? h` · <span class="bd-run">đang chạy</span>` : ''}</span></th>
    <td class="mono">${r.harness || '—'}</td><td>${Object.hasOwn(ROUTE, r.route) ? ROUTE[r.route] : r.route || '—'}</td>
    <td>${r.model || '—'}${r.effort ? h`<span class="bd-sub">mức ${r.effort}</span>` : ''}</td>
    <td class="num">${isNum(r.score) ? h`<span class="bd-v best">${dec(r.score)}</span>` : h`<span class="muted" title="${r.status === 'running' ? 'Lượt đang chạy' : 'Chưa có điểm'}">—</span>`}</td>
    <td class="num">${dec(r.minutes, 1)}${isNum(r.model_min) ? h`<span class="bd-sub">chờ model ${dec(r.model_min, 1)}</span>` : ''}</td>
    <td class="num">${whole(r.model_calls)}</td><td class="num">${whole(r.tool_calls)}</td>
    <td class="num"${tokens ? raw(` title="${tokens}"`) : ''}>${dec(r.prompt_mtok, 2)}</td>
    <td class="num bd-cache ${level}"${level ? raw(` title="Trúng cache: ${CACHE_WORD[level]}"`) : ''}>${isNum(share) ? h`${dec(share * 100, 1)}%<span class="sr"> (${CACHE_WORD[level]})</span>` : h`<span class="muted" title="${r.prompt_mtok === 0 ? 'Lượt này không ghi token vào nên không tính được' : 'Chưa có số'}">—</span>`}</td>
    <td class="num">${usd(r.usd)}${isNum(r.usd) && r.usd_is_estimate ? h`<span class="bd-sub">ước tính</span>` : ''}</td>
    <td class="num">${whole(r.final_chars)}</td></tr>`;
}
// The public dev averages of Gemini 4 Neon on the team's two harnesses: what one run of a dev task can be held against.
function devLine() {
  const d = LB?.data; if (!d) return h`<p class="small muted">Mốc so từ bảng công khai chưa tải được.</p>`;
  const cells = d.sets.dev.domains.overall.rows.find((r) => r.model === TEAM_MODEL)?.cells || {};
  const one = (k) => (cells[k] && isNum(cells[k].score) ? h`<b>${k}</b> ${dec(cells[k].score)} điểm · ${usd(cells[k].cost)} mỗi bài · ${mins(cells[k].min)} phút mỗi bài` : h`<b>${k}</b> không có số`);
  return h`<p class="small">Mốc so, trung bình công khai của ${TEAM_MODEL} trên ${setLabel(d, 'dev', 1)}: ${one('agy')}; ${one('hermes')}.</p>`;
}
function teamSection() {
  const m = metrics();
  const price = m.data?.price || {};
  const inPrice = isNum(price.input) ? price.input : 3;
  const perMillion = Number.isInteger(inPrice) ? `$${inPrice}` : usd(inPrice);
  const why = h`<p class="small muted">Vì sao theo dõi trúng cache và tin nhắn cuối: chi phí mỗi bài được tính vào giải Pareto. Một lời gọi trượt cache trên ngữ cảnh 400 nghìn token tốn khoảng ${usd(0.4 * inPrice)} ở giá ${perMillion} mỗi triệu token vào${isNum(price.cache) ? `, so với khoảng ${usd(0.4 * price.cache)} khi trúng cache` : ''}. Tin nhắn cuối là phần giám khảo LLM chấm theo thang điểm, nên cần biết agent viết dài hay ngắn.</p>`;
  const reload = h`<button class="btn sm" data-act="bd-reload">Tải lại</button>`;
  if (m.loading) return h`<section class="card stack"><p class="muted">Đang tải số liệu lượt chạy…</p></section>`;
  if (m.error) return h`<section class="card stack"><p class="note-bad">Không tải được số liệu lượt chạy: ${m.error}</p><div>${reload}</div>${devLine()}${why}</section>`;
  const runs = shownRuns(m.data.runs);
  const left = m.data.runs.length - runs.length;
  const hosted = !!S.d.host?.hosted;
  const top = h`<div class="row bd-top"><p class="small muted">${runs.length ? `${runs.length} lượt Hermes (API) và agy-v3 (gói), mới nhất ở trên` : 'Chưa có lượt nào'}${left ? ` · không liệt kê ${left} lượt tập dượt trên harness khác` : ''}${m.data.updated ? ` · cập nhật ${when(m.data.updated)}` : ''}</p>${reload}</div>`;
  if (!runs.length) {
    return h`<section class="card stack">${top}<p class="empty">Chưa có số liệu lượt chạy. Dự án mẹ ghi tệp results/_compare/run-metrics.json sau mỗi lượt; ${hosted ? 'khi đã có tệp, Châu chạy node tools/sync-vercel.mjs trên máy để đẩy lên web.' : 'có tệp rồi thì bấm Tải lại.'}</p>${devLine()}${why}</section>`;
  }
  return h`<section class="card stack">${top}
    <div class="bd-scroll" tabindex="0" role="region" aria-label="Lượt của đội. Cuộn ngang được."><table class="tbl bd-tbl bd-runs">
      <thead><tr><th scope="col" class="m">Bài</th><th scope="col">Harness</th><th scope="col">Đường</th><th scope="col">Model</th><th scope="col" class="num">Điểm</th><th scope="col" class="num">Phút</th>
        <th scope="col" class="num">Lời gọi model</th><th scope="col" class="num">Lời gọi tool</th><th scope="col" class="num">Token vào (triệu)</th><th scope="col" class="num">Trúng cache</th>
        <th scope="col" class="num">Chi phí ($)</th><th scope="col" class="num">Tin nhắn cuối (ký tự)</th></tr></thead>
      <tbody>${runs.map(runRow)}</tbody></table></div>
    <ul class="bd-legend">
      <li>Đường: Gói là gói Antigravity, API là khóa trả tiền</li>
      <li>Trúng cache:</li><li><span class="dot bad"></span>dưới 50% kém</li><li><span class="dot warn"></span>50 đến 80% cần xem</li><li><span class="dot ok"></span>trên 80% tốt</li>
    </ul>
    ${devLine()}${why}</section>`;
}

// Two tabs: the scores (the team's runs, the public board, how grading works) and "So sánh phiên bản" (compare.js), which
// moved here from the run list (#/luot?tab=so-sanh and #/do go on to ?tab=so-sanh, routes.js). Each tab has its own
// one primary action.
export function viewScoreboard(query = '') {
  const tab = new URLSearchParams(query).get('tab') === 'so-sanh' ? 'so-sanh' : 'diem';
  const tabs = h`<div class="tabs page-tabs in-nav" role="tablist" style="margin-bottom:16px">
    <a role="tab" href="#/bang-diem" aria-selected="${tab === 'diem'}">Bảng điểm</a>
    <a role="tab" href="#/bang-diem?tab=so-sanh" aria-selected="${tab === 'so-sanh'}">So sánh phiên bản</a></div>`;
  if (tab === 'so-sanh') {
    return h`<div class="ph"><div><h1 tabindex="-1">Bảng điểm &amp; So sánh</h1><p>Đối chiếu điểm giữa hai mốc trên cả ${S.d.tasks.length} bài dev để biết bản sửa giúp tăng hay tụt điểm.</p></div>
      <button class="btn primary" data-act="cmp-copy">Chép bảng so sánh</button></div>${tabs}${viewCompare(true)}`;
  }
  const lb = leaderboard();
  // The one primary action copies the Neon table; while there is no leaderboard it is locked and says why.
  const locked = lb.data ? '' : lb.error ? 'Chưa tải được bảng công khai: bấm Thử lại ở mục Bảng công khai' : 'Chờ tải xong bảng công khai';
  return h`<div class="ph"><div><h1 tabindex="-1">Bảng điểm &amp; So sánh</h1><p>Từng lượt của đội kèm chi phí, bảng công khai của ple-bench, và cách ban tổ chức chấm: xem ở một chỗ.</p></div>
    <button class="btn primary" data-act="bd-copy" ${locked ? raw('disabled') : ''} title="${locked}">Chép bảng Neon theo harness</button></div>
  ${tabs}
  <div class="bd">
    <h2 class="sec-h">Lượt của đội</h2>${teamSection()}
    <h2 class="sec-h">Bảng công khai</h2>${boardSection()}
    <h2 class="sec-h">Cách chấm</h2>${howCard()}
  </div>`;
}

// A choice repaints the page; the pressed button gets the focus back, so the keyboard keeps its place.
function choose(t, set) {
  set(view(), t.dataset.v);
  render();
  document.querySelector(`[data-act="${CSS.escape(t.dataset.act)}"][data-v="${CSS.escape(t.dataset.v)}"]`)?.focus({ preventScroll: true });
}
actions['bd-set'] = (t) => choose(t, (v, x) => { if (Object.hasOwn(SETS, x)) v.set = x; });
actions['bd-dom'] = (t) => choose(t, (v, x) => { if (Object.hasOwn(DOMS, x)) v.dom = x; });
actions['bd-metric'] = (t) => choose(t, (v, x) => { if (Object.hasOwn(METRICS, x)) v.metric = x; });
actions['bd-neon'] = (t) => choose(t, (v, x) => { v.neon = x === '1'; });
actions['bd-retry'] = () => { LB = null; render(); };
actions['bd-reload'] = () => { MT = null; refocus = '[data-act="bd-reload"]'; render(); };
actions['bd-copy'] = () => {
  const d = LB?.data; if (!d) return toast('Chưa tải được bảng công khai.', 'bad');
  const v = view(); const list = neonList(d, v);
  if (!list.length) return toast(`Bảng này không có hàng của ${TEAM_MODEL}.`, 'bad');
  const name = (x) => `${String(x.k).replace(/\|/g, '/')}${teamTag(x.k) ? ` (${teamTag(x.k)})` : ''}`;
  const lines = [`${TEAM_MODEL} theo harness · ${setLabel(d, v.set, 1)} · ${DOMS[v.dom]}`,
    `Nguồn: ${safeUrl(tableOf(d, v).set.url)}, lấy lúc ${when(d.fetched)}${d.judge ? `, giám khảo ${d.judge}` : ''}.`, '',
    '| Harness | Điểm | ± giữa các lượt | $ mỗi bài | Phút mỗi bài |', '|---|---|---|---|---|',
    ...list.map((x) => `| ${name(x)} | ${dec(x.score)} | ${isNum(x.spread) ? dec(x.spread) : '—'} | ${isNum(x.cost) ? dec(x.cost, 2) : '—'}${x.est ? ' (ước tính)' : ''} | ${mins(x.min)} |`)];
  const words = tradeoff(list);
  if (words) lines.push('', `hermes so với agy: ${words}`);
  return copy(lines.join('\n'), 'Đã chép bảng Neon theo harness dạng Markdown.');
};
