// Bảng điểm (#/bang-diem): the team's Hermes runs with their cost, the public leaderboard, and how the organisers score.
// Sources, all read-only here:
// - /leaderboard.json: a static copy of the public leaderboard (tools/pull-leaderboard.mjs; public data, kept in git);
// - /api/metrics: the team's runs, from results/_compare/run-metrics.json of the hackathon project (lib/backend.mjs);
// - S.d.runs (/api/state): the runs members uploaded here as a .zip (POST /api/run-upload, server.mjs).
// The site shows only runs of the team's Hermes harness (Châu, 2026-12-16): the rules are in teamruns.js (no DOM, tested).
// Every text taken from any source goes through h`` (escaped); a link is used only when it is a plain https address.
import { S, h, raw, render, api, copy, toast, refresh, actions, changes, when, taskHref, who, DISC } from './core.js';
import { viewCompare } from './compare.js';
import { RUN_SCHEMA } from './runs.js';
import { DISCS, mergeRuns, groupRuns, discCounts } from './teamruns.js';

const TEAM_MODEL = 'Gemini 4 Neon';
const TEAM_HARNESS = { hermes: 'đội dùng' };
const SOURCE = 'https://ple-bench.com/leaderboard';
const SETS = { dev: ['Dev', 'bộ dev'], test: ['Ẩn', 'bộ ẩn'], all: ['Cả', 'cả hai bộ'] };
const DOMS = { overall: 'Tổng', structural: 'Kết cấu', civil: 'Xây dựng', electrical: 'Điện', mechanical: 'Cơ khí' };
const METRICS = { score: 'Điểm', cost: 'Chi phí mỗi bài', min: 'Phút mỗi bài' };
const ROUTE = { api: 'API' };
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

// tdisc and q filter the team's runs (Ngành pills and the task-name box); the others choose the public table.
const view = () => (S.bd ||= { set: 'test', dom: 'overall', metric: 'score', neon: false, tdisc: 'all', q: '' });
const here = () => (location.hash || '').split('?')[0] === '#/bang-diem';
// Loaded once per page load; null → { loading } → { data } or { error }. The run metrics have a "Tải lại" button.
let LB = null;
let MT = null;
// The upload's last word (kept across repaints, shown next to the drop zone), the run just added (marked in the table),
// and the uploaded run whose "Xóa" waits for a yes in its row.
let UP = { msg: '', tone: '' };
let FRESH = '';
let ASK = { trace: '', msg: '' };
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
// The team's Hermes runs: the metrics file (when it loaded) merged with the runs members uploaded, one row per run.
const teamRuns = () => mergeRuns(MT?.data?.runs || [], S.d?.runs || []);
// The hero's numbers (ws.js HERO_FACTS).
export const scoreboardFacts = () => [['85', 'bài: 29 dev và 56 ẩn', ''], ...(MT?.data ? [[String(teamRuns().length), 'lượt Hermes của đội', '']] : [])];

