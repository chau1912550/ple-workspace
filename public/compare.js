// So sánh phiên bản (#/bang-diem?tab=so-sanh): two milestones side by side over all dev tasks, drops first.
// A milestone is a Hermes harness label (the site shows only the team's Hermes runs: Châu, 2026-12-16) with measured
// scores: results/*/run-*/summary.json and the Hermes runs members uploaded (server.mjs scores()). The rules live in
// teamruns.js (no DOM), this file paints them: one filter bar of pills and one summary sentence above the table.
import { S, h, render, copy, toast, DISC, actions, runInfo, taskHref } from './core.js';
import { DISCS, milestones, defaultPair, pickScore, EPS, dec3, signed, compareSentence } from './teamruns.js';

const RULE = { latest: 'Lượt hợp lệ mới nhất', best: 'Lượt cao nhất', mean: 'Trung bình các lượt hợp lệ' };

// The choices of the page, kept for the visit. A milestone that is no longer offered (a plan-route label kept from an
// earlier version of the page, a label whose runs were removed) falls back to the default pair.
function choices(ms) {
  const C = (S.cmp ||= { rule: 'latest', noCrash: false, disc: 'all' });
  const keys = new Set(ms.map((m) => m.key));
  if (!keys.has(C.left) || !keys.has(C.right)) Object.assign(C, defaultPair(ms));
  if (!Object.hasOwn(RULE, C.rule)) C.rule = 'latest';
  if (C.disc !== 'all' && !DISCS.includes(C.disc)) C.disc = 'all';
  return C;
}
// One row per task of the chosen discipline: the score on each side and the difference, drops first.
function tableRows(C) {
  const rows = S.d.tasks.filter((t) => C.disc === 'all' || t.disc === C.disc).map((t) => {
    const L = pickScore(S.d.scores, t.id, C.left, C.rule, C.noCrash); const R = pickScore(S.d.scores, t.id, C.right, C.rule, C.noCrash);
    return { t, disc: t.disc, L, R, d: L && R ? R.score - L.score : null };
  });
  return rows.sort((a, b) => (a.d === null) - (b.d === null) || (a.d ?? 0) - (b.d ?? 0) || (!!b.L || !!b.R) - (!!a.L || !!a.R) || a.t.id.localeCompare(b.t.id));
}

const pills = (act, cur, list) => list.map(([k, label]) => h`<button type="button" class="kb-pill all" data-act="${act}" data-v="${k}" aria-pressed="${String(k) === String(cur)}">${label}</button>`);
const group = (label, body) => h`<div class="g" role="group" aria-label="${label}"><span class="gl">${label}</span><div class="gp">${body}</div></div>`;

