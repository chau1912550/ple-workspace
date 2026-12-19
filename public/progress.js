// Team progress, counted from the page's data (the answer of /api/state) each time a page paints.
// No DOM and no import: every function takes the data `d`, so the tests run this file as it is.
// Used by the task list (runs.js), the project map (map.js) and the task dossier (dossier.js): one rule, three places.

// Final submission: 05/01/2027 23:59 UTC (docs/rules-verified.md of the hackathon project).
export const DEADLINE = Date.UTC(2027, 0, 5, 23, 59);
export const DEADLINE_TEXT = '05/01/2027';
export const TASK_DISCS = ['E', 'M', 'C', 'S'];

// "Tôi nhận chạy bài này": the claims that still hold (supports parallel co-claims when confirmed via CLI).
export const liveClaims = (d, now = Date.now()) => (d.state.claims || []).filter((c) => Date.parse(c.until) > now);
export const claimsOf = (d, task, now = Date.now()) => liveClaims(d, now).filter((c) => c.task === task);
export const claimOf = (d, task, now = Date.now()) => claimsOf(d, task, now)[0];

// A run of the team's main harness, by its harness name.
const isHermes = (r) => /hermes/i.test(r.harness || '');
// Tasks with a measured (valid) run. `hermes`: on the team's main harness; `any`: on any harness.
export function ranTasks(d) {
  const ids = new Set(d.tasks.map((t) => t.id));
  const valid = [...(d.scores || []), ...(d.runs || [])].filter((r) => r.valid && ids.has(r.task));
  return { any: new Set(valid.map((r) => r.task)), hermes: new Set(valid.filter(isHermes).map((r) => r.task)) };
}
// Tasks an engineer has looked at: a flag judged, the engineer check filled, a remark written on the run's work, a note
// marked on a passage of the work (inline review), or a judgement saved before the score was shown (blind review).
export function reviewedTasks(d) {
  const ids = new Set(d.tasks.map((t) => t.id));
  const taskOfTrace = Object.fromEntries((d.runs || []).map((r) => [r.trace, r.task]));
  const seen = new Set();
  for (const k of Object.keys(d.state.verdicts || {})) seen.add(taskOfTrace[k.split(':')[0]]);
  for (const [tr, ec] of Object.entries(d.state.engChecks || {})) if (ec?.rows?.length) seen.add(ec.task || taskOfTrace[tr]);
  for (const c of d.state.comments || []) if (c.type === 'work') seen.add(c.task);
  for (const a of d.state.annotations || []) seen.add(a.task);
  for (const r of d.state.blindReviews || []) seen.add(r.task);
  return new Set([...seen].filter((x) => ids.has(x)));
}
// Lessons and open tickets by task. A lesson belongs to a task when it was written from that task's work, or from a
// ticket of that task.
export function lessonsByTask(d) {
  const taskOfTicket = Object.fromEntries((d.state.tickets || []).map((t) => [t.id, t.task]));
  const out = {};
  for (const l of d.state.lessons || []) {
    const task = l.source?.task || taskOfTicket[l.ticket];
    if (task) (out[task] ||= []).push(l);
  }
  return out;
}
export function ticketsByTask(d) {
  const out = {};
  for (const t of d.state.tickets || []) if (t.task) (out[t.task] ||= []).push(t);
  return out;
}

// The numbers of the line "Tiến độ đội".
export function progressFacts(d, now = Date.now()) {
  const ran = ranTasks(d);
  const left = DEADLINE - now;
  return { total: d.tasks.length, left, days: Math.floor(left / 864e5), hours: Math.floor(left / 36e5),
    hermes: ran.hermes.size, ran: ran.any.size, reviewed: reviewedTasks(d).size, busy: new Set(liveClaims(d, now).map((c) => c.task)).size,
    spend: d.spend || { usd: 0, runs: 0, credit: 300 } };
}

