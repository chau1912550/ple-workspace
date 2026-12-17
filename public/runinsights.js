// Harness › Run Insights (#/harness?tab=run-insights): the team's run-analysis web, which runs on each member's own
// machine, so this web shows what it is and how to get it, never the board itself (2026-12-16, Châu: "dán GitHub repo
// lên cho mọi người thấy, bảng là gì thêm detail, cách nhanh là chép prompt cho AI agent").
//   1 opening: what it answers, the public repo (code only), the main button, three facts, a picture of the board;
//   2 what the board shows: four parts, words on the left and the part's picture on the right;
//   3 the fast way: copy the prompt, the agent clones the repo, fits this machine's runs into it and starts the web;
//   4 by hand, and what stays on the member's machine; then the next steps on this web.
// The pictures (public/kit/ri-*.webp) are Run Insights on a sample data set: task names, checks and the model's words
// replaced, measurements real (run-insights/tools/make_demo_data.py, then tools/shoot_demo.mjs). This repo is public:
// never a picture of the real board. Words about a picture stand beside it, never under it (taste rules of the team web).
// Every text goes through h`` (escaped). Two languages (2026-12-17, Châu): a VI · EN switch on the page, kept in
// localStorage (ri-lang); every word of the page is in TEXT below, and the prompt has an English twin.
import { h, actions, copy, render } from './core.js';
import { subHref } from './routes.js';

export const RUN_INSIGHTS_REPO = 'https://github.com/chau1912550/runinsights';
export const RUN_INSIGHTS_URL = 'http://localhost:8795';
export const RUN_INSIGHTS_CLONE = `git clone ${RUN_INSIGHTS_REPO}.git run-insights`;
// The prompt a member gives their coding agent. It names no task and holds no key (tests/harness.test.mjs).
export const RUN_INSIGHTS_PROMPT = `Bạn là agent lập trình chạy được lệnh trên máy tôi. Hãy cài Run Insights (web phân tích lượt chạy harness PLE của đội) và lắp các lượt tôi đã chạy vào đó.

1. Clone kho mã công khai vào thư mục run-insights, đặt cạnh thư mục dự án PLE của tôi:
   git clone https://github.com/chau1912550/runinsights.git run-insights
   Chưa biết thư mục dự án ở đâu thì hỏi tôi một câu rồi làm tiếp.
2. Đọc tệp PROMPT-AGENT.md trong kho đó và làm đúng từng bước: kiểm máy và báo tôi trước, rồi gom từng lượt tôi đã chạy trên máy này (kết quả, phần chấm, nhật ký API) về đúng dạng web đọc.
3. Bật web trong WSL bằng python3 <đường dẫn>/run-insights/server.py, mở http://localhost:8795 và so số lượt trên trang Tổng quan với số lượt bạn đếm được.

Luật: web chỉ chạy trên máy tôi. Không đọc, in hay chép khóa hay token. Không gọi API trả tiền, không chạy bài mới. Không gửi log hay dữ liệu lượt chạy ra ngoài máy, không đẩy gì lên kho mã đó.

Xong thì báo tôi một bảng: số bài, số lượt, số lượt có nhật ký, số lượt có phần chấm, lượt điểm cao nhất; kèm lệnh bật, lệnh tắt và những gì chưa làm được.`;

// The same prompt in English, for a member whose agent or reading works better in English.
export const RUN_INSIGHTS_PROMPT_EN = `You are a coding agent that can run commands on my machine. Install Run Insights (the PLE team's web app for analysing harness runs) and load the runs I have already made into it.

1. Clone the public code repo into a folder named run-insights, next to my PLE project folder:
   git clone https://github.com/chau1912550/runinsights.git run-insights
   If you do not know where my project folder is, ask me one question, then go on.
2. Read PROMPT-AGENT.md in that repo and follow every step: check the machine and report to me first, then bring every run I made on this machine (results, grader output, API logs) into the shape the web reads.
3. Start the web in WSL with python3 <path>/run-insights/server.py, open http://localhost:8795 and compare the number of runs on the Overview page with the number you counted.

Rules: the web runs only on my machine. Do not read, print or copy any key or token. Do not call a paid API and do not run new tasks. Do not send logs or run data off this machine, and do not push anything to that repo.

When done, report one table: tasks, runs, runs with a log, runs with grader output, best score; plus the start and stop commands and anything you could not do.`;

