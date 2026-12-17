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

## Bố cục 4 chặng, Bản đồ dự án, Hồ sơ bài (thêm 2026-12-10, ý của Châu; Opus code, Fable kiểm)
- **Trang con hiện ngay trong thanh bên** (thêm 2026-12-10, Châu: "team tôi không thấy đâu" khi các phần nằm trong dải
  tab mờ): trang nào có trang con (`SUBNAV` trong `routes.js`: 29 bài dev, Bảng điểm & So sánh, Harness & Tool, Agent
  thấy gì) thì khi mở trang đó, các trang con hiện ngay dưới nó trong thanh bên, phần đang mở được đánh dấu; tiêu đề
  trang ghi "Harness & Tool / Bảng theo dõi lượt chạy". Dải tab của các trang này (lớp `in-nav`) chỉ còn hiện ở màn
  hẹp (dưới 861 px), nơi thanh bên là một hàng biểu tượng. Dải tab của các trang khác (Phiếu lỗi, Đơn & Duyệt, Hồ sơ
  bài) vẫn hiện, tab chưa chọn dùng màu chữ đậm hơn trước.
  - Luật rút từ NN/g (`hackathon/LESSONS.md` L73): điều hướng cục bộ phải nhìn thấy, không nằm sau một lần bấm; không
    lặp một menu ở hai chỗ; tab chưa chọn phải đọc rõ; phần đang chọn khác ít nhất hai cách.
  - Thêm trang con: thêm vào `SUBNAV`, cho view nhận `?tab=<khóa>`, và gắn lớp `in-nav` cho dải tab của nó (có bài kiểm).
- **Thanh bên 4 chặng theo thứ tự làm việc** (`NAV` trong `ws.js`):
  - `01 · Tổng quan`: Bàn của tôi (`#/ban`), Bảng việc (`#/kanban`);
  - `02 · 29 bài dev`: 29 bài dev (`#/luot`), Bảng điểm & So sánh (`#/bang-diem`);
  - `03 · Cải tiến kiến thức`: Phiếu lỗi, Bài học, Skill, Tài liệu, Đơn & Duyệt;
  - `04 · Harness & Tool`: Harness & Tool (`#/harness`), Agent thấy gì (`#/agent`).
- **Bản đồ dự án** mở đầu Bàn của tôi (`public/map.js`, `map.css`), ba khối từ trên xuống:
  1. *Đội đang ở chặng nào*: 5 chặng tới hạn nộp và ba con số (điểm đội trên Hermes so với mốc công khai, số bài có lượt
     Hermes hợp lệ, tiền API đã đo / 300 USD);
  2. *Hôm nay bạn làm gì*: đúng 3 bước theo vai của người đang xem, mỗi bước một nút;
  3. *29 bài theo ngành*: mỗi bài một ô, bấm mở hồ sơ bài.
- **Mọi luật và con số nằm ở `public/progress.js`** (không DOM, không import, test chạy thẳng): `taskStages`, `roadmap`,
  `checklist`, `teamScore`, `progressFacts`, `knowledgeState`. Trang nào cần trạng thái bài thì gọi ở đây, không tự tính.
- **Năm trạng thái của một bài** (`STAGE_ORDER`), xét theo thứ tự ưu tiên đang chạy > đã soát > còn lại:
  - `none` Chưa chạy: chưa có lượt hợp lệ;
  - `running` Đang chạy: có người đang giữ chỗ (`state.claims`);
  - `nowork` Đã chạy, chưa có bài làm: có lượt hợp lệ nhưng trên web không có gì để đọc (không có bài làm trong gói,
    không có nhật ký từng bước). Lượt điểm 0 hay chết giữa chừng không vào gói, nên bài loại này cần chạy lại;
  - `wait` Đã chạy, chờ kỹ sư soát: có bài làm hoặc nhật ký để đọc, chưa kỹ sư nào xem;
  - `done` Đã soát: kỹ sư đã chấm cờ, điền đối chiếu hay ghi nhận xét ở bài làm.

  `/api/state` gửi kèm `workTasks` (các bài có bài làm trên web, lấy từ mục lục gói) để phân biệt `nowork` với `wait`.
  Vì sao có `nowork`: ngày 2026-12-10, 22 bài có lượt hợp lệ nhưng chỉ 7 bài có bài làm trên web; đếm cả 22 là "chờ
  soát" thì bước 1 của kỹ sư dẫn tới trang trống.
- **Số trong ô bài:** điểm hợp lệ tốt nhất trên Hermes (`bestHermes`, ghi "Hermes 0,707"); bài chưa có lượt Hermes hợp lệ
  thì ghi điểm tốt nhất trên harness khác ("harness khác 0,934"). Không trộn hai loại điểm trong một nhãn.
- **Hồ sơ bài** `#/bai/<mã bài>?tab=…` (`public/dossier.js`, `dossier.css`): mọi thứ của một bài trên một trang, 5 tab là
  link có địa chỉ riêng (`aria-current="page"`, không phải tablist):
  - `de` Đề & Chạy bài: thông tin bài, đề (nguyên văn đề gấp lại, để 4 bước chạy bài nằm gần đầu trang), bộ chạy bài;
  - `bai-lam` Bài làm & Soát: các lượt có bài làm, bảng đọc bài nằm ngay trong trang (`mountWork` của `harness.js`);
  - `nhat-ky` Nhật ký từng bước: lượt có log và mọi lượt có điểm của bài;
  - `agent` Agent thấy gì: prompt harness dựng cho bài này;
  - `phieu` Phiếu & Bài học: phiếu và bài học của bài, nút mở phiếu, nút viết bài học.

  Mọi tên bài trên web là link tới đây (`taskLink`, `taskHref` trong `core.js`; địa chỉ dựng ở `public/routes.js`).
  Ghi nhận xét trong trang thì dòng trạng thái đầu trang đổi ngay (`onRemark` của `mountWork`).
