# PLE knowledge workspace: hướng dẫn cho mỗi phiên AI

Trả lời chủ dự án (Châu) bằng **tiếng Việt**.

## Đây là gì
- Web để đội PLE (5 người) **đưa kiến thức ngành vào harness** của đội. Thành viên làm 3 việc:
  - tải tài liệu lên, cả gói `.zip`;
  - viết bài học;
  - viết note skill.
- Mọi thứ đi chung một đường: **Viết → Tự thử → Châu duyệt → Xuất bản vào harness**.
- Đặc tả chốt: `docs/WORKSPACE.md` (21 tính năng, 5 trang). Quy tắc giao diện: `docs/DESIGN.md`. Tài khoản và kho
  GitHub của bản trước: `docs/SPEC.md` mục 2–4.
- **Trạng thái:** bản mẫu chạy ở máy, chưa đưa lên mạng. Tách ra từ `hackathon/team-web/ws-proto` ngày 2026-12-07
  (Châu chọn). Mã nằm ở kho **công khai** https://github.com/chau1912550/ple-workspace (push lần đầu 2026-12-08, Châu
  chọn công khai). Vì kho công khai: không commit `.data/`, `config.json`, khóa, hay nội dung đề; trước mỗi lần push
  chạy `node tools/leak-scan.mjs`, lệnh phải in "sạch". Script so 9 chữ liên tiếp với đề trên mọi tệp và mọi commit, dò mẫu
  key hay token, và dò tệp riêng lỡ vào git.
- **Bản trực tuyến** (từ 2026-12-08, Châu: "Lên Vercel thật"): https://ple-workspace.vercel.app, Vercel kéo nhánh `main`
  của kho GitHub. Cách nối và việc Châu làm một lần: `docs/DEPLOY.md`.
  - Cùng mã với bản ở máy. `api/index.mjs` gọi `handle()` của `server.mjs`; `vercel.json` chuyển `/api/<đường>` tới
    đó kèm `__path`.
  - Lưu trữ tách ở `lib/backend.mjs`:
    - `fileBackend`: bản ở máy, đọc dự án mẹ và ghi `.data/` như trước;
    - `redisBackend`: Upstash Redis qua REST, có env `KV_REST_API_URL` và `KV_REST_API_TOKEN` (hay `UPSTASH_REDIS_…`).
  - Trong Redis:
    - giá trị lớn chia khúc ≤ 512 KB base64, có khóa "đầu" trỏ tới các khúc;
    - `state` ghi kiểu so-rồi-đổi (Lua `EVAL`); hai lần ghi đụng nhau thì lần sau chạy lại cả bước (`retrying()`).
  - Dữ liệu dự án mẹ (note, đề, điểm, bản tóm tắt log, `catalog.json`) do `tools/sync-vercel.mjs` đẩy lên thành một gói
    `plews:src`. Chạy trên máy Châu; không vào kho GitHub.
  - **Đăng nhập** (`lib/auth.mjs`):
    - mật khẩu scrypt; cookie `ple_s` HttpOnly, ký HMAC, khóa ký nằm trong Redis;
    - sai 5 lần thì khóa 15 phút; mật khẩu tạm phải đổi ở lần đầu;
    - Châu cấp lại mật khẩu tạm ở nút tài khoản.

    Mọi POST cần header `x-requested-with: ple`. Máy chủ lấy `by` từ phiên đăng nhập, không lấy từ trang.
  - Ở máy không có Redis thì không cần đăng nhập, vẫn dùng ô "Xem như". Trên Vercel mà chưa nối Redis thì mọi `/api` trả
    503 kèm việc cần làm.
  - Tệp và gói tải lên tối đa 3 MB (Vercel nhận tối đa 4,5 MB mỗi lần gửi; base64 lớn thêm 1/3).