// ---------- the prompt a member pastes into the coding agent on their machine ----------
// One finished Hermes run → one .zip this page reads: <trace>.json in the common format (RUN_SCHEMA of runs.js, the
// same text the run kit uses), summary.json, and optionally the notes the run used under skills/. No task name, no key:
// tests/scoreboard.test.mjs reads this text from the source and checks it.
export const RUN_PACK_PROMPT = `Bạn là AI agent chạy trên máy tôi, đọc được tệp và chạy được lệnh (WSL hay terminal). Việc của bạn: lấy MỘT lượt chạy bài dev đã chạy xong bằng harness Hermes của đội, rồi viết đúng một tệp .zip để tôi kéo vào trang Bảng điểm của web đội.

Luật, phải giữ:
- Chỉ nhận lượt chạy bằng harness Hermes: trường "harness" trong summary.json có chữ "hermes" (ví dụ hermes-harness, hermes-lean). Lượt chạy bằng harness khác, kể cả agy hay gói Antigravity, thì dừng lại và báo tôi: web từ chối gói đó.
- Chỉ đọc log và kết quả đã có. Không chạy bài mới, không gọi model, không gọi API trả tiền.
- Không đưa vào zip: thư mục grader/, artifacts/, tests/; tệp khóa (local.env, *.env, *.pem, *.key); bất kỳ khóa hay token nào. Không in khóa hay token ra màn hình.
- Không chép đề hay đáp án vào tệp nào.
- Chỉ ghi số có trong log hay summary.json; không có thì để null. Không đoán, không bịa.
- Cả tệp zip tối đa 3 MB.

Bước 1. Chọn lượt
- Hỏi tôi thư mục kết quả của lượt (nơi có summary.json) và thư mục log của agent. Nếu tôi không nhớ, liệt kê các lượt Hermes gần nhất trên máy (bài, giờ bắt đầu, điểm) để tôi chọn một.
- Đọc summary.json; kiểm harness có chữ "hermes". Không phải thì dừng.

Bước 2. Viết <trace>.json theo mẫu chung "ple-run/1"
- JSON hợp lệ, UTF-8, đúng các trường của mẫu dưới đây. "trace" đặt theo giờ bắt đầu và tên bài: <YYYYMMDD-HHMMSS>-<bài>; tên tệp là <trace>.json.
- Mỗi lần agent gọi công cụ là một dòng của "timeline", kèm "vi": một câu tiếng Việt nói agent làm gì.
- Các trường trang Bảng điểm cần: "route": "api" (Hermes gọi model bằng khóa API); "model_calls": số lần harness gửi yêu cầu tới model, đếm trong log; "tool_calls": số lần agent gọi công cụ; "minutes_used": số phút chạy; "cost_usd": chi phí nếu log hay summary.json có. Đếm không được thì để null.
${RUN_SCHEMA}

Bước 3. Viết summary.json
- Chép từ summary.json của lượt, chỉ giữ các trường: task, score, status, measured, date, model, harness, judge, seconds.

Bước 4. Thư mục skills/ (không bắt buộc)
- Chép nguyên các note kỹ năng (.md) mà lượt này đã dùng: note harness đẩy vào prompt và note agent tự mở. Không có thì bỏ qua bước này.

Bước 5. Nén và kiểm
- Ở gốc zip: <trace>.json, summary.json, và thư mục skills/ nếu có. Không thêm thư mục log gốc.
- Nén trong WSL: cd vào thư mục tạm rồi chạy zip -r ../<trace>.zip . (hay dùng Python zipfile). Không dùng Compress-Archive của PowerShell vì nó ghi đường dẫn bằng dấu \\.
- Liệt kê các tệp trong zip; kiểm không có grader/, artifacts/, tests/ hay tệp .env; kiểm cỡ không quá 3 MB.

Xong thì báo tôi: đường dẫn tệp .zip, bài, harness, điểm, số lần gọi model và số lần gọi công cụ. Tôi sẽ kéo tệp vào ô thả ở trang Bảng điểm.`;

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