- **Địa chỉ cũ tự chuyển** (`legacyTarget` trong `routes.js`, `moveOld` trong `ws.js`, dùng `location.replace`):
  `#/luot?bai=<bài>` → `#/bai/<bài>`; `#/harness?tab=ket-qua` → `#/luot?tab=bai-lam`;
  `#/harness?tab=ket-qua&xem=<id>&o=nx` → `#/bai/<bài>?tab=bai-lam&xem=<id>&o=nx`; `#/do` và `#/luot?tab=so-sanh` →
  `#/bang-diem?tab=so-sanh`. Không trang nào còn dựng địa chỉ cũ (test `tests/dossier.test.mjs`).
- **Tab đã dời:** "Kết quả đã chạy" rời trang Harness & Tool sang `#/luot?tab=bai-lam` ("Bài làm đã chạy"); "So sánh
  phiên bản" sang `#/bang-diem?tab=so-sanh`. Trang 29 bài dev có ba tab: Các bài, Lượt có log, Bài làm đã chạy.
- **Tiêu điểm bàn phím:** đổi trang thì tiêu điểm về tiêu đề `h1`; mỗi bài trong hồ sơ bài là một trang riêng (đổi bài
  cũng về `h1`), và trang vẽ lại khi dữ liệu về thì giữ tiêu điểm ở tiêu đề mới (`render` trong `ws.js`).
- Test: `tests/map.test.mjs` (luật của `progress.js`, không chạy máy chủ), `tests/dossier.test.mjs`. Plan:
  `hackathon/docs/web-plans/2026-12-10-ban-do-ho-so-bai.md`.

## Trang Harness & Tool (`#/harness`, thêm 2026-12-09)
- Ba tab (tab thứ ba là Bảng theo dõi lượt chạy, xem dưới); hai tab đầu (đổi 2026-12-10): **Tải harness** (gói harness Hermes của đội và cách dùng), **Tool và người chạy** (nhóm tool
  của dự án mẹ và tool thành viên tự đăng, mỗi tool ghi ai chạy). Tab thứ ba cũ, **Kết quả đã chạy** (bài làm của từng
  lượt: lời đáp cuối và tệp nộp, chia theo đường API Vertex hay gói Antigravity), nay là tab "Bài làm đã chạy" của trang
  29 bài dev (`#/luot?tab=bai-lam`) và tab "Bài làm & Soát" của hồ sơ bài. Mã: `public/harness.js`; test:
  `tests/harness.test.mjs`.
- **Trang con "Tool của agent"** (`#/harness?tab=agent`, thêm 2026-12-11, Châu yêu cầu): trang nay có bốn trang con theo
  thứ tự Tải harness, Tool của agent, Tool và người chạy, Bảng theo dõi lượt chạy. Từ 2026-12-14 có trang con thứ năm,
  Sức khỏe Tool & Skill (xem mục "Soát bài làm trên web").
  - Bảng liệt kê tool agent có trong harness, chia ba nhóm: `doi` (tool đội viết, model gọi trực tiếp), `lenh` (lệnh đội
    đặt trong máy bài), `hermes` (tool có sẵn của Hermes).
  - Bấm tên một tool mở trang riêng của nó, `#/harness?tab=agent&id=<tool>`: làm gì, dùng khi, trả về, giới hạn, đã đo
    đã kiểm, cách gọi, và lời tool tự mô tả trong mã (tiếng Anh). Địa chỉ của tool không còn trong gói thì trang nói rõ.
  - Dữ liệu: khóa `agent_tools` của mục lục gói. Dự án mẹ ghi khóa này trong `tools/pack_for_team.py` từ
    `docs/harness-tools.json` (mô tả tiếng Việt: sửa ở đó, không sửa trên web) cộng docstring trong mã của tool.
    `distIndex` chỉ giữ trường đã biết, cắt độ dài, ngày phải đúng dạng `YYYY-MM-DD`.
  - Lớp bọc của trang là `agt`; lớp `.at` đã dùng cho chữ @nhắc tên (tô màu nhấn), không dùng lại.
- Menu có bốn chặng (đổi 2026-12-10, xem mục "Bố cục 4 chặng" ở trên).
- Dữ liệu gói do dự án mẹ tạo: `python tools/pack_for_team.py` ghi `dist/index.json` và các tệp zip trong
  `dist/harness|tools|works/`. Bản ở máy đọc thẳng `dist/`; bản trực tuyến nhận qua `tools/sync-vercel.mjs` (mục lục nằm
  trong gói `plews:src`, mỗi zip một khóa `plews:dist:<loại>:<id>`, chỉ gửi zip đổi mã băm). Đọc: `GET /api/dist`,
  `/api/dist/<loại>/<id>`, `/api/work/<id>`.
- **Gói harness và bài làm chỉ nằm trong kho của web (sau đăng nhập), không bao giờ commit vào kho GitHub công khai**
  (Rules C.5d, C.6a: không chia sẻ mã riêng ra ngoài đội). Không có output bộ chấm trong gói.
