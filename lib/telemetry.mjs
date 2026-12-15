// "Sức khỏe Tool & Skill" (#/harness?tab=suc-khoe, public/telemetry.js): what the run logs say about the team's notes
// and tools. Pure: the run digests, the scores and the lists go in, plain numbers come out (no file, no HTTP, no DOM),
// so tests/telemetry.test.mjs runs it as it is; server.mjs (GET /api/telemetry) feeds it and keeps the answer in RAM.
//
// What a digest holds (hackathon tools/run_digest.py; ple-run/1 for an uploaded run): the notes pushed into the prompt,
// rounds[].tools (calls per tool name), and the timeline: one step per tool call, with its kind (lệnh, đọc, ghi, sửa),
// what it did, its seconds, its state (DONE, ERROR) and, for a command, its exit code. A step has no tool name of its
// own, so a command is named by its first word, and only a word of the allowlist below (or a team tool's id) is ever
// sent: a path or an argument never leaves the server.

// The first word of a command, when it is one of these; any other command is "khác".
export const ALLOWED_COMMANDS = ['python', 'python3', 'pip', 'pip3', 'node', 'bash', 'sh', 'ls', 'cat', 'head', 'tail', 'grep', 'rg', 'sed', 'awk',
  'find', 'wc', 'sort', 'uniq', 'diff', 'mkdir', 'cp', 'mv', 'rm', 'touch', 'chmod', 'echo', 'printf', 'unzip', 'zip', 'tar', 'file', 'du', 'stat',
  'sha256sum', 'md5sum', 'jq', 'pdftotext', 'pdftoppm', 'pdfinfo', 'pdfimages', 'qpdf', 'libreoffice', 'soffice', 'pandoc', 'convert', 'magick',
  'identify', 'tesseract', 'xvfb-run'];
const ALLOW = new Set(ALLOWED_COMMANDS);
// Words in front of the command itself (with their options and a duration: "timeout 60 python3 …"), and the shell words
// whose whole part of the line is not a command run (cd /work, export X=1, for f in …).
const PREFIX = new Set(['sudo', 'time', 'env', 'nohup', 'timeout', 'exec', 'command', 'then', 'do', 'else', '{', '(', '!']);
const NOT_A_RUN = new Set(['cd', 'export', 'set', 'unset', 'source', '.', 'pushd', 'popd', 'for', 'while', 'until', 'if', 'elif', 'case', 'esac', 'done', 'fi',
  '}', ')', 'local', 'declare', 'read', 'trap', 'shopt', 'ulimit', 'umask', 'wait', 'true', 'false', ':']);
export const STEP_LABEL = { 'đọc': 'Đọc tệp', ghi: 'Ghi tệp', 'sửa': 'Sửa tệp' };
// Which notes belong to a discipline's runs: its own, the general ones, and fire with mechanical (Hưng holds both).
const NOTE_DISCS = { E: ['E', 'G'], M: ['M', 'F', 'G'], C: ['C', 'G'], S: ['S', 'G'] };
export const SMALL_SAMPLE = 5;

