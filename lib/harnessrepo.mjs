// The members' harness folders in the public GitHub repo of this web (Châu, 2026-12-16): harness/<member>/{tool,prompt,skill}/
// plus the team's own tool/, prompt/, skill/ at the root. The Harness page shows who has put what there, and how far each
// member's folder is from the base member's (Châu's unless chosen), file by file on git blob hashes.
// Source: one call to the GitHub tree API (server.mjs, /api/harness-repo); this file only reads the answer, so the tests
// need no network. Nothing here fetches, writes or runs a file.

export const REPO = 'chau1912550/ple-workspace';
export const BRANCH = 'main';
export const PARTS = ['tool', 'prompt', 'skill'];
export const TREE_URL = `https://api.github.com/repos/${REPO}/git/trees/${BRANCH}?recursive=1`;
const WEB = `https://github.com/${REPO}/tree/${BRANCH}`;

// Placeholders that hold a folder in git: not counted as a member's files.
const PLACEHOLDER = /(^|\/)(README\.md|\.gitkeep)$/i;
// Files that should never be in a public repo: shown as a warning on the page (the repo is public, Châu chose so).
const RISKY = [
  [/(^|\/)(\.env[^/]*|[^/]*\.env|config\.json|[^/]*credentials[^/]*\.json|[^/]*\.(pem|key|p12|pfx))$/i, 'có thể chứa khóa'],
  [/(^|\/)(artifacts|grader|graders)(\/|$)/i, 'thư mục phần chấm hay artifacts'],
  [/(^|\/)(calls\.jsonl|state\.json|first_request\.json|proxy\.log)$/i, 'nhật ký lượt chạy'],
];
const risk = (path) => RISKY.find(([re]) => re.test(path))?.[1] || '';

/**
 * Summarize the GitHub tree of the repo.
 * @param {object} tree   the API answer: { sha, truncated, tree: [{ path, type, sha, size }] }
 * @param {object} opts   { users: [ids in display order], names: { id: 'Tên' }, base: member id to compare against }
 * @returns {{ repo, branch, url, commit, truncated, base, shared, members, risky }}
 *   shared:  { tool|prompt|skill: { files, bytes, url } }
 *   members: [{ id, name, url, files, parts: { tool|prompt|skill: { files, url } }, other, diff }] where
 *            diff is null for the base, or when either side has no file; else { same, changed, onlyHere, onlyBase, files }
 *            (files: up to 50 paths that differ, relative to the member's folder).
 *   risky:   [{ path, why }] for files that look like keys, grading output or run logs.
 */
export function summarizeTree(tree, { users = [], names = {}, base = 'chau' } = {}) {
  const items = Array.isArray(tree?.tree) ? tree.tree.filter((x) => x && x.type === 'blob' && typeof x.path === 'string') : [];
  const pick = users.includes(base) ? base : users[0] || 'chau';
  const mine = new Map(users.map((u) => [u, new Map()])); // member -> relative path -> { sha, size }
  const shared = Object.fromEntries(PARTS.map((p) => [p, { files: 0, bytes: 0, url: `${WEB}/${p}` }]));
  const riskyFiles = [];
  for (const x of items) {
    const why = (x.path.startsWith('harness/') || PARTS.some((p) => x.path.startsWith(`${p}/`))) && risk(x.path);
    if (why) riskyFiles.push({ path: x.path, why });
    if (PLACEHOLDER.test(x.path)) continue;
    const top = x.path.split('/')[0];
    if (PARTS.includes(top)) { shared[top].files += 1; shared[top].bytes += Number(x.size) || 0; continue; }
    const m = /^harness\/([^/]+)\/(.+)$/.exec(x.path);
    if (m && mine.has(m[1])) mine.get(m[1]).set(m[2], { sha: x.sha, size: Number(x.size) || 0 });
  }
  const baseFiles = mine.get(pick) || new Map();
  const members = users.map((id) => {
    const files = mine.get(id);
    const parts = Object.fromEntries(PARTS.map((p) => [p, {
      files: [...files.keys()].filter((f) => f.startsWith(`${p}/`)).length, url: `${WEB}/harness/${id}/${p}`,
    }]));
    const other = files.size - PARTS.reduce((n, p) => n + parts[p].files, 0);
    let diff = null;
    if (id !== pick && files.size && baseFiles.size) {
      const d = { same: 0, changed: 0, onlyHere: 0, onlyBase: 0, files: [] };
      const note = (f) => { if (d.files.length < 50) d.files.push(f); };
      for (const [f, v] of files) {
        const b = baseFiles.get(f);
        if (!b) { d.onlyHere += 1; note(f); } else if (b.sha === v.sha) d.same += 1; else { d.changed += 1; note(f); }
      }
      for (const f of baseFiles.keys()) if (!files.has(f)) { d.onlyBase += 1; note(f); }
      diff = d;
    }
    return { id, name: names[id] || id, url: `${WEB}/harness/${id}`, files: files.size, parts, other, diff };
  });
  return {
    repo: REPO, branch: BRANCH, url: `${WEB}/harness`, commit: typeof tree?.sha === 'string' ? tree.sha.slice(0, 7) : '',
    truncated: !!tree?.truncated, base: pick, shared, members, risky: riskyFiles.slice(0, 50),
  };
}