- Châu nói ngày 2026-12-08: đề là công khai (bộ dữ liệu cho cả thế giới), không cần lo lộ đề. Đề nay được đẩy lên Redis
  của web. Vẫn không commit đề hay note vào kho GitHub công khai, vì không cần: note là kiến thức của đội.

## Trang Bảng điểm (`#/bang-diem`, thêm 2026-12-09)
- Ba phần: cách ban tổ chức chấm; bảng công khai của ple-bench; các lượt của đội kèm chi phí (trúng cache, token, độ
  dài tin nhắn cuối). Mã: `public/scoreboard.js`.
- Bảng công khai: `public/leaderboard.json` (dữ liệu công khai, nằm trong git). Làm mới: ở dự án mẹ chạy
  `python tools/fetch_leaderboard.py`, rồi ở đây `node tools/pull-leaderboard.mjs`, commit và push.
- Lượt của đội: dự án mẹ ghi `results/_compare/run-metrics.json` (`python tools/export_run_metrics.py`); bản ở máy đọc
  thẳng tệp đó, bản trực tuyến nhận qua `tools/sync-vercel.mjs` (khóa `metrics` trong gói) và `GET /api/metrics`.

## Trang Harness & Tool (`#/harness`, thêm 2026-12-09)
- Ba tab: **Tải harness** (gói harness Hermes của đội và cách dùng), **Tool và người chạy** (nhóm tool của dự án mẹ và
  tool thành viên tự đăng, mỗi tool ghi ai chạy), **Kết quả đã chạy** (bài làm của từng lượt: lời đáp cuối và tệp nộp,
  chia theo đường API Vertex hay gói Antigravity). Mã: `public/harness.js`; test: `tests/harness.test.mjs`.
- Menu có ba nhóm: Việc của tôi, Chạy bài (trang này đứng đầu), Kiến thức.
- Dữ liệu gói do dự án mẹ tạo: `python tools/pack_for_team.py` ghi `dist/index.json` và các tệp zip trong
  `dist/harness|tools|works/`. Bản ở máy đọc thẳng `dist/`; bản trực tuyến nhận qua `tools/sync-vercel.mjs` (mục lục nằm
  trong gói `plews:src`, mỗi zip một khóa `plews:dist:<loại>:<id>`, chỉ gửi zip đổi mã băm). Đọc: `GET /api/dist`,
  `/api/dist/<loại>/<id>`, `/api/work/<id>`.
- **Gói harness và bài làm chỉ nằm trong kho của web (sau đăng nhập), không bao giờ commit vào kho GitHub công khai**
  (Rules C.5d, C.6a: không chia sẻ mã riêng ra ngoài đội). Không có output bộ chấm trong gói.
- Tool thành viên đăng: `POST /api/tool` (tệp script hay .zip, tối đa 3 MB; server từ chối tệp có mẫu giống khóa, tệp
  `.env`, thư mục `grader/` hay `artifacts/`), luôn trả về dạng tải xuống. Người chạy: `state.toolRunners`, Châu đổi được
  mọi tool, người đăng đổi được tool của mình (`POST /api/tool-runners`).
- **Tab Kết quả đã chạy chỉ hiện lượt dùng được** (sửa 2026-12-09 17:43, Châu yêu cầu): lượt hợp lệ, chạy xong, có bài
  làm thật, điểm trên 0, thuộc harness còn dùng. Luật lọc nằm ở dự án mẹ (`why_left_out` trong
  `tools/pack_for_team.py`); số lượt bị loại theo lý do đi kèm mục lục (`works_left_out`) và hiện dưới bảng.
- **Nút "Xem bài" mở bảng đọc ngay trên web**, không cần tải về: `GET /api/work/<id>` trả lời đáp cuối và từng tệp nộp
  đã đổi thành dữ liệu thuần (`lib/workview.mjs`: Word → đoạn và bảng, Excel/CSV → lưới, mã và Markdown → chữ, zip nộp
  mở một cấp); trang tự dựng HTML và escape mọi giá trị. PDF mở ở thẻ mới qua `/api/work/<id>/pdf/<n>`; bản vẽ CAD thì
  tải về. Đọc zip dùng chung ở `lib/zip.mjs`. Test: `tests/workview.test.mjs`.