// ---------- Gemini 4 Neon by harness, as the public board has it ----------
function neonList(lb, v) {
  const neon = tableOf(lb, v).rows.find((r) => r.model === TEAM_MODEL);
  if (!neon) return [];
  return Object.entries(neon.cells).filter(([, c]) => c && typeof c === 'object').map(([k, c]) => ({ k, score: c.score, spread: c.spread, cost: c.cost, est: c.cost_est === true, min: c.min, native: c.native === true }))
    .sort((a, b) => (isNum(b.score) ? b.score : -1) - (isNum(a.score) ? a.score : -1));
}
function neonCard(lb, v) {
  const list = neonList(lb, v);
  const where = `${setLabel(lb, v.set)} · ${DOMS[v.dom]}`;
  if (!list.length) return h`<section class="card stack"><h3>${TEAM_MODEL} theo harness <span class="bd-scope">${where}</span></h3><p class="empty">Bảng này không có hàng của ${TEAM_MODEL}.</p></section>`;
  return h`<section class="card stack"><h3>${TEAM_MODEL} theo harness <span class="bd-scope">${where}</span></h3>
    <div class="bd-scroll" tabindex="0" role="region" aria-label="${TEAM_MODEL} theo harness. Cuộn ngang được."><table class="tbl bd-tbl">
      <thead><tr><th scope="col" class="m">Harness</th><th scope="col" class="num">Điểm</th><th scope="col" class="num">± giữa các lượt</th><th scope="col" class="num">$ mỗi bài</th><th scope="col" class="num">Phút mỗi bài</th></tr></thead>
      <tbody>${list.map((x, i) => h`<tr${teamTag(x.k) ? raw(' class="tr"') : ''}><th scope="row" class="m"><span class="bd-rk">${i + 1}</span>${x.k}${teamTag(x.k) ? h` <span class="bd-tag">${teamTag(x.k)}</span>` : ''}${x.native ? h` <span class="bd-tag quiet">harness gốc</span>` : ''}</th>
        <td class="num"><span class="bd-v${i === 0 && isNum(x.score) ? ' best' : ''}">${dec(x.score)}</span></td><td class="num">${isNum(x.spread) ? `±${dec(x.spread)}` : '—'}</td>
        <td class="num">${usd(x.cost)}${x.est ? h`<span class="bd-sub">ước tính</span>` : ''}</td><td class="num">${mins(x.min)}</td></tr>`)}</tbody></table></div></section>`;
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
    <div><dt>Đội mình</dt><dd>Model <b>Gemini 4 Neon</b> mức XHIGH. Harness <b>Hermes</b> (<code>hermes-harness</code>) cùng skill và công cụ của đội.</dd></div>
  </dl>
  <p class="bd-src">Nguồn: <a href="${SOURCE}" target="_blank" rel="noopener noreferrer">ple-bench.com/leaderboard</a> (đọc ngày 08/12/2026) và trang Overview của cuộc thi trên Kaggle.</p></section>`;
}
const pills = (act, cur, list) => list.map(([k, label]) => h`<button type="button" class="kb-pill all" data-act="${act}" data-v="${k}" aria-pressed="${String(k) === String(cur)}">${label}</button>`);
const group = (label, body) => h`<div class="g" role="group" aria-label="${label}"><span class="gl">${label}</span><div class="gp">${body}</div></div>`;
function boardSection() {
  const lb = leaderboard();
  if (lb.loading) return h`<section class="card"><p class="muted">Đang tải bảng công khai…</p></section>`;
  if (lb.error) return h`<section class="card stack"><p class="note-bad">Không tải được bảng công khai: ${lb.error}. Tệp public/leaderboard.json do tools/pull-leaderboard.mjs chép vào.</p><div><button class="btn sm" data-act="bd-retry">Thử lại</button></div></section>`;
  const v = view(); const d = lb.data;
  const { set, dom } = tableOf(d, v);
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
        <li><i class="bd-sw"></i>của đội: model ${TEAM_MODEL}, harness hermes</li>
        ${v.metric === 'score' ? h`<li>± là độ lệch giữa các lượt chạy</li>` : ''}
      </ul>
      ${v.metric !== 'score' && sameCostAsOverall(d, v) ? h`<p class="small muted">Chi phí và phút là số của cả bộ bài: bảng công khai không tách hai số này theo ngành.</p>` : ''}
      <p class="bd-src">Nguồn: <a href="${safeUrl(set.url)}" target="_blank" rel="noopener noreferrer">ple-bench.com/leaderboard</a> · lấy lúc ${when(d.fetched)}${d.judge ? ` · giám khảo ${d.judge}` : ''} · thứ hạng theo bảng công khai</p>
    </section>`;
}