// ---------- Private GitHub workflow (kaggle-harness/hermes-bundle & kaggle-harness/ple-runs) ----------
export const HARNESS_REPO = process.env.HARNESS_REPO || 'kaggle-harness/hermes-bundle';
export const RUNS_REPO = process.env.RUNS_REPO || 'kaggle-harness/ple-runs';
export const REF_RE = /^[A-Za-z0-9._/-]{1,80}$/;

/**
 * Summarize main + member branches and open PRs on kaggle-harness/hermes-bundle.
 */
// heads: { <branch>: commit object of GET /repos/:repo/commits/:branch } — when and by whom each branch last changed,
// so the page can say who updated last (Châu, 2026-12-19: "team không biết cái nào mới up").
const headOf = (c) => (c && c.commit ? { updatedAt: c.commit.committer?.date || c.commit.author?.date || '', message: String(c.commit.message || '').split('\n')[0].slice(0, 200), author: c.author?.login || c.commit.author?.name || '' } : { updatedAt: '', message: '', author: '' });
export function summarizeBranches({ repo = HARNESS_REPO, mainBranch = 'main', branches = [], comparisons = {}, pulls = [], users = [], names = {}, heads = {} } = {}) {
  const byName = new Map((Array.isArray(branches) ? branches : []).filter((b) => b?.name).map((b) => [b.name, b]));
  const openPrByHead = new Map();
  for (const pr of Array.isArray(pulls) ? pulls : []) {
    const head = pr?.head?.ref;
    if (head && !openPrByHead.has(head)) {
      openPrByHead.set(head, {
        number: pr.number,
        title: String(pr.title || ''),
        url: String(pr.html_url || ''),
        draft: !!pr.draft,
        updatedAt: pr.updated_at || '',
      });
    }
  }
  const main = byName.get(mainBranch);
  const mainSha = main?.commit?.sha || '';
  const members = users.map((id) => {
    const br = byName.get(id);
    const cmp = comparisons?.[id] || null;
    const files = Array.isArray(cmp?.files)
      ? cmp.files.slice(0, 50).map((f) => ({ filename: f.filename, status: f.status, additions: f.additions || 0, deletions: f.deletions || 0 }))
      : [];
    return {
      id,
      name: names[id] || id,
      exists: !!br,
      commit: br?.commit?.sha ? br.commit.sha.slice(0, 7) : '',
      sha: br?.commit?.sha || '',
      url: `https://github.com/${repo}/tree/${encodeURIComponent(id)}`,
      compareUrl: mainSha && br?.commit?.sha ? `https://github.com/${repo}/compare/${encodeURIComponent(mainBranch)}...${encodeURIComponent(id)}` : '',
      ahead: Number(cmp?.ahead_by) || 0,
      behind: Number(cmp?.behind_by) || 0,
      status: cmp?.status || (br ? 'identical' : 'missing'),
      files,
      pr: openPrByHead.get(id) || null,
      ...(br ? headOf(heads[id]) : { updatedAt: '', message: '', author: '' }),
    };
  });
  return {
    repo,
    url: `https://github.com/${repo}`,
    main: {
      branch: mainBranch,
      commit: mainSha ? mainSha.slice(0, 7) : '',
      sha: mainSha,
      url: `https://github.com/${repo}/tree/${encodeURIComponent(mainBranch)}`,
      ...headOf(heads[mainBranch]),
    },
    members,
    openPrs: Array.isArray(pulls) ? pulls.length : 0,
  };
}

