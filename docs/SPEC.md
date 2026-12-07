# team-web v3 — product and technical spec (source of truth for every build job)

Owner: Châu (team lead). Architect and reviewer: Claude. Builder: Gemini 4 Neon (Antigravity), one job at a time per
file set (`docs/jobs/J*.md`). If a job finds this spec wrong or ambiguous, it writes the question at the end of its
own job report and follows the simplest reading; it never changes this file.

## 1. What it is
A private web workspace for a 5-person team working on the PLE hackathon (agent harness for engineering tasks).
Each member logs in with **their own username and password**, lands on **their own desk**, works on **the dev tasks
assigned to them** in a **task room** with all tools needed, and presses **Nộp** (submit) to send files and notes into
the **vault**: a private GitHub repo owned by Châu. Châu, Phương and Học work the submissions in the **workshop**
(inbox, kanban of lessons, "bundle for AI" with ready prompts) and turn them into skill and harness changes.

All UI text is **Vietnamese** (sentence case). Code, comments and identifiers are English.

## 2. People, roles, default assignment
| username | name | role | discipline | default tasks |
|---|---|---|---|---|
| chau | Châu | admin | Điện (E) | the 9 E tasks |
| phuong | Phương | core | harness code | none |
| hoc | Học | core | infra, app, Writeup figures | none |
| tuan | Tuấn | member | Xây dựng (C) + Kết cấu (S) | the 9 C + 4 S tasks |
| hung | Hưng | member | Cơ khí (M) | the 7 M tasks |

Task list and disciplines: `api/_content.js` (`T` rows, `DISC`). Default owner = by discipline as above; admin can
reassign any task to anyone (also to phuong/hoc) and set a due date.

Permissions:
| action | admin | core | member |
|---|---|---|---|
| see all tasks, runs, entries, users (no secrets) | yes | yes | yes |
| change a task's owner or due date | yes | no | no |
| tick workflow steps / write the engineer check of a task | yes | if owner | if owner |
| write notes and comments on any task; edit/delete own | yes | yes | yes |
| submit (Nộp) | yes | yes | yes |
| see/download any submission's files; review (accept/return) | yes | yes | own submissions only, no review |
| kanban cards, tickets, harness versions | yes | yes | read only |
| decisions log | write | read | read |
| manage accounts (create, reset password, change role) | yes | no | no |

## 3. Data model (store collections; `api/_store.js`, Upstash Redis on Vercel, JSON file locally)
Every row is JSON with `id`. Times are ISO strings. Collections:
- `users`: `{id: username, name, role: admin|core|member, disc: ['E'], pw: 'scrypt$<salt b64>$<hash b64>', tv: int
  (token version, bump to log out everywhere), mustChange: bool, createdAt}`. Never sent to the browser with `pw`/`tv`.
- `assign`: id = task id. `{owner, due: 'YYYY-MM-DD'|'' , steps: {run, read, redo, lesson, apply}: bool each,
  stepAt: {step: ISO}, note}`. The 5 workflow steps (labels in `_content.js` → `STEPS`):
  run = "Chạy harness", read = "Đọc log", redo = "Tự làm lại để biết đúng sai", lesson = "Rút quy trình chung",
  apply = "Áp vào skill và đo lại".
- `entries`: `{task|'' , by, kind: note|comment, text (≤ 4000 chars), labels: [ERR keys], at, editedAt}`.
- `checks` (engineer check sheet, one per task): id = task id. `{by, items: [{what, agent, mine, unit, ok: true|false|null,
  why}], updatedAt}` (≤ 60 items).
- `subs` (submissions): `{id, by, task|'', kind: review|redo|proposal|reference, title, text (≤ 8000), files: [{name,
  size, path}], vault: {repo, path, commit, url}, status: submitted|accepted|returned, review: {by, decision, comment,
  at}, at}`.
- `cards` (workshop kanban): `{title, kind: skill|prompt|harness|office|other, col: inbox|todo|doing|measure|done,
  task|'', subs: [sub ids], owner, text, before: number|null, after: number|null, at, updatedAt}`.