## Hỗ trợ người đọc và bố cục trang (thêm 2026-12-09)
- Mã: `public/reader.js` (chạy sau mỗi lần vẽ trang, qua `enhancePage()` trong `ws.js`) và `public/glossary.js` (từ
  điển, không dùng DOM nên test nhập thẳng). Test: `tests/reader.test.mjs`.
- **Đầu trang gọn:** một dòng "số · nhóm · số liệu", tiêu đề 30px, một câu mô tả. Không đưa lại khối đầu trang cao.
- **Thứ tự trong trang: việc trước, tham khảo sau.** Danh sách hay bảng người dùng đến để làm đứng đầu; phần giải thích,
  phân công, bảng mẫu của ban tổ chức đứng cuối.
- **"Trên trang này":** tự dựng từ các `h2` đang hiện của trang (trang dài hơn 1,5 màn và có từ 3 mục; trang dài hơn 3
  màn thì 2 mục là đủ). Màn từ 1600px: cột bên phải; hẹp hơn: nút ở góc dưới phải. Trang mới chỉ cần đặt `h2`.
- **Giải thích thuật ngữ:** lần đầu một thuật ngữ xuất hiện trong đoạn văn (`p`, `li`, `dd`) thành nút gạch chấm; bấm hay
  rê chuột thì hiện giải thích. Thêm thuật ngữ: thêm một dòng vào `GLOSSARY`.
  - `k` chỉ gồm chữ thường, số, gạch nối; giải thích tối đa 200 ký tự.
  - `auto: true` chỉ đặt cho từ không có nghĩa thường ngày khác trên web ("vòng", "bước" chỉ nằm trong từ điển).
  - Câu nào nói về luật thi phải khớp `hackathon/docs/rules-verified.md`. Kho công khai: không đưa nội dung đề vào.
- **Trợ giúp** (nút `?` hay phím `?`): bắt đầu từ đâu theo vai, từ điển có ô tìm, phím tắt. **Hiển thị** (nút `Aa`): cỡ
  chữ, bề rộng trang, tắt giải thích thuật ngữ; lưu ở `localStorage['ws.view']`, áp trước lần vẽ đầu trong `index.html`.
- **Trình duyệt:** tính năng mới của nền tảng (popover gợi ý, `interestfor`, định vị theo neo) chỉ dùng khi có dò hỗ trợ
  và có đường lui vẫn chạy được. Không thêm polyfill, không tải gì từ CDN.
- Thêm tệp mới vào `public/` thì **khởi động lại máy chủ ở máy**: danh sách tệp tĩnh lập một lần lúc khởi động, không
  khởi động lại thì tệp trả 404 (L69 của dự án mẹ).

## Bối cảnh: dự án mẹ
- **Dự án mẹ:** `D:\Local\Projects\Active\hackathon` (đường dẫn trong `config.json`).
  - Đó là cuộc thi Kaggle "Agent Harness on Physical-Engineering's Last Exam" (PLE). Hạn nộp 05/01/2027.
  - Model nộp bài: Gemini 4 Neon XHIGH.
- **Harness** (`hackathon/agy-harness/harness.py`) dùng kiến thức trong `hackathon/skills/` (49 note):
  - 3 note luôn được đẩy vào prompt;
  - note theo dạng bài;
  - note của 2 ngành khớp đề nhất;
  - các note `ref-*` agent tự mở khi dòng "Use when" của note khớp với bài.
- Workspace này là nơi **tạo và kiểm** kiến thức đó trước khi vào `skills/`.
- Sổ của dự án mẹ: `hackathon/HANDOFF.md` (mọi phiên), `hackathon/LESSONS.md` (lỗi và cách sửa),
  `hackathon/thanhvien/member.txt` (thành viên, nội bộ).