const reEscape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// The name a command step is counted under: a team tool's id when the command calls it, else the first word of the
// command (path taken off) when it is allowed, else "khác".
export function commandName(what, teamIds = []) {
  const s = String(what ?? '');
  for (const id of teamIds) if (id && new RegExp(`(^|[^\\w.-])${reEscape(id)}([^\\w.-]|$)`).test(s)) return { name: id, team: true };
  for (const seg of s.split(/&&|\|\||[;|\n]/)) {
    let prefix = false;
    for (const raw of seg.trim().split(/\s+/)) {
      if (/^[A-Za-z_]\w*=/.test(raw)) continue; // FOO=1 in front of a command
      const word = raw.replace(/^["'(]+|["')]+$/g, '').replace(/^.*\//, '');
      if (!word) continue;
      if (prefix && (/^-/.test(raw) || /^\d+(\.\d+)?[smhd]?$/.test(word))) continue;
      if (PREFIX.has(word)) { prefix = true; continue; }
      if (NOT_A_RUN.has(word)) break;
      return { name: ALLOW.has(word) ? word : 'khác', team: false };
    }
  }
  return { name: 'khác', team: false };
}
const isErr = (s) => s?.state === 'ERROR' || (typeof s?.exit === 'number' && s.exit !== 0);
const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
export function summary(values) {
  const v = values.filter((x) => num(x) != null).sort((a, b) => a - b);
  const n = v.length;
  if (!n) return { n: 0, mean: null, median: null, lowSample: true };
  const mean = v.reduce((s, x) => s + x, 0) / n;
  const median = n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2;
  return { n, mean: round(mean), median: round(median), lowSample: n < SMALL_SAMPLE };
}
const round = (x, d = 4) => (x == null ? null : Math.round(x * 10 ** d) / 10 ** d);
// The score of a run: an uploaded run carries its own (score, valid); a run of the project is matched to
// results/<task>/run-*/summary.json by task and a start within 6 minutes (the same rule as server.mjs).
function scoreOf(run, scores) {
  if (num(run.score) != null) return run.valid === false ? null : run.score;
  const t = Date.parse(String(run.started ?? '').replace(' ', 'T'));
  if (!Number.isFinite(t)) return null;
  const m = scores.find((x) => x.task === run.task && Math.abs(Date.parse(String(x.date ?? '').replace(' ', 'T')) - t) < 6 * 60e3);
  return m && m.valid && num(m.score) != null ? m.score : null;
}
// The notes the agent opened itself: a path under /tmp/skills/ in a step, other than the notes already in its prompt.
export function openedOf(run) {
  if (Array.isArray(run.opened)) return run.opened.filter((n) => !String(n).startsWith('resources/'));
  const pushed = new Set(run.notes_pushed || []); const out = new Set();
  for (const s of run.timeline || []) for (const m of String(s?.what ?? '').matchAll(/\/tmp\/skills\/([\w-]+)\.md/g)) if (!pushed.has(m[1])) out.add(m[1]);
  return [...out];
}
// Did the run read again a file it had written (the agent checking its own output)?
function rereadOwn(run) {
  const written = new Set();
  for (const s of run.timeline || []) {
    const what = String(s?.what ?? '').trim();
    if (!what) continue;
    if (s.kind === 'ghi' || s.kind === 'sửa') written.add(what);
    else if (s.kind === 'đọc' && written.has(what)) return true;
  }
  return false;
}

// runs: digests (each with task, started, notes_pushed, rounds, timeline; an uploaded one with score and valid).
// scores: the score rows of server.mjs. skillNames: [{ name, disc, type }] (or names). agentTools: the pack index's
// agent_tools ({ id, name, kind }). tasks: [{ id, disc }]. filter: { disc: 'E' | 'M' | 'C' | 'S' | '' }.
export function buildTelemetry({ runs = [], scores = [], skillNames = [], agentTools = [], tasks = [], filter = {} } = {}) {
  const discOf = Object.fromEntries(tasks.map((t) => [t.id, t.disc]));
  const disc = NOTE_DISCS[filter.disc] ? filter.disc : '';
  const picked = runs.filter((r) => r && r.task && (!disc || discOf[r.task] === disc));
  // The team's own tools only: "doi" (the model calls it) and "lenh" (a command in the task machine). A tool Hermes brings
  // ("hermes": read_file, write_file…) is a kind of step already counted below, not a team tool.
  const team = agentTools.filter((t) => t && t.id && t.kind !== 'hermes').map((t) => ({ id: String(t.id), name: String(t.name || t.id), kind: t.kind || '' }));
  const teamIds = team.map((t) => t.id).sort((a, b) => b.length - a.length); // the longer id first: verify_docx_x before verify_docx
  const rows = picked.map((r) => {
    const opened = openedOf(r);
    const steps = (r.timeline || []).filter((s) => s && typeof s === 'object');
    const named = steps.map((s) => ({ s, ...(s.kind === 'lệnh' ? commandName(s.what, teamIds) : { name: STEP_LABEL[s.kind] || 'Bước khác', team: false, step: true }) }));
    const toolNames = {};
    for (const rd of r.rounds || []) for (const [k, n] of Object.entries(rd?.tools || {})) toolNames[k] = (toolNames[k] || 0) + (Number(n) || 0);
    const minutes = num(r.minutes_used) ?? num(r.minutes); const limit = num(r.minutes_limit) ?? num(r.limit);
    return { r, score: scoreOf(r, scores), pushed: [...new Set(r.notes_pushed || r.pushed || [])], opened, named, toolNames,
      usedTeam: named.some((x) => x.team) || Object.keys(toolNames).some((k) => teamIds.some((id) => k === id || k.endsWith(`_${id}`))),
      errors: steps.filter(isErr).length, reread: rereadOwn(r), nearLimit: minutes != null && limit ? minutes >= 0.9 * limit : null };
  });

  // ---------- notes ----------
  const notes = skillNames.map((x) => (typeof x === 'string' ? { name: x, disc: 'G', type: '' } : { name: String(x.name), disc: x.disc || 'G', type: x.type || '' }))
    .filter((n) => !disc || NOTE_DISCS[disc].includes(n.disc));
  const skills = notes.map((n) => {
    const pushed = rows.filter((x) => x.pushed.includes(n.name)); const opened = rows.filter((x) => x.opened.includes(n.name));
    const used = rows.filter((x) => x.pushed.includes(n.name) || x.opened.includes(n.name));
    const sc = summary(used.map((x) => x.score));
    return { name: n.name, disc: n.disc, type: n.type, pushed: pushed.length, opened: opened.length, runs: used.length, avgScore: sc.mean, scored: sc.n };
  }).sort((a, b) => b.runs - a.runs || b.opened - a.opened || a.name.localeCompare(b.name));
  const unused = skills.filter((s) => !s.runs).map((s) => s.name);

  // ---------- tools ----------
  const byName = new Map();
  const row = (name, extra) => { if (!byName.has(name)) byName.set(name, { name, team: false, step: false, calls: 0, errors: 0, secs: 0, runs: 0, perRun: [], ...extra }); return byName.get(name); };
  for (const t of team) row(t.id, { team: true, label: t.name, kind: t.kind });
  for (const x of rows) {
    const mine = new Map();
    for (const st of x.named) {
      const t = row(st.name, { team: st.team, step: !!st.step });
      t.calls++; t.secs += num(st.s.secs) || 0;
      const e = isErr(st.s) ? 1 : 0; t.errors += e;
      const m = mine.get(t) || { calls: 0, errors: 0 }; m.calls++; m.errors += e; mine.set(t, m);
    }
    // A team tool the model calls itself is a tool name of a round, not a command.
    for (const [k, n] of Object.entries(x.toolNames)) {
      const id = teamIds.find((i) => k === i || k.endsWith(`_${i}`));
      if (!id) continue;
      const t = byName.get(id); t.calls += n;
      const m = mine.get(t) || { calls: 0, errors: 0 }; m.calls += n; mine.set(t, m);
    }
    for (const [t, m] of mine) { t.runs++; t.perRun.push({ trace: String(x.r.trace || ''), task: String(x.r.task || ''), ...m }); }
  }
  const tools = [...byName.values()].map(({ perRun, ...t }) => ({ ...t, secs: round(t.secs, 1), avgSecs: t.calls ? round(t.secs / t.calls, 2) : null,
    errorRate: t.calls ? round(t.errors / t.calls) : null,
    worstRuns: perRun.filter((p) => p.errors).sort((a, b) => b.errors - a.errors || b.calls - a.calls).slice(0, 3) }))
    .sort((a, b) => b.calls - a.calls || a.name.localeCompare(b.name));
  const harness = {};
  for (const x of rows) for (const [k, n] of Object.entries(x.toolNames)) harness[k] = (harness[k] || 0) + n;

  // ---------- signals: four ways of working, the scores of the runs that did and did not ----------
  const SIGNALS = [
    ['mo_note', 'Agent tự mở ít nhất một note', (x) => x.opened.length > 0],
    ['doc_lai', 'Đọc lại tệp mình vừa ghi', (x) => x.reread],
    ['tool_doi', 'Gọi tool của đội', (x) => x.usedTeam],
    ['lenh_loi', 'Có bước báo lỗi', (x) => x.errors > 0],
  ];
  const scored = rows.filter((x) => x.score != null);
  const signals = SIGNALS.map(([key, label, test]) => {
    const yes = summary(scored.filter(test).map((x) => x.score)); const no = summary(scored.filter((x) => !test(x)).map((x) => x.score));
    return { key, label, yes, no, delta: yes.mean != null && no.mean != null ? round(yes.mean - no.mean) : null };
  });

  const started = picked.map((r) => String(r.started || '')).filter(Boolean).sort();
  return {
    meta: { disc, runs: rows.length, scored: scored.length, tasks: new Set(rows.map((x) => x.r.task)).size, from: started[0] || null, to: started.at(-1) || null,
      steps: rows.reduce((s, x) => s + x.named.length, 0), notes: skills.length, teamTools: team.length, smallSample: SMALL_SAMPLE },
    skills: { list: skills, unused, used: skills.length - unused.length, total: skills.length },
    tools: { list: tools, harness: Object.entries(harness).map(([name, calls]) => ({ name, calls })).sort((a, b) => b.calls - a.calls) },
    signals,
  };
}