// ---------- the team's runs ----------
// A value the run does not have: a dash that says where it was missing.
const none = (r) => h`<span class="muted" title="${r.src === 'upload' ? 'Gói tải lên không có số này' : 'Tệp số liệu lượt chạy không có số này'}">—</span>`;
const mayDelete = (r) => !!r.upload && (r.upload.by === S.as || S.as === 'chau');
function uploadLine(r) {
  if (!r.upload) return '';
  const tr = r.upload.trace;
  const line = h`<span class="bd-sub">tải lên bởi ${who(r.upload.by)}${r.upload.at ? ` · ${when(r.upload.at)}` : ''}${mayDelete(r) && ASK.trace !== tr ? h` · <button type="button" class="quiet-act danger bd-x" data-act="bd-del" data-trace="${tr}">Xóa</button>` : ''}</span>`;
  if (ASK.trace !== tr || !mayDelete(r)) return line;
  return h`${line}<span class="bd-ask" role="group" aria-label="Xác nhận xóa lượt tải lên"><span>Xóa lượt này cùng gói .zip? Không lấy lại được.</span>
    <button type="button" class="btn sm" data-act="bd-del-yes" data-trace="${tr}">Xóa hẳn</button><button type="button" class="quiet-act" data-act="bd-del-no" data-trace="${tr}">Giữ</button>
    ${ASK.msg ? h`<span class="tag-bad" role="alert">${ASK.msg}</span>` : ''}</span>`;
}
function runRow(r) {
  // A share of nothing is not 0%: a run whose log recorded no input tokens has no cache-hit rate.
  const share = r.prompt_mtok === 0 ? null : r.cache_share;
  const level = cacheLevel(share);
  const tokens = [isNum(r.out_ktok) ? `Token ra: ${dec(r.out_ktok, 1)} nghìn` : '', isNum(r.think_ktok) ? `token suy nghĩ: ${dec(r.think_ktok, 1)} nghìn` : ''].filter(Boolean).join(' · ');
  const n = (x, fmt) => (isNum(x) ? fmt(x) : none(r));
  const fresh = FRESH && r.upload?.trace === FRESH;
  const score = !isNum(r.score) ? h`<span class="muted" title="${r.status === 'running' ? 'Lượt đang chạy' : r.src === 'upload' ? 'Gói tải lên không có điểm' : 'Chưa có điểm'}">—</span>`
    : r.measured === false ? h`<span class="bd-v muted" title="Gói ghi measured: false, điểm này không tính">${dec(r.score)} *</span>` : h`<span class="bd-v best">${dec(r.score)}</span>`;
  return h`<tr${fresh ? raw(' class="bd-new"') : ''}><th scope="row" class="m" title="${r.run}">${r.started ? when(r.started) : 'chưa rõ giờ'}${r.status === 'running' ? h` · <span class="bd-run">đang chạy</span>` : ''}${fresh ? h` <span class="bd-tag quiet">vừa thêm</span>` : ''}${uploadLine(r)}</th>
    <td class="mono">${r.harness || none(r)}</td><td>${Object.hasOwn(ROUTE, r.route) ? ROUTE[r.route] : r.route || none(r)}</td>
    <td>${r.model || none(r)}${r.effort ? h`<span class="bd-sub">mức ${r.effort}</span>` : ''}</td>
    <td class="num">${score}</td>
    <td class="num">${n(r.minutes, (x) => dec(x, 1))}${isNum(r.model_min) ? h`<span class="bd-sub">chờ model ${dec(r.model_min, 1)}</span>` : ''}</td>
    <td class="num">${n(r.model_calls, whole)}</td><td class="num">${n(r.tool_calls, whole)}</td>
    <td class="num"${tokens ? raw(` title="${tokens}"`) : ''}>${n(r.prompt_mtok, (x) => dec(x, 2))}</td>
    <td class="num bd-cache ${level}"${level ? raw(` title="Trúng cache: ${CACHE_WORD[level]}"`) : ''}>${isNum(share) ? h`${dec(share * 100, 1)}%<span class="sr"> (${CACHE_WORD[level]})</span>` : r.prompt_mtok === 0 ? h`<span class="muted" title="Lượt này không ghi token vào nên không tính được">—</span>` : none(r)}</td>
    <td class="num">${n(r.usd, usd)}${isNum(r.usd) && r.usd_is_estimate ? h`<span class="bd-sub">ước tính</span>` : ''}</td>
    <td class="num">${n(r.final_chars, whole)}</td></tr>`;
}
const COLS = 12;
// The table of the runs the filters keep: one tbody per task, its header row names the task once (a link to its
// dossier), with how many runs and the best score.
function runTable(rows) {
  const v = view();
  const groups = groupRuns(rows, S.d.tasks, { disc: v.tdisc, q: v.q });
  if (!groups.length) return h`<p class="empty">Không có bài nào khớp bộ lọc${v.q ? h` “${v.q}”` : ''}.</p>`;
  const known = new Set((S.d.tasks || []).map((t) => t.id));
  return h`<div class="bd-scroll" tabindex="0" role="region" aria-label="Lượt Hermes của đội theo bài. Cuộn ngang được."><table class="tbl bd-tbl bd-runs">
    <thead><tr><th scope="col" class="m">Bài</th><th scope="col">Harness</th><th scope="col">Đường</th><th scope="col">Model</th><th scope="col" class="num">Điểm</th><th scope="col" class="num">Phút</th>
      <th scope="col" class="num">Lời gọi model</th><th scope="col" class="num">Lời gọi tool</th><th scope="col" class="num">Token vào (triệu)</th><th scope="col" class="num">Trúng cache</th>
      <th scope="col" class="num">Chi phí ($)</th><th scope="col" class="num">Tin nhắn cuối (ký tự)</th></tr></thead>
    ${groups.map((g) => h`<tbody class="bd-g"><tr class="bd-gh"><th scope="rowgroup" colspan="${COLS}"><span class="bd-gt">${known.has(g.task) ? h`<a class="mono task-link" href="${taskHref(g.task)}">${g.task}</a>` : h`<span class="mono">${g.task || '—'}</span>`}
      <span class="bd-gm">${g.disc && DISC[g.disc] ? `${DISC[g.disc]} · ` : ''}${g.n} lượt${isNum(g.best) ? h` · tốt nhất <b>${dec(g.best)}</b>` : ' · chưa có điểm'}</span></span></th></tr>
      ${g.runs.map(runRow)}</tbody>`)}</table></div>`;
}
// The public dev average of Gemini 4 Neon on Hermes: what one run of a dev task can be held against.
function devLine() {
  const d = LB?.data; if (!d) return h`<p class="small muted">Mốc so từ bảng công khai chưa tải được.</p>`;
  const c = d.sets.dev.domains.overall.rows.find((r) => r.model === TEAM_MODEL)?.cells?.hermes;
  return h`<p class="small">Mốc so, trung bình công khai của ${TEAM_MODEL} trên Hermes, ${setLabel(d, 'dev', 1)}: ${c && isNum(c.score) ? h`<b>${dec(c.score)}</b> điểm · ${usd(c.cost)} mỗi bài · ${mins(c.min)} phút mỗi bài` : 'bảng công khai không có số này'}.</p>`;
}
function uploadCard() {
  return h`<section class="card bd-up" aria-labelledby="bd-up-h">
    <div class="stack" style="gap:10px"><h3 id="bd-up-h">Thêm lượt Hermes của bạn</h3>
      <ol class="bd-steps">
        <li><span class="bd-no">1</span><button type="button" class="btn primary" data-act="bd-prompt">Chép prompt</button></li>
        <li><span class="bd-no">2</span><span>Dán prompt vào AI agent trên máy bạn (Claude Code, Hermes hay agent khác chạy được lệnh).</span></li>
        <li><span class="bd-no">3</span><span>Agent chọn một lượt Hermes đã chạy xong và viết một tệp .zip.</span></li>
        <li><span class="bd-no">4</span><span>Kéo tệp .zip vào ô bên cạnh, hoặc bấm ô đó để chọn tệp. Lượt hiện ngay trong bảng dưới, ở khối của bài đó.</span></li>
      </ol></div>
    <div class="stack" style="gap:6px">
      <div class="drop bd-drop" id="bd-drop" tabindex="0" role="button" aria-label="Chọn hoặc kéo thả tệp .zip của một lượt Hermes" aria-describedby="bd-msg">
        <p><b>Kéo thả tệp .zip vào đây</b></p><p class="small">hoặc bấm để chọn tệp · tối đa 3 MB · chỉ lượt chạy bằng Hermes</p>
        <input type="file" id="bd-pick" accept=".zip,application/zip" hidden></div>
      <p class="small bd-msg ${UP.tone}" id="bd-msg" role="status">${UP.msg}</p>
    </div></section>`;
}
function teamSection() {
  const m = metrics();
  const v = view();
  const price = m.data?.price || {};
  const inPrice = isNum(price.input) ? price.input : 3;
  const perMillion = Number.isInteger(inPrice) ? `$${inPrice}` : usd(inPrice);
  const why = h`<p class="small muted">Vì sao theo dõi trúng cache và tin nhắn cuối: chi phí mỗi bài được tính vào giải Pareto. Một lời gọi trượt cache trên ngữ cảnh 400 nghìn token tốn khoảng ${usd(0.4 * inPrice)} ở giá ${perMillion} mỗi triệu token vào${isNum(price.cache) ? `, so với khoảng ${usd(0.4 * price.cache)} khi trúng cache` : ''}. Tin nhắn cuối là phần giám khảo LLM chấm theo thang điểm, nên cần biết agent viết dài hay ngắn.</p>`;
  const reload = h`<button class="btn sm" data-act="bd-reload">Tải lại</button>`;
  // While the metrics file loads or when it failed, the uploaded runs are still listed.
  const rows = teamRuns();
  const nTasks = new Set(rows.map((r) => r.task)).size;
  const hosted = !!S.d.host?.hosted;
  const top = h`<div class="row bd-top"><p class="small muted">${rows.length ? `${rows.length} lượt Hermes trên ${nTasks} bài, mỗi bài một khối, lượt mới nhất ở trên` : 'Chưa có lượt Hermes nào'}${m.data?.updated ? ` · số liệu cập nhật ${when(m.data.updated)}` : ''}</p>${reload}</div>`;
  const status = m.loading ? h`<p class="muted">Đang tải số liệu lượt chạy…</p>` : m.error ? h`<p class="note-bad">Không tải được số liệu lượt chạy: ${m.error}. Bảng dưới chỉ có lượt thành viên tải lên.</p>` : '';
  const counts = discCounts(rows, S.d.tasks);
  const filters = h`<section class="card bd-ctl" aria-label="Lọc lượt của đội">
      ${group('Ngành', pills('bd-tdisc', v.tdisc, [['all', h`Mọi ngành <span class="cnt">${counts.all}</span>`], ...DISCS.map((d) => [d, h`${DISC[d]} <span class="cnt">${counts[d]}</span>`])]))}
      <div class="g"><label class="gl" for="bd-q">Tìm bài</label><input type="search" id="bd-q" class="bd-q" data-inp="bd-q" value="${v.q}" placeholder="Gõ một phần tên bài" autocomplete="off"></div>
    </section>`;
  const empty = h`<p class="empty">Chưa có lượt Hermes nào. Thả tệp .zip của một lượt vào ô ở trên${m.error ? '' : hosted ? ', hoặc Châu chạy node tools/sync-vercel.mjs trên máy để đẩy tệp số liệu lên web' : ', hoặc dự án mẹ ghi results/_compare/run-metrics.json rồi bấm Tải lại'}.</p>`;
  return h`${uploadCard()}
    ${rows.length ? filters : ''}
    <section class="card stack">${top}${status}
      ${rows.length ? h`<div id="bd-groups">${runTable(rows)}</div>
        <ul class="bd-legend">
          <li>Trúng cache:</li><li><span class="dot bad"></span>dưới 50% kém</li><li><span class="dot warn"></span>50 đến 80% cần xem</li><li><span class="dot ok"></span>trên 80% tốt</li>
          <li>— là số lượt đó không có (rê chuột để xem vì sao)</li>
        </ul>` : empty}
      ${devLine()}${why}</section>`;
}