- **Ngoại lệ Châu chốt 2026-12-16 22:50:** thư mục `harness/<thành viên>/{tool,prompt,skill}/` và `tool/`, `prompt/`, `skill/`
  (bản chung của đội) nằm trong kho công khai này để mọi người tải lên qua GitHub. Claude đã nêu rủi ro C.5d/C.6a; Châu chọn
  "Vẫn để repo công khai". Mỗi thư mục có README ghi luật (không khóa, không đề, không phần chấm, không log lượt chạy). Trang
  Harness đọc cây đó (`GET /api/harness-repo`, `lib/harnessrepo.mjs`, một lần gọi GitHub mỗi 5 phút, `GITHUB_TOKEN` tùy chọn),
  đếm tệp theo người và theo phần, so với harness của một người (mặc định Châu) theo mã blob của git, và cảnh báo tệp giống
  khóa, phần chấm hay nhật ký lượt chạy. Tệp do thành viên tải thẳng lên GitHub không qua `leak-scan.mjs`.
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
- **Bảng "Xem bài" là nơi kỹ sư soát bài** (thêm 2026-12-10, ý của Châu):
  - bên cạnh bài làm có hai phần: **Đề & yêu cầu** (`GET /api/task-brief/<bài>`: tên bài, giới hạn, phải nộp, tài liệu
    đầu vào, nguyên văn đề) và **Nhận xét kỹ sư** (bình luận loại `work`, có `@Tên`; dòng bình luận giữ `ref` và `task`
    là mã bài). Màn từ 980px: hai cột; hẹp hơn: ba tab, mỗi lúc một phần;
  - chân bảng có **Mở phiếu lỗi từ lượt này** (phiếu giữ `work` và `harness`, điền sẵn bài, ngành, người giữ ngành, dòng
    ghi lượt và gói harness) và **Viết bài học từ lượt này** (`#/bai-hoc/moi?disc=…&work=…&bai=…`);
  - link mở thẳng (đổi 2026-12-10): `#/bai/<bài>?tab=bai-lam&xem=<id>` (thêm `&o=nx` để mở phần nhận xét, `&o=de` để
    mở đề). Link cũ `#/harness?tab=ket-qua&xem=<id>` tự chuyển sang.
- **Tool có phiên bản và chỗ trao đổi** (thêm 2026-12-10): `POST /api/tool-update` (người đăng hay Châu; cần tệp và một
  câu "bản này đổi gì") tăng số bản, giữ người chạy và bình luận; 5 bản gần nhất còn tệp (`TOOL_KEEP`), tải lại bằng
  `GET /api/tool-file/<id>?v=<n>`. Dưới mỗi tool (cả nhóm tool của dự án mẹ) có ô "Hướng dẫn nhanh & trao đổi" (bình
  luận loại `tool`). Link tới một tool: `#/harness?tab=tool&t=<id>`.
- **Tab 3 · Bảng theo dõi lượt chạy** (`#/harness?tab=theo-doi`, thêm 2026-12-10, ý của Châu; `tabMonitor` trong
  `harness.js`, lớp CSS `.mo-*` trong `ws.css`): bảng `http://localhost:8791` đọc log trên máy đang chạy bài nên web
  không hiện được lượt của người khác. Trang đưa ảnh mẫu cả bảng, cách đọc bốn phần của bảng (mỗi phần một ảnh), 4 bước
  dựng trên máy mình, và prompt (`MONITOR_PROMPT`) để dán kèm ảnh vào AI chạy được lệnh trên máy.
  - Ảnh ở `public/kit/monitor*.png`, do dự án mẹ tạo bằng `python tools/make_monitor_sample.py` (chữ mẫu thay nội dung
    bài, số đo thật) rồi chép sang. Không chụp bảng thật để đưa lên: kho này công khai.
  - Prompt không được nhắc tên bài hay chứa khóa (có bài kiểm trong `tests/harness.test.mjs`).
  - Ba luật của skill taste áp ở trang này: không có chú thích dưới ảnh (chữ về ảnh đứng bên cạnh), ảnh có link thì
    phóng 1,02 trong khung khi rê chuột, một hành động xuất hiện nhiều nhất hai lần trên một màn.
- **Gói nào mang phiên bản kiến thức nào** (thêm 2026-12-10): mỗi dòng gói có `knowledge_version` và `knowledge_pulled`
  (dự án mẹ ghi khi đóng gói, xem mục "Kéo kiến thức về harness"). Trang Tải harness, thanh trạng thái và bảng phiên bản
  ở Đơn & Duyệt nói "bản vN đã đóng vào gói harness <commit>", hoặc nói chưa và in lệnh cần chạy.

## Soát bài làm trên web: quét nhanh, ghi chú trên bài, soát mù, so 2 lượt, sức khỏe tool (thêm 2026-12-14, đặc tả 4 giai đoạn Châu dán)
- **Luật chung của 4 phần:** không gói npm; mọi giá trị vào HTML qua `h```, không SVG hay HTML thô từ bài làm hay ghi chú
  (chữ đặt bằng nút chữ, `<mark>` bọc bằng cách dời nút chữ); lõi tính toán không DOM, không tệp, không HTTP để test chạy
  thẳng: `lib/worklint.mjs`, `public/annotate.js`, `public/rundiff.js`, `lib/telemetry.mjs`.