- **Thành viên** (cũng là các lựa chọn ở ô "Xem như" trên web):
  - Châu: Điện, người duyệt;
  - Phương: harness, note chung;
  - Học: hạ tầng, note chung;
  - Tuấn: Xây dựng, Kết cấu;
  - Hưng: Cơ khí, Phòng cháy.

## Cái gì đang chạy và chạy thế nào
- `server.mjs`: máy chủ Node, không cần cài gói. Cổng lấy từ `config.json`, hiện là 5182. Chạy bằng `node server.mjs`;
  trong app Claude dùng cấu hình `ple-workspace` (nằm trong `hackathon/.claude/launch.json`). Bản thử chạy song song ở
  cổng 5183 bằng cấu hình `ple-workspace-test` (`.claude/launch.json` của folder này, đặt `PORT=5183`).
- Máy chủ đọc danh sách tệp trong `public/` **lúc bật**: thêm tệp JS hay CSS mới thì phải bật lại máy chủ.
- **Máy chủ đọc từ dự án mẹ, chỉ đọc:**
  - `skills/*.md`;
  - `docs/tasks/_briefs/`: đề tóm tắt, **chỉ dùng ở máy chủ** để kiểm rò rỉ, không bao giờ gửi chữ hay tên tài liệu
    của đề xuống trình duyệt. Ngoại lệ (Châu đồng ý 2026-12-08), mỗi bài chỉ gửi:
    - `inputs`: số tài liệu đầu vào;
    - `outTypes`: đuôi tệp đầu ra được nhắc;
    - `outFrom`: lấy từ mục mô tả đầu ra hay từ phần hướng dẫn.

    Bài kiểm thử ở `tests/run-upload.test.mjs` khóa luật này: chỉ đúng các trường đó, chỉ đuôi tệp.
  - `results/*/run-*/summary.json`: chỉ đọc điểm;
  - `team-web/prototype/data/*.json`: bản tóm tắt log do `hackathon/tools/run_digest.py` tạo (dòng thời gian, cờ lỗi,
    sổ tay agent, note đã đẩy và đã mở), và `catalog.json` (15 mã cờ, 6 lớp);
  - `agy-harness/harness.py` **không đọc**: luật chọn note (`notes_for`, `DISCIPLINE_WORDS`) được chép sang
    `server.mjs` (`routeFor`). Harness đổi luật thì phải chép lại; kiểm bằng cách so với `notes_pushed` của lượt thật.
- Nút "Kiểm máy chạy bài" (bàn của Học) chạy `wsl.exe … tools/queue_alive.sh` (chỉ đọc), chỉ khi bấm.
- **Máy chủ chỉ ghi vào `.data/` của folder này** (bản trên Vercel: chỉ ghi vào Redis, cùng các mục dưới đây):
  - `state.json`: bài học, tệp, nháp note, yêu cầu chạy thử; từ phiên 2 thêm `tickets` (phiếu lỗi), `verdicts` (kỹ sư
    chấm cờ D1, D2), `tests` (bằng chứng thử), `activity`, `harnessTodo`, `versions`, `engChecks` (đối chiếu kỹ sư theo
    lượt), `comments` (trao đổi, `@Tên` nhắc người);
  - `files/`: tệp tải lên;
  - `runs/`: gói lượt chạy thành viên tải lên ở Lượt chạy → Bộ chạy bài.
    - Mỗi lượt có `<trace>.json` (bản tóm tắt của `run_digest.py`, kèm người tải và điểm lấy từ `summary.json`) và
      `<trace>.zip` (gói gốc, tải lại được ở `/api/run-zip/<trace>`).
    - Gói từ harness khác (Hermes…) mang tệp **mẫu chung** `ple-run.json` (`format: "ple-run/1"`, mẫu ở `RUN_SCHEMA`
      trong `runs.js`). Máy chủ đọc thẳng qua `normalizeRun` (giới hạn độ dài, cờ lạ về lớp `cong_cu`); không có
      `summary.json` thì lấy điểm từ chính tệp này.
    - Máy chủ tự mở zip bằng `node:zlib`; từ chối gói có `grader/` hay `artifacts/`.
    - Kỹ sư chỉ tải được bài ngành mình; Châu, Phương, Học tải được mọi bài. Chỉ người tải hay Châu xóa được.
  - `published/v<N>/`: bản xuất bản.

  **Không bao giờ ghi vào `hackathon/skills/`.** Đưa kiến thức đã duyệt vào harness thật là việc của script
  `pull_knowledge_web.py` sẽ viết sau, chạy trên máy chạy bài.
