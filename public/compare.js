// So sánh phiên bản (#3): two milestones side by side over all dev tasks, drops first.
// A milestone is a harness label from results/*/run-*/summary.json. Knowledge versions are listed but locked until the
// run machine records which knowledge version a run used (harness change 3, WORKSPACE.md §4).
import { S, h, render, copy, DISC, actions, changes, when, runInfo, taskHref } from './core.js';

const RULE = { latest: 'Lượt hợp lệ mới nhất', best: 'Lượt cao nhất', mean: 'Trung bình các lượt hợp lệ' };
const f3 = (x) => (typeof x === 'number' ? x.toFixed(3) : '—');
const sign = (d) => (d > 0 ? `+${d.toFixed(3)}` : d.toFixed(3));
const EPS = 0.0005;

// Harness labels with at least one measured run, newest first.
function milestones() {
  const by = {};
  for (const s of S.d.scores) {
    if (!s.valid) continue;
    const m = (by[s.harness] ||= { key: s.harness, tasks: new Set(), last: '', runs: 0 });
    m.tasks.add(s.task); m.runs++; if (String(s.date) > m.last) m.last = String(s.date);
  }
  return Object.values(by).sort((a, b) => b.last.localeCompare(a.last));
}
// A run whose harness crashed (status "harness: …") is measured with score 0: a machine failure, not a knowledge change.
const crashed = (s) => /^harness/i.test(String(s.status || ''));
function pick(task, harness, rule, noCrash) {
  const list = S.d.scores.filter((s) => s.valid && s.task === task && s.harness === harness && !(noCrash && crashed(s)));
  if (!list.length) return null;
  if (rule === 'best') { const b = list.reduce((x, y) => (y.score > x.score ? y : x)); return { score: b.score, n: list.length, judges: new Set([b.judge]), crash: crashed(b) ? 1 : 0 }; }
  if (rule === 'mean') return { score: list.reduce((s, x) => s + x.score, 0) / list.length, n: list.length, judges: new Set(list.map((x) => x.judge)), crash: list.filter(crashed).length };
  return { score: list[0].score, n: list.length, judges: new Set([list[0].judge]), crash: crashed(list[0]) ? 1 : 0 }; // scores are newest first
}
function defaults(ms) {
  const right = ms[0]?.key || '';
  const paired = (a, b) => [...(ms.find((m) => m.key === a)?.tasks || [])].filter((t) => ms.find((m) => m.key === b)?.tasks.has(t)).length;
  const left = ms.slice(1).sort((a, b) => paired(b.key, right) - paired(a.key, right))[0]?.key || right;
  return { left, right, rule: 'latest', noCrash: false };
}