- `tickets` (harness issues): `{title, status: open|fixing|measured|closed, by, task|'', text, version|'', at}`.
- `versions` (harness versions): `{name, date, changes, tested: [task ids]}`.
- `decisions`: `{text, by, at}`.
- `runs` (pushed from the run machine, unchanged from v2) plus optional `bundles` collection: id = run id,
  `{md}` (≤ 200 KB, the condensed trace bundle; never grader output).
- `activity`: `{at, by, what (Vietnamese sentence), ref: {type, id}}` (server-written; keep the newest 300).
- `throttle`: login failures per username `{n, until}`.

## 4. API (Vercel functions in `api/*.js`; files starting with `_` are helpers, not routes)
All JSON. All POSTs require header `x-requested-with: ple` (CSRF guard) and a valid session cookie, except
`/api/auth` login/setup and `/api/runs` (admin code header, run machine). Errors: `{error: '<Vietnamese message>'}`
with 400/401/403/404/409/413/429/500.

Sessions: cookie `ple_s`, HttpOnly, SameSite=Lax, Path=/, Max-Age 14 days, Secure when `x-forwarded-proto` is https.
Value = `base64url(JSON {u, tv, exp}) + '.' + base64url(HMAC-SHA256(SESSION_SECRET, payload))`; reject if user's
`tv` differs or expired. Passwords: Node `crypto.scrypt` (N 16384, r 8, p 1, 64-byte key, 16-byte salt), compare with
`timingSafeEqual`; minimum 10 characters. Throttle: 5 failures → locked 15 minutes (429).

| route | method | who | body / query | returns |
|---|---|---|---|---|
| `/api/auth` | POST `{action:'setup', adminCode, password}` | anyone, only while `users` is empty | creates `chau` (admin, mustChange false) and the 4 others with no password | `{ok}` + cookie |
| `/api/auth` | POST `{action:'login', username, password}` | anyone | | `{me}` + cookie |
| `/api/auth` | POST `{action:'logout'}` | session | | clears cookie |
| `/api/auth` | POST `{action:'password', current, next}` | session | | `{ok}`; sets mustChange false; bumps `tv`; new cookie |
| `/api/auth` | GET | anyone | | `{me|null, setupNeeded: bool}` |
| `/api/users` | POST `{action:'reset', id}` | admin | | `{tempPassword}` (shown once; sets mustChange true, bumps tv) |
| `/api/users` | POST `{action:'create', id, name, role, disc}` / `{action:'update', id, name, role, disc}` | admin | | `{tempPassword}` for create |
| `/api/data` | GET | session | | `{me, content, users (safe), assign, entries, checks, subs, cards, tickets, versions, decisions, runs, activity}` (bundles not included) |
| `/api/bundle` | GET `?run=<id>` | session | | `{md}` |
| `/api/write` | POST `{coll, id, data}` or `{coll, id, delete:true}` | per §2 | colls: assign, entries, checks, cards, tickets, versions, decisions | `{ok, row}`; server sets `by`, `at`/`updatedAt`; validates sizes and enums; writes an `activity` row |
| `/api/submit` | POST `{task, kind, title, text, files:[{name, data(base64)}]}` | session | ≤ 10 files, ≤ 3 MB raw total, allowed extensions below | `{sub}` after the vault commit |
| `/api/vault` | GET `?sub=<id>&file=<name>` | admin, core, or the submitter | | the file bytes (`content-disposition: attachment`) |
| `/api/review` | POST `{sub, decision: accept|return, comment, toCard: bool}` | admin, core | | `{sub, card?}`; toCard creates a `cards` row in `inbox` linked to the sub |
| `/api/runs` | POST (header `x-admin-code`) | run machine | `{runs:[...], bundles?: {runId: md}}` | `{ok, count}` |

Allowed submit extensions: md txt json jsonl csv tsv log yaml yml py sh pdf png jpg jpeg webp xlsx docx zip dxf ifc.
Never html, htm, svg, js.