- **Giao diện v6** (từ 2026-12-07): theo skill `/frontend-vip-chuyen-nghiep`; quy tắc ở `docs/DESIGN.md`.
  - Khung trang:
    - thanh bên `aside.side` gồm `#cmd-btn` và `#nav`;
    - thanh trên `.top` gồm `#crumb`, `#theme-btn` và `#as`;
    - thanh trạng thái `#statusbar`.
  - Mỗi trang một màu khu vực (`AREA` trong `ws.js`).
  - Đầu trang do `decorateHead()` gắn sau khi view vẽ xong (`.ph.hero` hay `.ph.compact`), nên các view không phải sửa.
  - Nền sáng/tối đổi qua `<meta name="color-scheme">`, lưu ở `localStorage['ws.theme']`.
- `public/`: giao diện ES module, không framework (thiết kế: `docs/REDESIGN.md`):
  - `core.js`: trạng thái, hàm dùng chung, vòng đời mục, thang thử, bằng chứng thử;
  - `ws.js`: khung trang, điều hướng, trang Tài liệu, Bài học, Skill, Thử và duyệt;
  - `desks.js`: Bàn của tôi theo vai (Châu duyệt, Phương harness, Học máy chạy bài, Tuấn và Hưng kỹ sư ngành);
  - `runs.js`: Lượt chạy và Phiếu lỗi.
    - Tab "Bài của tôi": bảng phân công ở đầu (Châu: Điện; Tuấn: Xây dựng và Kết cấu; Hưng: Cơ khí; Phương, Học xem
      mọi bài), rồi bài xếp theo ngành kèm người phụ trách. Kỹ sư chỉ thấy bài ngành mình; Châu, Phương, Học thấy hết.
    - **Bộ chạy bài** (`#/luot?bai=<bài>`): thẻ **Bảng công khai** (Neon trên Hermes là harness đội dùng, so với agy;
      số lấy từ `hackathon/docs/harness-compare-hermes.md`, khoảng 13 USD một bài), rồi 4 bước:
      1. prompt lấy đề (bộ dữ liệu Hugging Face, chỉ `environment/`) thành thư mục 29 bài chia theo ngành, rồi chạy
         bằng Hermes; agent phải báo chi phí và chờ người dùng đồng ý;
      2. prompt đọc log và biên dịch: `bao-cao-log.md` (bảng thông tin: ngày, agent, model, bài…; bảng log có cột
         "Biên dịch: agent làm gì" ngay bên cạnh) và `ple-run.json` theo mẫu chung;
      3. prompt đóng gói (zip trong WSL, không dùng PowerShell, xem L48);
      4. ô tải gói `.zip` lên để Châu duyệt, kèm liên kết ảnh mẫu `public/kit/run-room.png` (đường dẫn `/kit/*.png`).

      Prompt "dựng web xem log ở máy" đã bỏ (2026-12-08): mẫu chung thay nó, web đọc thẳng gói tải lên.
    - Tab **Thời gian** trong một lượt có cột **Biên dịch**: lấy `vi` và `think` trong `ple-run.json`; lượt không có
      thì `autoVi()` tự viết câu tiếng Việt theo loại bước.
    - Tab **Diễn giải** trong một lượt: API làm việc thế nào, log gộp thành giai đoạn, prompt diễn giải và prompt
      artifact 3D.
    - Tab **Hồ sơ** trong một lượt:
      - tài liệu đề agent đã đọc (`X/N`, lấy từ log; tên ở thư mục đề và tên bản trích chữ của cùng tài liệu gộp làm
        một);
      - tiêu chuẩn agent dùng (dò mã ACI, ASCE, IBC, NEC, NFPA… trong sổ tay, tin nhắn cuối, các bước);
      - đầu ra: loại tệp đề yêu cầu, đánh ✓ hay ✗ theo tin nhắn cuối; có bản vẽ hay không; ảnh agent dựng; tệp agent
        viết.

      Log không ghi tên tệp mà script Python của agent đọc, nên số "đã đọc" có thể thấp hơn thực tế; trang ghi rõ
      điều này.
  - `agent.js`: Agent thấy gì (ghép prompt một bài, ma trận 29 bài kèm khung thử luật định tuyến, danh mục note);
  - `compare.js`: So sánh phiên bản (hai mốc harness trên 29 bài, bài tụt lên đầu);
  - `proposals.js`: Đơn sửa (`#/don`): sửa note hay bài học qua đơn riêng, Trước ↔ Sau, gộp ba chiều, xử lý xung đột
    (phiên 3, Antigravity); lõi gộp ở `lib/merge3.mjs`.
  - `kanban.js`: Bảng việc (`#/kanban`), gồm thẻ việc riêng và các thẻ đồng bộ từ Phiếu lỗi, Đơn sửa, Bài học
    (phiên 6, Antigravity).
  - `base.css`: token `light-dark()`, khung trang, các thành phần nền. `ws.css`: thành phần riêng của từng trang.
