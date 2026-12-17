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
// Every text goes through h`` (escaped).
import { h, actions, copy } from './core.js';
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

// The commands of the agent's run, as it types them (the last line is what server.py prints when it starts).
const AGENT_RUN = [
  ['$', RUN_INSIGHTS_CLONE],
  ['$', 'python3 tools/collect_results.py', 'gom lượt về results/'],
  ['$', 'python3 run-insights/selfcheck.py', 'đếm bài, lượt, nhật ký'],
  ['$', 'HACKATHON_DIR=<thư mục dự án> python3 run-insights/server.py'],
  ['', 'Run Insights: http://localhost:8795'],
];
// By hand: one command a row, each with its own copy button.
const BY_HAND = [
  ['Tải mã về, đặt cạnh thư mục dự án', RUN_INSIGHTS_CLONE],
  ['Gom lượt đã chạy (trong thư mục dự án, WSL)', 'python3 tools/collect_results.py'],
  ['Bật web trong WSL', 'python3 <đường dẫn>/run-insights/server.py'],
];
// Pictures: file, what the frame's address bar says, alt text, size.
const SHOTS = {
  overview: ['ri-tong-quan', 'Tổng quan', 'Trang Tổng quan của Run Insights: các lượt chạy, điểm theo bài, tiền và điểm của từng lượt', 1440, 900],
  run: ['ri-luot', 'Bài & lượt chạy / một lượt', 'Trang một lượt chạy: điểm, tiền, thời gian, sự cố máy và biểu đồ từng lời gọi model', 1440, 900],
  grade: ['ri-cham', 'Một lượt / Chấm điểm & Gợi ý', 'Tab chấm điểm của một lượt: điểm tách theo phần chấm, các mục và gợi ý sửa', 1440, 900],
  incidents: ['ri-su-co', 'Một lượt / Sự cố máy', 'Khối sự cố máy của một lượt: không có tệp nộp, hết trần tiền, yêu cầu treo, câu hỏi phụ trả lời hai lần', 1198, 394],
  compare: ['ri-so-sanh', 'So sánh lượt', 'Trang so sánh ba lượt của cùng một bài: điểm, tiền, thời gian, lời gọi model, cấu hình', 1440, 900],
};
function shot(key, eager = false) {
  const [file, bar, alt, w, hgt] = SHOTS[key];
  const src = `/kit/${file}.webp`;
  return h`<a class="mo-win" href="${src}" target="_blank" rel="noopener" aria-label="Mở ảnh lớn: ${alt}">
    <span class="mo-bar">localhost:8795 · ${bar}</span>
    <span class="mo-pic"><img src="${src}" alt="${alt}" width="${w}" height="${hgt}" ${eager ? '' : 'loading="lazy" '}decoding="async"></span></a>`;
}
// GitHub's own mark (Octicons mark-github, MIT), drawn in the text colour.
const GH = h`<svg class="ri-gh" viewBox="0 0 16 16" width="28" height="28" aria-hidden="true" focusable="false"><path fill="currentColor" d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"/></svg>`;

function repoCard() {
  return h`<div class="ri-repo">
    <div class="ri-repo-h">${GH}
      <div class="stack" style="gap:2px;min-width:0"><a class="ri-repo-name" href="${RUN_INSIGHTS_REPO}" target="_blank" rel="noopener noreferrer">chau1912550 / <b>runinsights</b></a>
        <span class="small muted">Kho công khai trên GitHub. Chỉ có mã: máy chủ, giao diện, bộ kiểm. Không có lượt chạy của ai.</span></div>
      <a class="btn sm ri-repo-open" href="${RUN_INSIGHTS_REPO}" target="_blank" rel="noopener noreferrer">Mở trên GitHub</a></div>
    <div class="ri-clone"><code class="mono">${RUN_INSIGHTS_CLONE}</code><button class="quiet-act" data-act="ri-copy-cmd" data-text="${RUN_INSIGHTS_CLONE}" aria-label="Chép lệnh clone">Chép</button></div>
  </div>`;
}