- **GĐ1 · Xem bài trực quan, quét nhanh** (`lib/workview.mjs`, `lib/worklint.mjs`, `harness.js`):
  - ảnh png/jpg/webp/gif kiểm byte đầu (`imageMime`), `.svg` chỉ tải về; hình trong tệp Word (tối đa 20) thành lưới ảnh nhỏ.
    Đường dẫn: `GET /api/work/<id>/asset/<n>`, `/api/work/<id>/docx-media/<n>/<m>` (nosniff, `private, max-age=300`);
  - `GET /api/work/<id>` thêm `lint` (`lintWork`): ô lỗi Excel (#REF!…, tối đa 20 mẫu), công thức chưa có kết quả lưu,
    sheet hay tệp trống, chữ giữ chỗ (TODO, TBD…). Dải "Quét nhanh" trên bài: bấm một chip là mở tệp, sheet và ô đó;
  - sheet có nút chọn (cỡ, số ô lỗi màu đỏ), ô lọc dòng; ảnh thu phóng; PDF trong khung; "Mở rộng khung đọc" chia 50/50.
- **GĐ2 · Ghi chú trên bài và soát mù** (`public/annotate.js`, `harness.js` `mountWork`):
  - bôi đen ≥ 4 ký tự (hay chữ trong một ô bảng tính) thì hiện thanh ghi chú: 3 nhãn `sai_vat_ly`, `thieu`, `tot` và một câu.
    Ghi `state.annotations` (`POST /api/annotation`; `DELETE /api/annotation` cho người viết hay Châu). Vị trí lưu bằng
    `quote` + `prefix` + `suffix` (60 ký tự), ô bảng tính bằng `cellRef` dạng `<sheet>!<ô>`; mỗi lần vẽ tệp thì tô lại
    (`applyHighlightsToRoot`), đoạn không còn thấy thì danh sách nói rõ. Danh sách "Ghi chú gắn trên bài" nằm trên phần
    Nhận xét: Đi tới vị trí, Tạo phiếu lỗi (phiếu tự gắn `ticketId` vào ghi chú), Xóa (hỏi lại ngay trong dòng);
  - soát mù: bật ở đầu tab Bài làm & Soát hay ở dòng đầu bảng đọc bài (`localStorage['ple_blind_review']`, theo trình
    duyệt). Điểm ẩn tới khi người xem lưu "Đánh giá trước khi lật điểm" (`POST /api/blind-review`: 3 điều, 3 mức, mỗi
    người một bản cho mỗi lượt, `scoreAtReview` lấy từ mục lục gói) hay bấm "Mở điểm luôn" (chỉ trong lần mở trang).
    Lệch thì báo (`blindMismatch`): mức cao mà điểm < 0,5, mức thấp mà điểm ≥ 0,75;
  - ghi chú hay đánh giá soát mù cũng tính là "Đã soát" (`reviewedTasks` trong `progress.js`);
  - hai đường dẫn này luôn cần header `x-requested-with: ple`, cả ở máy; `by` lấy từ phiên đăng nhập (trên web), bài và
    điểm lấy từ mục lục gói, không lấy từ trang. DELETE chỉ mở cho `/api/annotation`.
- **GĐ3 · So 2 lượt** (`public/rundiff.js` thuần, trang `public/workdiff.js`): `#/bai/<bài>?tab=bai-lam&so=<A>,<B>`
  (`runPairHref`), nút "So sánh 2 lượt" trên danh sách lượt, "Quay lại xem 1 lượt". Hai ô chọn và nút đổi chỗ, 4 thẻ (điểm,
  thời gian và tiền, nội dung, bước làm), so từng dòng hai cột ("Chỉ hiện chỗ khác"), so từng ô bảng tính, so nhật ký
  (tool theo mức đổi, note trong prompt và note tự mở, cờ lỗi chỉ A, chỉ B, cả hai). Màn hẹp: mỗi dòng A rồi B, có chữ "A −",
  "B +". Dùng chung bộ nhớ bài làm (`workData`) và `logOfWork`.
- **GĐ4 · Sức khỏe Tool & Skill** (trang con thứ 5 của Harness & Tool, `#/harness?tab=suc-khoe`, `public/telemetry.js`):
  `GET /api/telemetry?disc=` (giữ trong RAM 2 phút, `fresh=1` tính lại) gọi `buildTelemetry` trên mọi bản tóm tắt log:
  note dùng và chưa từng được mở, bảng tool xếp được (lần gọi, lỗi, tỉ lệ lỗi, giây, lượt lỗi nhiều nhất), 4 cách làm so
  với điểm (n, TB, trung vị, "mẫu nhỏ" khi n < 5, kèm câu nói đây là tương quan).
  - Bước trong log không có tên tool: lệnh mang tên chữ đầu nếu nằm trong `ALLOWED_COMMANDS`, hay tên tool đội (`lenh`,
    `doi` trong `agent_tools`); còn lại là "khác". Không đường dẫn hay tham số nào ra khỏi máy chủ (test khóa). Tool loại
    `hermes` không tính là tool đội. Lỗi: bước ERROR hay mã thoát khác 0.
- Test: `tests/worklint.test.mjs`, `tests/annotate.test.mjs` (DOM giả nhỏ trong test), `tests/rundiff.test.mjs`,
  `tests/telemetry.test.mjs`, thêm vào `map.test.mjs`, `dossier.test.mjs`, `harness.test.mjs`.

## Gói dự án của thành viên (ô thả trên Bàn của tôi, thêm 2026-12-13, ý của Châu)
- Mục đích: mỗi thành viên giao dự án của mình cho đội theo **một cấu trúc chung**, để Châu tải về là nắm được ai làm gì.
- Luồng: thành viên bấm "Chép prompt đóng gói" (`PACK_PROMPT` trong `public/packs.js`), dán vào AI đang mở trong dự án của
  họ; AI tạo thư mục `ple-pack/` rồi nén thành **một tệp .zip** dưới 3 MB; thành viên thả zip vào ô trên Bàn của tôi.
- Cấu trúc gói `ple-pack/1`: `manifest.json` (`format`, `project`, `owner`, `made`, `summary`, `status`, `next[]`,
  `items[]` gồm `path`, `kind`, `what`, `run`), `TOM-TAT.md`, và bốn thư mục `tools/`, `skills/`, `tai-lieu/`, `ket-qua/`.
  `kind` là một trong `tool`, `skill`, `tai-lieu`, `ket-qua`, `khac`. Gói nằm ở gốc zip hay trong đúng một thư mục đều nhận.
- Máy chủ (`server.mjs`, `packRead`): quét như tool thành viên đăng (tệp khóa, `grader/`, `artifacts/`, chữ giống khóa), rồi
  kiểm cấu trúc. Sai thì trả 422 kèm danh sách việc cần sửa (trang hiện nguyên danh sách để dán cho AI); thiếu sót nhẹ
  (tệp ngoài bốn thư mục, tệp chưa có dòng trong `items`, dòng thiếu `what`) thì vẫn nhận và ghi vào `warnings`.
- Cùng người gửi lại cùng tên dự án thì thành **bản kế tiếp** của gói đó; giữ tệp của 5 bản trước (`PACK_KEEP`).
- Ai xem và tải: **cả đội** (Châu chốt 2026-12-13). Xóa: người gửi hoặc Châu. Dữ liệu: `state.packs`; tệp zip qua
  `BE.putFile`. Đường dẫn: `POST /api/pack`, `POST /api/pack-delete`, `GET /api/pack-file/<id>[?v=n]`, `GET /api/pack-doc/<id>`.
- Đổi cấu trúc gói thì đổi cùng lúc ba chỗ: `PACK_PROMPT`, `packRead`, `tests/packs.test.mjs`. Prompt không nêu tên bài nào.

## Phối hợp đội (thêm 2026-12-10, ý của Châu)
- **Nhận chạy bài** (trong Bộ chạy bài, tab "Đề & Chạy bài" của hồ sơ bài): nút "Tôi nhận chạy bài này" ghi `state.claims`
  (`POST /api/claim { task, action?: 'release' }`). Mỗi bài một người giữ trong 4 giờ (`CLAIM_HOURS`), nhận lại là gia
  hạn; người khác bấm thì được báo ai đang giữ (409). Người giữ hay Châu bỏ nhận được. Kỹ sư chỉ nhận bài ngành mình.
- **Dòng "Tiến độ đội"** đầu trang Lượt chạy, tính lại mỗi lần vẽ: số ngày tới hạn 05/01/2027, số bài có lượt Hermes hợp
  lệ, số bài kỹ sư đã soát (chấm cờ, đối chiếu, hay nhận xét ở bài làm), số bài đang có người chạy, tiền API đã đo so với
  300 USD credit (`spend` trong `/api/state`: cộng `usd` đo được của `run-metrics.json`, chưa đối chiếu hóa đơn).
- **Chuông** (`public/bell.js`, nút trên thanh trên): gom bốn thứ từ dữ liệu trang: ai nhắc `@Tên` mình, mục bị Châu trả
  lại, mục chờ Châu duyệt (chỉ Châu), gói harness mới. Dấu "đã xem" theo người, lưu ở máy chủ (`state.bellSeen`,
  `POST /api/bell-seen`), ghi khi mở bảng chuông. Lời nhắc `@Tên` giữ dấu đã đọc riêng của nó.
- **Kiểm nhẹ:** 2,5 phút một lần, khi thẻ đang hiện, trang hỏi `GET /api/pulse` (một mã ngắn, không có dữ liệu); mã đổi
  mới tải lại dữ liệu. Trang đang đọc chỉ vẽ lại khi là trang danh sách và không có gì đang gõ, đang chọn hay đang mở;
  còn lại chỉ đổi menu và chuông. Không thêm kênh đẩy, không thêm phòng chat.
- **Chốt mới nhất của đội:** Châu ghim tối đa 3 dòng, 400 ký tự (`POST /api/pin`), hiện đầu Bàn của tôi của mọi người.
- **Không làm:** phòng chat dài; nút chạy API trả tiền từ trình duyệt (dễ vượt trần tiền). Châu chốt 2026-12-10.
- **Trao đổi chung (Châu đổi ý 2026-12-16):** một khung trên Bàn của tôi để cả đội gửi tin, link, một tệp ≤ 3 MB, `@Tên` nhắc
  người, trả lời một tầng (`public/chat.js`, luật `lib/chat.mjs`, `POST /api/chat`, `/api/chat-delete`, `GET /api/chat-file/<id>`).
  Tin là dòng `state.comments` loại `team`, nên chuông và dấu đã đọc dùng chung; tệp kèm ở `BE.putFile`, chặn tệp khóa như ô tải tool.
  Vẫn không có kênh đẩy: tin mới đến qua lần kiểm 2,5 phút. Test: `tests/chat.test.mjs`.
- Test: `tests/team-flow.test.mjs`.

## Kéo kiến thức về harness (thêm 2026-12-10)
- Web chỉ xuất bản vào kho của mình. `tools/export-published.mjs --out <thư mục> [--version N] [--local]` ghi một phiên
  bản ra tệp thường kèm `manifest.json` (mã sha256 từng tệp); công cụ này từ chối ghi vào `skills/` hay `resources/` của
  dự án mẹ.
- Dự án mẹ kéo về bằng `python tools/pull_knowledge_web.py` (mặc định đọc kho của web qua `.env.vercel`; `--local` đọc
  `.data/` ở máy; `--dry-run` chỉ xem). Lệnh đó kiểm note bằng `check_skill_drafts.py`, cất bản cũ vào `_archive/`, ghi
  dấu `skills/_web-version.json`; `tools/pack_for_team.py` đọc dấu đó vào dòng gói.
- Trang in đúng lệnh cho nơi nó chạy (`pullCmd()` trong `core.js`: bản ở máy thêm `--local`).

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
- **Thử việc có ghi dữ liệu:** `node tools/try-server.mjs` (cấu hình `ple-workspace-try` trong
  `hackathon/.claude/launch.json`, cổng 5183) chạy máy chủ trên một bản sao tạm của `.data/` và bỏ mọi biến kho của web
  khỏi môi trường, nên `.data/` thật và kho trực tuyến không bị đụng.
- Máy chủ đọc danh sách tệp trong `public/` **lúc bật**: thêm tệp JS hay CSS mới thì phải bật lại máy chủ.
- **Máy chủ đọc từ dự án mẹ, chỉ đọc:**
  - `skills/*.md`;
  - `docs/tasks/_briefs/`: đề tóm tắt, **chỉ dùng ở máy chủ** để kiểm rò rỉ, không bao giờ gửi chữ hay tên tài liệu
    của đề xuống trình duyệt. Ngoại lệ (Châu đồng ý 2026-12-08), mỗi bài chỉ gửi:
    - `inputs`: số tài liệu đầu vào;
    - `outTypes`: đuôi tệp đầu ra được nhắc;
    - `outFrom`: lấy từ mục mô tả đầu ra hay từ phần hướng dẫn.

    Bài kiểm thử ở `tests/run-upload.test.mjs` khóa luật này: chỉ đúng các trường đó, chỉ đuôi tệp.

    Ngoại lệ thứ hai (2026-12-10, làm theo ý 1c của Châu "tab Tóm tắt đề & yêu cầu bên cạnh bài làm"; Châu đã nói
    2026-12-08 đề là công khai): `GET /api/task-brief/<bài>` gửi tên bài, tóm tắt, giới hạn, phần phải nộp, danh sách
    tài liệu đầu vào và nguyên văn đề của **một** bài, chỉ khi người đã đăng nhập mở bảng "Xem bài". `/api/state` vẫn
    không mang chữ của đề (`tests/team-flow.test.mjs` khóa). Chữ đề vẫn không vào kho GitHub.
  - `results/*/run-*/summary.json`: chỉ đọc điểm;
  - `team-web/prototype/data/*.json`: bản tóm tắt log do `hackathon/tools/run_digest.py` tạo (dòng thời gian, cờ lỗi,
    sổ tay agent, note đã đẩy và đã mở), và `catalog.json` (15 mã cờ, 6 lớp);
  - `agy-harness/harness.py` **không đọc**: luật chọn note (`notes_for`, `DISCIPLINE_WORDS`) được chép sang
    `server.mjs` (`routeFor`). Harness đổi luật thì phải chép lại; kiểm bằng cách so với `notes_pushed` của lượt thật.
- Nút "Kiểm máy chạy bài" (bàn của Học) chạy `wsl.exe … tools/queue_alive.sh` (chỉ đọc), chỉ khi bấm.
- **Máy chủ chỉ ghi vào `.data/` của folder này** (bản trên Vercel: chỉ ghi vào Redis, cùng các mục dưới đây):
  - `state.json`: bài học, tệp, nháp note, yêu cầu chạy thử; từ phiên 2 thêm `tickets` (phiếu lỗi), `verdicts` (kỹ sư
    chấm cờ D1, D2), `tests` (bằng chứng thử), `activity`, `harnessTodo`, `versions`, `engChecks` (đối chiếu kỹ sư theo
    lượt), `comments` (trao đổi, `@Tên` nhắc người); từ 2026-12-10 thêm `claims` (ai đang nhận chạy bài nào), `pin`
    (chốt Châu ghim), `bellSeen` (dấu đã xem chuông theo người), và `history` trong từng tool (các bản trước);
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
  `hackathon/tools/pull_knowledge_web.py` (viết 2026-12-10), do người chạy trên máy chạy bài; xem mục "Kéo kiến thức về
  harness".
- **Giao diện v6** (từ 2026-12-07): theo skill `/frontend-vip-chuyen-nghiep`; quy tắc ở `docs/DESIGN.md`.
  - Khung trang:
    - thanh bên `aside.side` gồm `#cmd-btn` và `#nav`;
    - thanh trên `.top` gồm `#crumb`, `#theme-btn` và `#as`;
    - thanh trạng thái `#statusbar`.
  - **Điện thoại và máy tính bảng dọc (≤ 860 px, thêm 2026-12-14, Châu: "trên điện thoại một bản dễ nhìn, dễ làm việc,
    vẫn đủ tính năng"; skill `giao-dien-dien-thoai`; chi tiết ở `docs/DESIGN.md`):**
    - thanh dưới `#tabbar` (4 chặng và "Thêm"), vẽ trong `paintNav` cùng huy hiệu;
    - thanh bên `#side` thành tấm "Thêm" (popover `auto`, `narrowMode` trong `ws.js`); Local, ?, Aa, sáng/tối, Xem như dời
      vào `#side-tools` và trả về thanh trên khi màn rộng lại; trang con vẫn ở dải tab `in-nav` của trang;
    - thanh trên một dòng: bước cuối của đường dẫn, nút tìm `#top-search`, chuông;
    - màn cảm ứng (`pointer: coarse`, cuối `ws.css`): ô nhập ≥ 16 px, nút ≥ 44 px;
    - một mốc 860 px cho CSS và JS; bài kiểm ở `tests/dossier.test.mjs`. Thêm tính năng mới thì phải có chỗ ở cả hai bố cục.
  - **Chỉnh giao diện (chỉ bản ở máy, thêm 2026-12-14, Châu: "đổi tên component, đổi công cụ trực tiếp trên web local"):**
    - nút bút chì `#tweak-btn` (ẩn trên bản trực tuyến); mã ở `public/tweaks.js`, lớp CSS `tw-*` cuối `ws.css`;
    - bật thì bấm vào phần nào là chọn phần đó (không mở link): đổi chữ (trang này hay mọi trang; "mọi trang" đổi cả cụm
      trong nhãn, tiêu đề ngắn ≤ 80 ký tự), ẩn, ghi chú cho Claude, "Phần tử cha"; cả web: màu nhấn, hệ số bo góc;
    - lưu ở `state.uiTweaks` qua `POST /api/ui-tweaks` (`cleanTweaks` trong `server.mjs` kiểm từng trường; bản trực tuyến
      trả 403); áp lại sau mỗi lần vẽ bằng `MutationObserver`; chữ mới đặt bằng `nodeValue`, không bao giờ là HTML;
    - đây là **lớp tạm**: nút "Chép yêu cầu cho Claude" chép prompt để Claude đưa thay đổi vào mã (NAV, view, token), rồi
      xóa danh sách. Khi Châu dán prompt đó: làm theo, chạy test, kiểm 1440 và 375 px, gửi danh sách rỗng, ghi HANDOFF;
    - thử có ghi dữ liệu: cấu hình `ple-workspace-try` trong `.claude/launch.json` của folder này (cổng 5184, bản sao tạm
      của `.data/`). Bài kiểm: `tests/tweaks.test.mjs`.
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
    - **Bộ chạy bài** (`#/bai/<bài>`, tab "Đề & Chạy bài"; trước 2026-12-10 là `#/luot?bai=<bài>`): thẻ **Bảng công khai** (Neon trên Hermes là harness đội dùng, so với agy;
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
  2. `node --test tests/*.mjs` trong Git Bash (19 tệp, 122 bài kiểm ngày 2026-12-14; Node 22 không nhận tên thư mục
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
4. **Script `pull_knowledge_web.py`:** đã viết 2026-12-10 (`hackathon/tools/pull_knowledge_web.py`, test
   `hackathon/tools/test_pull_knowledge_web.py`): kéo bản đã xuất bản về `skills/` và `resources/`, chạy bộ kiểm, ghi dấu
   phiên bản. Chưa kéo lần nào thật (web chưa xuất bản phiên bản nào). Còn mở ở phía harness (mục 3): `routing.py` chưa
   đẩy `lessons-<ngành>`, harness chưa chép `resources/` vào máy agent.

## Gọn lại web (2026-12-16, Châu yêu cầu): mục này thay các chỗ cũ ở trên nói khác
- **Thanh bên 5 chặng** (`NAV` trong `ws.js`): `01 · Tổng quan` (Bàn của tôi, Bảng việc) · `02 · Tài liệu` (các ngành luôn hiện bên dưới,
  địa chỉ `#/tai-lieu?nganh=<khóa>`, ô lọc ngành trên trang đi theo địa chỉ) · `03 · 29 bài dev` (29 bài dev, Bảng điểm & So sánh) ·
  `04 · Cải tiến` (Phiếu lỗi, Đơn & Duyệt) · `05 · Harness` (Tải harness, Run Insights).
- **Đã rời menu, dữ liệu và địa chỉ cũ vẫn mở được:** Bài học, Skill, Agent thấy gì. Không trang nào còn nút dẫn tới ba trang này, trừ dòng của
  một mục đã có (bài học đang chờ duyệt, note là đích của một đơn sửa). Hồ sơ bài còn 4 tab (bỏ "Agent thấy gì"; "Phiếu & Bài học" thành "Phiếu lỗi").
- **Trang Harness còn hai trang con.** "Tool của agent", "Tool và người chạy", "Sức khỏe Tool & Skill" đã gỡ khỏi trang (địa chỉ cũ về `#/harness`);
  "Bảng theo dõi lượt chạy" thành **Run Insights** (`#/harness?tab=run-insights`): trang chỉ đường tới web phân tích lượt chạy ở máy từng người
  (kho mã công khai `chau1912550/runinsights`, chỉ có mã), một nút Chép prompt. Đường API của các trang đã gỡ vẫn còn.
  - **Làm lại 2026-12-16 23:13** (Châu: "dán GitHub repo lên cho mọi người thấy, bảng là gì thêm detail, cách nhanh là chép prompt"):
    mã ở `public/runinsights.js` (harness.js chỉ import `tabRunInsights`), CSS `.ri-*` trong `ws.css` và bộ `.mo-*` (khung ảnh có
    thanh địa chỉ, chữ đặt cạnh ảnh, bước, tờ prompt). Thứ tự: thẻ GitHub + nút chính "Chép prompt cho agent" + 3 số + ảnh tổng
    quan; 4 phần "Bảng cho bạn thấy gì" mỗi phần một ảnh; 4 bước "Cách nhanh" + terminal lệnh agent chạy + tờ prompt; Tự làm; Dữ
    liệu ở lại máy bạn; 2 link bước tiếp.
  - **Ảnh** `public/kit/ri-*.webp` chỉ được chụp từ **dữ liệu mẫu** (`run-insights/tools/make_demo_data.py`, máy chủ `run-insights-demo`
    cổng 8797 trong `hackathon/.claude/launch.json`, rồi `node run-insights/tools/shoot_demo.mjs`). Không bao giờ chụp bảng thật:
    kho này công khai. `server.mjs` phục vụ `/kit/*.png|webp`. Test khóa: một nút chính, mỗi ảnh dùng một lần, không figcaption,
    prompt không tên bài, không khóa (`tests/harness.test.mjs`).
- **Kiểm cả đội có trùng harness không** (trên trang Tải harness; `public/harnesscheck.js`, luật zip dùng chung trình duyệt và máy chủ
  `public/hcrules.mjs` (đuôi .mjs để Node trên Vercel chắc chắn nạp dạng ESM), lõi không DOM `lib/harnesscheck.mjs`; đổi 2026-12-16 theo yêu cầu của Châu, bỏ manifest của Run Insights và chế độ "đa số"):
  - 5 thẻ, mỗi người một thẻ: tên, lúc gửi, số tệp, trạng thái so với bản gốc (Trùng / Lệch N tệp / Chưa gửi), danh sách tệp khác. Bản gốc là
    bản của Châu; ô "So với" đổi sang người khác. Nút "Chép prompt" cho AI agent trên máy nén thư mục harness thành `harness-<tên>.zip`.
  - Mỗi người kéo thả `.zip` thư mục harness vào thẻ của mình (Châu thả được cho mọi người). Trình duyệt đọc mục lục zip và từ chối ngay; máy
    chủ kiểm lại cùng luật: bỏ qua `.git/`, `__pycache__/`, `*.pyc`, `runs/`, `artifacts/`, `node_modules/`, tệp ẩn; từ chối cả gói nếu có
    `.env*`, `*.env`, `config.json`, `*.pem`, `*.key`, tên chứa secret/token/credential (nêu tên tệp), đường dẫn `..`; rồi dò khóa trong nội dung
    như tool đăng (`toolProblems`). Tối đa 3 MB zip, 2000 tệp, 40 MB giải nén, 8 MB một tệp. Thư mục gốc chung (`harness-x/`) được bỏ khỏi đường dẫn.
  - `POST /api/harness-zip` (`{ name, data: base64, for? }` hay `{ remove: true, for? }`; luôn cần `x-requested-with: ple`). Lưu ngoài `state`
    qua `BE.putFile`: `hc-zip-<mã>.zip` (zip đã lọc, chỉ tệp giữ lại) và `hc-meta-<mã>.json` (sha256 từng tệp; chữ đổi CRLF thành LF trước khi băm).
  - `GET /api/harness-check?base=<mã>` (mặc định `chau`) trả 5 dòng và câu kết luận. `GET /api/harness-file?member=<mã>&path=<đường dẫn>` trả
    một tệp trong zip đã lưu (chữ ≤ 256 KB; tệp nhị phân hay lớn hơn chỉ có mã băm); bấm tên tệp khác mở diff từng dòng (`diffLines`/`foldSame`
    của `public/rundiff.js`). Test: `tests/harness-check.test.mjs` (cổng 5721–5730).
- **Bảng điểm chỉ có lượt Hermes** (`/hermes/i` trên tên harness; luật thuần ở `public/teamruns.js`): gộp `GET /api/metrics` với lượt thành viên tải
  lên, chia theo bài, lọc theo ngành và tên bài. Thành viên thêm lượt ngay trên trang: Chép prompt → dán cho AI agent trên máy → agent tạo một
  tệp `.zip` (`<trace>.json` dạng `ple-run/1`, `summary.json`, tuỳ chọn thư mục `skills/`) → kéo vào ô thả. `/api/run-upload` từ chối gói
  không phải Hermes (422) và gói có tệp khóa; **ai trong đội cũng tải được lượt của bài bất kỳ** (bỏ luật chặn theo ngành). Lượt tải lên có
  điểm đo được thành một dòng của `scores()` dưới tên harness của nó, trừ khi `results/` đã có lượt đó (cùng bài, lệch dưới 6 phút).
- **So sánh phiên bản:** chỉ mốc Hermes; ba ô chọn thành dải nút lọc (mốc cũ, mốc mới, cách lấy điểm), thêm lọc ngành và nút "Bỏ lượt lỗi
  harness"; sáu ô số thành một câu tóm tắt. Bảng công khai của ple-bench giữ nguyên, chỉ bỏ phần đội so với gói Antigravity.
- Test: `node --test tests/*.mjs` (147 bài; Node 22 không nhận tên thư mục trần). Bài mới: `tests/harness-check.test.mjs`.

## Tiếng Anh cho cả web (2026-12-17, Châu: "dịch cả web", nút trên thanh đầu trang)
- Nút **EN / VI** (`#lang-btn` trong `public/index.html`, trước nút "?") lưu lựa chọn ở localStorage `ple.lang` rồi tải lại trang.
- Lớp dịch `public/i18n.js`: khi bật English, sau mỗi lần vẽ (MutationObserver) thay chữ giao diện bằng tiếng Anh theo
  `public/i18n-en.json` (`exact` câu nguyên, `patterns` câu có `{n}`, `pieces` mảnh của template). Không view nào phải sửa.
  Câu bị link hay nút thuật ngữ cắt giữa được dịch nguyên câu, link giữ chỗ. Không dịch: code, pre, textarea,
  `[data-no-i18n]`; chữ người viết (note, bình luận, đề) không có trong từ điển nên giữ nguyên. Khớp mẫu mà phần còn
  lại là tiếng Việt lạ thì bỏ (không bao giờ ra câu nửa Anh nửa Việt).
- **Thêm hay sửa chữ trên web thì chạy lại**: `node tools/i18n-extract.mjs` (cần TypeScript, mặc định lấy ở
  `../run-insights/frontend`), dịch các câu trong `tools/i18n/todo.json` thành `{ "vi": "en" }`, rồi
  `node tools/i18n-merge.mjs <tệp>`. `tests/i18n.test.mjs` báo lỗi khi hơn 3% chữ trong mã chưa có tiếng Anh.
- Trang Run Insights tự viết hai thứ tiếng (`TEXT` trong `runinsights.js`, đọc `lang()` của i18n.js), có `data-no-i18n`.
- Đo ngày 2026-12-17 trên 11 trang ở chế độ English: 99% đoạn chữ đã tiếng Anh (26/2.691 còn tiếng Việt, phần lớn là ghi chú
  thành viên viết).