const LANGS = ['vi', 'en'];
let LANG = (() => { try { return LANGS.includes(localStorage.getItem('ri-lang')) ? localStorage.getItem('ri-lang') : 'vi'; } catch { return 'vi'; } })();
export const riLang = () => LANG;

// Every word of the page, VI and EN. A part: [title, text, [[label, value], [label, value]]].
const TEXT = {
  vi: {
    h: 'Biết lượt chạy mất điểm ở đâu, tốn tiền vì đâu',
    lead: 'Run Insights là web phân tích lượt chạy harness PLE của đội. Nó đọc kết quả và nhật ký API ngay trên máy bạn, rồi bày ra từng lượt: điểm theo từng phần chấm, tiền theo từng lời gọi model, tool đã gọi, và sự cố máy như hết trần tiền hay yêu cầu treo.',
    repoNote: 'Kho công khai trên GitHub. Chỉ có mã: máy chủ, giao diện, bộ kiểm. Không có lượt chạy của ai.',
    open: 'Mở trên GitHub', copy: 'Chép', copyClone: 'Chép lệnh clone', copied: 'Đã chép lệnh.', copiedPrompt: 'Đã chép prompt. Dán vào AI của bạn.',
    main: 'Chép prompt cho agent', mainNote: 'Dán cho agent lập trình trên máy bạn. Agent cài web và lắp lượt của bạn vào.',
    facts: [['0', 'thư viện phải cài: chỉ cần Python 3, giao diện đã dựng sẵn'], ['6', 'trang: tổng quan, từng lượt, so sánh, skill và tool, harness đội, gợi ý'], ['9', 'loại sự cố máy tự tìm trong nhật ký']],
    sample: 'Ảnh trên trang này chụp Run Insights chạy trên dữ liệu mẫu: tên bài, mục chấm và lời của model đã thay; điểm, tiền và thời gian là số đo thật.',
    showsH: 'Bảng cho bạn thấy gì', readFrom: 'Đọc từ', useFor: 'Dùng để', bigPic: 'Mở ảnh lớn',
    parts: [
      ['Từng bước của một lượt', 'Đầu trang là điểm, tiền, thời gian, số bước và số lần gọi tool. Bên dưới, mỗi lời gọi model là một cột: cột cao là gọi lâu, màu cho biết bước đó đúng, cần chú ý hay có vấn đề. Bấm một cột để xem model nghĩ gì, gọi tool nào, tốn bao nhiêu.',
        'summary.json của lượt trong results/, và calls.jsonl của nhật ký API.', 'Tìm chỗ model đi vòng, gọi lặp một tool, hay chờ lâu.'],
      ['Điểm mất ở phần chấm nào', 'Tab Chấm điểm tách điểm theo công thức của bộ chấm: điểm trung bình, cổng cứng, mục tiêu và sổ yêu cầu. Mỗi mục ghi các phép kiểm bị trượt. Bên dưới là gợi ý sửa, kèm tệp skill hay prompt nên sửa.',
        'Thư mục grader/ của lượt, do bộ chấm của bộ kit ghi.', 'Biết sửa kiến thức nào thì lên điểm nhiều nhất.'],
      ['Sự cố máy, tách khỏi lỗi kỹ thuật', 'Có lượt mất điểm không vì sai kỹ thuật mà vì máy: không có tệp nộp, hết trần tiền, yêu cầu treo không có trả lời, câu hỏi phụ bị trả lời hai lần. Mỗi sự cố ghi tên tệp làm bằng chứng.',
        'state.json, calls.jsonl, proxy.log và nhật ký LiteLLM của lượt.', 'Biết lượt nào cần chạy lại, thay vì sửa skill.'],
      ['So các lượt của cùng một bài', 'Đặt tối đa 5 lượt của một bài cạnh nhau: điểm, tiền, thời gian, số lần gọi model và tool, tỉ lệ đọc cache, cấu hình đã bật. Có thêm tab so cấu hình, và tab điểm mất chung, điểm mất riêng.',
        'Các lượt Hermes của bài, ghép với nhật ký API.', 'Biết thay đổi nào của harness làm điểm lên hay xuống.'],
    ],
    shots: {
      overview: ['Tổng quan', 'Trang Tổng quan của Run Insights: các lượt chạy, điểm theo bài, tiền và điểm của từng lượt'],
      run: ['Bài & lượt chạy / một lượt', 'Trang một lượt chạy: điểm, tiền, thời gian, sự cố máy và biểu đồ từng lời gọi model'],
      grade: ['Một lượt / Chấm điểm & Gợi ý', 'Tab chấm điểm của một lượt: điểm tách theo phần chấm, các mục và gợi ý sửa'],
      incidents: ['Một lượt / Sự cố máy', 'Khối sự cố máy của một lượt: không có tệp nộp, hết trần tiền, yêu cầu treo, câu hỏi phụ trả lời hai lần'],
      compare: ['So sánh lượt', 'Trang so sánh ba lượt của cùng một bài: điểm, tiền, thời gian, lời gọi model, cấu hình'],
    },
    fastH: 'Cách nhanh: agent cài và lắp lượt của bạn',
    steps: [
      ['Chép prompt', 'Prompt chỉ tới kho GitHub và tệp PROMPT-AGENT.md trong kho, kèm luật của đội. Không có khóa, không có tên bài.'],
      ['Dán cho agent trên máy bạn', 'Claude Code, Antigravity, Codex hay Cursor: agent nào chạy được lệnh trên máy đều được. Agent kiểm máy trước (WSL, Python 3, git, thư mục dự án) và báo bạn.'],
      ['Agent lắp lượt của bạn vào', 'Agent clone kho, gom từng lượt bạn đã chạy (kết quả, phần chấm, nhật ký API) về đúng dạng web đọc, rồi chạy bộ kiểm.'],
      ['Mở localhost:8795', 'Bạn thấy lượt của chính mình. Agent báo lại một bảng: số bài, số lượt, số lượt có nhật ký, lượt điểm cao nhất.'],
    ],
    copyPrompt: 'Chép prompt', term: 'Agent chạy trên máy bạn', termLabel: 'Các lệnh agent chạy trên máy bạn',
    notes: ['gom lượt về results/', 'đếm bài, lượt, nhật ký'], projectDir: '<thư mục dự án>', path: '<đường dẫn>',
    promptH: 'Prompt cho agent', promptNote: 'Chép nguyên văn. Chi tiết từng bước nằm trong PROMPT-AGENT.md của kho.', promptLabel: 'Nội dung prompt',
    handH: 'Tự làm, không qua agent', hand: ['Tải mã về, đặt cạnh thư mục dự án', 'Gom lượt đã chạy (trong thư mục dự án, WSL)', 'Bật web trong WSL', 'Mở trình duyệt'],
    copyCmd: 'Chép lệnh', handNote: 'Chi tiết định dạng dữ liệu: README.md và PROMPT-AGENT.md của kho.',
    keepH: 'Dữ liệu của bạn ở lại máy bạn',
    keep: ['Máy chủ chỉ nghe ở 127.0.0.1, không tải gì từ mạng.', 'Kho GitHub chỉ có mã. Kết quả, phần chấm, nhật ký và đề không bao giờ được đẩy lên đó.', 'Agent không đọc khóa, không gọi API trả tiền, không chạy bài mới.'],
    keepGit: ['Trước mỗi lần đẩy mã, ', ' chỉ được thấy tệp mã của web.'],
    nextH: 'Bước tiếp trên web này', next: ['Đóng gói và tải lượt lên Bảng điểm', 'Kiểm cả đội có trùng harness không'],
    langLabel: 'Ngôn ngữ của trang',
  },
  en: {
    h: 'See where a run lost points and where the money went',
    lead: "Run Insights is the team's web app for analysing PLE harness runs. It reads results and API logs right on your machine and lays out every run: the score by grading part, the cost of every model call, the tools called, and machine incidents such as a spent budget cap or a hung request.",
    repoNote: "Public repo on GitHub. Code only: server, interface, tests. Nobody's runs are in it.",
    open: 'Open on GitHub', copy: 'Copy', copyClone: 'Copy the clone command', copied: 'Command copied.', copiedPrompt: 'Prompt copied. Paste it into your AI.',
    main: 'Copy the prompt for your agent', mainNote: 'Paste it into the coding agent on your machine. The agent installs the web and loads your runs.',
    facts: [['0', 'libraries to install: Python 3 is enough, the interface is prebuilt'], ['6', 'pages: overview, one run, compare, skills and tools, team harness, suggestions'], ['9', 'kinds of machine incident found in the logs']],
    sample: 'The pictures on this page show Run Insights on a sample data set: task names, grading items and the model\'s words are replaced; scores, cost and time are real measurements.',
    showsH: 'What the board shows you', readFrom: 'Reads', useFor: 'Use it to', bigPic: 'Open the full-size picture',
    parts: [
      ['Every step of a run', 'The top shows score, cost, time, steps and tool calls. Below, every model call is a bar: a tall bar is a slow call, the colour says whether the step was fine, worth a look or a problem. Click a bar to see what the model thought, which tool it called and what it cost.',
        "The run's summary.json in results/, and calls.jsonl of the API log.", 'Find where the model went in circles, called one tool over and over, or waited long.'],
      ['Which grading part lost the points', "The Grading tab splits the score by the grader's formula: mean score, hard gate, objective and the requirement register. Every item lists the checks it failed. Below are suggested fixes, with the skill or prompt file to change.",
        "The run's grader/ folder, written by the kit's grader.", 'Know which knowledge fix gains the most points.'],
      ['Machine incidents, apart from engineering errors', 'Some runs lose points not for wrong engineering but because of the machine: no submission, budget cap spent, requests that hung without an answer, side questions answered twice. Every incident names the file that proves it.',
        "The run's state.json, calls.jsonl, proxy.log and LiteLLM log.", 'Know which run to run again instead of changing a skill.'],
      ['Compare runs of one task', "Puts up to 5 runs of one task side by side: score, cost, time, model and tool calls, cache share, the configuration that was on. Extra tabs compare configurations and the points lost in common or by one run only.",
        "The task's Hermes runs, joined with their API logs.", 'Know which harness change moved the score up or down.'],
    ],
    shots: {
      overview: ['Overview', 'The Overview page of Run Insights: runs, score per task, cost and score of every run'],
      run: ['Tasks & runs / one run', 'One run: score, cost, time, machine incidents and a chart of every model call'],
      grade: ['One run / Grading & suggestions', 'The grading tab of a run: score split by grading part, the items and suggested fixes'],
      incidents: ['One run / Machine incidents', 'The machine incidents of a run: no submission, budget cap spent, hung requests, side questions answered twice'],
      compare: ['Compare runs', 'Three runs of one task side by side: score, cost, time, model calls, configuration'],
    },
    fastH: 'The fast way: your agent installs it and loads your runs',
    steps: [
      ['Copy the prompt', 'The prompt points to the GitHub repo and its PROMPT-AGENT.md, with the team rules. No keys, no task names.'],
      ['Paste it into the agent on your machine', 'Claude Code, Antigravity, Codex or Cursor: any agent that can run commands on your machine. It checks the machine first (WSL, Python 3, git, project folder) and reports to you.'],
      ['The agent loads your runs', 'The agent clones the repo, brings every run you made (results, grader output, API logs) into the shape the web reads, then runs the tests.'],
      ['Open localhost:8795', 'You see your own runs. The agent reports one table: tasks, runs, runs with a log, best score.'],
    ],
    copyPrompt: 'Copy the prompt', term: 'The agent runs on your machine', termLabel: 'The commands the agent runs on your machine',
    notes: ['gather runs into results/', 'count tasks, runs, logs'], projectDir: '<project folder>', path: '<path>',
    promptH: 'Prompt for the agent', promptNote: 'Copy it as it is. Every step in detail is in the repo\'s PROMPT-AGENT.md.', promptLabel: 'The prompt',
    handH: 'By hand, without an agent', hand: ['Get the code, next to the project folder', 'Gather the runs you made (in the project folder, WSL)', 'Start the web in WSL', 'Open in the browser'],
    copyCmd: 'Copy the command', handNote: "Data formats in detail: the repo's README.md and PROMPT-AGENT.md.",
    keepH: 'Your data stays on your machine',
    keep: ['The server listens on 127.0.0.1 only and loads nothing from the internet.', 'The GitHub repo holds code only. Results, grader output, logs and task statements are never pushed there.', 'The agent reads no keys, calls no paid API and runs no new task.'],
    keepGit: ['Before any push, ', ' must show the web\'s code files only.'],
    nextH: 'Next steps on this web', next: ['Pack runs and upload them to the Scoreboard', 'Check whether the team runs the same harness'],
    langLabel: 'Page language',
  },
};
const T = () => TEXT[LANG];