// Where one task stands, the same steps everywhere:
//   none    Chưa chạy                  no measured run yet
//   running Đang chạy (tên người)      someone holds the claim now
//   nowork  Đã chạy, chưa có bài làm   it ran, but nothing can be read on the web: no work in the pack (a run that scored
//                                      zero or died is left out of the pack) and no step log. It needs a run that delivers.
//   wait    Đã chạy, chờ kỹ sư soát    there is a work or a step log to read, and no engineer has looked at it
//   done    Đã soát                    an engineer has looked; `lessons` says how many lessons came out of it
// `d.workTasks` (tasks with a work on the web) comes with /api/state. Data without it (an older server) counts every
// measured run as readable, as before.
export const STAGE_LABEL = { none: 'Chưa chạy', running: 'Đang chạy', nowork: 'Đã chạy, chưa có bài làm', wait: 'Đã chạy, chờ kỹ sư soát', done: 'Đã soát' };
export const STAGE_ORDER = ['none', 'running', 'nowork', 'wait', 'done'];
// The best valid score of each task, over the runs `pick` keeps. A task reads `best` (any harness) and `bestHermes` (the
// main harness, the score that counts for the team); they differ when another harness did better.
const bestScores = (d, pick = () => true) => {
  const best = {};
  for (const r of d.scores || []) if (r.valid && pick(r) && typeof r.score === 'number' && Number.isFinite(r.score) && !(best[r.task] >= r.score)) best[r.task] = r.score;
  return best;
};
export function taskStages(d, now = Date.now()) {
  const ran = ranTasks(d); const seen = reviewedTasks(d); const lessons = lessonsByTask(d); const tickets = ticketsByTask(d);
  const works = Array.isArray(d.workTasks) ? new Set(d.workTasks) : null;
  const logs = new Set((d.runs || []).map((r) => r.task));
  const best = bestScores(d); const bestH = bestScores(d, isHermes);
  const out = {};
  for (const t of d.tasks) {
    const taskClaims = claimsOf(d, t.id, now);
    const claim = taskClaims[0];
    const work = works ? works.has(t.id) : ran.any.has(t.id);
    const readable = work || (works ? logs.has(t.id) : false);
    const k = claim ? 'running' : seen.has(t.id) ? 'done' : readable ? 'wait' : ran.any.has(t.id) ? 'nowork' : 'none';
    const maxUntil = taskClaims.reduce((m, c) => (c.until > m ? c.until : m), '');
    out[t.id] = { k, label: STAGE_LABEL[k], by: claim?.by || '', holders: taskClaims.map((c) => c.by), until: maxUntil, hermes: ran.hermes.has(t.id), ran: ran.any.has(t.id), reviewed: seen.has(t.id),
      work, log: logs.has(t.id), best: t.id in best ? best[t.id] : null, bestHermes: t.id in bestH ? bestH[t.id] : null,
      lessons: (lessons[t.id] || []).length, tickets: (tickets[t.id] || []).filter((x) => x.status !== 'dong').length };
  }
  return out;
}
export const taskStage = (d, task, now = Date.now()) => taskStages(d, now)[task]
  || { k: 'none', label: STAGE_LABEL.none, by: '', holders: [], until: '', hermes: false, ran: false, reviewed: false, work: false, log: false, best: null, bestHermes: null, lessons: 0, tickets: 0 };

// ---------- Bản đồ dự án (map.js) ----------
// The rules of the project map live here so the tests run them; map.js only paints. A link to one task is returned as
// `task` and `tab` (map.js turns it into taskHref of core.js, the one place that knows the dossier's address); any other
// link is `href`, a desk action is `act`.

export const DEADLINE_FULL = `${DEADLINE_TEXT} 23:59 UTC`;
// "Còn N ngày", under two days in hours, after the deadline says so. Same thresholds as the line "Tiến độ đội".
export function dueText(now = Date.now()) {
  const left = DEADLINE - now;
  if (left <= 0) return `Đã qua hạn nộp ${DEADLINE_FULL}`;
  const days = Math.floor(left / 864e5);
  if (days >= 2) return `Còn ${days} ngày tới ${DEADLINE_FULL}`;
  const hours = Math.floor(left / 36e5);
  return hours >= 1 ? `Còn ${hours} giờ tới ${DEADLINE_FULL}` : `Còn dưới 1 giờ tới ${DEADLINE_FULL}`;
}
const pad = (n) => String(n).padStart(2, '0');
// dd/mm/yyyy HH:mm in the browser's time, as `when` of core.js (which this file cannot import).
const stamp = (v) => { const t = new Date(String(v || '').replace(' ', 'T')); return Number.isNaN(+t) ? String(v || '') : `${pad(t.getDate())}/${pad(t.getMonth() + 1)}/${t.getFullYear()} ${pad(t.getHours())}:${pad(t.getMinutes())}`; };
const packName = (b) => b.commit || b.id;
const kvOf = (b) => Number(b?.knowledge_version) || 0;