**Vault** (`api/_vault.js`): env `VAULT_REPO` (owner/name), `VAULT_TOKEN` (fine-grained PAT, contents read/write on that
repo only), `VAULT_BRANCH` (default `main`). One submission = **one commit** made with the Git Data API (blobs → tree →
commit → update ref): folder `submissions/<task or 'chung'>/<YYYY-MM-DD>_<user>_<kind>_<subId>/` holding the files and
a `README.md` (title, who, when, kind, task, text). Commit message `Nộp <kind> · <task or chung> · <user>`. Download:
contents API raw. Local dev (no `VAULT_REPO`): same folder layout under `team-web/.dev-vault/`, `commit: 'dev'`.

Env summary: `SESSION_SECRET`, `ADMIN_CODE` (setup + run machine), `KV_REST_API_URL`, `KV_REST_API_TOKEN`,
`VAULT_REPO`, `VAULT_TOKEN`, `VAULT_BRANCH`. `dev-server.mjs` sets dev defaults (`SESSION_SECRET=dev-secret`,
`ADMIN_CODE=dev-admin`, JSON store file, `.dev-vault/`), mounts **every** `api/*.js` not starting with `_`
automatically, and serves the static files listed in §5.

## 5. Front end (static, no build step, ES modules, no framework, no external CDN)
Files: `index.html`, `css/app.css` (design system, `docs/DESIGN.md`), `js/core.js`, `js/ui.js`, `js/views/*.js`.
Hash router: `#/login`, `#/desk` (default after login), `#/tasks`, `#/task/<id>[/<tab>]`, `#/submit[?task=<id>]`,
`#/workshop[/<tab>]`, `#/admin[/<tab>]`, `#/harness`, `#/infra`, `#/prompts`, `#/guide`, `#/me` (password).

`js/core.js` exports (contract used by every view):
- `state` — last `/api/data` payload plus `me`; `refresh()` reloads it (also every 5 minutes while the tab is visible).
- `api(path, body?)` — fetch with credentials, `x-requested-with: ple` on POST, throws `Error(message)` on non-2xx;
  on 401 → `#/login`.
- `route(pattern, loader)` registers a view: `loader` returns a module with `render(root, params)`.
- `go(hash)`, `can(action, task?)` (implements §2), `taskById(id)`, `userById(id)`, `ownerOf(taskId)`.
`js/ui.js` exports: `h` (tagged template that escapes interpolations; `raw()` to opt out), `toast(text, kind)`,
`dialog({title, body, actions})`, `tabs(...)`, `badge`, `empty(text, action?)`, `fmtDate`, `fmtNum`, `copy(text)`,
`download(name, text|Blob)`, `field({label, ...})`, `stepper(task)`, `scoreChip(score)`, `svgBar`, `svgScatter`.
Every view module exports `render(root, params)` and never touches another view's DOM.

Shell: fixed header (72px, 56px on phones): team mark, page title, search box (task id or text), user menu (name,
đổi mật khẩu, đăng xuất). Left navigation on ≥ 1024px, full-screen menu on smaller widths. Nav items by role:
everyone: Bàn làm việc, 29 bài, Nộp, Prompt, Hướng dẫn; admin+core: Xưởng; admin: Quản trị; phuong (+admin): Harness;
hoc (+admin): Hạ tầng & hình.