// The commands of the agent's run, as it types them (the last line is what server.py prints when it starts).
const agentRun = (t) => [
  ['$', RUN_INSIGHTS_CLONE],
  ['$', 'python3 tools/collect_results.py', t.notes[0]],
  ['$', 'python3 run-insights/selfcheck.py', t.notes[1]],
  ['$', `HACKATHON_DIR=${t.projectDir} python3 run-insights/server.py`],
  ['', 'Run Insights: http://localhost:8795'],
];
// By hand: one command a row, each with its own copy button.
const byHand = (t) => [
  [t.hand[0], RUN_INSIGHTS_CLONE],
  [t.hand[1], 'python3 tools/collect_results.py'],
  [t.hand[2], `python3 ${t.path}/run-insights/server.py`],
];
// Pictures: file and size; the words of each are in TEXT[lang].shots.
const SHOTS = {
  overview: ['ri-tong-quan', 1440, 900],
  run: ['ri-luot', 1440, 900],
  grade: ['ri-cham', 1440, 900],
  incidents: ['ri-su-co', 1198, 394],
  compare: ['ri-so-sanh', 1440, 900],
};
function shot(key, eager = false) {
  const [file, w, hgt] = SHOTS[key];
  const [bar, alt] = T().shots[key];
  const src = `/kit/${file}.webp`;
  return h`<a class="mo-win" href="${src}" target="_blank" rel="noopener" aria-label="${T().bigPic}: ${alt}">
    <span class="mo-bar">localhost:8795 · ${bar}</span>
    <span class="mo-pic"><img src="${src}" alt="${alt}" width="${w}" height="${hgt}" ${eager ? '' : 'loading="lazy" '}decoding="async"></span></a>`;
}
// GitHub's own mark (Octicons mark-github, MIT), drawn in the text colour.
const GH = h`<svg class="ri-gh" viewBox="0 0 16 16" width="28" height="28" aria-hidden="true" focusable="false"><path fill="currentColor" d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"/></svg>`;