export function viewCompare(embedded = false) {
  const ms = milestones(S.d.scores);
  const C = choices(ms);
  const rows = tableRows(C);
  const paired = rows.filter((r) => r.d !== null);
  const judges = (side) => new Set(paired.flatMap((r) => [...r[side].judges]).filter(Boolean));
  const jl = judges('L'); const jr = judges('R');
  const judgeMix = jl.size && jr.size && [...jl].sort().join() !== [...jr].sort().join();
  const crashes = paired.filter((r) => r.L.crash || r.R.crash).length;
  const msPills = ms.map((m) => [m.key, h`${m.key} <span class="cnt">${m.tasks.size} bài</span>`]);
  const discN = (d) => S.d.tasks.filter((t) => d === 'all' || t.disc === d).length;
  const cell = (x) => (x ? h`${dec3(x.score)}<span class="small muted"> · ${x.n} lượt</span>${x.crash ? h` <span class="small tag-bad">${x.n > 1 && C.rule === 'mean' ? `${x.crash} lỗi harness` : 'lỗi harness'}</span>` : ''}` : h`<span class="muted">chưa chạy</span>`);
  const head = embedded ? '' : h`<div class="ph"><div><h1 tabindex="-1">So sánh phiên bản</h1><p>Hai mốc harness Hermes trên cả ${S.d.tasks.length} bài dev: bài tụt điểm nổi lên đầu bảng.</p></div>
    <button class="btn primary" data-act="cmp-copy">Chép bảng so sánh</button></div>`;
  if (!ms.length) {
    return h`${head}<section class="card"><p class="empty">Chưa có lượt Hermes nào đo được điểm. Lượt có điểm (trong results/ của dự án mẹ, hay gói thành viên thả vào trang Bảng điểm) sẽ hiện ở đây làm mốc so.</p></section>`;
  }
  return h`${head}
  <section class="card bd-ctl cmp-ctl" aria-label="Chọn hai mốc và cách lấy điểm">
    ${group('Bên trái (mốc cũ)', pills('cmp-left', C.left, msPills))}
    ${group('Bên phải (mốc mới)', pills('cmp-right', C.right, msPills))}
    ${group('Lấy điểm mỗi bài', pills('cmp-rule', C.rule, Object.entries(RULE)))}
    ${group('Ngành', pills('cmp-disc', C.disc, [['all', h`Mọi ngành <span class="cnt">${discN('all')}</span>`], ...DISCS.map((d) => [d, h`${DISC[d]} <span class="cnt">${discN(d)}</span>`])]))}
    ${group('Lượt lỗi harness', h`<button type="button" class="kb-pill all" data-act="cmp-crash" data-v="x" aria-pressed="${String(!!C.noCrash)}">Bỏ lượt lỗi harness</button>`)}
  </section>
  <p class="cmp-sum">${compareSentence(rows, DISC, C.disc === 'all')}</p>
  ${!C.noCrash && crashes ? h`<p class="note-info" style="margin:0">${crashes}/${paired.length} bài so được có lượt lỗi harness ở một bên (điểm 0 do harness hỏng, không phải do kiến thức). Bấm "Bỏ lượt lỗi harness" để chỉ so lượt chạy xong.</p>` : ''}
  ${judgeMix ? h`<p class="note-bad">Hai bên chấm bằng bộ chấm khác nhau (${[...jl].join(', ')} so với ${[...jr].join(', ')}): chênh lệch có thể do bộ chấm, không chỉ do bản sửa.</p>` : ''}
  <section class="card" style="overflow-x:auto"><table class="tbl"><tr><th>Bài</th><th>Ngành</th><th class="num">${C.left}</th><th class="num">${C.right}</th><th class="num">Chênh lệch</th><th>Log</th></tr>
    ${rows.map((r) => h`<tr class="${r.d !== null && r.d < -EPS ? 'row-drop' : ''}"><td><a class="mono task-link" href="${taskHref(r.t.id)}">${r.t.id}</a></td><td>${DISC[r.t.disc]}</td>
      <td class="num">${cell(r.L)}</td><td class="num">${cell(r.R)}</td>
      <td class="num">${r.d === null ? h`<span class="small muted">${r.L || r.R ? 'chỉ có một bên' : ''}</span>` : h`<span class="delta ${r.d > EPS ? 'up' : r.d < -EPS ? 'down' : ''}">${signed(r.d)}</span>`}</td>
      <td>${runInfo(r.t.id) ? h`<a href="#/luot/${runInfo(r.t.id).trace}">mở</a>` : h`<span class="small muted">chưa có</span>`}</td></tr>`)}</table></section>`;
}
// A choice repaints the page; the pressed pill gets the focus back, so the keyboard keeps its place.
function choose(t, set) {
  set(S.cmp, t.dataset.v);
  render();
  document.querySelector(`[data-act="${CSS.escape(t.dataset.act)}"][data-v="${CSS.escape(t.dataset.v)}"]`)?.focus({ preventScroll: true });
}
const offered = (x) => milestones(S.d.scores).some((m) => m.key === x);
actions['cmp-left'] = (t) => choose(t, (C, x) => { if (offered(x)) C.left = x; });
actions['cmp-right'] = (t) => choose(t, (C, x) => { if (offered(x)) C.right = x; });
actions['cmp-rule'] = (t) => choose(t, (C, x) => { if (Object.hasOwn(RULE, x)) C.rule = x; });
actions['cmp-disc'] = (t) => choose(t, (C, x) => { if (x === 'all' || DISCS.includes(x)) C.disc = x; });
actions['cmp-crash'] = (t) => choose(t, (C) => { C.noCrash = !C.noCrash; });
// The Markdown copy holds the rows the page shows: the chosen discipline only.
actions['cmp-copy'] = () => {
  const ms = milestones(S.d.scores);
  if (!ms.length) return toast('Chưa có lượt Hermes nào đo được điểm để so.', 'bad');
  const C = choices(ms);
  const rows = tableRows(C).filter((r) => r.L || r.R);
  const cell = (x) => (x ? x.toFixed(3).replace('.', ',') : '—');
  const lines = [`So sánh ${C.left} → ${C.right} (${RULE[C.rule].toLowerCase()}, chỉ lượt measured${C.noCrash ? ', bỏ lượt lỗi harness' : ''}${C.disc === 'all' ? '' : `, ngành ${DISC[C.disc]}`})`,
    compareSentence(tableRows(C), DISC, C.disc === 'all'), '', `| Bài | Ngành | ${C.left} | ${C.right} | Chênh |`, '|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.t.id} | ${DISC[r.t.disc]} | ${cell(r.L?.score)} | ${cell(r.R?.score)} | ${r.d === null ? '—' : signed(r.d)} |`)];
  return copy(lines.join('\n'), 'Đã chép bảng so sánh dạng Markdown.');
};