## 6. Pages (what each must show and do)
- **Login** (`#/login`): username + password; first run shows **Thiết lập lần đầu** (admin code + Châu's new password);
  after login with `mustChange` → `#/me` until changed.
- **Bàn làm việc** (`#/desk`): greeting with role; "Việc tiếp theo" (the first unticked step of each of my tasks, due
  soonest first); my tasks as cards (task title in Vietnamese, discipline, group, 5-step stepper, latest valid score,
  due date, returned submissions highlighted); my submissions and their status; team activity (newest 20).
  admin/core also see: inbox count, open tickets, a progress strip per discipline.
- **29 bài** (`#/tasks`): table/grid of all tasks: id, Vietnamese title, discipline, group, owner, steps done (x/5),
  best valid score, runs count; filters: discipline, owner, "của tôi", step not done; click → task room.
- **Phòng làm việc** (`#/task/<id>`), tabs:
  1. *Đề bài*: Vietnamese summary, discipline, group, grading type, memory, shared record group; links to prompts.
  2. *Lượt chạy*: runs of this task (date, harness, model, score, valid, minutes); open a run's condensed trace bundle
     (`/api/bundle`) rendered as plain preformatted text.
  3. *Kiểm tra kỹ sư*: editable table (owner/admin) of the agent's key results vs the engineer's own value: what,
     agent value, my value, unit, đúng/sai, lý do; add/remove rows; save.
  4. *Ghi chép*: notes and comments with error labels (ERR), newest first; write box.
  5. *Nộp*: this task's submissions (title, kind, by, status, review comment, files with download where allowed) and a
     "Nộp cho bài này" button → `#/submit?task=<id>`.
  The 5-step stepper sits above the tabs (owner/admin can tick; shows who/when).
- **Nộp** (`#/submit`): task (optional; "Chung"), kind (4 radio cards with one-line Vietnamese help each), title,
  description, file picker (drag-drop, list with sizes, limits shown), one primary button "Nộp vào kho". Success shows
  the vault path and commit; errors under fields.
- **Xưởng** (`#/workshop`, admin+core), tabs: *Hộp thư* (all submissions, filter by kind/status/task/person; open one:
  text, files with download, accept/return with comment, "Tạo thẻ" checkbox); *Bảng kinh nghiệm* (kanban columns
  inbox → todo → doing → measure → done; card: title, kind, task, owner, linked subs, before/after score; move with
  buttons ← → (keyboard accessible), drag optional); *Gói cho AI* (pick a card or submissions + a prompt from the
  library → builds one Markdown bundle: task summary, linked submission texts and text-file contents fetched from the
  vault, notes, run scores, the prompt; copy and download `.md`). Never include grader output.
- **Quản trị** (`#/admin`, admin): *Phân công* (matrix: 29 tasks × people; select owner and due date per task; bulk by
  discipline); *Thành viên* (list, create, reset password → show temp password once with copy button, change role);
  *Tổng quan* (progress by person, by discipline, by step; submissions per week; score before/after by harness
  version); *Quyết định* (log).
- **Harness** (`#/harness`, phuong+admin; others read-only): versions log (form + list), tickets (columns by status),
  before/after per task for two chosen harness versions (mean score, delta, run counts), submission checklist (static
  items from `_content.js` `CHECKLIST`, tick state stored in `decisions`-like collection is not needed: keep ticks in
  `versions` row `checklist` of the newest version).
- **Hạ tầng & hình** (`#/infra`, hoc+admin; others read-only): runs table with harness, model, minutes, valid; score vs
  minutes scatter (SVG), score by discipline bars, Pareto of error labels from entries (SVG); CSV export of runs.
- **Prompt** (`#/prompts`): library from `_content.js` `PROMPTS`, filter by role and step; fills `{task}`, `{title}`,
  `{discipline}`, `{me}`; copy button.
- **Hướng dẫn** (`#/guide`): workflow (the 5 steps, who does what), glossary (`_content.js` `GLOSSARY`), rules (never
  read grader output; never share data outside the team; skills hold general knowledge only).
- **Tài khoản** (`#/me`): change password.

## 7. Non-functional
- Works at 320–1920px; one column at ≤ 600px; no horizontal scroll; tap targets ≥ 44px.
- Keyboard: skip link, visible focus ring, tabs and kanban moves operable by keyboard, dialogs trap focus and close on
  Esc.
- No external network calls from the browser except same-origin `/api/*`.
- Performance: one CSS file, JS modules loaded per route; first load < 150 KB uncompressed (excluding API data).
- Tests: `node --test tests/` runs API tests against a temporary dev store (no network). Each job adds its tests.