function repoCard(t) {
  return h`<div class="ri-repo">
    <div class="ri-repo-h">${GH}
      <div class="stack" style="gap:2px;min-width:0"><a class="ri-repo-name" href="${RUN_INSIGHTS_REPO}" target="_blank" rel="noopener noreferrer">chau1912550 / <b>runinsights</b></a>
        <span class="small muted">${t.repoNote}</span></div>
      <a class="btn sm ri-repo-open" href="${RUN_INSIGHTS_REPO}" target="_blank" rel="noopener noreferrer">${t.open}</a></div>
    <div class="ri-clone"><code class="mono">${RUN_INSIGHTS_CLONE}</code><button class="quiet-act" data-act="ri-copy-cmd" data-text="${RUN_INSIGHTS_CLONE}" aria-label="${t.copyClone}">${t.copy}</button></div>
  </div>`;
}

function part(n, key) {
  const t = T();
  const [title, text, from, use] = t.parts[n - 1];
  return h`<li class="card mo-part">
    <div class="stack" style="gap:var(--s3)">
      <div class="mo-pt"><span class="kit-no">${n}</span><h3>${title}</h3></div>
      <p>${text}</p>
      <dl class="mo-read"><div><dt>${t.readFrom}</dt><dd>${from}</dd></div><div><dt>${t.useFor}</dt><dd>${use}</dd></div></dl>
    </div>
    ${shot(key)}
  </li>`;
}