export function classifyHarnessFile(filename = '') {
  const f = String(filename || '');
  if (/(^|\/)(prompt[^/]*\.md|prompts\/)/i.test(f)) return 'prompts';
  if (/(^|\/)skills\//i.test(f)) return 'skills';
  if (/(^|\/)(plugins|engtools|toolkit)\//i.test(f)) return 'plugins';
  if (/(^|\/)(serve\.py|harness\.py|routing\.py|submission\.yaml|gemini_patch\.py|thinking_patch\.py|engtools_kit\.py)$/i.test(f)) return 'core';
  return 'other';
}

/**
 * Parse a GitHub unified diff patch string into structured rows with line numbers.
 */
export function parseUnifiedPatch(patch = '') {
  const rows = [];
  let oldLine = 0;
  let newLine = 0;
  for (const line of String(patch || '').split('\n')) {
    const hm = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)/.exec(line);
    if (hm) {
      oldLine = Number(hm[1]);
      newLine = Number(hm[2]);
      rows.push({ type: 'hunk', oldLine: null, newLine: null, text: line });
      continue;
    }
    if (line.startsWith('+') && !line.startsWith('+++')) {
      rows.push({ type: 'add', oldLine: null, newLine: newLine++, text: line.slice(1) });
    } else if (line.startsWith('-') && !line.startsWith('---')) {
      rows.push({ type: 'del', oldLine: oldLine++, newLine: null, text: line.slice(1) });
    } else if (line.startsWith(' ')) {
      rows.push({ type: 'ctx', oldLine: oldLine++, newLine: newLine++, text: line.slice(1) });
    } else if (line) {
      rows.push({ type: 'meta', oldLine: null, newLine: null, text: line });
    }
  }
  return rows;
}

/**
 * Pair unified diff rows into side-by-side rows ({ left, right }) for split view.
 */
export function pairPatchSideBySide(rows = []) {
  const out = [];
  let i = 0;
  while (i < rows.length) {
    const r = rows[i];
    if (r.type === 'hunk' || r.type === 'meta') {
      out.push({ hunk: r.text });
      i += 1;
      continue;
    }
    if (r.type === 'ctx') {
      out.push({ left: r, right: r });
      i += 1;
      continue;
    }
    const dels = [];
    const adds = [];
    while (i < rows.length && rows[i].type === 'del') dels.push(rows[i++]);
    while (i < rows.length && rows[i].type === 'add') adds.push(rows[i++]);
    const n = Math.max(dels.length, adds.length);
    for (let k = 0; k < n; k++) {
      out.push({ left: dels[k] || null, right: adds[k] || null });
    }
  }
  return out;
}

/**
 * Summarize a GitHub tree at a specific commit or branch for the point-in-time Snapshot Explorer.
 */
export function summarizeSnapshotTree(tree, { repo = HARNESS_REPO, ref = 'main' } = {}) {
  const items = Array.isArray(tree?.tree) ? tree.tree.filter((x) => x && x.type === 'blob' && typeof x.path === 'string') : [];
  const KEY_RE = /^(?:hermes-harness\/)?(prompt-v2\.md|prompt\.md|prompt-lean\.md|submission\.yaml|serve\.py|routing\.py|harness\.py|README\.md)$/i;
  const keyFiles = [];
  const files = [];
  for (const x of items) {
    if (x.path.endsWith('.from-team-notes')) continue;
    const cat = classifyHarnessFile(x.path);
    const entry = { path: x.path, size: Number(x.size) || 0, category: cat };
    files.push(entry);
    if (KEY_RE.test(x.path)) keyFiles.push(entry);
  }
  return {
    repo,
    ref,
    sha: typeof tree?.sha === 'string' ? tree.sha.slice(0, 7) : '',
    url: `https://github.com/${repo}/tree/${encodeURIComponent(ref)}`,
    keyFiles,
    files: files.slice(0, 400),
    total: files.length,
  };
}

/**
 * Summarize GitHub GET /repos/{repo}/compare/{base}...{head} for Compare 2 Runs.
 */
export function summarizeCompare(cmp, { repo = HARNESS_REPO, base = '', head = '' } = {}) {
  const files = Array.isArray(cmp?.files) ? cmp.files.slice(0, 80).map((f) => ({
    filename: String(f.filename || ''),
    category: classifyHarnessFile(f.filename),
    status: String(f.status || 'modified'),
    additions: Number(f.additions) || 0,
    deletions: Number(f.deletions) || 0,
    changes: Number(f.changes) || 0,
    patch: typeof f.patch === 'string' ? f.patch.slice(0, 20000) : '',
  })) : [];
  return {
    repo,
    base,
    head,
    status: String(cmp?.status || ''),
    aheadBy: Number(cmp?.ahead_by) || 0,
    behindBy: Number(cmp?.behind_by) || 0,
    totalCommits: Number(cmp?.total_commits) || 0,
    htmlUrl: cmp?.html_url || (base && head ? `https://github.com/${repo}/compare/${encodeURIComponent(base)}...${encodeURIComponent(head)}` : ''),
    commits: (Array.isArray(cmp?.commits) ? cmp.commits : []).slice(0, 20).map((c) => ({
      sha: String(c?.sha || '').slice(0, 7),
      message: String(c?.commit?.message || '').split('\n')[0],
      author: String(c?.commit?.author?.name || c?.author?.login || ''),
      date: String(c?.commit?.author?.date || ''),
    })),
    files,
  };
}

/**
 * Summarize runs/<task>/<folder>/... entries from kaggle-harness/ple-runs tree API.
 */
export function summarizeRunsTree(tree, { repo = RUNS_REPO, branch = 'main' } = {}) {
  const items = Array.isArray(tree?.tree) ? tree.tree.filter((x) => x && x.type === 'blob' && typeof x.path === 'string') : [];
  const byRun = new Map();
  for (const x of items) {
    const m = /^runs\/([^/]+)\/([^/]+)\/(.+)$/.exec(x.path);
    if (!m) continue;
    const [, task, folder, rel] = m;
    const key = `${task}/${folder}`;
    if (!byRun.has(key)) {
      const fm = /^(.+)-([a-z]+)-([0-9a-f]{7}|unknown)$/.exec(folder);
      byRun.set(key, {
        task,
        folder,
        trace: fm ? fm[1] : folder,
        member: fm ? fm[2] : '',
        commit: fm && fm[3] !== 'unknown' ? fm[3] : '',
        files: [],
        url: `https://github.com/${repo}/tree/${encodeURIComponent(branch)}/runs/${encodeURIComponent(task)}/${encodeURIComponent(folder)}`,
      });
    }
    byRun.get(key).files.push(rel);
  }
  const runs = [...byRun.values()].sort((a, b) => b.folder.localeCompare(a.folder));
  return {
    repo,
    branch,
    url: `https://github.com/${repo}`,
    commit: typeof tree?.sha === 'string' ? tree.sha.slice(0, 7) : '',
    count: runs.length,
    runs,
  };
}

/**
 * Parse open `ple-claim` GitHub Issues from kaggle-harness/ple-runs into active (<24h) and expired claims.
 */
export function parseClaimIssues(issues, nowMs = Date.now(), claimHours = 24) {
  const active = [];
  const expired = [];
  for (const iss of Array.isArray(issues) ? issues : []) {
    if (!iss || iss.pull_request) continue;
    const body = String(iss.body || '');
    const m = /<!--\s*ple-claim:(\{.*?\})\s*-->/.exec(body);
    let meta = {};
    if (m) {
      try { meta = JSON.parse(m[1]); } catch { meta = {}; }
    }
    let task = String(meta.task || '');
    let by = String(meta.by || '');
    if (!task) {
      const tm = /^\[claim\]\s+([\w-]+)(?:\s+\(([\w-]+)\))?/.exec(String(iss.title || ''));
      if (tm) { task = tm[1]; by = by || tm[2] || ''; }
    }
    if (!task) continue;
    const at = String(meta.at || iss.created_at || '');
    const atMs = Date.parse(at);
    let untilMs = meta.until ? Date.parse(meta.until) : NaN;
    if (!Number.isFinite(untilMs) && Number.isFinite(atMs)) untilMs = atMs + claimHours * 3600e3;
    const row = {
      task,
      by,
      at,
      until: Number.isFinite(untilMs) ? new Date(untilMs).toISOString() : '',
      number: iss.number,
      url: String(iss.html_url || ''),
      source: 'github',
    };
    if (Number.isFinite(untilMs) && untilMs <= nowMs) expired.push(row);
    else active.push(row);
  }
  return { active, expired };
}

export function formatClaimBody({ task, by, at, until, hours = 24 }) {
  const meta = JSON.stringify({ task, by, at, until });
  return `<!-- ple-claim:${meta} -->\n**Task:** \`${task}\`\n**Claimed by:** \`${by}\`\n**Claimed at:** \`${at}\`\n**Expires:** \`${until}\` (${hours}h)\n`;
}