export function viewCompare(embedded = false) {
  const ms = milestones();
  const C = (S.cmp ||= defaults(ms));
  const rows = S.d.tasks.map((t) => {
    const L = pick(t.id, C.left, C.rule, C.noCrash); const R = pick(t.id, C.right, C.rule, C.noCrash);
    return { t, L, R, d: L && R ? R.score - L.score : null };
  });
  rows.sort((a, b) => (a.d === null) - (b.d === null) || (a.d ?? 0) - (b.d ?? 0) || (!!b.L || !!b.R) - (!!a.L || !!a.R) || a.t.id.localeCompare(b.t.id));
  const paired = rows.filter((r) => r.d !== null);
  const mean = (list, side) => (list.length ? list.reduce((s, r) => s + r[side].score, 0) / list.length : null);
  const stat = (list) => ({ n: list.length, L: mean(list, 'L'), R: mean(list, 'R') });
  const byDisc = ['E', 'M', 'C', 'S'].map((d) => [d, stat(paired.filter((r) => r.t.disc === d))]);
  const all = stat(paired);
  const up = paired.filter((r) => r.d > EPS).length; const down = paired.filter((r) => r.d < -EPS).length;
  const judges = (side) => new Set(paired.flatMap((r) => [...r[side].judges]).filter(Boolean));
  const jl = judges('L'); const jr = judges('R');
  const judgeMix = jl.size && jr.size && [...jl].sort().join() !== [...jr].sort().join();
  const opt = (cur) => h`<optgroup label="Harness">${ms.map((m) => h`<option value="${m.key}" ${m.key === cur ? 'selected' : ''}>${m.key} · ${m.tasks.size} bài · đến ${when(m.last)}</option>`)}</optgroup>
    <optgroup label="Phiên bản kiến thức (chưa có dữ liệu)">${Array.from({ length: Math.max(1, S.d.state.published.version) }, (_, i) => h`<option disabled>Kiến thức v${i + 1}</option>`)}</optgroup>`;
  const cell = (x) => (x ? h`${f3(x.score)}<span class="small muted"> · ${x.n} lượt</span>${x.crash ? h` <span class="small tag-bad">${x.n > 1 && C.rule === 'mean' ? `${x.crash} lỗi harness` : 'lỗi harness'}</span>` : ''}` : h`<span class="muted">chưa chạy</span>`);
  const crashes = paired.filter((r) => r.L.crash || r.R.crash).length;
  const head = embedded ? '' : h`<div class="ph"><div><h1 tabindex="-1">So sánh phiên bản</h1><p>Hai mốc trên cả ${S.d.tasks.length} bài dev: bài tụt điểm nổi lên đầu bảng. Chỉ dùng lượt đo được (trường measured, như collect_results.py); lượt hết hạn mức hay chưa chạy không tính.</p></div>
    <button class="btn primary" data-act="cmp-copy">Chép bảng so sánh</button></div>`;
  return h`${head}
  <section class="card stack">
    ${embedded ? h`<p class="small muted" style="margin:0">So sánh hai mốc trên cả ${S.d.tasks.length} bài dev (chỉ lượt measured; bài tụt điểm nổi lên đầu bảng).</p>` : ''}
    <div class="ctl3"><label class="f">Bên trái (mốc cũ)<select data-chg="cmp-left">${opt(C.left)}</select></label>
      <label class="f">Bên phải (mốc mới)<select data-chg="cmp-right">${opt(C.right)}</select></label>
      <label class="f">Lấy điểm mỗi bài<select data-chg="cmp-rule">${Object.entries(RULE).map(([k, l]) => h`<option value="${k}" ${k === C.rule ? 'selected' : ''}>${l}</option>`)}</select></label></div>
    <label class="row small"><input type="checkbox" data-chg="cmp-crash" ${C.noCrash ? 'checked' : ''}> Bỏ lượt lỗi harness (điểm 0 do harness hỏng, không phải do kiến thức)</label>
    ${!C.noCrash && crashes ? h`<p class="note-info" style="margin:0">${crashes}/${paired.length} bài so được có lượt lỗi harness ở một bên: chênh lệch của các bài đó là do máy hỏng. Tích ô trên để chỉ so lượt chạy xong.</p>` : ''}
    <p class="small muted">Phiên bản kiến thức chưa chọn được: lượt chạy chưa ghi đã dùng phiên bản kiến thức nào. Cần sửa đổi số 3 của harness (biến môi trường cho bản đang thử) và máy chạy bài ghi số phiên bản vào summary.json.</p>
    ${judgeMix ? h`<p class="note-bad">Hai bên chấm bằng bộ chấm khác nhau (${[...jl].join(', ')} so với ${[...jr].join(', ')}): chênh lệch có thể do bộ chấm, không chỉ do bản sửa.</p>` : ''}
  </section>
  <div class="status-grid" style="margin:16px 0">
    <div class="card stat"><div class="l">Trung bình ${all.n} bài có cả hai bên</div><div class="n pair">${f3(all.L)} → ${f3(all.R)}</div><div class="${all.n && all.R - all.L < -EPS ? 'tag-bad' : all.n && all.R - all.L > EPS ? 'tag-ok' : 'muted'}">${all.n ? sign(all.R - all.L) : 'không có bài nào chạy ở cả hai mốc'}</div></div>
    <div class="card stat"><div class="l">Tăng · tụt · giữ nguyên</div><div class="n"><span class="tag-ok">${up}</span> · <span class="${down ? 'tag-bad' : ''}">${down}</span> · ${paired.length - up - down}</div><div class="muted">trên ${paired.length} bài so được</div></div>
    ${byDisc.map(([d, x]) => h`<div class="card stat"><div class="l">${DISC[d]} · ${x.n} bài</div><div class="n pair">${x.n ? h`${f3(x.L)} → ${f3(x.R)}` : '—'}</div><div class="${x.n && x.R - x.L < -EPS ? 'tag-bad' : x.n && x.R - x.L > EPS ? 'tag-ok' : 'muted'}">${x.n ? sign(x.R - x.L) : 'chưa so được'}</div></div>`)}
  </div>
  <section class="card" style="overflow-x:auto"><table class="tbl"><tr><th>Bài</th><th>Ngành</th><th class="num">${C.left}</th><th class="num">${C.right}</th><th class="num">Chênh lệch</th><th>Log</th></tr>
    ${rows.map((r) => h`<tr class="${r.d !== null && r.d < -EPS ? 'row-drop' : ''}"><td><a class="mono task-link" href="${taskHref(r.t.id)}">${r.t.id}</a></td><td>${DISC[r.t.disc]}</td>
      <td class="num">${cell(r.L)}</td><td class="num">${cell(r.R)}</td>
      <td class="num">${r.d === null ? h`<span class="small muted">${r.L || r.R ? 'chỉ có một bên' : ''}</span>` : h`<span class="delta ${r.d > EPS ? 'up' : r.d < -EPS ? 'down' : ''}">${sign(r.d)}</span>`}</td>
      <td>${runInfo(r.t.id) ? h`<a href="#/luot/${runInfo(r.t.id).trace}">mở</a>` : h`<span class="small muted">chưa có</span>`}</td></tr>`)}</table></section>`;
}
changes['cmp-left'] = (el) => { S.cmp.left = el.value; render(); };
changes['cmp-right'] = (el) => { S.cmp.right = el.value; render(); };
changes['cmp-rule'] = (el) => { S.cmp.rule = el.value; render(); };
changes['cmp-crash'] = (el) => { S.cmp.noCrash = el.checked; render(); };
actions['cmp-copy'] = () => {
  const C = S.cmp;
  const lines = [`So sánh ${C.left} → ${C.right} (${RULE[C.rule].toLowerCase()}, chỉ lượt measured${C.noCrash ? ', bỏ lượt lỗi harness' : ''})`, '', `| Bài | Ngành | ${C.left} | ${C.right} | Chênh |`, '|---|---|---|---|---|'];
  for (const t of S.d.tasks) {
    const L = pick(t.id, C.left, C.rule, C.noCrash); const R = pick(t.id, C.right, C.rule, C.noCrash);
    if (!L && !R) continue;
    lines.push(`| ${t.id} | ${DISC[t.disc]} | ${f3(L?.score)} | ${f3(R?.score)} | ${L && R ? sign(R.score - L.score) : '—'} |`);
  }
  copy(lines.join('\n'), 'Đã chép bảng so sánh dạng Markdown.');
};