function step(n, extra = '') {
  const [title, text] = T().steps[n - 1];
  return h`<li class="mo-step"><span class="kit-no">${n}</span><h3>${title}</h3><p>${text}</p>${extra}</li>`;
}

// VI · EN: two pressed-state buttons, top right of the page.
function langSwitch(t) {
  return h`<div class="seg ri-lang" role="group" aria-label="${t.langLabel}">
    <button type="button" data-act="ri-lang" data-lang="vi" lang="vi" aria-pressed="${LANG === 'vi'}">Tiếng Việt</button>
    <button type="button" data-act="ri-lang" data-lang="en" lang="en" aria-pressed="${LANG === 'en'}">English</button></div>`;
}

export function tabRunInsights() {
  const t = T();
  return h`<div class="mo ri stack" lang="${LANG}">
    ${langSwitch(t)}
    <section class="mo-top" aria-labelledby="ri-h">
      <div class="stack" style="gap:var(--s4)">
        <h2 class="mo-h" id="ri-h">${t.h}</h2>
        <p>${t.lead}</p>
        ${repoCard(t)}
        <div class="row"><button class="btn primary" data-act="ri-copy">${t.main}</button>
          <span class="small muted">${t.mainNote}</span></div>
        <dl class="mo-facts">${t.facts.map(([n, d]) => h`<div><dt>${n}</dt><dd>${d}</dd></div>`)}</dl>
        <p class="small muted">${t.sample}</p>
      </div>
      ${shot('overview', true)}
    </section>

    <h2 class="sec-h">${t.showsH}</h2>
    <ol class="mo-parts">
      ${part(1, 'run')}
      ${part(2, 'grade')}
      ${part(3, 'incidents')}
      ${part(4, 'compare')}
    </ol>

    <h2 class="sec-h">${t.fastH}</h2>
    <ol class="mo-steps">
      ${step(1, h`<button class="btn sm" data-act="ri-copy">${t.copyPrompt}</button>`)}
      ${step(2)}
      ${step(3)}
      ${step(4)}
    </ol>
    <div class="ri-fast">
      <div class="ri-term" role="group" aria-label="${t.termLabel}">
        <div class="ri-term-bar"><span></span><span></span><span></span><b>${t.term}</b></div>
        <pre class="ri-term-body">${agentRun(t).map(([p, cmd, note]) => h`<span class="ri-line">${p ? h`<span class="ri-ps">${p}</span> ` : ''}<span class="${p ? 'ri-cmd' : 'ri-out'}">${cmd}</span>${note ? h`<span class="ri-note">  # ${note}</span>` : ''}</span>`)}</pre>
      </div>
      <section class="mo-prompt" aria-labelledby="ri-prompt-h">
        <div class="mo-ph"><div class="stack" style="gap:2px"><h3 id="ri-prompt-h">${t.promptH}</h3><span class="small muted">${t.promptNote}</span></div>
          <button class="btn sm" data-act="ri-copy">${t.copyPrompt}</button></div>
        <pre class="mo-text ri-prompt" tabindex="0" aria-label="${t.promptLabel}">${prompt()}</pre>
      </section>
    </div>

    <div class="ri-ways">
      <section class="card stack"><h3>${t.handH}</h3>
        <ol class="ri-cmds">${byHand(t).map(([what, cmd]) => h`<li><span class="small">${what}</span><span class="ri-clone"><code class="mono">${cmd}</code><button class="quiet-act" data-act="ri-copy-cmd" data-text="${cmd}" aria-label="${t.copyCmd}: ${what}">${t.copy}</button></span></li>`)}
          <li><span class="small">${t.hand[3]}</span><span class="ri-clone"><code class="mono">${RUN_INSIGHTS_URL}</code></span></li></ol>
        <p class="small muted">${t.handNote}</p></section>
      <section class="card stack"><h3>${t.keepH}</h3>
        <ul class="ri-list">${t.keep.map((x) => h`<li>${x}</li>`)}
          <li>${t.keepGit[0]}<span class="mono">git status</span>${t.keepGit[1]}</li></ul></section>
    </div>

    <h2 class="sec-h">${t.nextH}</h2>
    <ul class="ri-next"><li><a href="#/bang-diem">${t.next[0]}</a></li><li><a href="${subHref('harness')}">${t.next[1]}</a></li></ul>
  </div>`;
}
const prompt = () => (LANG === 'en' ? RUN_INSIGHTS_PROMPT_EN : RUN_INSIGHTS_PROMPT);
actions['ri-copy'] = () => copy(prompt(), T().copiedPrompt);
actions['ri-copy-cmd'] = (t) => copy(t.dataset.text || '', T().copied);
actions['ri-lang'] = (b) => {
  if (!LANGS.includes(b.dataset.lang) || b.dataset.lang === LANG) return;
  LANG = b.dataset.lang;
  try { localStorage.setItem('ri-lang', LANG); } catch { /* private mode: the choice lasts this visit */ }
  render();
};