function part(n, title, text, read, key) {
  return h`<li class="card mo-part">
    <div class="stack" style="gap:var(--s3)">
      <div class="mo-pt"><span class="kit-no">${n}</span><h3>${title}</h3></div>
      <p>${text}</p>
      <dl class="mo-read">${read.map(([k, v]) => h`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>
    </div>
    ${shot(key)}
  </li>`;
}

function step(n, title, text, extra = '') {
  return h`<li class="mo-step"><span class="kit-no">${n}</span><h3>${title}</h3><p>${text}</p>${extra}</li>`;
}

export function tabRunInsights() {
  return h`<div class="mo ri stack">
    <section class="mo-top" aria-labelledby="ri-h">
      <div class="stack" style="gap:var(--s4)">
        <h2 class="mo-h" id="ri-h">Biết lượt chạy mất điểm ở đâu, tốn tiền vì đâu</h2>
        <p>Run Insights là web phân tích lượt chạy harness PLE của đội. Nó đọc kết quả và nhật ký API ngay trên máy bạn, rồi bày ra từng lượt: điểm theo từng phần chấm, tiền theo từng lời gọi model, tool đã gọi, và sự cố máy như hết trần tiền hay yêu cầu treo.</p>
        ${repoCard()}
        <div class="row"><button class="btn primary" data-act="ri-copy">Chép prompt cho agent</button>
          <span class="small muted">Dán cho agent lập trình trên máy bạn. Agent cài web và lắp lượt của bạn vào.</span></div>
        <dl class="mo-facts">
          <div><dt>0</dt><dd>thư viện phải cài: chỉ cần Python 3, giao diện đã dựng sẵn</dd></div>
          <div><dt>6</dt><dd>trang: tổng quan, từng lượt, so sánh, skill và tool, harness đội, gợi ý</dd></div>
          <div><dt>9</dt><dd>loại sự cố máy tự tìm trong nhật ký</dd></div>
        </dl>
        <p class="small muted">Ảnh trên trang này chụp Run Insights chạy trên dữ liệu mẫu: tên bài, mục chấm và lời của model đã thay; điểm, tiền và thời gian là số đo thật.</p>
      </div>
      ${shot('overview', true)}
    </section>

    <h2 class="sec-h">Bảng cho bạn thấy gì</h2>
    <ol class="mo-parts">
      ${part(1, 'Từng bước của một lượt', 'Đầu trang là điểm, tiền, thời gian, số bước và số lần gọi tool. Bên dưới, mỗi lời gọi model là một cột: cột cao là gọi lâu, màu cho biết bước đó đúng, cần chú ý hay có vấn đề. Bấm một cột để xem model nghĩ gì, gọi tool nào, tốn bao nhiêu.',
        [['Đọc từ', 'summary.json của lượt trong results/, và calls.jsonl của nhật ký API.'], ['Dùng để', 'Tìm chỗ model đi vòng, gọi lặp một tool, hay chờ lâu.']], 'run')}
      ${part(2, 'Điểm mất ở phần chấm nào', 'Tab Chấm điểm tách điểm theo công thức của bộ chấm: điểm trung bình, cổng cứng, mục tiêu và sổ yêu cầu. Mỗi mục ghi các phép kiểm bị trượt. Bên dưới là gợi ý sửa, kèm tệp skill hay prompt nên sửa.',
        [['Đọc từ', 'Thư mục grader/ của lượt, do bộ chấm của bộ kit ghi.'], ['Dùng để', 'Biết sửa kiến thức nào thì lên điểm nhiều nhất.']], 'grade')}
      ${part(3, 'Sự cố máy, tách khỏi lỗi kỹ thuật', 'Có lượt mất điểm không vì sai kỹ thuật mà vì máy: không có tệp nộp, hết trần tiền, yêu cầu treo không có trả lời, câu hỏi phụ bị trả lời hai lần. Mỗi sự cố ghi tên tệp làm bằng chứng.',
        [['Đọc từ', 'state.json, calls.jsonl, proxy.log và nhật ký LiteLLM của lượt.'], ['Dùng để', 'Biết lượt nào cần chạy lại, thay vì sửa skill.']], 'incidents')}
      ${part(4, 'So các lượt của cùng một bài', 'Đặt tối đa 5 lượt của một bài cạnh nhau: điểm, tiền, thời gian, số lần gọi model và tool, tỉ lệ đọc cache, cấu hình đã bật. Có thêm tab so cấu hình, và tab điểm mất chung, điểm mất riêng.',
        [['Đọc từ', 'Các lượt Hermes của bài, ghép với nhật ký API.'], ['Dùng để', 'Biết thay đổi nào của harness làm điểm lên hay xuống.']], 'compare')}
    </ol>

    <h2 class="sec-h">Cách nhanh: agent cài và lắp lượt của bạn</h2>
    <ol class="mo-steps">
      ${step(1, 'Chép prompt', 'Prompt chỉ tới kho GitHub và tệp PROMPT-AGENT.md trong kho, kèm luật của đội. Không có khóa, không có tên bài.', h`<button class="btn sm" data-act="ri-copy">Chép prompt</button>`)}
      ${step(2, 'Dán cho agent trên máy bạn', 'Claude Code, Antigravity, Codex hay Cursor: agent nào chạy được lệnh trên máy đều được. Agent kiểm máy trước (WSL, Python 3, git, thư mục dự án) và báo bạn.')}
      ${step(3, 'Agent lắp lượt của bạn vào', 'Agent clone kho, gom từng lượt bạn đã chạy (kết quả, phần chấm, nhật ký API) về đúng dạng web đọc, rồi chạy bộ kiểm.')}
      ${step(4, 'Mở localhost:8795', 'Bạn thấy lượt của chính mình. Agent báo lại một bảng: số bài, số lượt, số lượt có nhật ký, lượt điểm cao nhất.')}
    </ol>
    <div class="ri-fast">
      <div class="ri-term" role="group" aria-label="Các lệnh agent chạy trên máy bạn">
        <div class="ri-term-bar"><span></span><span></span><span></span><b>Agent chạy trên máy bạn</b></div>
        <pre class="ri-term-body">${AGENT_RUN.map(([p, cmd, note]) => h`<span class="ri-line">${p ? h`<span class="ri-ps">${p}</span> ` : ''}<span class="${p ? 'ri-cmd' : 'ri-out'}">${cmd}</span>${note ? h`<span class="ri-note">  # ${note}</span>` : ''}</span>`)}</pre>
      </div>
      <section class="mo-prompt" aria-labelledby="ri-prompt-h">
        <div class="mo-ph"><div class="stack" style="gap:2px"><h3 id="ri-prompt-h">Prompt cho agent</h3><span class="small muted">Chép nguyên văn. Chi tiết từng bước nằm trong PROMPT-AGENT.md của kho.</span></div>
          <button class="btn sm" data-act="ri-copy">Chép prompt</button></div>
        <pre class="mo-text ri-prompt" tabindex="0" aria-label="Nội dung prompt">${RUN_INSIGHTS_PROMPT}</pre>
      </section>
    </div>

    <div class="ri-ways">
      <section class="card stack"><h3>Tự làm, không qua agent</h3>
        <ol class="ri-cmds">${BY_HAND.map(([what, cmd]) => h`<li><span class="small">${what}</span><span class="ri-clone"><code class="mono">${cmd}</code><button class="quiet-act" data-act="ri-copy-cmd" data-text="${cmd}" aria-label="Chép lệnh: ${what}">Chép</button></span></li>`)}
          <li><span class="small">Mở trình duyệt</span><span class="ri-clone"><code class="mono">${RUN_INSIGHTS_URL}</code></span></li></ol>
        <p class="small muted">Chi tiết định dạng dữ liệu: README.md và PROMPT-AGENT.md của kho.</p></section>
      <section class="card stack"><h3>Dữ liệu của bạn ở lại máy bạn</h3>
        <ul class="ri-list"><li>Máy chủ chỉ nghe ở 127.0.0.1, không tải gì từ mạng.</li>
          <li>Kho GitHub chỉ có mã. Kết quả, phần chấm, nhật ký và đề không bao giờ được đẩy lên đó.</li>
          <li>Agent không đọc khóa, không gọi API trả tiền, không chạy bài mới.</li>
          <li>Trước mỗi lần đẩy mã, <span class="mono">git status</span> chỉ được thấy tệp mã của web.</li></ul></section>
    </div>

    <h2 class="sec-h">Bước tiếp trên web này</h2>
    <ul class="ri-next"><li><a href="#/bang-diem">Đóng gói và tải lượt lên Bảng điểm</a></li><li><a href="${subHref('harness')}">Kiểm cả đội có trùng harness không</a></li></ul>
  </div>`;
}
actions['ri-copy'] = () => copy(RUN_INSIGHTS_PROMPT);
actions['ri-copy-cmd'] = (t) => copy(t.dataset.text || '', 'Đã chép lệnh.');
