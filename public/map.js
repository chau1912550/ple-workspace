// Bản đồ dự án: the opening of "Bàn của tôi". Three blocks, top to bottom: where the team is on the way to the
// deadline, what the person signed in does today, where each dev task stands. Every rule and number comes from
// progress.js at paint time; this file only paints.
import { S, h, raw, esc, PEOPLE, DISC, OWNER_OF, who, hhmm, allItems, taskHref } from './core.js';
import { BENCH } from './runs.js';
import { TASK_DISCS, roadmap, teamScore, progressFacts, checklist, taskStages } from './progress.js';

const dec = (n, d = 3) => n.toFixed(d).replace('.', ',');
// A step or stage links to one task (task + tab), to a page (href) or runs a desk action (act).
const hrefOf = (s) => (s.task ? taskHref(s.task, s.tab) : s.href);
// `kit check` in a title reads as code.
const codeText = (t) => raw(esc(t).replace(/`([^`]+)`/g, '<code>$1</code>'));

export function projectMap() {
  if (!S.d?.tasks) return '';
  return h`<section class="pmap" aria-label="Bản đồ dự án">${road()}${today()}${heat()}</section>`;
}

// ---------- 1 · Đội đang ở chặng nào ----------
function road() {
  const stages = roadmap(S.d);
  const sc = teamScore(S.d); const f = progressFacts(S.d);
  const bench = `mốc công khai của Neon trên Hermes: ${dec(BENCH.hermes.dev)} trên ${f.total} bài dev`;
  return h`<section class="card pm-block" aria-labelledby="pm-h-road"><h2 id="pm-h-road">Đội đang ở chặng nào</h2>
    <ol class="pm-road" role="list">${stages.map((s) => h`<li class="pm-stage is-${s.state}" ${s.current ? raw('aria-current="step"') : ''}>
      <span class="pm-n" aria-hidden="true">${s.n}</span>
      <span class="pm-state">${s.label}${s.current ? ' · chặng hiện tại' : ''}</span>
      <b class="pm-t">${codeText(s.title)}</b>
      <span class="pm-x">${s.task || s.href ? h`<a href="${hrefOf(s)}">${s.text}</a>` : s.text}</span></li>`)}</ol>
    <div class="pm-facts">
      <a class="pm-fact" href="#/bang-diem"><span class="pm-fk">Điểm đội</span>
        ${sc.n ? h`<span class="pm-fv">${dec(sc.mean)}</span><span class="pm-fs">trên ${sc.n} bài (Hermes) · ${bench}${sc.n < sc.total ? ` · chưa so ngang được: đội mới có ${sc.n}/${sc.total} bài` : ''}</span>`
          : h`<span class="pm-fv">Chưa có</span><span class="pm-fs">Đội chưa có lượt Hermes hợp lệ · ${bench}</span>`}</a>
      <a class="pm-fact" href="#/luot"><span class="pm-fk">${f.total} bài dev</span><span class="pm-fv">${f.hermes}/${f.total}</span>
        <span class="pm-fs">có lượt Hermes hợp lệ · ${f.reviewed}/${f.total} kỹ sư đã soát</span></a>
      <div class="pm-fact"><span class="pm-fk">Quỹ API</span><span class="pm-fv">$${dec(f.spend.usd, 2)}</span>
        <span class="pm-fs">/ $${f.spend.credit} credit · đã đo, giá niêm yết, chưa đối chiếu hóa đơn</span></div>
    </div></section>`;
}

// ---------- 2 · Hôm nay bạn làm gì ----------
function today() {
  const p = PEOPLE[S.as];
  const items = allItems();
  const steps = checklist(S.d, { id: S.as, role: p.role, discs: p.tasks }, Date.now(),
    { waiting: items.filter((x) => x.status === 'cho_duyet').length, approved: items.filter((x) => x.status === 'da_duyet').length, machine: S.machine });
  const cur = steps.findIndex((s) => !s.done);
  return h`<section class="card pm-block" aria-labelledby="pm-h-today"><h2 id="pm-h-today">Hôm nay bạn làm gì</h2>
    <ol class="pm-steps" role="list">${steps.map((s, i) => h`<li class="pm-step ${s.done ? (s.idle ? 'is-idle' : 'is-done') : ''}" ${i === cur ? raw('aria-current="step"') : ''}>
      <span class="pm-n" aria-hidden="true">${i + 1}</span>
      <span class="pm-sb"><b class="pm-t">${s.title}</b>${s.done ? h`<span class="pm-state">${s.idle || 'Xong'}</span>` : ''}<span class="pm-x">${s.text}</span></span>
      ${s.act ? h`<button class="btn sm" data-act="${s.act}">${s.cta}</button>` : h`<a class="btn sm" href="${hrefOf(s)}">${s.cta}</a>`}</li>`)}</ol></section>`;
}

// ---------- 3 · Các bài theo ngành (bảng nhiệt) ----------
// The five states in the order a task moves through them (STAGE_ORDER of progress.js), in the short words of a cell.
const SHORT = { none: 'chưa chạy', running: 'đang chạy', nowork: 'chưa có bài làm', wait: 'chờ soát', done: 'đã soát' };
function cell(t, s) {
  const st = s.k === 'running' ? `${who(s.by)} đang chạy` : SHORT[s.k];
  // One score per cell, named by where it comes from: the best valid Hermes score (the one that counts for the team),
  // or, for a task with no valid Hermes run, the best on another harness. It says why a task that ran has nothing to
  // review (a zero).
  const score = s.bestHermes != null ? `Hermes ${dec(s.bestHermes)}` : s.best != null ? `harness khác ${dec(s.best)}` : s.hermes ? 'Hermes' : '';
  const said = s.bestHermes != null ? `điểm Hermes hợp lệ tốt nhất ${dec(s.bestHermes)}`
    : `chưa có lượt Hermes hợp lệ${s.best != null ? `, điểm hợp lệ tốt nhất trên harness khác ${dec(s.best)}` : ''}`;
  const aria = [t.id, st + (s.k === 'running' && s.until ? `, giữ tới ${hhmm(s.until)}` : ''), said, s.lessons ? `${s.lessons} bài học` : 'chưa có bài học'].join(', ');
  const tags = [score, s.lessons ? `${s.lessons} bài học` : ''].filter(Boolean).join(' · ');
  return h`<li><a class="pm-cell s-${s.k}" href="${taskHref(t.id)}" aria-label="${aria}">
    <span class="pm-id">${t.id}</span><span class="pm-cst">${st}</span>${tags ? h`<span class="pm-tag">${tags}</span>` : ''}</a></li>`;
}
function heat() {
  const stages = taskStages(S.d);
  const count = (k) => S.d.tasks.filter((t) => stages[t.id].k === k).length;
  return h`<section class="card pm-block" aria-labelledby="pm-h-heat"><h2 id="pm-h-heat">${S.d.tasks.length} bài theo ngành</h2>
    ${TASK_DISCS.map((dc) => { const list = S.d.tasks.filter((t) => t.disc === dc); if (!list.length) return '';
      return h`<div class="pm-disc"><h3 class="pm-dh">${DISC[dc]} · ${who(OWNER_OF[dc])} · ${list.length} bài</h3>
        <ul class="pm-grid" role="list">${list.map((t) => cell(t, stages[t.id]))}</ul></div>`; })}
    <ul class="pm-legend" role="list" aria-label="Chú giải trạng thái">${Object.keys(SHORT).map((k) => h`<li><span class="pm-key s-${k}">${SHORT[k]}</span> ${count(k)} bài</li>`)}
      <li class="muted">Số trong ô: điểm hợp lệ tốt nhất của bài trên Hermes; bài chưa có lượt Hermes hợp lệ thì ghi điểm trên harness khác</li></ul></section>`;
}