- Những gì bản mẫu chưa làm thật:
  - **Đăng nhập:** ở máy chỉ có ô "Xem như" để đổi người dùng. Bản trên Vercel có đăng nhập thật (xem trên).
  - **"Bật chạy thử":** chưa chạy bài; chỉ hiện lượt gần nhất đã có log của bài đó (Châu chốt: giả lập trước).
  - **"Hỏi thử" và nút dịch tiếng Anh:** chỉ tạo prompt để người dùng chép sang AI của họ, không gọi API (Châu chốt
    giữ như vậy). Câu trả lời dán về được lưu làm bằng chứng thử.
- Luật vòng đời thêm ở phiên 2: **gửi duyệt cần ít nhất một bằng chứng thử** (máy chủ chặn, mã 409).
- Máy chủ tự chặn, không chỉ dựa vào giao diện:
  - kiểm rò rỉ, ngân sách, định dạng chạy lại ở `/api/status` (gửi thử, gửi duyệt, nhận) và ở `/api/publish` (mọi mục
    đã duyệt);
  - chỉ người viết (hay Châu) gửi thử, gửi duyệt, rút về nháp;
  - bài học đang chờ duyệt, đã duyệt hay đã gộp không sửa được.
- Sửa bài học đang trong harness mở một **bản sửa**: bản cũ giữ ở trường `live` và vẫn nằm trong `lessons-<ngành>.md`
  tới khi bản sửa được xuất bản. "Bỏ bản sửa" trả về bản `live`.
- Xóa (`/api/delete`) chỉ cho mục Nháp hay Bị trả lại (tệp tham khảo xóa được bất cứ lúc nào, trừ khi đang là nguồn của
  bài học); luôn có hộp xác nhận.
- Bài học gộp vào note: trạng thái `da_gop`. Bài học chỉ rời `lessons-<ngành>.md` khi bản sửa của note đích được xuất
  bản. Một phiên bản xuất bản là **bản chụp đủ**: ngành hết bài học thì không có `lessons-<ngành>.md`, nên script kéo về
  phải xóa file cũ, không chỉ chép đè.
