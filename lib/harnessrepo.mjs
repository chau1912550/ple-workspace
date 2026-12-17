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