// The published knowledge version and the pack that carries it: the newest pack with knowledge_version >= N (the rule of
// the status bar in ws.js). `needPack`: the newest pack carries less than what is published.
export function knowledgeState(d) {
  const pub = d.state.published?.version || 0;
  const builds = d.builds || [];
  return { pub, pack: pub ? builds.find((b) => kvOf(b) >= pub) || null : null, newestKv: kvOf(builds[0]), needPack: pub > kvOf(builds[0]) };
}

// Team score on the main harness: the best valid Hermes score of each dev task, averaged over the tasks that have one.
export function teamScore(d) {
  const ids = new Set(d.tasks.map((t) => t.id));
  const best = {};
  for (const r of d.scores || []) {
    if (!r.valid || !ids.has(r.task) || !/hermes/i.test(r.harness || '') || typeof r.score !== 'number' || !Number.isFinite(r.score)) continue;
    if (!(r.task in best) || r.score > best[r.task]) best[r.task] = r.score;
  }
  const v = Object.values(best);
  return { n: v.length, total: d.tasks.length, mean: v.length ? v.reduce((s, x) => s + x, 0) / v.length : null, best };
}

// Where a task waiting for review opens: the tab with its work, or the step log when the log is all there is. Of several
// waiting tasks the one with a work comes first.
const readTab = (s) => (s.work ? 'bai-lam' : 'nhat-ky');
const firstToRead = (list, stages) => list.find((t) => stages[t.id].work) || list[0];

// The five stages to the deadline. `current` is the first stage being done, else the first not started.
export const ROAD_LABEL = { done: 'Xong', doing: 'Đang làm', todo: 'Chưa bắt đầu' };
export function roadmap(d, now = Date.now()) {
  const total = d.tasks.length;
  const ran = ranTasks(d); const seen = reviewedTasks(d); const stages = taskStages(d, now);
  const b = (d.builds || [])[0];
  const allDone = total > 0 && d.tasks.every((t) => ran.hermes.has(t.id) && seen.has(t.id));
  const firstWait = firstToRead(d.tasks.filter((t) => stages[t.id].k === 'wait'), stages);
  const s2 = allDone ? 'done' : ran.any.size || seen.size ? 'doing' : 'todo';
  const k = knowledgeState(d);
  const approved = (d.state.lessons || []).filter((l) => ['da_duyet', 'trong_harness'].includes(l.status)).length;
  const list = [
    { title: 'Khung Hermes + Neon XHIGH', state: b ? 'done' : 'todo', href: '#/harness',
      text: b ? `Gói harness ${packName(b)}, đóng ${stamp(b.made)}` : 'Chưa có gói harness trên web' },
    { title: `Chạy và soát ${total} bài dev`, state: s2, ...(firstWait ? { task: firstWait.id, tab: readTab(stages[firstWait.id]) } : { href: '#/luot' }),
      text: allDone ? 'Mọi bài đã có lượt Hermes hợp lệ và đã soát' : firstWait ? `Bài chờ soát đầu tiên: ${firstWait.id}` : s2 === 'doing' ? 'Không bài nào đang chờ soát' : 'Chưa bài nào có lượt chạy' },
    { title: 'Đưa bài học, skill, tool vào harness (song song với chặng 2)', state: k.pub || approved ? 'doing' : 'todo', href: k.pub ? '#/harness' : '#/don?tab=xuat-ban',
      text: !k.pub ? 'Chưa xuất bản phiên bản kiến thức nào' : k.pack ? `Kiến thức v${k.pub} đã vào gói harness ${packName(k.pack)}` : `Kiến thức v${k.pub} chưa vào gói harness` },
    { title: `Chạy chốt đủ ${total} bài dev, \`kit check\` và \`kit artifacts\``, state: s2 === 'done' ? 'doing' : 'todo',
      text: s2 === 'done' ? 'Chặng 2 đã xong: chạy chốt lần cuối' : 'Bắt đầu khi chặng 2 xong' },
    { title: 'Nộp Kaggle Writeup', state: 'todo', text: dueText(now) },
  ].map((s, i) => ({ n: i + 1, label: ROAD_LABEL[s.state], ...s }));
  const cur = list.find((s) => s.state === 'doing') || list.find((s) => s.state === 'todo');
  return list.map((s) => ({ ...s, current: s === cur }));
}