- Khung thử luật định tuyến (`/api/routes-sim`) chỉ mô phỏng; luật thật vẫn là bản chép của harness (`routeFor`).
- Note có một ô `drafts[note]`. Bản đã duyệt hay đã xuất bản là "đầu" (`noteHeadText`); khi có người sửa tiếp một note
  đã xuất bản, bản đã xuất bản giữ ở `live` (vẫn là đầu, vẫn vào bản xuất bản tới khi bản sửa được duyệt). Bỏ bản sửa
  thì trả về `live`.
- Nhận một Đơn sửa note khi đang có bản nháp trực tiếp của note đó: bản nháp **được chuyển thành một đơn riêng** (mốc là
  đầu lúc đó, mang theo bằng chứng thử, trao đổi, liên kết phiếu; người viết được nhắc tên), không bị ghi đè.
- Bài học gộp qua đơn (`mergeProposal`) chỉ thành `da_gop` khi **chính đơn gộp đó** được xuất bản.
- Bài học: chỉ người viết hay Châu sửa; người khác thấy chỉ đọc, bài trong harness thì có nút "Tạo đơn sửa".
- `state.json`: ghi nguyên tử (tệp tạm rồi đổi tên, có thử lại trên Windows). Dữ liệu mẫu chỉ được tạo khi **chưa có
  tệp**; tệp có mà đọc hay đọc JSON lỗi thì máy chủ trả 503 và không ghi đè gì. Gặp 503 này: khôi phục từ bản sao lưu.

## Luật kiểm có sẵn (giữ nguyên khi sửa)
- **Note:** giống `hackathon/tools/check_skill_drafts.py`:
  - dòng 1 là `# tiêu đề`, dòng 2 là `Use when:` tối đa 30 chữ;
  - note lõi tối đa 1.900 chữ, note khác 1.700;
  - không tên công cụ (`mcp_`, `view_image`…), không mã 29 bài dev;
  - không trùng 9 từ liên tiếp với đề, không tên riêng lấy từ đề.
- **Bài học:** phải có Khi, Làm, Kiểm và bản tiếng Anh mới gửi thử được. File `lessons-<ngành>.md` tối đa 1.000 chữ.
- **Tài nguyên vào harness:**
  - chỉ tệp chữ (csv, json, md, txt, py), tối đa 1 MB mỗi tệp, tổng 40 tệp và 5 MB;
  - bản quyền phải là tự làm hoặc công khai, vì repo nộp bài công khai khi cuộc thi đóng;
  - phải có dòng "Use when";
  - script không được gọi mạng.
- **Duyệt:** chỉ Châu được duyệt và xuất bản. Phải đánh đủ 5 điều mới nhận được; trả lại thì bắt buộc ghi nhận xét.