// Two tabs: the scores (the team's runs, the public board, how grading works) and "So sánh phiên bản" (compare.js), which
// moved here from the run list (#/luot?tab=so-sanh and #/do go on to ?tab=so-sanh, routes.js). Each tab has its own
// one primary action: "Chép prompt" of the upload strip here, "Chép bảng so sánh" there.
export function viewScoreboard(query = '') {
  const tab = new URLSearchParams(query).get('tab') === 'so-sanh' ? 'so-sanh' : 'diem';
  const tabs = h`<div class="tabs page-tabs in-nav" role="tablist" style="margin-bottom:16px">
    <a role="tab" href="#/bang-diem" aria-selected="${tab === 'diem'}">Bảng điểm</a>
    <a role="tab" href="#/bang-diem?tab=so-sanh" aria-selected="${tab === 'so-sanh'}">So sánh phiên bản</a></div>`;
  if (tab === 'so-sanh') {
    return h`<div class="ph"><div><h1 tabindex="-1">Bảng điểm &amp; So sánh</h1><p>Đối chiếu điểm giữa hai mốc harness Hermes trên cả ${S.d.tasks.length} bài dev để biết bản sửa giúp tăng hay tụt điểm.</p></div>
      <button class="btn primary" data-act="cmp-copy">Chép bảng so sánh</button></div>${tabs}${viewCompare(true)}`;
  }
  const lb = leaderboard();
  // The Neon table copy waits for the leaderboard; while there is none it is locked and says why.
  const locked = lb.data ? '' : lb.error ? 'Chưa tải được bảng công khai: bấm Thử lại ở mục Bảng công khai' : 'Chờ tải xong bảng công khai';
  return h`<div class="ph"><div><h1 tabindex="-1">Bảng điểm &amp; So sánh</h1><p>Từng lượt Hermes của đội kèm chi phí, bảng công khai của ple-bench, và cách ban tổ chức chấm: xem ở một chỗ.</p></div>
    <button class="btn" data-act="bd-copy" ${locked ? raw('disabled') : ''} title="${locked}">Chép bảng Neon theo harness</button></div>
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
actions['bd-tdisc'] = (t) => choose(t, (v, x) => { if (x === 'all' || DISCS.includes(x)) v.tdisc = x; });
// Typing in the task box repaints only the table, so the box keeps the focus and the caret.
changes['bd-q'] = (el) => {
  view().q = el.value.slice(0, 80);
  const box = document.getElementById('bd-groups');
  if (box) box.innerHTML = runTable(teamRuns()).s;
};
actions['bd-retry'] = () => { LB = null; render(); };
actions['bd-reload'] = () => { MT = null; refocus = '[data-act="bd-reload"]'; render(); };
actions['bd-prompt'] = () => copy(RUN_PACK_PROMPT, 'Đã chép prompt. Dán vào AI agent trên máy bạn.');
actions['bd-copy'] = () => {
  const d = LB?.data; if (!d) return toast('Chưa tải được bảng công khai.', 'bad');
  const v = view(); const list = neonList(d, v);
  if (!list.length) return toast(`Bảng này không có hàng của ${TEAM_MODEL}.`, 'bad');
  const name = (x) => `${String(x.k).replace(/\|/g, '/')}${teamTag(x.k) ? ` (${teamTag(x.k)})` : ''}`;
  const lines = [`${TEAM_MODEL} theo harness · ${setLabel(d, v.set, 1)} · ${DOMS[v.dom]}`,
    `Nguồn: ${safeUrl(tableOf(d, v).set.url)}, lấy lúc ${when(d.fetched)}${d.judge ? `, giám khảo ${d.judge}` : ''}.`, '',
    '| Harness | Điểm | ± giữa các lượt | $ mỗi bài | Phút mỗi bài |', '|---|---|---|---|---|',
    ...list.map((x) => `| ${name(x)} | ${dec(x.score)} | ${isNum(x.spread) ? dec(x.spread) : '—'} | ${isNum(x.cost) ? dec(x.cost, 2) : '—'}${x.est ? ' (ước tính)' : ''} | ${mins(x.min)} |`)];
  return copy(lines.join('\n'), 'Đã chép bảng Neon theo harness dạng Markdown.');
};

// "Xóa" of an uploaded run asks in its own row; "Giữ" puts the focus back on "Xóa".
const focusAct = (act, trace) => document.querySelector(`[data-act="${act}"][data-trace="${CSS.escape(trace)}"]`)?.focus({ preventScroll: true });
actions['bd-del'] = (t) => { ASK = { trace: t.dataset.trace, msg: '' }; render(); focusAct('bd-del-yes', ASK.trace); };
actions['bd-del-no'] = (t) => { ASK = { trace: '', msg: '' }; render(); focusAct('bd-del', t.dataset.trace); };
actions['bd-del-yes'] = async (t) => {
  const trace = t.dataset.trace;
  t.disabled = true;
  try {
    await api('/api/run-upload-delete', { trace });
    ASK = { trace: '', msg: '' };
    if (S.runCache) delete S.runCache[trace];
    toast('Đã xóa lượt tải lên');
    await refresh();
  } catch (err) { ASK = { trace, msg: err.message }; render(); focusAct('bd-del-yes', trace); }
};

// ---------- the drop zone: a .zip goes to POST /api/run-upload as it is; the server opens and checks it ----------
function say(msg, tone = '') {
  UP = { msg, tone };
  const el = document.getElementById('bd-msg');
  if (el) { el.textContent = msg; el.className = `small bd-msg ${tone}`; }
}
async function uploadRun(file) {
  if (!file) return;
  if (!/\.zip$/i.test(file.name)) return say('Chỉ nhận tệp .zip: chạy prompt ở bước 1 để agent viết tệp này.', 'tag-bad');
  if (file.size > (S.d.limits?.upload || 3 * 1024 * 1024)) return say('Tệp quá 3 MB: bảo agent bỏ bớt (ảnh, tệp lớn) rồi nén lại.', 'tag-bad');
  say('Đang tải lên và kiểm gói…', 'muted');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  try {
    const r = await api('/api/run-upload', { name: file.name, data: btoa(bin) });
    // The new run must be in sight: drop a filter that would hide its task.
    const v = view();
    const disc = (S.d.tasks || []).find((x) => x.id === r.task)?.disc;
    if (v.tdisc !== 'all' && v.tdisc !== disc) v.tdisc = 'all';
    if (v.q && !String(r.task).toLowerCase().includes(v.q.trim().toLowerCase())) v.q = '';
    FRESH = r.trace;
    UP = { msg: `Đã nhận lượt ${r.trace} của bài ${r.task}${typeof r.score === 'number' ? `, điểm ${dec(r.score)}` : ', gói không có điểm'}. Lượt nằm trong khối của bài đó ở bảng dưới.`, tone: 'tag-ok' };
    await refresh();
    if (here()) document.getElementById('bd-drop')?.focus({ preventScroll: true });
  } catch (err) { say(err.message, 'tag-bad'); }
}
document.addEventListener('click', (e) => { if (e.target.closest?.('#bd-drop') && !e.target.closest('#bd-pick')) document.getElementById('bd-pick')?.click(); });
document.addEventListener('keydown', (e) => { if (e.target.closest?.('#bd-drop') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); document.getElementById('bd-pick')?.click(); } });
document.addEventListener('change', (e) => { if (e.target.id === 'bd-pick') { uploadRun(e.target.files[0]); e.target.value = ''; } });
document.addEventListener('dragover', (e) => { const z = e.target.closest?.('#bd-drop'); if (z && e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); z.classList.add('over'); } });
document.addEventListener('dragleave', (e) => { const z = e.target.closest?.('#bd-drop'); if (z && !z.contains(e.relatedTarget)) z.classList.remove('over'); });
document.addEventListener('drop', (e) => { const z = e.target.closest?.('#bd-drop'); if (z && e.dataTransfer?.files?.length) { e.preventDefault(); z.classList.remove('over'); uploadRun(e.dataTransfer.files[0]); } });