// "Hôm nay bạn làm gì": exactly three steps for the person signed in, `me = { id, role, discs }` (role eng, harness,
// infra or review; discs the disciplines whose tasks they run). `extra` carries what only the page knows: `waiting` and
// `approved` (items cho_duyet and da_duyet, from allItems of core.js) and `machine` (the last "Kiểm máy chạy bài").
// A step is { title, n, text, cta, task+tab | href | act, done, idle? }; `n` is null for a step with no count. A done
// step reads "Xong"; `idle` replaces that word when nothing was done because there is nothing to do yet.
const OPEN_TICKET = ['mo', 'dang_sua'];
const MY_OPEN_PROPOSAL = ['nhap', 'dang_thu', 'tra_lai']; // a proposal its author still has to move on
const near = (a, b) => Math.abs(Date.parse(String(a).replace(' ', 'T')) - Date.parse(String(b).replace(' ', 'T'))) < 6 * 60e3;
function packStep(d, title) {
  const k = knowledgeState(d);
  return { title, n: null, href: '#/harness', cta: 'Mở trang Harness', done: !k.needPack, ...(k.pub ? {} : { idle: 'Chưa cần' }),
    text: k.needPack ? `Đã xuất bản kiến thức v${k.pub}, gói mới nhất ${k.newestKv ? `mới mang v${k.newestKv}` : 'chưa mang bản nào'}: đóng gói lại rồi đồng bộ web`
      : k.pub ? `Gói mới nhất đã mang kiến thức v${k.newestKv}` : 'Chưa có phiên bản kiến thức nào để đóng gói' };
}
export function checklist(d, me, now = Date.now(), extra = {}) {
  const st = d.state;
  const myOpen = (st.tickets || []).filter((t) => t.owner === me.id && OPEN_TICKET.includes(t.status));
  if (me.role === 'eng') {
    const stages = taskStages(d, now);
    const mine = d.tasks.filter((t) => (me.discs || []).includes(t.disc));
    const wait = mine.filter((t) => stages[t.id].k === 'wait');
    const none = mine.filter((t) => stages[t.id].k === 'none');
    const nowork = mine.filter((t) => stages[t.id].k === 'nowork');
    const first = firstToRead(wait, stages);
    // A task that never ran comes before one that ran and left nothing to read.
    const torun = [...none, ...nowork];
    return [
      { title: 'Soát bài ngành mình vừa có kết quả', n: wait.length, done: !wait.length, ...(!wait.length && nowork.length ? { idle: 'Chưa có gì để soát' } : {}),
        ...(first ? { task: first.id, tab: readTab(stages[first.id]), cta: `Soát ${first.id}` } : { href: '#/luot', cta: 'Xem các bài' }),
        text: wait.length ? `${wait.length} bài ngành bạn có bài làm hoặc nhật ký để đọc, chưa ai soát`
          : nowork.length ? `${nowork.length} bài ngành bạn đã chạy nhưng chưa có bài làm để soát: xem bước 3` : 'Không còn bài nào chờ soát' },
      // Since 2026-12-16 an error found while reviewing goes into a ticket (Bài học has no menu entry any more).
      { title: 'Mở phiếu lỗi cho lỗi vừa thấy', n: myOpen.length, done: !myOpen.length,
        ...(myOpen.length ? { href: '#/phieu', cta: 'Mở phiếu của tôi' } : first ? { task: first.id, tab: 'phieu', cta: `Phiếu lỗi của ${first.id}` } : { href: '#/phieu', cta: 'Xem phiếu lỗi' }),
        text: myOpen.length ? `${myOpen.length} phiếu giao cho bạn đang mở` : 'Không có phiếu nào giao cho bạn đang mở' },
      { title: 'Nhận chạy một bài chưa có bài làm', n: torun.length, done: !torun.length,
        ...(torun.length ? { task: torun[0].id, tab: 'de', cta: `Mở ${torun[0].id}` } : { href: '#/luot', cta: 'Xem các bài' }),
        text: torun.length ? [none.length ? `${none.length} bài ngành bạn chưa chạy` : '', nowork.length ? `${nowork.length} bài đã chạy nhưng chưa có bài làm` : ''].filter(Boolean).join(', ')
          : 'Mọi bài ngành bạn đã có bài làm hoặc nhật ký' },
    ];
  }
  const ticketStep = (title) => ({ title, n: myOpen.length, done: !myOpen.length, href: '#/phieu', cta: 'Mở phiếu của tôi',
    text: myOpen.length ? `${myOpen.length} phiếu giao cho bạn đang mở` : 'Không có phiếu nào giao cho bạn đang mở' });
  if (me.role === 'harness') {
    // The step that opened "Agent thấy gì" (routing matrix) left on 2026-12-16 with that page's menu entry: the fix of a
    // ticket goes on as a proposal, which waits on Đơn & Duyệt until it is sent for review.
    const props = (st.proposals || []).filter((p) => p.by === me.id && MY_OPEN_PROPOSAL.includes(p.status));
    return [ticketStep('Xử lý phiếu lỗi công cụ và harness'),
      { title: 'Đưa đơn sửa của bạn tới duyệt', n: props.length, done: !props.length, href: '#/don', cta: 'Mở Đơn & Duyệt',
        text: props.length ? `${props.length} đơn sửa của bạn chưa gửi duyệt hay bị trả lại` : 'Không có đơn sửa nào của bạn đang dở' },
      packStep(d, 'Đóng gói bản harness mới')];
  }
  if (me.role === 'infra') {
    const ids = new Set(d.tasks.map((t) => t.id));
    const noLog = (d.scores || []).filter((r) => r.valid && ids.has(r.task) && !(d.runs || []).some((x) => x.task === r.task && near(x.started, r.date)));
    const flags = [];
    for (const r of d.runs || []) for (const f of r.flags || []) {
      if (f.cls !== 'ha_tang' || st.verdicts?.[`${r.trace}:${f.key}`] || (st.tickets || []).some((t) => t.trace === r.trace && t.key === f.key)) continue;
      flags.push({ trace: r.trace, key: f.key });
    }
    const m = extra.machine;
    return [
      { title: 'Kiểm máy chạy bài', n: null, act: 'machine', cta: 'Kiểm máy chạy bài', done: !!(m?.ok && m.alive),
        text: !m ? 'Chưa kiểm từ khi mở trang' : m.loading ? 'Đang hỏi máy chạy bài' : !m.ok ? 'Lần kiểm vừa rồi không đọc được máy' : m.alive ? 'Hàng đợi còn chạy ở lần kiểm vừa rồi' : 'Hàng đợi đã dừng ở lần kiểm vừa rồi' },
      { title: 'Tạo log tóm tắt cho lượt mới', n: noLog.length, done: !noLog.length, href: '#/luot?tab=luot', cta: 'Xem lượt có log',
        text: noLog.length ? `${noLog.length} lượt có điểm hợp lệ chưa có log tóm tắt` : 'Mọi lượt có điểm hợp lệ đã có log tóm tắt' },
      { title: 'Gỡ cờ lỗi hạ tầng', n: flags.length, done: !flags.length,
        href: flags.length ? `#/luot/${encodeURIComponent(flags[0].trace)}?f=${encodeURIComponent(flags[0].key)}` : '#/luot?tab=luot', cta: flags.length ? 'Mở cờ đầu tiên' : 'Xem lượt có log',
        text: flags.length ? `${flags.length} cờ hạ tầng chưa có nhận định hay phiếu` : 'Không còn cờ hạ tầng nào chưa xử lý' },
    ];
  }
  // review (Châu)
  const waiting = extra.waiting || 0; const approved = extra.approved || 0;
  const pin = st.pin?.text ? st.pin : null;
  const pinAge = pin ? Math.floor((now - (Date.parse(pin.at) || 0)) / 864e5) : 0; // no readable date: treat as old
  const pinStale = !pin || pinAge > 7;
  return [
    { title: 'Duyệt mục chờ và xuất bản', n: waiting, done: !waiting && !approved,
      href: !waiting && approved ? '#/don?tab=xuat-ban' : '#/don?tab=cho_duyet', cta: !waiting && approved ? 'Mở trang xuất bản' : 'Mở hàng chờ duyệt',
      text: waiting ? `${waiting} mục đang chờ duyệt` : approved ? `Không còn mục chờ duyệt, ${approved} mục đã duyệt chờ xuất bản` : 'Không còn mục nào chờ duyệt hay chờ xuất bản' },
    { title: 'Cập nhật chốt của đội', n: null, act: 'pin-edit', cta: pin ? 'Sửa chốt của đội' : 'Ghim chốt của đội', done: !pinStale,
      text: !pin ? 'Chưa ghim chốt nào cho đội' : pinStale ? `Bản ghim đã ${pinAge} ngày, cũ hơn 7 ngày` : pinAge ? `Bản ghim mới ${pinAge} ngày` : 'Đã ghim trong 24 giờ qua' },
    packStep(d, 'Đóng gói harness và đồng bộ web'),
  ];
}