## Luật không được vi phạm
- Không đọc, không dùng, không đưa vào prompt: output bộ chấm (`results/*/grader/`), đáp án, `artifacts/`.
- Không chép nội dung đề vào repo công khai. Trong `.data/` có thể có nội dung đề, nên `.data/` luôn nằm ngoài git.
- Không đọc, in hay dán key hay token. Không dùng API trả tiền khi Châu chưa đồng ý.
- Không push, không deploy khi Châu chưa nói.
- Câu hỏi về luật thi: tra `hackathon/docs/rules-verified.md`, không trả lời theo trí nhớ.
- Lỗi đã gặp ở folder này: L48 (zip nén bằng PowerShell ghi dấu `\`), L49 (View Transitions làm trang không đổi nội
  dung). Cả hai ghi ở `hackathon/LESSONS.md`.

## Cách làm việc
- **Mở phiên:**
  1. Đọc `HANDOFF.md` của folder này (phần Bàn giao gần nhất).
  2. Xem nhanh `hackathon/HANDOFF.md` nếu cần biết hàng đợi chạy bài.
  3. Mở trang bằng cấu hình `ple-workspace`.
- **Ghi sổ:** `HANDOFF.md` ở đây chỉ ghi thêm, không xóa và không sửa chữ cũ. Sai thì thêm dòng `Đính chính <giờ>: …`.
  Mỗi phiên có Mục tiêu, Nhật ký, `[KQ]`, `[VĐ]`, `[QĐ]`, Bàn giao. Việc gì có ảnh hưởng tới dự án mẹ thì ghi cả vào
  `hackathon/HANDOFF.md`.
- **Giao diện:**
  - chuẩn SaaS, làm cho người dùng: luôn thấy bước tiếp theo;
  - mỗi trang một nút chính; nút bị khóa phải ghi lý do;
  - tự lưu nháp; có trạng thái đang tải và thông báo khi xong;
  - chữ hiển thị tiếng Việt, tên trong code tiếng Anh.
- **Kiểm sau khi sửa:**
  1. `node --check server.mjs` và `node --check` từng tệp `public/*.js`, `lib/*.mjs`.
  2. `node --test tests/*.mjs` trong Git Bash (10 tệp, 60 bài kiểm ngày 2026-12-09; Node 22 không nhận tên thư mục
     `tests/`, phải để shell liệt kê tệp). Kiểm thử chạy máy chủ trên thư mục dữ liệu tạm (`PLE_DATA_DIR`).
     `hosted.test.mjs` chạy bản trực tuyến trên một Upstash giả (giới hạn 1 MB mỗi lệnh) và hai máy chủ cùng ghi.
  3. Mở trang, chạy thử cả vòng (cờ lỗi → phiếu → bài học → gửi thử → Agent thấy gì → gửi duyệt → duyệt → xuất bản →
     phiếu chờ đo) và nhìn console.
  4. Thử màn 375px, không được tràn ngang.
  5. Trước khi tự thử, sao lưu `.data/` để trả lại dữ liệu Châu đang dùng. Thử có gõ vào ô soạn thì dùng máy chủ trên
     thư mục dữ liệu tạm: trang tự lưu cả khi rời trang (`beforeunload`).
- **Commit:** máy chưa cấu hình danh tính git. Dùng lại danh tính của commit trước, và không in email ra:

  ```
  AN="$(git log -1 --format=%an)"; AE="$(git log -1 --format=%ae)"; git -c user.name="$AN" -c user.email="$AE" commit
  ```
- **Chia việc:** việc suy nghĩ nhỏ giao Neon XHIGH qua `hackathon/tools/ask_agy.sh`; thiết kế và cấu trúc web do Claude
  làm.

## Việc tiếp theo (theo `docs/WORKSPACE.md`)
1. Châu chốt 3 câu ở mục 6: ngân sách chữ và cỡ tệp, số lượt chạy thử mỗi ngày, người giữ note theo ngành.
2. **Đưa lên nền thật:** đã làm ngày 2026-12-08 (hàm Vercel, Upstash Redis, đăng nhập theo người). Còn lại: Châu nối
   Upstash và chạy `tools/sync-vercel.mjs` (`docs/DEPLOY.md`); script kéo bản xuất bản về phải đọc từ Redis.
3. **Harness nền là Hermes** (Châu chốt 2026-12-08): mẫu `hermes-opus` của bộ kit, ghép tool và skill của đội, nâng cấp
   qua V1→V4. Chạy bằng API nên tốn tiền: theo bảng công khai, khoảng $13 mỗi bài dev. Bốn chỗ sửa ở mục 4 vốn viết cho
   `agy-harness`, nay Phương làm trên Hermes:
   - đẩy `lessons-<ngành>`;
   - chép `resources/` vào container;
   - biến môi trường cho bản đang thử;
   - luật kiểm mới.
4. **Script `pull_knowledge_web.py`:** chạy trên máy chạy bài, kéo bản đã xuất bản về `skills/` và `resources/`, chạy bộ
   kiểm, rồi sync harness.
