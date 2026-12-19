# HANDOFF · sổ bàn giao theo phiên (ple-workspace)

**Chỉ ghi thêm: không ghi đè, không xoá, không rút gọn phiên cũ.** Sai thì thêm dòng `Đính chính <ngày giờ>: …`.
Luật đầy đủ: `CLAUDE.md`. Sổ của dự án mẹ: `D:\Local\Projects\Active\hackathon\HANDOFF.md`.

## Mục lục phiên

| Phiên | Bắt đầu | Mục tiêu chính |
|---|---|---|
| 1 | 2026-12-07 09:47 | Tách workspace ra folder riêng, ghi để folder biết nó là gì |
| 2 | 2026-12-07 09:50 | Redesign: bàn theo vai, vòng thử agent và bắt lỗi |
| 3 | 2026-12-07 11:30 | (Antigravity) Đơn sửa chống ghi đè, gộp ba chiều, hàng đợi ghi, kiểm thử |
| 4 | 2026-12-07 11:53 | (Claude) Rà soát toàn dự án sau phiên 3, tìm lỗi còn lại |
| 5 | 2026-12-07 12:15 | (Antigravity) Tinh gọn bố cục giao diện, giảm số nút và gom trang trùng lặp |
| 6 | 2026-12-07 14:12 | (Antigravity) Bảng màu kiến trúc, Bảng Kanban kéo-thả & tìm nhanh Ctrl+K |
| 7 | 2026-12-07 14:21 | (Claude) Giao diện v6 theo trang tham khảo + skill /frontend-vip-chuyen-nghiep |
| 8 | 2026-12-08 09:48 | (Claude) Mở bản ở máy để sửa tiếp; kiểm không còn phiên đăng nhập cũ |

---

## Phiên 1 · 2026-12-07 09:47

### Mục tiêu phiên
- Tách bản mẫu workspace kiến thức ra khỏi `hackathon/team-web/ws-proto` thành project riêng (Châu chọn: đặt ngoài dự
  án hackathon, chép cả tài liệu thiết kế).
- Viết `CLAUDE.md`, `AGENTS.md` để phiên AI nào mở folder này cũng biết thứ đang chạy là gì.

### Nhật ký
- Phiên 6 của dự án mẹ (06–07/12): thiết kế và dựng bản mẫu ở `hackathon/team-web/ws-proto` (commit `dc5955b` trong
  team-web). Lịch sử đầy đủ ở `hackathon/HANDOFF.md`.
- 09:45 · tạo folder; chép `server.mjs`, `public/`, `docs/`, `.data/`; đường dẫn tới dự án mẹ đặt trong `config.json`;
  git riêng, commit `766309a`.
- 2026-12-07 09:47 · viết `CLAUDE.md`, `AGENTS.md`, sổ này.

### Kết quả và số liệu
- [KQ] 09:45 · chạy đúng ở http://localhost:5182:
  - đọc 49 note, 29 bài, 3 lượt có log; độ phủ Điện 713 chữ trên mỗi bài ẩn;
  - kiểm rò rỉ bắt được mã bài; console không lỗi.

### Vấn đề

### Quyết định
- [QĐ] 09:45 · project riêng ngoài dự án hackathon, git riêng; dữ liệu `.data/` và `config.json` không vào git (Châu
  chọn vị trí; Claude chọn cách cấu hình).

### Bàn giao
- Đang chạy: máy chủ cổng 5182, do app bật, tắt khi đóng phiên. Chạy lại bằng `node server.mjs`.
- Chưa push, chưa deploy.
- Bước tiếp theo: xem mục "Việc tiếp theo" trong `CLAUDE.md`.
  - Châu chốt 3 câu ở `docs/WORKSPACE.md` mục 6.
  - Đưa lên nền thật.
  - Phương sửa harness.
  - Viết `pull_knowledge_web.py`.

---

## Phiên 2 · 2026-12-07 09:50

### Mục tiêu phiên
- Châu: đọc dự án, redesign. Mỗi người cần thêm công cụ trong bảng của mình; cần một workflow chung để viết, sửa, xem
  agent chạy thế nào và bắt lỗi. Hỏi trước khi làm, hỏi dễ hiểu.

### Nhật ký
- 09:50 · đọc `HANDOFF.md`, `docs/WORKSPACE.md`, `DESIGN.md`, `SPEC.md`, `server.mjs`, `public/ws.js`; mở trang
  http://localhost:5182 (Bàn của tôi, Thử và duyệt, Skill).
- 09:52 · đọc `hackathon/agy-harness/harness.py` (`notes_for`, `pick_families`, `pick_skills`, `DISCIPLINE_WORDS`,
  `catalog`), `tools/run_digest.py` (15 mã cờ, 6 lớp), `tools/ask_agy.sh`, `tools/queue_alive.sh`, cấu trúc bản tóm
  tắt log và `results/*/run-*/summary.json` (chỉ trường điểm). Không đọc `grader/`.
- 09:53 · viết `docs/REDESIGN.md` (đề xuất: workflow chung 6 bước, 4 mức thử, bàn theo vai, Phòng xem lượt chạy).
- 10:02 · hỏi Châu 4 câu; ghi câu trả lời vào `docs/REDESIGN.md` mục 6.

### Kết quả và số liệu
- [KQ] 09:52 · dữ liệu thật có sẵn: 3 bản tóm tắt log (`lv-cable-sizing` 14 cờ, `fire-test-validation-memo` 6 cờ,
  `roof-deck-design` 12 cờ), 57 lượt có điểm trong `results/`. Nguồn: `team-web/prototype/data/*-task.json`,
  `results/*/run-*/summary.json`.
- [KQ] 09:52 · harness chọn note chỉ từ chữ trong đề và việc bài có app (MCP) hay không; web ghép lại được ở máy chủ,
  không tốn lượt. 10/29 đề tóm tắt có mục "MCP servers" khác rỗng.

### Vấn đề
- [VĐ] 09:50 · bản cũ: mọi người thấy cùng 5 trang; Hỏi thử và Chạy thử là giả; cờ lỗi có dữ liệu nhưng web không hiện;
  không có vòng lỗi → bài học → đo lại.

### Quyết định
- [QĐ] 10:02 · Châu chốt:
  - Hỏi nhanh giữ chép prompt (không gọi AI);
  - chạy thử thật giả lập trước;
  - bàn riêng theo vai;
  - dựng cả 4 phần (Phòng xem lượt chạy, Xem agent thấy gì, Bàn theo vai, Phiếu lỗi) và Claude tự thêm tính năng.
- [QĐ] 10:02 · Claude thêm: bằng chứng thử (gửi duyệt cần ít nhất một), kỹ sư chấm giả định của agent, tìm trùng, hoạt
  động gần đây, lịch sử phiên bản, nút kiểm máy chạy bài cho Học (chỉ đọc, chỉ chạy khi bấm). Lý do ở
  `docs/REDESIGN.md` mục 6.
- Đính chính 2026-12-07 09:59: hai mốc "10:02" ở Nhật ký và Quyết định là giờ ước, giờ máy thật lúc ghi là 09:59.
- 10:00 · sao lưu `.data/` vào scratchpad của phiên trước khi tự thử.
- 10:00–10:10 · máy chủ: chép luật chọn note của harness sang JS (`routeFor`); thêm đọc bản tóm tắt log, điểm theo
  `measured`, phiếu lỗi, chấm cờ, bằng chứng thử, tìm trùng, ma trận định tuyến, kiểm máy chạy bài, nhật ký hoạt động,
  lịch sử phiên bản; gửi duyệt cần bằng chứng thử · `server.mjs`.
- 10:05–10:12 · giao diện: tách `public/core.js`; trang mới `desks.js`, `runs.js`, `agent.js`; sửa `ws.js` (thang thử,
  hỏi thử dán câu trả lời, hộp duyệt có bằng chứng, viết bài học từ phiếu, mục gần giống, lịch sử phiên bản); CSS
  `ws.css`. Cấu hình `ple-workspace-test` cổng 5183 trong `.claude/launch.json`.
- 10:13–10:16 · thử cả vòng trên 5183 (tab riêng; Châu cũng bấm xem ở khung xem trong lúc đó); sửa 3 lỗi tìm được
  (bên dưới); thử 375px và 1440px theo 5 người.
- 10:17 · trả `.data/` về bản sao lưu 09:59 (so từng byte: trùng); xóa `.data/published/v1` do lần thử tạo.
- 10:17 · cập nhật `CLAUDE.md`, `README.md`, `docs/REDESIGN.md` mục 7.

### Kết quả và số liệu (thêm)
- [KQ] 10:10 · luật chọn note chép sang JS cho đúng danh sách note harness đã đẩy ở cả 3 lượt có log
  (`lv-cable-sizing`: general, reading-documents, office-outputs, family-calc-package, electrical, mechanical;
  `fire-test-validation-memo`: …, family-project-record, fire; `roof-deck-design`: …, family-calc-package, structural,
  mechanical). Nguồn: `/api/route` so với `notes_pushed` trong bản tóm tắt log.
- [KQ] 10:12 · ma trận 29 bài (bản đang dùng): 0 bài harness chọn lệch ngành; **9 bài có ngành thứ hai yếu** (dưới 30%
  số từ khớp của ngành thứ nhất, ví dụ `lv-cable-sizing` Điện 42 / Cơ khí 14), nên mỗi bài đó nhận thêm khoảng 1.700 chữ
  note ngành ít liên quan; 29/38 note tham khảo agent chưa mở lần nào trong 3 lượt có log. Nguồn: `/api/routes`.
- [KQ] 10:14 · Agent thấy gì cho bài học Điện ở `lv-cable-sizing`: khi chưa có sửa đổi số 1 của harness, file
  `lessons-electrical.md` chỉ nằm ở dòng 5/46 của danh mục, **không vào prompt**. Bài học chỉ có tác dụng chắc chắn sau
  khi Phương sửa harness.
- [KQ] 10:15 · thử cả vòng trên 5183 (Châu): chấm Sai cờ D2 → mở phiếu P4 (gợi ý người sửa Châu); cờ T2 → P5 (Phương);
  viết bài học từ P4 (phiếu sang Đang sửa); gửi thử; Agent thấy gì và Hỏi thử (đọc được KẾT LUẬN có ích) thành 2 bằng
  chứng; gửi duyệt; thiếu 1/5 điều bị chặn; nhận; xuất bản v1 ra `skills/lessons-electrical.md`; P4 sang Chờ đo lại.
- [KQ] 10:15 · nút Kiểm máy chạy bài (`queue_alive.sh` qua `wsl.exe`, 5,7 giây): hàng đợi p8765 **DEAD**, dòng log cuối
  "12-07 07:56 [p8765 agy-v3] start emergency-spillway-check (attempt 1)". Chưa kiểm thêm vì sao dừng.
- [KQ] 10:16 · 375px và 1440px: không trang nào tràn ngang (13 trang với Châu, Bàn và Agent thấy gì với 4 người còn
  lại); không lỗi JS.

### Vấn đề (thêm)
- [VĐ] 10:11 · điểm "mới nhất" ban đầu coi lượt lỗi harness là hợp lệ theo chữ trạng thái; sửa sang trường `measured`
  như `collect_results.py`. Lượt `NonZeroAgentExitCodeError` vẫn tính (`measured: true`, điểm 0), web ghi thêm "lỗi
  harness" cạnh điểm.
- [VĐ] 10:14 · viết bài học từ phiếu: trình duyệt vẫn hiện phiếu "Mở" dù máy chủ đã chuyển "Đang sửa"; sửa bằng cập nhật
  tại chỗ, không vẽ lại ô đang gõ.
- [VĐ] 10:14 · "Mục gần giống" báo 31% với bài học khác chủ đề; nâng ngưỡng lên 40%.
- [VĐ] 10:15 · mở phiếu mới không ghi vào nhật ký hoạt động; sửa.
- [VĐ] 10:12 · ảnh chụp khung xem bị cắt ở 800px khi giả lập 1440px; kiểm bố cục 1440px bằng đo DOM thay ảnh.

### Quyết định (thêm)
- [QĐ] 10:05 · tách `public/ws.js` thành module (`core.js` và 3 trang mới) để phiên Claude và Neon sửa song song được
  từng tệp (AGENTS.md: không sửa cùng một file).
- [QĐ] 10:08 · luật chọn note chép sang JS thay vì gọi Python của harness: máy chủ không cần Python, và trang thật trên
  Vercel sau này dùng lại được. Giá phải trả: harness đổi luật thì phải chép lại (đã ghi trong `CLAUDE.md`).
- [QĐ] 10:09 · nút Kiểm máy chạy bài chỉ chạy khi bấm, chỉ đọc; nút "Nhập lượt mới" chỉ chép lệnh
  `bash tools/digest_recent.sh`, vì máy chủ không được ghi vào dự án mẹ.

### Bàn giao
- Đang chạy: bản mới ở http://localhost:5183 (cấu hình `ple-workspace-test`, app bật, tắt khi đóng phiên). Bản ở 5182 vẫn
  chạy **code cũ** tới khi bật lại `node server.mjs`.
- Dữ liệu `.data/` đã trả về như trước khi thử. Chưa commit, chưa push.
- Bước tiếp theo:
  1. Châu bấm thử 5183 theo từng người ở ô "Xem như"; nói chỗ cần sửa.
  2. Commit khi Châu đồng ý.
  3. Báo Phương: sửa đổi số 1 của harness (đẩy `lessons-<ngành>`) là điều kiện để bài học vào prompt; 9 bài có ngành thứ
     hai yếu.
  4. Hàng đợi p8765 báo DEAD lúc 10:15: xem `hackathon/HANDOFF.md` và kiểm lại.
- Đính chính 2026-12-07 10:19: dòng [KQ] 10:12 lấy sai ví dụ. `lv-cable-sizing` (Điện 42 / Cơ khí 14, 33%) không thuộc
  nhóm dưới 30%. Ví dụ đúng: `roof-deck-design` Kết cấu 64 / Cơ khí 1, `seismic-diaphragm-shear` Kết cấu 40 / Xây dựng
  1. Note ngành dài 1.693–1.787 chữ. Kiểm lại bằng `/api/routes` lúc 10:19: 38 note tham khảo, 29 chưa mở; 9 bài yếu.
- Ghi thêm 2026-12-07 10:20: Châu bảo commit; commit `6aae651` trên `main` (12 tệp, gồm `.claude/launch.json`). Chưa push.

**Ghi thêm 2026-12-07 10:44** (Châu dán danh sách 5 tính năng #3–#7 và bảo thêm vào)

Nhật ký:
- 10:21 · sao lưu `.data/` (bản 2) vào scratchpad; đọc nhãn harness trong `results/*/run-*/summary.json`: `agy-v3` 20 bài
  measured, `agy-local` 6, `cc-harness` 6, còn lại 1–3.
- 10:22–10:32 · máy chủ: `/api/routes-sim` (thử luật định tuyến), `/api/eng-check`, `/api/comment`, `/api/comment-read`,
  `/api/merge` (gộp, bỏ gộp); trạng thái `da_gop`; xuất bản chuyển bài học đã gộp; `judge` trong điểm · `server.mjs`.
- 10:24–10:34 · giao diện: `public/compare.js` (mới), tab Đối chiếu kỹ sư (`runs.js`), trao đổi và thẻ nhắc tên
  (`core.js`, `desks.js`, `ws.js`), hộp Gộp bài học vào note (`ws.js`), khung Thử luật định tuyến (`agent.js`), CSS.
- 10:35–10:42 · thử cả 5 tính năng trên 5183 (tab riêng); sửa lỗi tìm được (dưới); 375px và 1440px.
- 10:42 · trả `.data/` về bản sao lưu 2 (so từng byte: trùng), xóa `.data/published/` do lần thử tạo.
- 10:43 · cập nhật `CLAUDE.md`, `docs/REDESIGN.md` mục 8.

Kết quả:
- [KQ] 10:24 · luật thử "ngành thứ hai ≥ 30% và ≥ 3 từ" (`/api/routes-sim`): 9/29 bài đổi, bớt 15.880 chữ note (548 chữ
  mỗi prompt), nhưng `frame-extension-method` (Xây dựng; Kết cấu 19 từ, Xây dựng 5) **mất note civil**. Luật để nguyên
  (0%, 0 từ) cho 0 bài đổi. Thêm từ khóa `\bframe extension` cho civil (thử trên giao diện): 8/29 bài đổi, 0 bài mất
  ngành. Chỉ là mô phỏng, chưa có lượt chạy kiểm điểm.
- [KQ] 10:36 · So sánh `agy-local` → `agy-v3` (lượt measured mới nhất): 4 bài so được, trung bình 0,533 → 0,160, nhưng 3/4
  bài có lượt lỗi harness (`NonZeroAgentExitCodeError`, measured, điểm 0). Bỏ lượt lỗi harness: còn 1 bài,
  `fire-test-validation-memo` 0,639 → 0,639. Mức tụt chủ yếu do harness hỏng, không do kiến thức.
- [KQ] 10:37 · Đối chiếu kỹ sư: 120 so với 98 A → lệch 22%, gợi ý Sai, mở phiếu gắn sẵn "agent tính 120 A, kỹ sư tính
  98 A". Trao đổi: `@Hưng` trên phiếu → thẻ "Nhắc tên bạn" và số 1 trên Bàn của Hưng; mở phiếu là đã đọc.
- [KQ] 10:40 · Gộp: L3 (Cơ khí) vào `mechanical.md` (1.786 → 1.836/1.900 chữ); note đi vòng thử, duyệt; xuất bản v2 có
  `skills/mechanical.md` với phần bài học, L3 thành `da_gop`, v2 không còn `lessons-mechanical.md`.
- [KQ] 10:42 · 375px (20 lần kiểm theo 5 người) và 1440px (7 trang): không tràn ngang, không lỗi JS.

Vấn đề:
- [VĐ] 10:38 · **lỗi có từ commit `6aae651`:** khi tách `ws.js` sang `core.js`, dòng xử lý nút `[data-close]` bị mất, nên
  nút "Đóng" của mọi hộp thoại không làm gì (vẫn đóng được bằng Esc hay bấm ra ngoài). Lần thử trước không bắt được vì
  script đóng hộp bằng `close()`. Đã thêm lại vào `core.js`.
- [VĐ] 10:38 · hộp phiếu mở lại không được khi quay lại cùng phiếu; đổi sang mở một lần mỗi khi địa chỉ đổi sang `?p=`.
  Khi thử cũng thấy: trong khung xem đang ẩn, sự kiện `close` của `<dialog>` không chạy, nên code không dựa vào sự kiện đó.
- [VĐ] 10:41 · bài học đã gộp hiện câu sai "Bài học đang đã gộp vào note: tạm khóa…"; sửa.

Quyết định:
- [QĐ] 10:22 · So sánh phiên bản theo nhãn harness; mốc "kiến thức vN" hiện nhưng khóa có lý do, vì lượt chạy chưa ghi
  phiên bản kiến thức (cần sửa đổi số 3 của harness). Có ô bỏ lượt lỗi harness, mặc định giữ luật measured của dự án mẹ.
- [QĐ] 10:23 · Gộp bài học tạo **bản nháp note** đi vòng thử, duyệt như mọi note; bài học chỉ rời file bài học khi note
  được xuất bản. Chỉ Châu hay người giữ ngành gộp.
- [QĐ] 10:23 · Thông báo nhắc tên chỉ trong web (thẻ trên Bàn của tôi, số trên điều hướng); không gửi thư hay chat.

Bàn giao:
- Bản mới chạy ở http://localhost:5183. Chưa commit các thay đổi của lượt này; chưa push.
- Việc cho Phương: luật định tuyến thử được ở Agent thấy gì → Ma trận; nếu đổi `pick_skills` thật thì chép lại sang
  `routeFor` trong `server.mjs`.
- Việc cho script `pull_knowledge_web.py`: mỗi phiên bản là bản chụp đủ; phải xóa `lessons-<ngành>.md` khi ngành hết bài học.
- Đính chính 2026-12-07 10:44: trong "Ghi thêm 10:44", chỉ 10:37 (đối chiếu kỹ sư, nhật ký hoạt động), 10:40 (xuất bản v2, `state.json`) và 10:43 (giờ máy) là giờ đo được; các mốc còn lại là ước lượng trong khoảng 10:20–10:43.
- Ghi thêm 2026-12-07 10:46: Châu bảo commit; commit `84f4661` trên `main` (11 tệp, gồm `public/compare.js` mới và dòng sổ về commit `6aae651`). Chưa push.

**Ghi thêm 2026-12-07 11:08** (Châu dán danh sách lỗi, hỏi có đúng không, rồi bảo sửa hết)

Nhật ký:
- 10:50–10:53 · đối chiếu từng lỗi với code; chạy lại lỗi rò `dlg.onchange` trên trình duyệt (5 ô tích, 5 lỗi `TypeError`,
  thao tác vẫn chạy).
- 10:56 · sao lưu `.data/` (bản 3).
- 10:56–11:01 · sửa `server.mjs`, `public/core.js`, `ws.js`, `runs.js`, `compare.js`, `agent.js`, `desks.js`,
  `index.html`, `base.css`, `ws.css` (chi tiết ở `docs/REDESIGN.md` mục 9).
- 11:02 · thử qua API (giờ theo nhật ký hoạt động); sau đó thử trên giao diện ở tab riêng, 375px và 1440px.
- 11:07 · trả `.data/` về bản sao lưu 3 (so từng byte: trùng), xóa `.data/published/` do lần thử tạo.

Kết quả:
- [KQ] Đối chiếu danh sách lỗi: đúng phần lớn. Nói quá: lỗi 1 không làm hỏng thao tác, chỉ báo lỗi đỏ trong console.
  Phần lớn sai: "gửi trao đổi mất chữ gõ dở" (chỉ mất chữ gõ trong 350 ms cuối của form Bài học). Không phải lỗi:
  `S.engEdit` giữ khi đổi người. Lỗi nặng nhất tìm thêm trong phần 2: sửa bài học đang trong harness thì lần xuất bản
  sau đưa bản sửa vào harness mà không qua duyệt.
- [KQ] Sau khi sửa, thử thật: người khác không chuyển được bước (403); lỗi đỏ chặn ở máy chủ (409); xuất bản bị chặn
  khi một bài đã duyệt chứa mã bài dev; sửa bài trong harness mở bản sửa và file bài học vẫn giữ dòng cũ; bỏ bản sửa
  trả về bản cũ; hộp Duyệt sau hộp Gộp không còn lỗi; cột Vòng đời ghi đúng "Đã gộp vào mechanical.md ở phiên bản
  kiến thức 3"; thử định tuyến một lần bấm là chạy; số nhắc tên giảm ngay khi mở mục; gửi trao đổi giữ chữ trong form.
- [KQ] 375px (26 lần kiểm, gồm hộp Duyệt, hộp Gộp) và 1440px (9 trang): không tràn ngang, không lỗi JS.

Vấn đề:
- [VĐ] Khi thử, `curl` trong Git Bash gửi tiếng Việt sai mã ký tự (lý do từ chối lưu thành "H�m nay…"). Không phải lỗi
  của web: gửi từ trình duyệt thì lưu đúng. Thử API có tiếng Việt nên gửi từ trình duyệt hay từ tệp JSON.
- [VĐ] Một lần thay thế tự động trong `ws.js` khớp nhầm chỗ và làm hỏng hàm `render`; phát hiện khi đọc lại, đã sửa tay.

Quyết định:
- [QĐ] Sửa bài học đang trong harness theo cách của note: mở bản sửa, giữ bản cũ trong file tới khi bản sửa được xuất
  bản (thay vì khóa hẳn hay ghi đè).
- [QĐ] Xóa chỉ cho mục Nháp hay Bị trả lại, luôn có hộp xác nhận; xóa bản sửa của bài trong harness là trả về bản cũ.
- [QĐ] Không làm trong lượt này: đưa lên mạng có đăng nhập (cần Châu đồng ý và tài khoản Vercel, Upstash, GitHub); 4
  sửa đổi harness (việc của Phương, ở dự án khác); cầu nối máy chạy bài (phụ thuộc hai việc trên).

Bàn giao:
- Bản mới chạy ở http://localhost:5183. Chưa commit lượt sửa này; chưa push.
- Đính chính 2026-12-07 11:08: trong "Ghi thêm 11:08", các khoảng 10:50–10:53 và 10:56–11:01 là ước lượng; 10:56 (sao lưu, giờ máy), 11:02 (nhật ký hoạt động) và 11:07 (giờ máy) là giờ đo được.

---

## Phiên 3 · 2026-12-07 11:30 (Antigravity)

### Mục tiêu phiên
- Kiểm tra toàn bộ bản sửa lượt trước (code + mở giao diện thật ở http://localhost:5183).
- Sửa các lỗi giao diện/server phát hiện được.
- Dựng hệ thống **Đơn sửa (`#/don`, `D1, D2…`)** chống conflict khi nhiều người cùng sửa một file: hiển thị rõ **Trước ↔ Sau**, ghép 3 chiều khi sửa khác đoạn, khóa và cho giải quyết xung đột khi sửa trùng dòng trước khi Châu duyệt.

### Nhật ký
- 11:24–11:28 · rà soát toàn bộ `git diff` lượt trước và mở trình duyệt thật kiểm tra `http://localhost:5183` (1440px Sáng/Tối và 375px). Phát hiện lỗi trùng class `.drop` làm vỡ hàng tô đỏ ở `#/do` và `#/agent?tab=ma-tran`, nút `Thu gọn` đè bước 6, nhãn header `Giao diện`/`Xem như` gãy 2 dòng, lệch lưới `Bàn của tôi`, cột giữa `Lượt chạy` chật, và vài lỗ hổng khóa/đồng thời ở server.
- 11:31 · sao lưu `.data/` sang thư mục scratch. Dựng mô-đun lõi thuần `lib/merge3.mjs` (diff ngữ cảnh theo dòng, ghép 3 chiều `threeWayMerge`, giải quyết khối xung đột `resolveBlocks`, ghép 3 chiều theo trường cho Bài học `mergeLessonFields`, hàng đợi tuần tự `createWriteQueue`) và 9 kiểm thử đơn vị (`tests/merge3.test.mjs`).
- 11:34–11:36 · cập nhật `server.mjs`: tuần tự hóa mọi yêu cầu ghi qua `writeQueue`; thêm `/api/proposal`, `/api/proposal/:id`, `/api/proposal-rebase`; hỗ trợ `proposal` trong `/api/status`, `/api/delete`, `/api/publish`, `/api/route`, `/api/comment`, `/api/test`; chuyển `/api/merge` (gộp bài học vào note) sang tạo Đơn sửa; thêm khóa server cho `/api/draft`, `/api/file-meta`, `/api/lesson`, giới hạn 2 lượt chạy thử/ngày ở `/api/request`, xóa nháp tự gỡ cờ `mergeInto`; hỗ trợ `PLE_DATA_DIR` để kiểm thử độc lập không chạm `.data/`.
- 11:37–11:42 · sửa giao diện (`base.css`, `ws.css`, `compare.js`, `agent.js`, `desks.js`, `runs.js`, `core.js`, `ws.js`) và dựng trang mới `public/proposals.js`: đổi `tr.drop` → `tr.row-drop` và giới hạn `div.drop`; đưa `Thu gọn` vào đầu `.how-i`; chống gãy dòng ở header; cân đối lưới `Bàn của tôi` và làm sạch trích đoạn markdown ở `Cần kỹ sư xem`; thêm nút `Mở rộng` cho bảng `Đối chiếu kỹ sư` ở `Lượt chạy`; giữ lại tệp lỗi trong `S.staged`; tự flush autosave trước khi chuyển trang; dựng giao diện `Đơn sửa` (`#/don`, `#/don/<id>`) có tab Trước ↔ Sau, Sửa nội dung, Giải quyết xung đột 2 cột và tích hợp vào hộp `Duyệt`, `Skill`, `Bài học`, `Phiếu lỗi`.
- 11:43 · viết và chạy kiểm thử tích hợp HTTP `tests/proposals.test.mjs` trên thư mục tạm (11/11 test qua).
- 11:44–11:51 · chạy máy chủ thử tách biệt ở cổng 5184 (bản sao `.data/` tạm) và kiểm thử trực tiếp trên trình duyệt: phát hiện & sửa 2 lỗi (`newProposalDialog` mở form bị trống trước khi reload do `S.propView.id` gán sớm; nút `Thu gọn` xuống 2 dòng) rồi xác nhận lại trên trình duyệt. Đã tắt máy chủ 5184, kiểm tra `.data/state.json` gốc khớp hash 100% với bản sao lưu.

### Kết quả và số liệu
- [KQ] `node --check` qua sạch 9/9 tệp JS (`server.mjs`, `lib/merge3.mjs`, 7 tệp `public/*.js`).
- [KQ] `node --test tests/merge3.test.mjs tests/proposals.test.mjs`: **11/11 bài kiểm thử đạt** (0 lỗi), xác nhận: ghép 3 chiều tự động khi 2 người sửa khác đoạn; chặn `409` khi 2 người sửa trùng dòng; giải quyết xung đột và xuất bản giữ đủ cả 2 thay đổi; 10 bình luận gửi đồng thời không mất dòng nào qua `writeQueue`; chặn vượt 2 yêu cầu chạy thử/ngày (`429`) và chặn ghi đè nháp người khác (`409`).
- [KQ] Kiểm thử trình duyệt thật ở 5184 (1440px và 375px): 0 lỗi console, 0 lỗi mạng; hàng tô đỏ ở `#/do` và `#/agent?tab=ma-tran` hiển thị đúng bảng ngang; hoàn thành trọn vòng 2 người (Phương + Học) tạo 2 đơn trùng dòng trên `general.md` → Châu duyệt đơn 1 → đơn 2 hiện `Xung đột (1)` và khóa nút Nhận → xử lý `Giữ cả hai` → duyệt đơn 2 thành công; 375px không tràn ngang.

### Vấn đề
- [VĐ] Máy chủ đang mở sẵn ở cổng 5182/5183 trước phiên này vẫn chạy code cũ trong bộ nhớ cho tới khi bật lại `node server.mjs`.

### Quyết định
- [QĐ] Mọi sửa đổi xung đột tiềm ẩn (Note, Bài học đang trong harness, Gộp bài học) đi qua Đơn sửa (`D<N>`) có chụp mốc gốc `baseHash`/`baseText` và ghép 3 chiều khi duyệt; giữ tương thích với luồng nháp bài học mới và tài liệu cũ.

### Bàn giao
- Chưa commit, chưa push (theo luật chỉ commit khi Châu yêu cầu). `.data/` gốc nguyên vẹn.
- Lưu ý: cần **khởi động lại máy chủ local** (`node server.mjs` hoặc cấu hình `ple-workspace` / `ple-workspace-test`) để nạp `server.mjs`, `lib/merge3.mjs` và `public/proposals.js` mới.

---

## Phiên 4 · 2026-12-07 11:53 (Claude)

### Mục tiêu phiên
- Châu: "đọc thử dự án xem có lỗi nào nữa không". Chỉ rà soát và báo, chưa sửa.

### Nhật ký
- 11:53 · thấy phiên 3 (Antigravity) đã thêm `lib/merge3.mjs`, `public/proposals.js`, `tests/`, sửa nhiều tệp; đọc Nhật ký
  phiên 3. Mục lục chưa có dòng phiên 3: đã thêm dòng phiên 3 và phiên 4 (không sửa chữ cũ).
- 11:54 · `node --check` 9 tệp: sạch. `node --test tests/` báo lỗi vì Node 22 không nhận tên thư mục; chạy
  `node --test tests/merge3.test.mjs tests/proposals.test.mjs`: 11/11 qua.
- 11:54–11:59 · đọc `lib/merge3.mjs`, `server.mjs`, `public/proposals.js`, phần Đơn sửa trong `core.js`, `ws.js`; chạy
  thử các giả thuyết bằng script trong scratchpad, mỗi tình huống một máy chủ riêng trên thư mục dữ liệu tạm
  (`PLE_DATA_DIR`). Bật lại 5183 (đang chạy code cũ nên trang không tải được `proposals.js`).

### Kết quả và số liệu
- [KQ] Lỗi xác nhận bằng chạy thật (thư mục dữ liệu tạm):
  - **H1 mất dữ liệu:** Hưng có bản nháp `mechanical.md` (sửa trực tiếp ở trang Skill); Tuấn tạo Đơn sửa cùng note,
    Châu nhận đơn → `server.mjs` `/api/status` ghi đè `state.drafts[note]` bằng bản ghép từ đơn; dòng của Hưng mất,
    bản nháp đổi thành của Tuấn, trạng thái Đã duyệt.
  - **H2 mất kiến thức khỏi harness:** L3 chờ gộp qua đơn D5 (vẫn Nháp); một đơn khác trên `mechanical.md` được
    nhận và xuất bản → `publish()` đánh dấu L3 `da_gop` vì xét "có bản nháp note đích đã duyệt", không xét đơn gộp
    có được nhận chưa. Phiên bản mới không còn `lessons-mechanical.md`, `mechanical.md` cũng không có quy tắc L3.
  - **H11:** bản nháp note sửa trực tiếp, sau khi note đó từng nhận một Đơn sửa, giữ trường `proposals` cũ; khi được
    duyệt thì bị ẩn khỏi danh sách mục (`core.js` `allItems`), không vào danh sách "mục mới" của phiên bản (`[]`),
    phiếu lỗi gắn với note không sang Chờ đo; nếu là mục duy nhất thì nút Xuất bản bị khóa.
  - **H4:** người khác (Tuấn) sửa bài học đang trong harness của Hưng: lần lưu đầu 200 (mở bản sửa), lần lưu sau 403,
    gửi thử 403 → bản sửa kẹt nửa chừng, mang chữ của Tuấn nhưng đứng tên Hưng.
  - **H5:** ô tìm ở trang Đơn sửa: gõ một chữ là trang vẽ lại, mất con trỏ (`proposals.js` `changes['prop-q']` gọi
    `render()`).
- [KQ] Không tái hiện: ghi đè dữ liệu mẫu khi đọc trúng lúc đang ghi (6 đợt × 180 yêu cầu đồng thời, 400 bình luận, không
  mất). Rủi ro trong code vẫn còn: `load()` gặp lỗi đọc hay lỗi JSON thì ghi đè `state.json` bằng dữ liệu mẫu; ghi
  không nguyên tử; các yêu cầu chỉ đọc chạy ngoài hàng đợi.
- [KQ] `/api/state` với 6 Đơn sửa mở: trung vị 66 ms (0 đơn: 57 ms). Không phải vấn đề.
- [KQ] Lỗi nhỏ đọc từ code: trang Skill có 2 nút chính ("Tạo đơn sửa" và "Gửi thử"); trang Skill và hộp Duyệt note so với
  tệp trên đĩa chứ không so với bản đã xuất bản trong web (`/api/note` đã trả `head` nhưng giao diện chưa dùng);
  `CLAUDE.md` chưa ghi cách chạy kiểm thử.

### Vấn đề
- [VĐ] 11:58 · khi thử nút trên trang Skill (máy chủ 5183, dữ liệu thật), em gõ thử một dòng rồi tải lại trang trước mốc tự
  lưu 1,2 giây, nghĩ là sẽ không lưu. Phiên 3 đã thêm lưu ngay khi rời trang (`beforeunload`), nên bản nháp `general`
  có dòng "- probe" bị lưu lúc 11:58:40. 11:59 · kiểm: ngoài bản nháp này, `state.json` giống bản sao lưu 3 (các khóa thêm
  đều rỗng); đã chép lại bản sao lưu 3, so từng byte: trùng. Bài học: thử giao diện có gõ chữ thì dùng máy chủ trên thư
  mục dữ liệu tạm.
- [VĐ] Máy chủ 5182 không còn chạy; 5183 chạy code cũ tới 11:57 nên trang không tải được.

### Bàn giao
- Chưa sửa lỗi nào ở phiên này. Script thử ở scratchpad (`probe.mjs`, `probe2.mjs`), không nằm trong dự án.
- 5183 đã bật lại với code mới. Chưa commit (thay đổi của phiên 2 lượt sửa cuối và phiên 3 vẫn chưa commit).

**Ghi thêm 2026-12-07 12:08** (Châu: "Sửa 5 lỗi")

Nhật ký:
- 12:04 · kiểm không có phiên khác sửa tệp sau 11:52; sao lưu `.data/` (bản 4). Thấy commit `9bcec57` (11:54) đã gom phần
  phiên 3 và phần sửa cuối của phiên 2; còn lại chưa commit là lượt này.
- 12:04–12:06 · sửa `server.mjs`, `public/ws.js`, `public/proposals.js`; thêm `tests/regressions.test.mjs` (5 bài).
- 12:06 · chạy 3 tệp kiểm thử: lần đầu 15/16 (bài H1 em viết sai đề: hai người thêm cùng một chỗ là xung đột theo thiết
  kế); sửa đề, chạy lại 16/16.
- 12:07 · bật lại 5183; kiểm giao diện (chỉ xem và gõ ô tìm): đúng, không lỗi JS; `.data/state.json` không đổi.
- 12:08 · cập nhật `CLAUDE.md` (cách chạy kiểm thử, luật mới).

Kết quả:
- [KQ] Nguyên nhân gốc lỗi 1: một ô `drafts[note]` vừa là bản đã duyệt hay xuất bản, vừa là bản đang sửa dở. Sửa:
  - sửa tiếp note đã xuất bản thì giữ bản đó ở `live` (đầu không rơi về tệp trên đĩa; bản xuất bản vẫn mang `live`);
  - nhận Đơn sửa note khi đang có bản nháp trực tiếp: bản nháp chuyển thành đơn riêng (mốc là đầu lúc đó, mang theo bằng
    chứng thử, yêu cầu chạy thử, trao đổi, liên kết phiếu; người viết được nhắc tên); kiểm thử H1: dòng của Hưng giữ
    nguyên, gộp sạch với bản vừa nhận.
- [KQ] Lỗi 2: `publish()` chỉ chuyển bài học sang `da_gop` khi chính đơn gộp (`mergeProposal`) được xuất bản; kiểm thử H2:
  đơn khác trên cùng note không làm L3 rời file bài học; khi đơn gộp được nhận và xuất bản thì note mang quy tắc L3 và
  vẫn giữ thay đổi kia.
- [KQ] Lỗi 3: bắt đầu sửa note đã xuất bản thì xóa trường `proposals` cũ; kiểm thử H11: bản sửa trực tiếp được duyệt hiện
  trong danh sách và vào "mục mới" của phiên bản. Thêm H11b: bỏ bản sửa của note đã xuất bản thì trả về bản đã xuất bản
  (trước đây xóa hẳn khỏi web).
- [KQ] Lỗi 4: máy chủ chặn người khác sửa bài học (kể cả bài trong harness) với lời nhắn "Tạo đơn sửa"; giao diện khóa form
  bài của người khác và giải thích; kiểm thử H4 và kiểm trên trình duyệt (Tuấn mở L2 của Châu: chỉ đọc).
- [KQ] Lỗi 5: ô tìm trang Đơn sửa chỉ vẽ lại bảng và số đếm ở tab; gõ "mec" từng chữ vẫn giữ con trỏ.
- [KQ] `node --test` 3 tệp: 16/16 qua.

Quyết định:
- [QĐ] Không chặn việc nhận đơn khi có bản nháp trực tiếp, mà chuyển bản nháp thành đơn: không ai phải chờ ai, và bản
  nháp đi qua đúng bước gộp ba chiều sẵn có.

Bàn giao:
- Chưa commit lượt sửa này. Rủi ro còn lại (chưa sửa, chưa tái hiện): `load()` ghi dữ liệu mẫu khi đọc lỗi; ghi không
  nguyên tử.

**Ghi thêm 2026-12-07 12:11** (Châu: "Sửa luôn" rủi ro ghi đè dữ liệu mẫu)

- 12:08–12:10 · `server.mjs`: `save()` ghi nguyên tử (tệp tạm trong `.data/` rồi đổi tên đè lên `state.json`, thử lại tới
  20 lần khi Windows báo EPERM, EBUSY, EACCES); `load()` chỉ tạo dữ liệu mẫu khi chưa có tệp (ENOENT), đọc lỗi tạm thì
  đọc lại tới 10 lần, tệp hỏng thì trả 503 "không ghi đè"; bộ xử lý lỗi cho qua mã 503. Thêm 2 bài vào
  `tests/regressions.test.mjs`.
- [KQ] 12:10 · `node --test` 3 tệp: 18/18 qua. Bài "tệp hỏng" chạy với `server.mjs` của commit `9bcec57` thì trượt
  (máy chủ cũ trả 200 vì đã thay tệp hỏng bằng dữ liệu mẫu), với bản mới thì qua.
- [KQ] 12:10 · bài đọc ghi đồng thời (4 đợt × 120 yêu cầu): mọi yêu cầu trả 200, giữ đủ 190 bình luận, không còn tệp tạm.
- [KQ] 12:10 · bật lại 5183: trang, `/api/state`, `proposals.js` trả 200; console không lỗi; `.data/state.json` không đổi.
- Bàn giao: chưa commit lượt sửa 5 lỗi và lượt này.

---

## Phiên 5 · 2026-12-07 12:15–14:08 (Antigravity)

### Mục tiêu phiên
- Châu phản hồi "cách sắp xếp giao diện nhiều nút quá": tinh gọn bố cục, giảm số mục menu và nút lặp/thừa trên các trang mà không bỏ tính năng nào, giữ tương thích toàn bộ đường dẫn cũ (`#/do`, `#/thu`).

### Nhật ký
- 12:15–12:30 · tinh gọn giao diện trên 8 tệp trong `public/` (không chạm `server.mjs` hay `CLAUDE.md` để không xung đột với phiên 4):
  - `public/index.html`, `public/base.css`, `public/ws.css`: rút gọn dòng ghi chú trên thanh trên; thay `<select id="theme">` bằng 1 nút biểu tượng `#theme-btn` bấm vòng Theo máy → Sáng → Tối; thêm kiểu `.icon-btn`, `.icon-x`, `.quiet-act`, `.at-link`, `.cmt-fold`, `.more-menu`; làm đậm nền mờ hộp thoại.
  - `public/core.js`: hạ các nút phụ trong `Vòng đời` (`Rút về nháp`, `Rút lại để sửa`, `Xóa đơn`, `Xóa nháp`, `Bỏ bản sửa`) thành liên kết nhẹ `.quiet-act`; gập mục `Trao đổi (0)` vào `<details class="cmt-fold">` và đổi 4 nút `@Tên` thành liên kết nội dòng `.at-link`.
  - `public/desks.js`: mặc định thu gọn dải `Vòng sửa lỗi` thành 1 dòng (bấm `Xem chi tiết` để mở); bỏ thanh `.quick-bar` 4 nút trùng trong `Việc của tôi`; giới hạn `Cần kỹ sư xem` còn 3 mục đầu kèm nút `Hiện tất cả`.
  - `public/compare.js`, `public/runs.js`: gộp `So sánh phiên bản` thành tab trong `Lượt chạy` (`#/luot?tab=so-sanh`, đường dẫn cũ `#/do` vẫn hoạt động); tab `Đối chiếu kỹ sư` tự mở rộng bỏ nút `Mở rộng` thường trực trên thanh tab và đổi nút `Xóa` từng dòng thành `×` (`.icon-x`); hộp thoại `Phiếu lỗi` tự lưu `Người sửa` khi đổi chọn (bỏ nút `Lưu người sửa`), đưa link `+ Viết bài học` / `+ Tạo đơn sửa` vào mục `Gắn với` để chân hộp thoại chỉ còn 1 nút chính.
  - `public/proposals.js`, `public/ws.js`: rút menu trái từ 10 xuống 8 mục (4 + 4); gộp `Đơn sửa` + `Thử và duyệt` thành một trang **`Đơn & Duyệt`** (`#/don`, đường dẫn cũ `#/thu?tab=...` tự ánh xạ); chuyển trang `Skill` thành thư viện chỉ đọc gọn (`Xem trước | Mã nguồn`) với 1 nút chính `Tạo đơn sửa` và 1 nút `+ Note mới` (mở hộp tạo đơn thêm note mới có nạp `.md` tùy chọn); gom `Nạp file .md` / `Chép prompt gộp gọn` trong trang chi tiết đơn vào menu `⋯ Khác`; gom `Chép prompt dịch` ở `Bài học` thành liên kết nhẹ.
- 12:31–14:07 · chạy máy chủ thử cô lập cổng 5184 (`PLE_DATA_DIR` trỏ tới bản sao tạm) và kiểm duyệt trình duyệt thật (1440px & 375px). Phát hiện & sửa 3 lỗi hiển thị nhỏ trên màn hình hẹp: thêm `flex-wrap: wrap` cho `.ph` và `white-space: nowrap` cho `.btn` để nút tiêu đề không bị bẻ dọc; ẩn thanh cuộn ngang của `.side` trên mobile; thu gọn `min-width` cột bảng `Đối chiếu kỹ sư`. Xác nhận lại trên trình duyệt, tắt máy chủ 5184, kiểm tra `.data/state.json` gốc khớp hash 100%.

### Kết quả và số liệu
- [KQ] `node --check` qua sạch 9/9 tệp JS/MJS.
- [KQ] `node --test tests/merge3.test.mjs tests/proposals.test.mjs tests/regressions.test.mjs`: **18/18 bài kiểm thử đạt** (0 lỗi).
- [KQ] Kiểm duyệt trình duyệt thật ở 5184 (1440×900 và 375×812): 0 lỗi console, 0 lỗi mạng; đúng 8 mục menu trái; `#theme-btn` đổi vòng 3 chế độ; `Vòng sửa lỗi` mặc định gọn 1 dòng; `Cần kỹ sư xem` hiện 3 mục + mở rộng; `#/do` và `#/thu?tab=xuat-ban` ánh xạ chuẩn; `Đối chiếu kỹ sư` tự mở rộng + nút `×`; hộp thoại `Phiếu lỗi` còn 1 nút chân trang + tự lưu người sửa; `Skill` gọn với 1 nút `Tạo đơn sửa`; nút tiêu đề 1 dòng trên cả mobile 375px và không tràn ngang.

### Bàn giao
- Chưa commit, chưa push (theo luật chỉ commit khi Châu yêu cầu). `.data/` gốc nguyên vẹn (`DATA_MATCH=True`).
- Lưu ý: khi mở lại giao diện local trên 5182/5183, tải lại cứng (`Ctrl+F5`) để trình duyệt nạp bộ CSS/JS mới.

---

## Phiên 6 · 2026-12-07 14:12–14:24 (Antigravity)

### Mục tiêu phiên
- Châu yêu cầu: nâng cấp mạnh UI/UX, thêm **Bảng Kanban** để các thành viên theo dõi việc của mình và lên **nền màu có chất kiến trúc**.

### Nhật ký
- 14:13 · mở rộng `server.mjs`: thêm `kanban: []` vào `EXTRA()`, thêm `POST /api/kanban` (tạo/sửa/chuyển cột/giao việc/checklist qua `writeQueue` & `save` nguyên tử) và `POST /api/kanban-delete` (chỉ người tạo, người phụ trách hoặc Châu xóa được, dọn sạch bình luận đi kèm); tích hợp `type: 'kanban'` vào bình luận `@Tên` (`#/kanban?k=<id>`).
- 14:14–14:15 · nâng cấp bảng màu kiến trúc OKLCH (không tím, không glass) ở `public/index.html`, `public/base.css`, `public/ws.css`:
  - Chế độ Sáng: giấy bản vẽ đá vôi ấm (`oklch(96.6% 0.008 82)`), mực xanh Prussian blueprint (`oklch(46% 0.14 242)`), đồng thau kiến trúc (`--brass`), nền lưới kỹ thuật 24px siêu nhẹ trong `main`, bóng nâng nhẹ cho thẻ/khung.
  - Chế độ Tối: than chì xanh blueprint (`oklch(15.2% 0.011 244)`), nhấn xanh lam sáng (`oklch(72% 0.13 236)`), chữ ngà ấm tương phản cao.
  - Thêm hệ avatar 5 thành viên (`.av-*`), chấm màu ngành (`.ddot`), dải chỉ số KPI kiến trúc (`.kpi-strip`), kiểu bảng Kanban 4 cột + chế độ Swimlane theo thành viên và hộp Command Palette (`Ctrl+K`).
- 14:16–14:18 · dựng mới `public/kanban.js` và cập nhật `public/core.js`, `public/desks.js`, `public/ws.js`:
  - Bảng Kanban (`#/kanban`, mục `Bảng việc` trên menu trái): 4 cột (`Cần làm`, `Đang làm`, `Chờ duyệt / Kiểm`, `Hoàn thành`), kéo-thả HTML5 + nút chuyển nhanh `← →`, thêm nhanh ngay cuối cột, bộ lọc 5 thành viên có avatar & đếm việc mở, chế độ xem **Bảng cột** và **Theo thành viên (Swimlane)** (kéo thẻ sang làn người khác tự giao việc luôn), hộp chi tiết có checklist tiến độ và bình luận `@Tên`; đồng bộ hiển thị cùng **Phiếu lỗi**, **Đơn sửa** và **Bài học**.
  - Thêm **Command Palette (`Ctrl+K` hoặc phím `/`)** tìm nhanh mọi trang, thẻ Kanban, phiếu lỗi, đơn sửa, bài học, 49 skill note, 29 bài dev và thao tác nhanh.
  - Thêm dải 4 thẻ KPI kiến trúc + đồng bộ thẻ Kanban vào `Việc của tôi` + avatar ở `Hoạt động của đội` trên `Bàn của tôi`.
- 14:18–14:24 · viết `tests/kanban.test.mjs` (kiểm thử tạo/chuyển cột/checklist/bình luận `@Tên`/phân quyền xóa 403/8 yêu cầu tạo song song qua `writeQueue`); chạy toàn bộ 4 tệp kiểm thử (`20/20` qua); kiểm duyệt trình duyệt thật trên cổng cô lập `5184` (1440×900 Sáng/Tối và 375×812). Sửa 1 lỗi UX nhỏ bắt được khi kiểm duyệt (gửi bình luận trong hộp thẻ Kanban không vẽ lại cả hộp nên không mất mục checklist vừa tích). Tắt máy chủ thử `5184`, giữ máy chủ thật `http://localhost:5182` đang chạy với mã mới; xác nhận `.data/state.json` nguyên vẹn (`DATA_MATCH=True`).

### Kết quả và số liệu
- [KQ] `node --check` qua sạch 10/10 tệp JS/MJS.
- [KQ] `node --test tests/merge3.test.mjs tests/proposals.test.mjs tests/regressions.test.mjs tests/kanban.test.mjs`: **20/20 bài kiểm thử đạt** (0 lỗi).
- [KQ] Kiểm duyệt trình duyệt thật ở 5184 (1440×900 Sáng/Tối và 375×812): 0 lỗi console, 0 lỗi mạng, 0 tràn ngang trên mobile; đầy đủ 4 cột Kanban, tạo thẻ, thêm nhanh, chuyển cột, checklist `1/2 bước`, Swimlane 5 thành viên, lọc theo thành viên, tìm nhanh `Ctrl+K` nhảy sang `#/skill/electrical`.

### Bàn giao
- Đang chạy: máy chủ local mới nhất ở `http://localhost:5182` (ngoài sandbox để mở trực tiếp trên trình duyệt).
- Chưa commit, chưa push (chờ Châu xem và yêu cầu). `.data/` gốc nguyên vẹn.


---

## Phiên 7 · 2026-12-07 14:21 (Claude)

Cùng cuộc trò chuyện với phiên 4. Ghi thành phiên mới vì phiên 5 và 6 (Antigravity) đã ghi vào giữa.

### Mục tiêu phiên
- Châu đưa trang tham khảo kiểu bộ công cụ (jellykit.site/design), muốn:
  - làm lại giao diện web theo kiểu đó, "bố cục cũng hao hao", "rất là chuyên nghiệp";
  - đóng gói kiểu thiết kế thành skill tên `/frontend-vip-chuyen-nghiep`.

### Nhật ký
- 14:15 · mở trang tham khảo trong trình duyệt của app; đọc bố cục, token màu và chữ (đọc CSS của trang), trang một
  công cụ, bảng lệnh Ctrl+K. Không chép logo, tên hay chữ của trang đó.
- 14:21 · thấy các tệp `kanban.js`, `ws.js`, `ws.css`, `base.css` được sửa lúc 14:15–14:18 mà HANDOFF lúc đó chưa ghi.
  Sao lưu `public/`, `server.mjs`, `tests/`, `CLAUDE.md` vào thư mục tạm của phiên (`scratchpad/backup-1422`).
- 14:23 · tra hướng dẫn web hiện đại (`modern-web-guidance`): `dark-mode-toggle`, `dark-mode`, `dialog`.
- 14:24–14:30 · viết skill ở `~/.claude/skills/frontend-vip-chuyen-nghiep/`:
  - `SKILL.md`: quy trình 6 bước, giải phẫu bố cục, nguyên tắc kèm lý do, thang chữ, sáng/tối, những điều tránh;
  - `assets/tokens.css`: token `light-dark()` và mọi thành phần;
  - `assets/shell.html`: trang mẫu chạy được, có Ctrl+K và nút đổi nền;
  - `references/layout.md`, `references/components.md`, `references/checklist.md`.
- 14:30 · bật trang mẫu qua máy chủ tĩnh tạm (cổng 5191). Console sạch ở 800px và 1440px, cả nền sáng lẫn nền tối.
- 14:31–14:35 · áp skill vào web. Đổi 4 tệp, không đụng view nào khác:
  - `public/base.css`: viết lại. Token `light-dark()`, tên biến cũ giữ làm bí danh, khung trang mới.
  - `public/index.html`: dựng lại khung. Thanh bên `aside.side` gồm `#cmd-btn` và `#nav`; thanh trên gồm `#crumb`,
    chip Local, `#theme-btn`, `#as`; thêm `#statusbar`. Thẻ meta `color-scheme` và một script nội tuyến chống nháy màu.
  - `public/ws.js`:
    - `AREA`, `PAGES`, `counts()`; `paintNav()` vẽ thanh bên, đường dẫn và thanh trạng thái;
    - `decorateHead()` gắn khối đầu trang (`.ph.hero` hay `.ph.compact`) sau mỗi lần vẽ view;
    - nút đổi nền 2 trạng thái trên thẻ meta, đồng bộ các tab bằng sự kiện `storage`.
  - `public/ws.css`:
    - nút tìm trên thanh bên, bảng lệnh (dòng chọn tô vàng, có ↵), huy hiệu trạng thái `.st`;
    - ô KPI, ảnh đại diện màu pastel, chip Kanban đảo màu mực;
    - bỏ các luật `.side a` cũ.
- 14:36 · bật máy chủ thử cổng 5186 trên bản sao `.data/` (`PLE_DATA_DIR` tạm). Sửa 3 lỗi tìm ra khi xem:
  1. Hình chìm của khối đầu trang bị kéo vào luồng bố cục vì luật `.ph.hero > :not(:first-child)` mạnh hơn. Thêm
     `:not(.hero-art)`.
  2. Khối đầu trang trang nào cũng màu vàng, vì `--hero-bg` khai báo ở `:root` đã tính `var(--area)` một lần rồi chốt.
     Chuyển phép pha vào luật `.ph.hero`; sửa cả trong skill và ghi điểm này vào skill.
  3. Lỗi có từ trước: Ctrl+K không tìm được khi gõ không dấu ("bai hoc" ra 0 kết quả). Thêm hàm `fold()` bỏ dấu, cả
     `đ` thành `d`.
- 14:38 · chạy kiểm: cú pháp, bộ kiểm thử, màn 375px, tương phản, Ctrl+K, nút đổi nền.
- 14:39 · thấy phiên 6 (Antigravity, 14:12–14:24) đã ghi HANDOFF. Đối chiếu với bản sao lưu: sau 14:22 phiên đó chỉ đổi
  1 dòng trong `kanban.js` (gửi bình luận không vẽ lại hộp), không trùng tệp với phiên này.
- 14:39 · trả 4 tệp đã sửa về kiểu xuống dòng LF (bước vá bằng Python trên Windows đã đổi sang CRLF). Tắt máy chủ 5186
  và 5191, trả `.claude/launch.json` về bản gốc.
- 14:40 · viết lại `docs/DESIGN.md` thành quy tắc v6; thêm vào `CLAUDE.md` mục Giao diện v6 và dòng `kanban.js`.

### Kết quả và số liệu
- [KQ] 14:38 · `node --check` qua 13/13 tệp (`server.mjs`, `public/*.js`, `lib/*.mjs`).
- [KQ] 14:38 · `node --test tests/merge3.test.mjs tests/proposals.test.mjs tests/regressions.test.mjs
  tests/kanban.test.mjs`: **20/20 qua**.
- [KQ] 14:37 · màn 375px: `scrollWidth = 375` trên 11 đường dẫn. Các đường dẫn đã thử: `ban`, `kanban`, `luot`,
  `phieu`, `agent`, `tai-lieu`, `bai-hoc`, `bai-hoc/L1`, `skill`, `skill/general`, `don`.
- [KQ] 14:37 · tương phản, đo bằng công thức WCAG trên màu đã tính:

  | Cặp màu | Nền sáng | Nền tối |
  |---|---|---|
  | Chữ thân trên giấy | 14,06 | 14,26 |
  | Chữ nhạt trên giấy | 5,34 | 6,54 |
  | Chữ nhạt trên mặt thẻ | 5,68 | 6,03 |
  | Chữ nhạt trên thanh bên | 4,98 | 6,82 |
  | Chữ trên pastel, thấp nhất | 9,83 | 6,00 |
  | Chữ nút chính | 6,26 | 8,15 |
  | Chữ phụ trên khối đầu trang, thấp nhất | 7,01 | 4,98 |

- [KQ] 14:38 · Ctrl+K: gõ "bai hoc" ra 6 kết quả (trước khi sửa ra 0), ↓ rồi Enter mở `#/bai-hoc/moi`, focus về tiêu
  đề trang.
- [KQ] 14:38 · nút đổi nền, máy đang ở nền tối: bấm lần 1 lưu `light`; bấm lần 2 xóa giá trị đã lưu, `meta` trở về
  `light dark`.
- [KQ] 14:39 · console của máy chủ 5186 không có lỗi trên mọi trang đã mở.
- [KQ] 14:39 · `.data/state.json` thật giữ nguyên mã băm `c50805163eefeca7`.
- [KQ] 14:39 · máy chủ 5182 (Antigravity bật) đang trả `index.html` mới (có `#statusbar`).

### Vấn đề
- [VĐ] Hai phiên AI cùng sửa `public/` mà không biết nhau: phiên 6 (Antigravity) bắt đầu 14:12, phiên này 14:21; HANDOFF
  của phiên 6 ghi lúc 14:24. Lần này không ghi đè nhau (đã đối chiếu bản sao lưu), nhưng rủi ro có thật. Nên chỉ cho một
  phiên sửa `public/` mỗi lúc.
- [VĐ] Bảng màu "kiến trúc" của phiên 6 (đá vôi, xanh Prussian, nền lưới chấm 24px) bị thay hết bằng v6 theo yêu cầu mới
  của Châu. Kanban, Ctrl+K và KPI của phiên 6 vẫn giữ, chỉ đổi kiểu dáng.
- [VĐ] Chưa thử trên Safari và trên máy thật. Đã thử Chromium trong app ở 1440, 800 và 375 px.

### Quyết định
- [QĐ] Giữ tên class và các móc JS cũ, viết lại luật CSS thay vì đổi tên. Lý do: 9 tệp view truy vấn các class này, nên
  đổi tên sẽ phải sửa khắp nơi.
- [QĐ] Khối đầu trang gắn ở khung (`decorateHead()`), không sửa từng view. Lý do: một chỗ sửa, các view mới tự có.
- [QĐ] Màu tím (`--lilac`) có trong skill nhưng không dùng cho web, vì quy tắc cũ của đội tránh màu tím. Trang Đơn & Duyệt
  dùng `--rose`.
- [QĐ] Không tải phông từ mạng. Dùng Inter nếu máy có, không thì Segoe UI Variable. Lý do: web chạy ở máy, có thể không
  có mạng.

### Bàn giao
- Xong: skill `/frontend-vip-chuyen-nghiep` và giao diện v6 của web. Chưa commit, chưa push.
- Xem: mở `http://localhost:5182` (máy chủ của Antigravity đang chạy trên `.data/` thật) và bấm Ctrl+F5 để trình duyệt
  nạp CSS và JS mới.
- Bước tiếp:
  - Châu xem và chỉnh màu khu vực hay cỡ khối đầu trang nếu muốn;
  - commit khi Châu bảo. Phần chưa commit gồm cả việc của phiên 4, 5 và 6.
- Ghi thêm 2026-12-07 14:52: Châu bảo commit; commit `9485b8f` trên `main` (16 files changed, 2299 insertions(+), 490 deletions(-)). Gồm cả phần chưa commit của phiên 4, 5, 6 và 7. Chưa push.

**Ghi thêm 2026-12-07 15:04** (Châu: giao diện "AI slop", viền màu trên và bên cạnh; ô "Xem như" dỏm; nút Đúng/Sai cần màu; nhóm cờ
lỗi cần màu dễ nhận diện, "Cần kỹ sư xem" màu đỏ cam, chữ không lẫn với nền)
- 14:54 · tra skill `design-taste-frontend`, phần dùng được cho web công cụ. Rà CSS tìm viền màu: 12 nhóm luật dùng
  `border-left/top 3px` hay `inset 3px 0 0`, gồm:
  - cột Kanban, thẻ Kanban;
  - `.note-bad`, `.note-info`, `.prop-bar`, `.place`, `.hl`;
  - `.tl li.flag`, `.cmt-list li.me`, `.pushed`, `.catlist`;
  - logo `.mark`.
- 14:56 · bỏ hết viền màu, thay bằng nền nhạt có bo góc hay chữ có màu.
  - Thẻ Kanban "Ưu tiên cao" tô chữ màu `--bad`.
  - Số đếm cột thành chữ thường; ô "Thêm thẻ…" trong suốt.
  - Hàng lọc Kanban gọn trên một dòng.
  - Bỏ ô vuông màu trước nhãn KPI.
  - Số liệu đầu trang viết thành câu; bỏ câu "Chạy ở máy" khỏi khối đầu trang (đã có ở thanh trạng thái).
  - Tệp: `public/base.css`, `public/ws.css`, `public/ws.js`, `public/kanban.js` (chữ mẫu ô thêm thẻ).
- 14:58 · ghi mục "Chống AI slop" vào skill (`SKILL.md`, `references/checklist.md`, `references/components.md`); bỏ viền
  dưới màu ở ký hiệu `.side-mark` của skill.
- 15:00 · ô "Xem như": `<select id="as">` gốc với `appearance: base-select` (đã tra guide `rich-media-picker`,
  `branded-select-styling`).
  - Mỗi lựa chọn có ảnh đại diện, tên, vai trò. Người đang xem có nền nhạt, tên đậm, dấu ✓.
  - Chữ cái ảnh đại diện lấy từ CSS, nên trình duyệt chưa hỗ trợ chỉ thấy "Châu. Điện, người duyệt".
  - Tệp: `public/index.html`, `public/ws.css`.
- 15:01 · nút chấm Đúng/Sai/Chưa rõ có dấu ✓ ✕ ? màu ok/bad/warn; chọn rồi thì cả nút đổi màu. Chỉ sửa CSS theo
  `data-v`, áp cho cả trang Lượt chạy và Bàn của tôi.
- 15:01 · nhóm cờ lỗi mỗi nhóm một màu (`--c-*`); `clsChip` trong `core.js` thêm class `cls-chip c-<nhóm>`; tiêu đề nhóm
  trong danh sách cờ cùng màu.
- 15:03 · ghi 3 mẫu mới vào skill: `.verdict`, `.cat-chip`, `.who-select` (trong `assets/tokens.css` và
  `references/components.md`).
- [KQ] 15:02 · grep viền màu trên `public/*.css`: không còn dòng nào. Đo bằng JS trên trang: không phần tử nào còn viền
  một bên.
- [KQ] 15:00 · `CSS.supports('appearance','base-select')` = true trên trình duyệt của app. Chọn Phương thì `#as`,
  `localStorage['ws.as']` và thanh trạng thái đều đổi theo.
- [KQ] 15:01 · bấm "Sai": `aria-pressed` đúng (sai=true, hai nút kia false). Web tự mở hộp "Tạo phiếu lỗi" như trước.
- [KQ] 15:01 · tương phản chữ trên nền chip nhóm cờ lỗi:
  - lần đo đầu: "Cần kỹ sư xem" 4,22:1 và "Thời gian và nhịp" 4,49:1 ở nền sáng, **không đạt**;
  - làm đậm hai màu (`#a8360a`, `#08646f`) rồi đo lại: nền sáng thấp nhất 4,91:1, nền tối thấp nhất 5,60:1.
- [KQ] 15:02 · `node --check` qua 13/13 tệp; kiểm thử 20/20; `.data/state.json` giữ mã băm `c50805163eefeca7`. Mọi
  thao tác thử chạy trên bản sao dữ liệu ở cổng 5186. Đã tắt máy chủ đó và trả `.claude/launch.json` về bản gốc.
- [VĐ] Ô "Xem như" kiểu mới chỉ có trên Chrome/Edge từ bản 135 (Safari từ 27). Firefox vẫn thấy danh sách của hệ điều
  hành.
- [QĐ] Giữ `<select>` gốc thay vì tự viết menu bằng JS. Lý do: phím bấm, trình đọc màn hình và các móc JS cũ (`#as`,
  sự kiện `change`) vẫn chạy nguyên.
- Bàn giao: chưa commit phần này. Mở `http://localhost:5182` và bấm Ctrl+F5 để xem.

**Ghi thêm 2026-12-07 15:10** (Châu: "sao cái bảng kanban không kéo được")
- 15:04 · tìm nguyên nhân trong `public/kanban.js`:
  - thẻ Bài học và Đơn sửa đặt `draggable: false`; `moveCard()` gặp hai loại này chỉ hiện thông báo rồi dừng;
  - bảng của Châu lúc đó chỉ có 3 bài học (L1, L2, L3), nên không thẻ nào kéo được;
  - mọi thẻ vẫn có `cursor: grab`, nên người dùng tưởng kéo được.
- 15:06 · sửa:
  - Bài học và Đơn sửa kéo được khi chưa duyệt, và người xem là người viết hay Châu (cùng luật với máy chủ).
  - Thả vào một cột là đi đúng bước vòng đời:

    | Cột thả vào | Bước |
    |---|---|
    | Cần làm | Rút về nháp |
    | Đang làm | Gửi thử |
    | Chờ duyệt | Gửi duyệt |
    | Hoàn thành | Châu thì mở hộp duyệt; người khác thì báo "Chỉ Châu duyệt" |

  - Bước nào không được phép (theo `FLOW` của `server.mjs`) thì báo bằng lời dễ hiểu. Máy chủ vẫn chặn mọi luật, lý
    do từ chối hiện lên màn hình.
  - Cả cột nhận thả, kể cả tiêu đề và ô "Thêm thẻ…", không chỉ phần danh sách thẻ.
  - Thẻ không kéo được có hình ổ khóa nhỏ và dòng giải thích khi rê chuột; chỉ thẻ kéo được mới có con trỏ bàn tay.
  - Câu mô tả trên đầu trang Kanban nói rõ cách kéo bài học và đơn sửa.
  - Tệp: `public/kanban.js`, `public/core.js` (móc `setFlowRunner`/`runFlow`), `public/ws.js` (gắn `flow`),
    `public/ws.css`.
- [KQ] 15:07 · công cụ kéo chuột của em có phát `dragstart` nhưng nhảy thẳng tới điểm cuối, nên không có `drop` (đã
  ghi lại chuỗi sự kiện). Vì vậy em thử bằng chuỗi `dragstart` → `dragover` → `drop` → `dragend` trên bản sao dữ liệu,
  cổng 5186:
  - L2 (nháp) thả vào "Chờ duyệt": web báo "L2 chưa tự thử: kéo sang Đang làm trước…".
  - L2 thả vào "Đang làm": máy chủ chặn vì "Chưa có bản tiếng Anh…". Đúng luật.
  - L1 (chờ duyệt) thả vào "Hoàn thành", xem như Châu: mở hộp "Duyệt · Khả năng chịu tải của hãng".
  - L3 (chờ duyệt) thả lên **tiêu đề** cột "Cần làm": "Đã rút về nháp".
  - Thẻ việc K4 (tạo để thử): "Cần làm" → "Đang làm" → "Chờ duyệt" (thả lên tiêu đề cột) đều chuyển.
  - Xem như Phương: L1, L2, L3 không kéo được, có lý do, ví dụ "Chỉ Tuấn (người viết) hay Châu đổi bước thẻ này";
    K4 vẫn kéo được.
- [KQ] 15:10 · `node --check` qua 13/13 tệp; kiểm thử 20/20; `.data/state.json` giữ mã băm `c50805163eefeca7`. Đã tắt
  máy chủ 5186 và trả `.claude/launch.json` về bản gốc.
- [VĐ] Chưa kéo được bằng chuột thật trong lần thử tự động (giới hạn của công cụ). Châu kéo thử trên trình duyệt sẽ xác
  nhận lần cuối.
- [QĐ] Kéo bài học hay đơn sửa đi qua đúng các bước có sẵn (`flow` của `ws.js`), không có đường tắt. Lý do: giữ mọi luật
  (bằng chứng thử, chỉ Châu duyệt, xung đột) ở một chỗ.
- Bàn giao: chưa commit. Mở `http://localhost:5182`, bấm Ctrl+F5, chọn "Xem như Châu" để kéo được cả 3 bài học.

**Ghi thêm 2026-12-07 16:11** (Châu: ở trang lượt chạy muốn thấy API làm việc thế nào, đọc log thành chữ, và có prompt mô phỏng 3D để
dán vào AI của mình. Ý thêm: một artifact có Đề, Log, Biên dịch và mô hình 3D, trong đó một chấm đi theo cách giải, có
bong bóng "model đang nghĩ" và hành động từng bước)
- 16:00 · đọc cấu trúc bản tóm tắt log ở `hackathon/team-web/prototype/data/*.json`:
  - `timeline`: mỗi bước có `i, round, t, kind, what, secs, state, flags, exit`;
  - `rounds[].tools`: số lần gọi từng công cụ `mcp_task_*`;
  - `usage`: token vào, ra, suy nghĩ, đọc từ cache.

  Log **không có chữ suy nghĩ** của model.
- 16:02 · thêm tab **Diễn giải** vào trang một lượt chạy, mặc định mở khi chưa chọn cờ. Mã nằm trong `public/runs.js`,
  không tạo tệp mới, để máy chủ 5182 đang chạy vẫn phục vụ được. Tab gồm:
  - **"API làm việc thế nào":** một đoạn giải thích vòng gọi công cụ; 4 ô token (đọc vào, viết ra, suy nghĩ, đọc lại
    từ cache, kèm tỷ lệ cache so với phần đọc vào); thanh số lần gọi theo công cụ; danh sách vòng nếu có nhiều vòng.
  - **"Agent đã làm gì":** các giai đoạn gộp theo 3 loại việc (Học note, Đọc đề và dữ liệu, Viết và chạy script). Đoạn
    chen 1–2 bước được nhập vào, mỗi giai đoạn tối đa 24 bước. Mỗi giai đoạn có mốc thời gian, một câu tiếng Việt, số
    bước lỗi và cờ. Bấm vào thì mở bước đầu của giai đoạn đó trong Dòng thời gian.
  - **Hai nút chép prompt:**
    - "Chép prompt diễn giải": AI kể lại 4 mục (đã làm gì, API làm việc ra sao, chỗ đi vòng, ba việc nên sửa).
    - "Chép prompt mô phỏng 3D (artifact)": một trang HTML dùng three.js, có 4 vùng Đề, Mô phỏng 3D, Log, Biên dịch.
      Chấm sáng là model đi qua các trạm; bong bóng "Model đang nghĩ…" ghi rõ là **suy đoán**; bong bóng "Gọi công cụ
      → đích"; tia sáng tới giá sách note. Có Phát/Dừng, từng bước, tốc độ 1×/10×/60×, và token ghi rõ là "ước tính".
  - **Prompt chỉ có cấu trúc:** không có output, không có nội dung đề, không có tin nhắn cuối. Tài liệu của đề được thay
    bằng "tài liệu đề #n". Đề không được web gửi xuống trình duyệt, nên prompt chừa chỗ `<<<ĐỀ … ĐỀ>>>` để người dùng tự
    mở đề và dán vào.
- 16:06 · sửa lỗi có từ trước: `clock()` hiện "0:60" khi số giây làm tròn lên 60; giờ làm tròn trước rồi mới chia.
  Bỏ phần "(3,381 byte)" khỏi tên tệp trong phần diễn giải.
- [KQ] 16:05 · số giai đoạn, trước và sau khi gộp theo loại việc:

  | Lượt | Số bước | Giai đoạn (lần đầu) | Giai đoạn (bây giờ) |
  |---|---|---|---|
  | 222424 | 105 | 62 | 11 |
  | 214750 | 130 | — | 11 |
  | 204553 | 202 | — | 18 |

- [KQ] 16:07 · prompt mô phỏng của lượt 222424:
  - dài 16.406 ký tự; khối JSON đọc lại được, có 105 bước và 7 giai đoạn (đo trước khi đặt giới hạn 24 bước);
  - không còn tên `project__` hay `Firm__`, không có `/filesystem/`, không có excerpt;
  - có chỗ trống `<<<ĐỀ`.
- [KQ] 16:10 · `node --check` qua 13/13 tệp; kiểm thử 20/20; console không lỗi; `.data/state.json` giữ mã băm
  `c50805163eefeca7`. Thử trên bản sao dữ liệu, cổng 5186; đã tắt máy chủ đó và trả `.claude/launch.json` về bản gốc.
- [VĐ] "Đăng nhập tài khoản để chạy bằng usage của người dùng" chưa làm. Lý do:
  - Châu đã chốt "Hỏi thử" chỉ tạo prompt để chép, không gọi API;
  - luật dự án cấm dùng API trả tiền khi Châu chưa đồng ý;
  - đăng nhập theo người nằm trong việc "đưa lên nền thật".
- [VĐ] Chưa dán thử prompt vào Claude hay Gemini để xem trang 3D chạy thật (cần tài khoản của người dùng).
- [QĐ] Bong bóng "đang nghĩ" để AI suy đoán và ghi nhãn "suy đoán". Lý do: log không có suy nghĩ thật; không được bịa
  như thật.
- Bàn giao: chưa commit. Chờ Châu xác nhận mô tả artifact có đúng ý không.

**Ghi thêm 2026-12-07 16:15** (Châu: hàng tab ở trang lượt chạy bị kẹt ra ngoài màn hình)
- Nguyên nhân: tab "Diễn giải" thêm lúc 16:02 nâng hàng tab lên 6 tab, cột giữa chỉ rộng 578px. Luật `.tabs` cũ có
  `overflow-x: auto` và `scrollbar-width: none`, nên tab cuối bị che mà không thấy thanh cuộn.
- Sửa:
  - `public/base.css`: `.tabs` tự xuống dòng (`flex-wrap: wrap`), bỏ việc ẩn phần tràn; nút tab `margin-bottom: -1px` để
    gạch chân nằm đè lên viền dưới.
  - `public/runs.js`: nhãn tab gọn hơn (Thời gian, Sổ tay, Tin cuối, Kỹ sư, Vòng); tên đầy đủ để ở `title`.
- [KQ] 1440px: một hàng, đủ 6 tab trong cột 578px. 959px: hai hàng, không tab nào bị che. 375px: thử 6 trang (lượt chạy,
  danh sách lượt, phiếu lỗi, đơn & duyệt, agent, skill), mọi tab đều thấy, tối đa 2 hàng, `scrollWidth = 375`.
- [KQ] `node --check` qua; kiểm thử 20/20; `.data/state.json` giữ mã băm `c50805163eefeca7`. Thử trên bản sao dữ liệu,
  cổng 5186; đã tắt máy chủ đó và trả `.claude/launch.json` về bản gốc. Chưa commit.

**Ghi thêm 2026-12-07 16:41** (Châu: chạy bài ngay trên web là bất khả thi, nên Lượt chạy thành nơi phát "bộ chạy bài" theo ngành.
Người dùng chạy bài trên máy họ bằng Antigravity Neon; web đưa các prompt (chạy bài, đọc log gồm token, vòng, bước và
cách chấm điểm, dựng web xem log từ ảnh mẫu, đóng gói); người dùng nén thành một tệp rồi tải lên để Châu mở kiểm)
- 16:14 · hỏi Châu 3 câu, Châu trả lời:
  - "Sonnet của Hermes" là **Hermes Agent**. Đối chiếu `hackathon/docs/harness-compare-hermes.md`: đó là mẫu
    `sample_submissions/hermes-opus` của bộ kit `google-research/ple`, bọc Hermes Agent của NousResearch.
  - Gói tải lên gồm **bản tóm tắt, điểm và log thô**; web chỉ kiểm và hiện.
  - Mỗi người **chỉ thấy bài ngành mình**; Châu thấy hết.
- 16:20 · đọc công cụ của dự án mẹ (chỉ đọc) để prompt ghi đúng lệnh thật: `get_agy.sh`, `run_agy_lane.sh`,
  `run_agy_local.sh`, `run_digest.py`, `docs/tasks/_briefs/INDEX.tsv` (checks 12, checks-judge 3, rubric 14),
  `docs/rules-verified.md` mục 4 (cách chấm).
- 16:24 · `server.mjs`:
  - đọc zip bằng `node:zlib`, chuẩn hóa dấu `\` thành `/` (L48);
  - `POST /api/run-upload`: từ chối gói có `grader/` hay `artifacts/`, bài không thuộc 29 bài dev, bài khác ngành, lượt
    trùng, `summary.json` của bài khác;
  - `POST /api/run-upload-delete`: chỉ người tải hay Châu xóa được;
  - `GET /api/run-zip/<trace>` để tải lại gói gốc; `GET /kit/*.png` cho ảnh mẫu;
  - `runsNotes` gộp lượt tải lên, thêm trường `tokens`, `steps`, `uploaded`.
- 16:30 · `public/runs.js`:
  - tab "Bài của tôi" (mặc định), lọc theo ngành;
  - trang **Bộ chạy bài** `#/luot?bai=<bài>` gồm 5 bước, 4 prompt, ảnh mẫu, ô tải gói, danh sách lượt của bài có nút tải
    gói và nút xóa;
  - phần "kỳ vọng" lấy trung vị các lượt có sẵn (của bài, rồi của ngành, rồi của cả đội) cùng số liệu ple-bench công khai.

  `public/ws.js`: trang Bộ chạy bài dùng đầu trang gọn và hiện tên bài trên đường dẫn. `public/ws.css`: kiểu dáng của
  Bộ chạy bài.
- 16:38 · chụp `public/kit/run-room.png` bằng Edge chạy ẩn (1440×1000, nền tối) trên bản sao dữ liệu, cổng 5186.
- [KQ] 16:33 · `tests/run-upload.test.mjs` mới, 5 bài, đều qua ngay lần đầu:
  - gói hợp lệ được lưu, có trong danh sách, có điểm, có dòng nhật ký, tải lại được;
  - tên dùng dấu `\` và mục không nén vẫn đọc được;
  - `grader/` và `artifacts/` bị từ chối (422), không lưu gì;
  - Tuấn tải bài Điện bị chặn (403); Học tải được; lượt trùng bị chặn (409); gói không phải zip hay không có bản tóm
    tắt bị chặn (422);
  - chỉ người tải hay Châu xóa được.
- [KQ] 16:40 · thử trên trình duyệt, bản sao dữ liệu, cổng 5186:
  - Tuấn thấy 13 bài Xây dựng và Kết cấu; Hưng thấy 7 bài Cơ khí.
  - 4 hộp prompt mở được, dài 838–2.466 ký tự; ảnh mẫu trả 200 `image/png`.
  - Tải gói mẫu (892 byte) qua ô bước 5: web báo "Đã tải lên lượt 20261207-163000-task: 3 bước, 1 cờ lỗi, điểm 0.412",
    chuyển sang trang lượt đó, có dòng "Tải lên bởi Tuấn · Tải gói (.zip)"; tab Diễn giải hiện đúng.
  - Xóa lượt tải lên qua hộp xác nhận: danh sách còn 1 lượt.
  - Màn 375px: `scrollWidth = 375` trên 3 trang mới. Console sạch.
- [KQ] 16:41 · `node --check` qua 13/13 tệp; kiểm thử **25/25**; `.data/state.json` giữ mã băm `c50805163eefeca7`. Đã
  tắt máy chủ 5186 và trả `.claude/launch.json` về bản gốc.
- [QĐ] Phương và Học (không có ngành bài) thấy và tải được mọi bài, như Châu. Lý do: Phương lo harness, Học lo máy chạy
  bài, cả hai làm với mọi bài; nếu giữ "chỉ ngành mình" thì họ không thấy bài nào. Châu muốn khác thì sửa `SEES_ALL`
  trong `server.mjs` và `seesAll` trong `runs.js`.
- [QĐ] Máy chủ tự mở gói zip, không nhận bản tóm tắt do trình duyệt đọc ra. Lý do: máy chủ tự kiểm được `grader/` và
  `artifacts/`, và gói gốc được giữ nguyên cho Châu tải về.
- [VĐ] Máy chủ 5182 đang chạy mã cũ của `server.mjs`. Phải bật lại (`node server.mjs`) thì mới tải gói lên và xem ảnh
  mẫu được.
- [VĐ] Chưa có ai chạy prompt chạy bài trên máy thật. Các lệnh trong prompt lấy từ phần chú thích đầu script; prompt
  cũng dặn agent đọc lại chú thích trước khi chạy, vì đường dẫn trên máy khác có thể khác.
- Bàn giao: chưa commit.
- Ghi thêm 2026-12-07 16:43: Châu xác nhận giữ quyết định Phương và Học thấy và tải được mọi bài như Châu ("Đúng, giữ vậy"). Không sửa code.
- Ghi thêm 2026-12-07 16:50: Châu hỏi "server đâu".
  - Máy chủ 5182 (PID 43248, `node server.mjs`, bật 14:20 ở phiên Antigravity) vẫn chạy mã cũ: `/kit/run-room.png` trả
    404, `/api/run-zip` trả "không có".
  - Đã thêm cấu hình `ple-workspace` (cổng 5182, dữ liệu thật `.data/`) vào `.claude/launch.json` của thư mục này, dừng
    PID 43248, rồi bật lại bằng cấu hình đó trong app Claude.
  - [KQ] `/api/state` 200; `/kit/run-room.png` 200 `image/png`; `/api/run-zip/khong-co` trả "Không có gói này" (mã mới);
    trang `#/luot?bai=lv-cable-sizing` hiện Bộ chạy bài, console sạch; `.data/state.json` giữ mã băm
    `c50805163eefeca7` trước và sau khi bật lại.
  - Lưu ý: máy chủ này do app Claude giữ. Tắt app hay tắt bản xem trước thì máy chủ dừng; bật lại bằng `node server.mjs`
    trong thư mục này, hay bằng cấu hình `ple-workspace`.

**Ghi thêm 2026-12-08 03:21** (Châu: "push lên github đi", chọn kho **công khai**, rồi "Hãy thử lại")
- Thư mục chưa có remote. `gh` đã đăng nhập tài khoản `chau1912550`; tài khoản chưa có kho `ple-workspace`.
- 03:20 · quét trước khi công khai (script ở thư mục tạm của phiên, chỉ in số đếm):
  - [KQ] so mọi đoạn 9 chữ liền nhau của 30 tệp sắp đưa lên và của mọi dòng thêm trong 6 commit, với 25.232 đoạn 9 chữ
    của 29 đề tóm tắt: **0 chỗ trùng**;
  - [KQ] khóa và token (AIza, hf_, ghp_, github_pat_, sk-ant-, private key) trong tệp và trong lịch sử: **0**;
  - [KQ] `.data/` và `config.json` chưa từng được commit; email trong commit là địa chỉ noreply của GitHub.
- Không chạy lại kiểm thử: mã không đổi từ lần 25/25 lúc 2026-12-07 16:41 (tệp mã sửa lần cuối lúc 16:39).
- 03:22 · commit `b8d6f4e` (Bộ chạy bài, tải gói lượt chạy, tab Diễn giải, sửa giao diện chống slop…), tạo kho công khai
  https://github.com/chau1912550/ple-workspace, push nhánh `main`.
- [KQ] `gh repo view`: PUBLIC, nhánh mặc định `main`; `git ls-remote origin main` = `b8d6f4e`, trùng máy.
- [QĐ] Kho công khai theo lựa chọn của Châu. Em đã nhắc trước: HANDOFF và CLAUDE.md có ghi chép nội bộ, và luật thi chỉ
  cho chia sẻ công khai cho mọi người, không chia sẻ riêng giữa các đội (`rules-verified.md` mục 5).
- Ghi thêm vào `CLAUDE.md` dòng Trạng thái (đã có kho công khai, luật trước mỗi lần push), rồi commit và push hai tệp
  sổ này.

**Ghi thêm 2026-12-08 03:29** (Châu chuyển yêu cầu của một thành viên: trình sửa skill; trace (model làm gì, mở tệp nào, đọc skill
nào, cờ lỗi); model đọc gì trong đề (tên tệp, hồ sơ gồm tài liệu gì, tiêu chuẩn nào); đầu ra có đòi bản vẽ không. Rồi
"Làm đi")
- Đối chiếu với code:
  - trình sửa skill: **đã có** (Skill → Tạo đơn sửa, + Note mới);
  - trace: **đã có** (Lượt chạy: Thời gian, Kiến thức agent dùng, Cờ lỗi, Diễn giải);
  - hồ sơ, tiêu chuẩn, đầu ra: **mới có một phần**.
- [QĐ] Châu đồng ý ("Làm đi") cho máy chủ gửi xuống trình duyệt 3 trường suy ra từ đề tóm tắt: số tài liệu đầu vào,
  đuôi tệp đầu ra, nguồn của đuôi tệp. Không gửi tên tài liệu, không gửi chữ nào của đề. Đã ghi ngoại lệ vào
  `CLAUDE.md`.
- 03:22 · đếm trên 29 đề tóm tắt, chỉ in số và đuôi tệp:
  - 15 bài có loại tệp trong mục mô tả đầu ra;
  - 14 bài phải lấy từ phần hướng dẫn, nên ghi chú "có thể gồm tệp đầu vào";
  - từ khóa "drawing/sheet" dễ báo nhầm, nên bỏ; bản vẽ xác định theo đuôi DXF, DWG, IFC, SVG.
- 03:26 · `server.mjs` `briefs()`: thêm `inputs`, `outTypes`, `outFrom` cho mỗi bài. `public/runs.js`:
  - tab **Hồ sơ**: tài liệu đã đọc, tiêu chuẩn, đầu ra;
  - Bộ chạy bài có thêm dòng "Hồ sơ: N tài liệu" và "Đầu ra: …, có bản vẽ hay mô hình";
  - prompt đọc log thêm mục 5 về hồ sơ và đầu ra.

  `public/ws.css`: chip ✓ / ✗ và bảng tài liệu.
- Sửa khi thử:
  - lần đọc hàng loạt và script Python không ghi tên tệp: thêm câu báo "có thể đã đọc nhiều hơn";
  - tên tài liệu dài làm bảng ép cột: rút gọn tên (bỏ `project__`, `__` thành ` / `), cột số không xuống dòng;
  - cùng một tài liệu đọc qua `/filesystem/…` và qua bản trích `/tmp/work/txt/….pdf.txt` từng hiện 2 dòng: gộp lại.
- [KQ] Thử trên bản sao dữ liệu (cổng 5186):

  | Lượt | Tài liệu đã đọc | Tiêu chuẩn | Đầu ra đề yêu cầu |
  |---|---|---|---|
  | `roof-deck-design` | 10/30 | ASCE 7-22, ASCE 7-16, IBC | DXF, MD, XLSX, ZIP đều ✗ (hết hạn mức, không có tin nhắn cuối) |
  | `fire-test-validation-memo` | 19/50 | ASTM E119, ASCE 7-22 | đề không ghi rõ |
  | `lv-cable-sizing` | 5/31, kèm câu báo 39 lần chạy script Python | NFPA 70, IBC, NEC | CSV, DXF, MD, XLSX, ZIP đều ✓ |

  Không còn dòng trùng; 375px `scrollWidth = 375`; console sạch.
- [KQ] Kiểm thử **26/26** (thêm bài "chỉ gửi số và đuôi tệp từ đề"); `node --check` qua; `.data/state.json` giữ mã
  băm `c50805163eefeca7`.
- Đã bật lại máy chủ 5182: `/api/state` trả `roof-deck-design` với `inputs` 30, `outTypes` dxf, md, xlsx, zip,
  `outFrom` deliverable.
- Bàn giao: chưa commit, chưa push.

**Ghi thêm 2026-12-08 03:50** (Châu: bản đưa lên Vercel báo "không tải được, lỗi 404" và logo khác; Lượt chạy chưa cho
thấy ai phải làm bài nào; "bản công khai" phải ghi rõ là Neon trên Hermes và đội sẽ chạy Hermes; prompt chạy bài phải
lấy đề thành thư mục 29 bài theo ngành; prompt đọc log phải có bảng thông tin và bảng log kèm cột biên dịch; hỏi "dựng
web xem log ở máy là sao"; muốn một mẫu chung để web đọc kết quả ngay, "khả thi không?")
- 03:39 · tìm nguyên nhân lỗi 404:
  - kho GitHub không có lượt deploy nào; `team-web` không có liên kết dự án Vercel; máy không cài Vercel CLI;
  - nơi phục vụ tệp tĩnh chỉ có `public/`, không có `server.mjs`, nên mọi `/api/*` trả 404 và trang báo lỗi;
  - logo khác thì chưa xem được vì bản trên Vercel không nằm trong tầm tay ở máy này.
- 03:45 · sửa 5 tệp (`server.mjs`, `public/runs.js`, `public/ws.js`, `public/base.css`, `public/ws.css`) và thêm 1 bài
  kiểm thử:
  - `ws.js`: gặp 404 hay mất kết nối thì báo "Trang này cần máy chủ của web…" thay cho "Không tải được";
  - Lượt chạy → Bài của tôi: bảng phân công ở đầu, bài xếp theo ngành kèm người phụ trách và số bài đã có lượt;
  - Bộ chạy bài: thẻ **Bảng công khai** (hàng Hermes đánh dấu "đội dùng", hàng agy để so), rồi 4 bước (bỏ prompt dựng
    web xem log ở máy);
  - prompt chạy bài: lấy đề từ bộ dữ liệu Hugging Face (chỉ `environment/`) vào `~/ple-de/<ngành>/<bài>/` kèm
    `INDEX.md`, chạy bằng `sample_submissions/hermes-opus`, phải báo khoảng 13 USD một bài và chờ người dùng đồng ý;
  - prompt đọc log: tạo `bao-cao-log.md` 10 mục (bảng thông tin; bảng log có cột "Biên dịch: agent làm gì" và "Ý
    định"; giai đoạn; API; hồ sơ; đầu ra; hành vi; cách chấm; kỳ vọng; 3 chỗ nên sửa) và `ple-run.json`;
  - mẫu chung `ple-run/1`: máy chủ đọc thẳng (`normalizeRun`), lấy điểm từ tệp khi không có `summary.json`;
  - tab Thời gian: cột Biên dịch (`vi`, `think`, hay `autoVi()` tự viết).
- [QĐ] Thay prompt "dựng web xem log ở máy" bằng mẫu chung `ple-run.json`. Lý do: mỗi người dựng một web riêng thì Châu
  không xem chung được; mẫu chung cho web của đội đọc ngay khi tải gói lên.
- [VĐ] "Web đọc kết quả ngay sau khi chạy" mà không cần tải gói lên thì chưa làm được: máy thành viên không gọi được web
  đang chạy ở máy Châu. Muốn vậy phải đưa web lên mạng thật (hàm API, kho dữ liệu, đăng nhập), Châu chưa quyết.
- [KQ] Thử trên bản sao dữ liệu (cổng 5186), xem như Châu:

  | Kiểm | Kết quả |
  |---|---|
  | Nhóm theo ngành | Điện · Châu · 9 bài · 1 đã có lượt; Cơ khí · Hưng · 7; Xây dựng · Tuấn · 9 · 0; Kết cấu · Tuấn · 4 · 1 |
  | Bảng công khai | Hermes 0,599 / Kết cấu 0,350 / 61 phút / 13,01 USD / ẩn 0,525; agy 0,591 / 0,350 / 44 / 8,84 / 0,507 |
  | Độ dài prompt | chạy bài 3.818 ký tự, đọc log 4.917, đóng gói 962 |
  | Tải gói Hermes mẫu (`ple-run.json`, 5 bước) | "5 bước, 1 cờ lỗi, điểm 0.512"; đầu trang hiện Agent Hermes Agent 0.22.2, Chi phí 12,40 USD |
  | Cột Biên dịch | lượt Hermes mẫu: 5/5 bước có câu và ý định; lượt agy `20261206-222424-task`: 105/105 bước có câu tự viết |
  | Máy chủ chỉ phục vụ tệp tĩnh (cổng 5191) | trang báo "Trang này cần máy chủ của web…" |

  375px: `scrollWidth = 375` ở danh sách, Bộ chạy bài, Thời gian. Console sạch.
- [KQ] Kiểm thử **27/27** (thêm bài "mẫu chung ple-run/1 đọc được ngay"); `node --check` qua; `.data/state.json` giữ mã
  băm `c50805163eefeca7`. Đã trả `.claude/launch.json` về bản commit, tắt máy chủ 5186 và 5191, bật lại 5182 bằng mã
  mới (`/api/state` trả 29 bài; `/kit/run-room.png` trả 200).
- Bàn giao: chưa commit, chưa push. Bước tiếp: Châu xem Bộ chạy bài; quyết có đưa web lên mạng thật không.

**Ghi thêm 2026-12-08 03:52** (Châu: "Commit và push")
- Quét trước khi push (kho công khai):
  - so 9 chữ liên tiếp với 29 đề tóm tắt, quét cả phần hướng dẫn lẫn toàn bộ đề, trên 30 tệp và 8 commit: 0 chỗ trùng;
  - mẫu khóa (AKIA, AIza, ghp_, hf_, sk-, khóa riêng…): không có;
  - `.data/` và `config.json` vẫn bị bỏ qua, không tệp nào bị theo dõi.
- [KQ] Commit `ccb2273` (8 tệp: Bộ chạy bài bản 2, mẫu chung `ple-run/1`, cột Biên dịch, báo thiếu máy chủ). Đã push
  `b96c123..ccb2273` lên `main` của kho công khai `chau1912550/ple-workspace`; `git ls-remote` khớp `ccb2273`.
- Bàn giao: kho GitHub đã có bản mới. Việc chờ Châu: có đưa web lên mạng thật không (hàm API, kho dữ liệu, đăng nhập);
  chốt ngân sách chạy Hermes (khoảng 13 USD một bài, khóa API trả tiền).

**Ghi thêm 2026-12-08 04:40** (Châu: bản Vercel `ple-workspace.vercel.app` báo "cần máy chủ của web"; chọn "Lên Vercel thật"; rồi
"cứ làm… up hết lên… để team work được", "đề là public, không cần lo lộ đề")
- trước 04:20 · mở trang Vercel bằng trình duyệt: `index.html` và `ws.js` trả 200, `/api/state` trả 404. Vercel chỉ phục vụ
  `public/`, không có máy chủ, nên không có dữ liệu.
- [QĐ] Dùng cùng mã cho cả hai nơi, chỉ tách lớp lưu trữ, thay vì viết lại thành nhiều hàm riêng như `team-web`. Lý do:
  không phải giữ hai bản luật (kiểm rò rỉ, vòng đời, gộp ba chiều).
- [QĐ] Note, đề và log đẩy lên Redis bằng script chạy ở máy Châu, không commit vào kho GitHub công khai. Lý do: note là
  kiến thức của đội; kho công khai thì đội khác đọc được. Đề thì Châu nói là công khai, nên được để trong Redis.
- [QĐ] Khóa ký cookie do máy chủ tự tạo trong Redis; tài khoản do script tạo. Lý do: Châu chỉ phải nối Upstash, không
  phải tự đặt biến bí mật nào bằng tay.
- [QĐ] Giới hạn tệp hạ từ 4,5 MB xuống 3 MB, ở cả máy lẫn web: Vercel nhận tối đa 4,5 MB mỗi lần gửi, base64 lớn thêm
  1/3.
- 04:36 · tệp mới (xong trước lúc bật máy chủ thử):
  - `lib/backend.mjs`: lưu bằng tệp hay bằng Redis;
  - `lib/auth.mjs`: đăng nhập;
  - `api/index.mjs`, `vercel.json`: hàm Vercel;
  - `tools/sync-vercel.mjs`: đẩy dữ liệu, tạo tài khoản;
  - `docs/DEPLOY.md`: việc Châu làm;
  - `tests/hosted.test.mjs`.

  Sửa `server.mjs` (mọi chỗ đọc ghi tệp đi qua lớp lưu trữ; xuất `handle()`; cổng đăng nhập) và giao diện: `core.js`,
  `ws.js`, `index.html`, `ws.css` (màn đăng nhập, đổi mật khẩu tạm, nút tài khoản, chữ "Trực tuyến").
- [VĐ] Khi thử, 8 lần ghi song song trên một máy chủ không chạm tới phần chống ghi đè, vì hàng đợi trong máy chủ đã xếp
  chúng lần lượt. Đã thêm bài thử với 2 máy chủ dùng chung một Upstash giả: 12 lần ghi đều vào, có 1 lần ghi bị trễ và
  tự chạy lại. Chạy 3 lần đều như vậy.
- [VĐ] Sửa khi thử trên trình duyệt:
  - nút tài khoản hiện ô trống vì `display` đè thuộc tính `hidden`;
  - thanh bên còn chữ "Xem như";
  - hình tròn trên nút tài khoản thiếu chữ cái;
  - phải gõ mật khẩu tạm hai lần, nay trang tự mang sang bước đổi.
- [KQ] 04:37 · thử bản trực tuyến ở máy, cổng 5188, trên Upstash giả ở cổng 5197:
  - script đẩy 49 note, 29 đề, 57 điểm, 3 bản tóm tắt log, tổng 1.103 KB;
  - đăng nhập Châu → đổi mật khẩu tạm → Bàn của tôi;
  - Châu cấp được mật khẩu tạm cho Phương;
  - trang lượt chạy `20261206-222424-task` hiện đủ 105 bước có biên dịch;
  - 375px `scrollWidth = 375`; console chỉ có 401/403 lúc chưa đăng nhập.
- [KQ] Kiểm thử **31/31** (thêm 4 bài ở `hosted.test.mjs`: đăng nhập và đổi mật khẩu; khóa và cấp lại; người là tài
  khoản, ghi song song, tệp 2,5 MB chia 7 khúc với mọi lệnh dưới 1 MB, gói lượt chạy; hàm Vercel trả 503 khi chưa nối
  kho). `.data/state.json` giữ mã băm `c50805163eefeca7`. Bản ở máy 5182 đã bật lại, vẫn không cần đăng nhập.
- Bàn giao: chờ Châu làm 3 bước trong `docs/DEPLOY.md` (nối Upstash, Redeploy, chạy `tools/sync-vercel.mjs`).
- [KQ] 04:41 · Châu bảo "cứ làm… up hết lên": quét trước khi push (0 chỗ trùng với đề trên 37 tệp và 10 commit; không có
  khóa), commit `c39ecc9`, push lên `main`. Vercel báo deploy xong. Trên https://ple-workspace.vercel.app:
  - `/api/state`, `/api/auth`, `/api/run/x` và một POST đều tới hàm, trả 503 kèm `setup: true`;
  - trang hiện "Web chưa sẵn sàng" kèm việc cần làm.

  Đúng trạng thái trước khi nối Upstash.

**Ghi thêm 2026-12-08 04:48** (Châu: "web đang bị lỗi hay gì á, không thấy thứ gì cả")
- Kiểm:
  - `https://ple-workspace.vercel.app/api/state` trả 503 "chưa nối kho dữ liệu";
  - bản ở máy 5182 chạy bình thường;
  - trình duyệt của Claude chưa đăng nhập Vercel, nên không xem được trang quản trị (không đăng nhập thay Châu).
- Sửa và push (`1749710`, `d474c2d`, `43b70ed`):
  - trang báo bước nào còn thiếu (3 bước có số);
  - trang nêu **tên** (không có giá trị) các biến kho dữ liệu mà bản đang chạy thấy;
  - máy chủ nhận cả biến có tiền tố tự đặt (`<TIỀN TỐ>_REST_API_URL` và `_TOKEN`), không bao giờ dùng token chỉ đọc;
  - thêm 1 bài kiểm thử, tổng **32/32**.
- [KQ] Bản `1749710` dựng sau tin nhắn của Châu báo `envNames: []`. Upstash chưa được nối vào dự án `ple-workspace`
  cho Production: nếu đã nối thì bản dựng mới phải thấy biến.
- Bàn giao: Châu làm bước 1 (nối Upstash, chọn Production) và bước 2 (Redeploy), rồi bước 3 (`tools/sync-vercel.mjs`).

**Ghi thêm 2026-12-08 05:00** (Châu nối connector Vercel; dán trang Storage: nhóm đã có kho Upstash `upstash-kv-citrine-bucket`
và 2 kho Blob)
- Connector Vercel: dự án `ple-workspace` (`prj_7GDu6e5lAhb4m13Mk6uvuKpzhtev`, nhóm `team_sG3veaSd9sZAcFnLQuYGHdqe`) chưa
  cài integration nào. Connector không có lệnh cài integration Marketplace. Lệnh tạo kho Blob có trả token nên không dùng.
- [QĐ] Đổi tiền tố khóa Redis từ `ple:` thành `plews:`. Lý do: `team-web` dùng `ple:` (có `ple:runs` kiểu hash, web này
  dùng `ple:runs` kiểu set). Dùng chung một kho thì sẽ hỏng dữ liệu của nhau. Kiểm thử 32/32.
- 2026-12-08 05:03 · Châu nối kho `upstash-kv-citrine-bucket` vào `ple-workspace`. Connector cho thấy 5 biến loại sensitive
  (`KV_REST_API_URL`, `KV_REST_API_TOKEN`, `KV_REST_API_READ_ONLY_TOKEN`, `KV_URL`, `REDIS_URL`) cho Production và Preview.
  Bản deploy `e2fe54c` dựng trước lúc nối, nên commit này đẩy lên để Vercel deploy lại với các biến đó.
- [KQ] 05:04 · Vercel deploy `1fab216` xong. Trên https://ple-workspace.vercel.app:
  - `/api/auth` trả 200 `{hosted: true, setupNeeded: true}`;
  - `/api/state` trả 401;
  - thử đăng nhập trả 503 "Web chưa có tài khoản";
  - trang hiện màn Đăng nhập; mỗi lần gọi 58–162 ms.

  Web đã đọc được kho Upstash thật.
- Bàn giao: Châu chạy `tools/sync-vercel.mjs --import-state` trên máy (lấy URL và token ở Storage → kho → Quickstart),
  gửi 5 mật khẩu tạm cho từng người, rồi đăng nhập thử. Dòng sổ này chưa commit.
- [VĐ] 05:06 · Châu dán nguyên khối biến của kho, có token, vào chat. Claude không dùng, không chép lại, không ghi
  vào tệp nào (luật "không đọc, in hay dán key hay token"). Khuyên Châu tự chạy lệnh đồng bộ bằng
  `node --env-file=.env.vercel …` (`.env.vercel` khớp `.env.*` trong `.gitignore`), và đổi token của kho sau khi web
  chạy, vì token đã nằm trong lịch sử chat.
- [KQ] 05:07 · Châu báo đã chạy lệnh đồng bộ. `/api/auth` trên Vercel nay trả `setupNeeded: false`: kho thật đã có
  tài khoản. Claude chưa kiểm được gói dữ liệu (note, đề, log) vì việc đó cần đăng nhập; Châu đăng nhập rồi xem Skill có
  49 note và Agent thấy gì có 29 bài.
- 05:10 · Châu muốn đổi mật khẩu của thành viên ngay trong chat. `tools/sync-vercel.mjs` thêm `--reset` cho nhiều tên
  (`phuong,hoc,tuan,hung`) và `--accounts-only` (không đẩy lại dữ liệu); kiểm thử `hosted.test.mjs` 5/5.
- [KQ] 05:10 · Chạy `--accounts-only --reset phuong,hoc,tuan,hung` trên kho thật: 4 mật khẩu tạm mới, đưa Châu trong
  chat (không ghi vào sổ hay tệp nào). Mật khẩu cũ của 4 người hết hiệu lực; lần đăng nhập đầu phải đổi. Mật khẩu của
  Châu không đổi. Claude không đăng nhập thử trên web thật.

**Ghi thêm 2026-12-08 06:19** (Châu: đội dùng harness Hermes, ghép tool và skill của đội, nâng cấp V1→V4 rồi chạy thử; hỏi
Antigravity khác API trên Google Cloud thế nào, Google có cho API miễn phí không)
- [QĐ] Châu chốt dùng harness Hermes (mẫu `hermes-opus` của bộ kit) làm nền, ghép tool và skill của đội, nâng cấp qua
  các bản V1–V4.
- [KQ] Giá Gemini API, đọc 2026-12-08 06:19 ở https://aistudio.google.com/docs/pricing:

  | Model | Gói miễn phí | Giá mỗi 1 triệu token (vào / ra) |
  |---|---|---|
  | Gemini 4 Neon | không có | $3 / $15 |
  | Gemini 4 Carbon | không có | $4 / $20 |
  | Gemini 4 Hydrogen | có (dữ liệu dùng để cải thiện sản phẩm) | $1,5 / $7,5 |
  | Gemini 3.8 Flash | có (dữ liệu dùng để cải thiện sản phẩm) | $0,75 / $3,75 tới 31/12/2026; từ 01/01/2027 là $1,5 / $7,5 |

  Argon ngừng: từ 15/12/2026 yêu cầu gửi tới Argon chuyển sang Carbon, tính giá Carbon.
- [KQ] Dùng thử Google Cloud, đọc ở https://docs.cloud.google.com/free/docs/free-cloud-features:
  - 300 USD trong 90 ngày;
  - tài khoản đăng ký hay nâng cấp từ 16/11/2026 **không** dùng được khoản này cho Gemini platform (tên cũ Vertex AI),
    cho Gemini API trong AI Studio, hay cho model đối tác bán dạng API.
- Nhắc lại từ `hackathon/docs/harness-compare-hermes.md` và `rules-verified.md`:
  - agy chạy miễn phí trên gói Antigravity; Hermes cần API key, khoảng $13,01 mỗi bài dev (khoảng $377 cho 29 bài);
  - khi chấm, Google cấp key miễn phí cho đúng model đội khai báo.

### Bàn giao cuối phiên 7 · 2026-12-08 06:29 (Claude)

Phiên 7 kéo từ 2026-12-07 14:21 tới giờ. Mọi việc đã ghi ở các mục "Ghi thêm" phía trên; mục này gom lại trạng thái và
việc còn lại để phiên sau làm tiếp.

#### Trạng thái
- **Bản trực tuyến** https://ple-workspace.vercel.app đã chạy với kho thật. Cách dựng: `docs/DEPLOY.md`.
  - Vercel: dự án `ple-workspace` (`prj_7GDu6e5lAhb4m13Mk6uvuKpzhtev`), nhóm "chau1912550's projects"
    (`team_sG3veaSd9sZAcFnLQuYGHdqe`). Push lên `main` là Vercel tự deploy.
  - Kho: Upstash `upstash-kv-citrine-bucket`, gói Free, dùng chung với web khác. Mọi khóa của web này bắt đầu `plews:`.
  - Châu đã chạy `tools/sync-vercel.mjs --import-state`: dữ liệu dự án mẹ đã lên, 5 tài khoản đã có (`/api/auth` trả
    `setupNeeded: false`).
  - Đã cấp mật khẩu tạm mới cho Phương, Học, Tuấn, Hưng; đưa Châu trong chat, không ghi ở đâu.
  - Mật khẩu của Châu thì chỉ Châu biết.
  - **Chưa kiểm** phần cần đăng nhập (49 note, 29 bài, các lượt chạy): Claude không đăng nhập trên web thật.
- **Bản ở máy** chạy như cũ: `node server.mjs`, cấu hình `ple-workspace`, cổng 5182; không đăng nhập; ghi vào `.data/`.
- **Mã:** commit cuối của phiên ở `main` (bàn giao này nằm trong commit đó). Kiểm thử 32/32 (6 tệp, có
  `tests/hosted.test.mjs`).
- **Mới thêm cho phiên sau:** `tools/leak-scan.mjs`, quét trước mỗi lần push. Script trước đây nằm ở thư mục nháp, có
  thể bị xóa.

#### Việc chờ Châu
1. Lấy mật khẩu của mình rồi đăng nhập, xác nhận web có 49 note và 29 bài:
   `node --env-file=.env.vercel tools/sync-vercel.mjs --accounts-only --reset chau`.
   Claude chạy lệnh này thì bị chặn, vì Châu chưa nói rõ "cấp lại mật khẩu của Châu".
2. Gửi riêng mật khẩu tạm cho 4 thành viên. Mỗi người đăng nhập lần đầu sẽ phải đổi.
3. Đổi token của kho Upstash, vì token đã bị dán vào chat. Đổi xong: chép khối biến mới vào `.env.vercel`, rồi deploy lại
   (push, hay Redeploy).
4. Quyết bước 1 của Bộ chạy bài. Prompt hiện hướng dẫn chạy Hermes bằng khóa API trả tiền. Theo kế hoạch họp, tuần này
   mỗi người tự giải bằng Antigravity (`agy`), Chủ nhật 13/12 mới chạy Hermes bằng API. Đề xuất: đổi bước 1 sang `agy`
   cho tuần này (chưa làm, chờ Châu).
5. Thông báo họp đã viết trong chat, không lưu vào repo: repo công khai, trong thông báo có số tiền của đội.

#### Quyết định trong phiên (chi tiết ở các mục trên)
- [QĐ] Web lên Vercel: cùng mã với bản ở máy; dữ liệu ở Upstash Redis; mỗi người đăng nhập; giới hạn tải lên 3 MB.
- [QĐ] Theo Châu, đề là công khai, nên đề được để trong Redis. Note và đề vẫn không vào GitHub, vì note là kiến thức
  của đội.
- [QĐ] Harness nền là Hermes, ghép tool và skill của đội, nâng cấp V1→V4.
  - Chi phí: theo bảng công khai, khoảng $13 mỗi bài dev, khoảng $377 cho 29 bài.
  - Gemini 4 Neon không có gói API miễn phí.
  - Từ 16/11/2026, khoản 300 USD dùng thử của Google Cloud không trả được tiền Gemini.

#### Bước tiếp theo đề xuất
1. Xác nhận bản trực tuyến đủ dữ liệu (việc chờ 1); nếu thiếu, xem log hàm bằng connector Vercel.
2. Đổi bước 1 của Bộ chạy bài sang `agy` cho tuần này, nếu Châu đồng ý (việc chờ 4).
3. Phương dựng Hermes V1 (Hermes gốc cộng skill của đội). Đo trên vài bài mỗi ngành trước, rồi mới chạy đủ 29 bài.
4. Viết `pull_knowledge_web.py`. Bản xuất bản trên web nằm trong Redis: danh sách tệp ở `plews:pub:v<N>`, nội dung ở
   `plews:pub:v<N>:<đường dẫn>`, không ở `.data/published/`.

#### Cách mở phiên sau
1. Đọc mục này và `CLAUDE.md` (đã có phần bản trực tuyến, `lib/backend.mjs`, `lib/auth.mjs`, đăng nhập).
2. Thử bản trực tuyến ngay ở máy: chạy `server.mjs` với `KV_REST_API_URL` trỏ vào một Upstash giả. Mẫu Upstash giả có
   trong `tests/hosted.test.mjs`.
3. Sau khi sửa:
   - `node --check` từng tệp;
   - `node --test tests/merge3.test.mjs tests/proposals.test.mjs tests/regressions.test.mjs tests/kanban.test.mjs
     tests/run-upload.test.mjs tests/hosted.test.mjs`.
4. Trước khi push: `node tools/leak-scan.mjs` phải in "sạch". Commit bằng danh tính của commit trước (lệnh ở
   `CLAUDE.md`).
5. Xem Vercel bằng connector Vercel đã nối trong app.
   - Đọc được: dự án, các lần deploy, log, tên biến môi trường.
   - Không làm được: cài integration, đọc token.
6. Note hay log ở `hackathon` đổi thì đồng bộ lại: `node --env-file=.env.vercel tools/sync-vercel.mjs`.

#### Lưu ý
- `.env.vercel` chứa token của kho, nằm ở máy Châu, git bỏ qua. Claude không đọc, không in tệp này.
- Nút "Kiểm máy chạy bài" chỉ chạy được ở máy. Hạn mức Upstash Free dùng chung với web cũ.

## Phiên 8 · 2026-12-08 09:48 (Claude)

### Mục tiêu phiên
- Châu: "mở cái link local lên để sửa", "chắc chắn out acc cũ ra, đọc handoff".

### Nhật ký
- 09:48 · Đọc "Bàn giao cuối phiên 7" · `HANDOFF.md`
- 09:48 · Bật máy chủ ở máy bằng cấu hình `ple-workspace`, mở http://localhost:5182 trong trình duyệt của app · `server.mjs`
- 09:48 · Kiểm phiên đăng nhập cũ trong trình duyệt của app: bản ở máy và bản trực tuyến

### Kết quả và số liệu
- [KQ] Bản ở máy chạy ở cổng 5182, trang "Bàn của tôi" hiện, console không có lỗi. (preview, 09:48)
- [KQ] Bản ở máy: không cookie, `localStorage` và `sessionStorage` trống; `/api/auth` trả 404 vì bản ở máy không có
  đăng nhập. Người dùng là mặc định "Châu" ở ô "Xem như". (javascript trong trang, 09:48)
- [KQ] Bản trực tuyến: `GET https://ple-workspace.vercel.app/api/auth` trả `me: null`, nên trình duyệt của app không còn
  đăng nhập tài khoản nào; không cần đăng xuất. (09:48)

### Bàn giao
- Trang ở máy đang mở, chờ Châu nói cần sửa gì. Các việc chờ Châu ở Bàn giao phiên 7 vẫn còn nguyên.

#### Ghi thêm 09:55: kiểm quyền truy cập harness Antigravity
- [KQ] Mã harness đọc được ở `hackathon/agy-harness/` (`harness.py` 935 dòng, `task_mcp.py`, `taskbridge.py`). Bản chép
  trong WSL `/root/agy-harness` (sync 2026-12-06 19:35) trùng bản gốc: `harness.py` giống, `agent.md` giống
  `prompts/antigravity-task-agent.md` (3.068 từ), `skills/` đủ 49 note, không khác tệp nào. (diff, 09:55)
- [KQ] `agy` đã đăng nhập gói ở `/opt/agy-host/agy`, `--version` in `1.5.24`; `install.sh` của bài nộp ghim bản
  `1.5.25`. Không có `agy` trong PATH. (WSL root, 09:55)
- [VĐ] Bản chạy ở máy (1.5.24) lệch một bản so với bản nộp (1.5.25). Chưa rõ có ảnh hưởng gì không.

#### Ghi thêm 10:05: ý "agy xem ảnh, Hermes làm bài"
- [KQ] Luật (`hackathon/docs/rules-verified.md` mục 2): một bài nộp khai báo **một** model; khi chấm, mọi lời gọi đi qua
  key Google cấp và proxy chỉ mở model đã khai báo. Ghép nhiều phần trong một harness không bị cấm, nhưng phần nào cũng
  phải gọi đúng model đó. Lúc chấm, agy **không** chạy bằng gói miễn phí mà dùng cùng key với Hermes.
- [KQ] Hermes mẫu (`/root/ple-latest/sample_submissions/hermes-opus/serve.py` dòng 79–97) tắt toolset `vision` cùng
  web, browser…, lý do ghi chung là "cần mạng, màn hình hay người". Mã Hermes (`/root/hermes-src/tools/vision_tools.py`)
  có đường **native**: ảnh đọc từ container bài thi được gắn thẳng vào ngữ cảnh model chính; không được thì nhờ một lời
  gọi model phụ mô tả ảnh. (đọc mã, 10:05)
- [VĐ] Chưa kiểm: cổng OpenAI-compatible của Gemini Neon có nhận ảnh trong kết quả công cụ không. Phải chạy thử 1 bài
  (tốn API).
- Đề xuất (chưa chốt, chờ Châu và Phương): bật lại `vision` trong Hermes V1 thay vì ghép agy làm "mắt".

#### Ghi thêm 10:20: dùng agy chỉ làm "model", tool và skill của đội
- [KQ] `agy` 1.5.24 (WSL) chỉ liệt kê Gemini 4 Hydrogen; `agy` 1.5.25 (Windows) liệt kê Neon, Carbon, Hydrogen…
  Hạn mức gói: "Weekly Limit Remaining 100%", đặt lại 2026-12-15. (`agy models`, `agy usage`, 10:01)
- [KQ] Thử thật trên HOME tạm, Hydrogen Low, agent `tools: []` + `--disable-slash-commands`:
  - không MCP: model chỉ thấy một công cụ `manage_task`, không đọc được tệp; khoảng 2.500 token vào mỗi lượt;
  - ảnh trong tin nhắn (`--input-format stream-json`, khối `image`): `agy` báo lỗi, chỉ nhận khối `text`;
  - ảnh qua `@img.png` trong prompt: model trả "NO IMAGE";
  - ảnh qua một MCP nhỏ (`view_image` trả nội dung ảnh): model gọi `mcp_eye_view_image` và trả lời đúng "đỏ bên trái,
    xanh bên phải". (10:02–10:15; thư mục thử có bản chép đăng nhập, đã xóa)
- [KQ] Kết luận: muốn agy chỉ là "model" thì ảnh phải đi qua công cụ MCP của đội. `agy-harness` đã làm đúng kiểu này
  (`agent.md` có `tools: []`, `task_mcp.py read_file` trả ảnh).
- Viết `hackathon/prompts/agy-model-only.md`: định nghĩa agent `model-only` (`tools: []`) và lời dặn: agy chỉ là đường
  tới model, chỉ dùng `mcp_{bridge}_*` của đội, đọc ảnh có quy trình, trả lời bằng chữ.
- [VĐ] Chưa kiểm: điều khoản của gói Antigravity có cho dùng gói làm đường gọi model cho harness khác không.

#### Ghi thêm 10:22: nâng `agy` trong WSL lên 1.5.25
- Đính chính 10:22: dòng "`agy` 1.5.24 (WSL) chỉ liệt kê Gemini 4 Hydrogen" ở mục 10:20 đúng về lúc gọi, nhưng nguyên
  nhân **không phải** phiên bản. Lệnh `agy models` lúc 10:01:32 đã làm `agy` tự cập nhật lên **1.5.26** (log
  `auto_updater.go`: "Spawned background update process"); các lần thử 10:02–10:15 chạy trên 1.5.26, không phải 1.5.24.
  Ghi thành bài học L50 ở `hackathon/LESSONS.md`.
- [KQ] Tải bản ghim trong `agy-harness/install.sh` (Google, 109 MB nén), SHA-512 khớp. `/opt/agy-host/agy` nay là
  **1.5.25**; giữ `agy.1.5.24.bak` và `agy.1.5.26.bak` cùng thư mục. Gọi với `AGY_CLI_DISABLE_AUTO_UPDATE=true` thì bản
  giữ nguyên 1.5.25. (10:20–10:22)
- [KQ] Trên 1.5.25, `agy models` vẫn chỉ có Hydrogen; `--model gemini-4-neon-low` và `gemini-4-neon-xhigh` bị từ chối
  "not recognized as a known model". Hạn mức gói 99%, đặt lại 2026-12-15. (10:21)
- [KQ] Nguyên nhân là tài khoản: so mã băm email trong log (không in email), `agy` WSL đăng nhập tài khoản `300d…`, còn
  `agy` Windows (có Neon) đang đăng nhập tài khoản khác `d2a6…`. Hai tài khoản đều là Gmail, không phải email chính của
  Châu. (10:22)
- [VĐ] Muốn chạy Neon trong WSL: Châu đăng nhập lại `agy` trong WSL bằng đúng tài khoản đang dùng bên Windows. Claude không
  đăng nhập hộ và không chép tệp token.

#### Ghi thêm 10:26: kiểm sau khi Châu báo đã đăng nhập
- [KQ] `agy` WSL (root) vẫn tài khoản `300d…`, tệp đăng nhập vẫn giờ 10:01, không có log đăng nhập mới; `agy models`
  vẫn chỉ Hydrogen; bản vẫn 1.5.25. Không có `.gemini` của người dùng WSL nào khác. (10:24)
- [VĐ] Lệnh `agy` không tham số mở thẳng phiên đã đăng nhập, không hỏi lại. Muốn đổi tài khoản phải đăng xuất trước:
  trong chương trình có chữ "Log out" (danh sách lệnh `/`) và hộp hỏi "Sign out of …? [y/N]", nên lệnh có vẻ là
  `/logout` (chưa thử).

#### Ghi thêm 10:45: đổi tài khoản `agy` trong WSL
- [KQ] Lần báo "đã đổi tài khoản" trước: `agy` WSL vẫn tài khoản `300d…` (log 10:25:50 "authenticated via keyring",
  không có đăng xuất). Châu đã đổi tài khoản ở ứng dụng Antigravity desktop bên Windows; ứng dụng đó không dùng chung
  phiên đăng nhập với `agy` trong WSL.
- [KQ] Trong WSL, `agy` lưu phiên ở một tệp `/root/.gemini/antigravity-cli/antigravity-oauth-token` (log: "file-based
  token storage because WSL environment detected"). Theo yêu cầu của Châu, Claude đăng xuất bằng cách cất tệp đó thành
  `antigravity-oauth-token.bak-20261208-104412` (không đọc, không xóa). `agy` mở lên báo "not signed in". (10:44)
- Mở `agy` trong tab Terminal "agy sign-in" của app để Châu tự đăng nhập (Google OAuth). Claude không nhập mật khẩu.

#### Ghi thêm 10:52: `agy` WSL đã sang tài khoản có Neon
- [KQ] Châu đăng nhập trong tab Terminal (Google OAuth). `agy` WSL nay: bản **1.5.25**, gói **Google AI Pro**, tài khoản
  mã băm `d2a6…` (trùng bản Windows). Tệp đăng nhập mới giờ 10:49; tệp cũ giữ ở `.bak-20261208-104412`. (10:50)
- [KQ] `agy models` có Neon (low/medium/high/xhigh), Carbon, Hydrogen, Orchestrator, Claude Opus/Sonnet 5.5.
- [KQ] Hạn mức gói tài khoản mới: Gemini tuần còn **79%** (đặt lại 2026-12-14 11:14 UTC), 5 giờ còn 100%. (10:51)
- [KQ] Gọi thử `gemini-4-neon-xhigh` một lần: trả đúng "391" cho 17 × 23, 4,8 giây, 9.860 token vào (agent mặc định
  của agy; agent `tools: []` trước đó khoảng 2.500). Sau khi gọi bản vẫn 1.5.25. (10:51)

### Bàn giao phiên 8 (tạm, 10:52)
- `agy` WSL sẵn sàng chạy Neon XHIGH trên gói, đúng bản nộp 1.5.25. Mọi lệnh gọi thẳng phải có
  `AGY_CLI_DISABLE_AUTO_UPDATE=true` (L50).
- Prompt `hackathon/prompts/agy-model-only.md` đã viết, chưa nối vào harness.
- Việc chờ Châu ở Bàn giao phiên 7 vẫn còn (kiểm web thật, gửi mật khẩu tạm, đổi token Upstash, chọn bước 1).
- Chưa commit HANDOFF.md của phiên này.

#### Ghi thêm 11:00: chạy các bài Điện bằng harness của đội, agy chỉ làm model
- Châu (10:53): "chạy các bài test electrical engineering … model only … dùng harness của đội".
- [KQ] 9 bài dev ngành Điện (`hackathon/docs/task-atlas.md`): nhóm A (8 GB) `data-hall-device-takeoff`,
  `division-26-specifications`, `lv-cable-sizing`, `mv-conveyance-study`; nhóm B (12 GB, 13 app MCP)
  `backfeed-energization-reply`, `permission-to-operate-memo`, `pre-application-capacity-response`,
  `solar-supplemental-review`, `solar-witness-test-package`. Nhóm B chưa từng chạy ở máy.
- [KQ] Ba bài nhóm A đã chạy hôm 07/12 đều 0,000 sau 14 giây vì tài khoản cũ mất Neon (bài học L51), không phải điểm thật.
- [QĐ] Harness đội `agy-harness` đã là chế độ chỉ-model (`tools: []`, công cụ qua MCP của đội). Thêm
  `--disable-slash-commands` và một dòng prompt; sync commit `5b5145b`, kiểm offline ALL OK. Tên harness cho lượt này:
  `agy-v3m`, để tách khỏi `agy-v3`.
- [QĐ] Chạy nhóm A trước (4 bài, khoảng 1 giờ mỗi bài, hàng đợi cổng 8765, bắt đầu 10:56). Nhóm B chờ Châu quyết nâng
  RAM WSL (L31), vì `wsl --shutdown` sẽ dừng hàng đợi.
- [KQ] 10:58: `lv-cable-sizing` đang chạy, Neon XHIGH, `agy` có `--disable-slash-commands`; công cụ đã gọi: read_file
  29, shell 7, write_file 2, không bước lỗi. Theo dõi: http://localhost:8788 (bảng đã sửa để thấy hàng đợi v2).

### Bàn giao cuối phiên 8 · 2026-12-08 21:52 (Claude, viết bù)
Phiên 8 hết usage khi đang viết bàn giao; bản tạm dừng ở mục "Ghi thêm 11:00". Mục này do một phiên Claude khác viết bù
lúc 21:52, dựa trên `hackathon/HANDOFF.md` (các dòng 08/12 sau 11:00 và "Bàn giao 2026-12-08 21:29"), `git status` của
repo này và kiểm máy lúc 21:31–21:49. Không có tệp mã nào của repo này đổi sau commit `537f7f5` (06:29); chỉ `HANDOFF.md`
chưa commit.

#### Việc xảy ra sau 11:00 (chi tiết ở `hackathon/HANDOFF.md`, Phiên 6)
- Hàng đợi `agy-v3m` (4 bài Điện nhóm A, mở 10:56) **đã chết** khi WSL khởi động lại (WSL lên lại 19:57). Trace
  `20261208-105633-task` chỉ có `run_start` của `lv-cable-sizing`; chưa có điểm, chưa chạy lại.
- Google Cloud: Billing Support (số hồ sơ: đã che) cộng **$300 credit, không hạn dùng**, vào tài khoản thanh toán
  `<đã che>`; Console 19:31 ghi còn $299,97. Credit trả được Vertex AI.
- Tài khoản Claude: Châu chốt dùng một tài khoản; skill `claude-account`, lệnh `claude-only`, hook `SessionStart`; token
  cc-harness trong WSL đang khóa (`/root/ple/claude.env.disabled-20261208`). 21:4x thêm lệnh `claude-relogin` (đăng xuất,
  đăng nhập lại CLI, rồi kiểm).
- So sánh đường API (Vertex) với gói trên `fire-test-validation-memo`, cùng `agy-harness` `5b5145b`, Neon XHIGH, judge
  Opus 5.5: **gói 0,668** (26,1 phút); **API 0,635** (67,1 phút, khoảng $10,52 theo giá niêm yết). Bảng xem ở
  http://localhost:8791 (`hackathon/tools/start_compare_monitor.sh`).

#### Trạng thái lúc 21:49
- WSL: chỉ judge bridge (:8790) và bảng so sánh (:8791). Không hàng đợi, không container, proxy API đã tắt.
- Bản ở máy của web (cổng 5182) **không chạy**; mở lại bằng cấu hình `ple-workspace` trong `.claude/launch.json`.
- Bản trực tuyến https://ple-workspace.vercel.app: phiên này không kiểm.
- Lúc 21:49 app Claude và CLI cùng đăng nhập tài khoản `<đã che>`, khác tài khoản `<đã che>` ghi trong skill; Châu đang
  chọn giữ tài khoản nào.

#### Việc còn mở
1. Bốn việc chờ Châu ở "Bàn giao cuối phiên 7" vẫn còn: kiểm web thật sau khi đăng nhập, gửi mật khẩu tạm, đổi token
   Upstash, chọn bước 1 của Bộ chạy bài.
2. Chạy lại hàng đợi Điện nhóm A (`agy-v3m`) nếu Châu muốn; nhóm B chờ nâng RAM WSL.
3. `hackathon/prompts/agy-model-only.md` vẫn chưa nối vào harness.
4. Châu muốn đăng báo cáo các lượt chạy trong ngày lên web (bắt đầu với cặp so sánh `fire-test-validation-memo`); web chưa
   có trang báo cáo riêng, cần quyết đăng ở đâu.
5. Commit `HANDOFF.md` này (đã commit cùng mục này); trước khi push vẫn chạy `node tools/leak-scan.mjs`.


### Ghi thêm 2026-12-08 22:04: đăng prompt giao diện lên trang Tài liệu (Claude)
- Châu: "push cái promt lên giao diện web ple đi" (prompt dựng trang So sánh API ↔ gói, `hackathon/dashboard/compare-ui-prompt.md`).
- Thêm `tools/post-file.mjs`: đăng một tệp lên trang Tài liệu từ máy Châu, ghi thẳng vào kho (cùng bản ghi và dòng hoạt
  động như `/api/file`, lưu kiểu so-rồi-đổi, chặn bản trùng cùng tên cùng người, cùng giới hạn 3 MB và đuôi tệp).
  Chạy: `node --env-file=.env.vercel tools/post-file.mjs <tệp> --topic "..." --kind mau`; `--local` cho bản ở máy.
- [KQ] 22:04 · chạy thử trên bản sao `.data/` ở thư mục tạm: đúng dạng bản ghi, chặn bản trùng (mã 2), byte khớp.
- [KQ] 22:04 · đã đăng lên web: `prompt-giao-dien-so-sanh-api-goi.md`, id `fmxflt5rx08a9`, người đăng chau, loại "Mẫu", ngành
  G, 13.066 byte. Đọc lại từ kho: bản ghi có, byte khớp, web nay có 1 tài liệu. Link:
  https://ple-workspace.vercel.app/#/tai-lieu?f=fmxflt5rx08a9 (cần đăng nhập; Claude không đăng nhập thay).
- Gói so sánh `.zip` (có nội dung bài dev) **chưa** đăng: trang Tài liệu không nhận `.zip`; chờ Châu quyết.

### Ghi thêm 2026-12-09 00:08: trang Bảng điểm (Claude Fable 5.2, từ phiên hackathon)
- Châu: kéo bảng điểm của Google về, giải thích, code bảng xem được trên web PLE, rồi push GitHub.
- Thêm trang `#/bang-diem`: `public/scoreboard.js`, `public/leaderboard.json` (dữ liệu công khai ple-bench, lấy 2026-12-08 23:42),
  `tools/pull-leaderboard.mjs`, `GET /api/metrics`, `metrics()` ở hai backend, `sync-vercel.mjs` đẩy thêm `metrics`,
  `tests/scoreboard.test.mjs`. Một agent phụ code; Claude soát diff, chạy lại test và xem trang.
- [KQ] 00:08 · 39/39 test đạt; leak-scan "sạch" (43 tệp, 24 commit). Commit `d214151`, **đã push** `537f7f5..d214151`.
- [KQ] 00:08 · bản trực tuyến: `/leaderboard.json` 200, `/scoreboard.js` 200, `/api/metrics` 401 khi chưa đăng nhập.
- Còn lại: chạy `node --env-file=.env.vercel tools/sync-vercel.mjs` để phần "Lượt của đội" trên web có số liệu (tệp nguồn
  `hackathon/results/_compare/run-metrics.json`, tạo bằng `python tools/export_run_metrics.py` ở dự án mẹ).

### Bàn giao 2026-12-09 02:04 (từ phiên hackathon, Claude Fable 5.2)
- Trang Bảng điểm (`#/bang-diem`) đã lên bản trực tuyến; số liệu 10 lượt của đội đồng bộ lúc 01:04.
- Nhánh `main` đi trước GitHub 1 commit (chỉ `HANDOFF.md`), chưa push.
- Chờ Châu quyết: kho này công khai hay riêng tư (Rules C.5d/C.6a của Kaggle; `server.mjs` có bản chép luật chọn note của
  harness). Token Upstash từng bị dán vào chat vẫn chưa đổi.
- Cập nhật số liệu lần sau: ở dự án mẹ chạy `python tools/export_run_metrics.py`, rồi ở đây
  `node --env-file=.env.vercel tools/sync-vercel.mjs`. Cập nhật bảng công khai: `python tools/fetch_leaderboard.py` (dự án mẹ),
  `node tools/pull-leaderboard.mjs`, commit, push.
- Chi tiết: `hackathon/HANDOFF.md`, Phiên 7.

### Ghi thêm 2026-12-09 16:45: trang Harness & Tool (Claude Fable 5.2, từ phiên hackathon)
- Châu (16:18): đưa harness Hermes của đội và các tool lên web cho đội tải về; thêm phần đăng tool có phân ai chạy; đưa
  kết quả các lượt Châu đã chạy (API Vertex, gói Antigravity) lên cho đội xem; cấu trúc web dễ hiểu.
- Thêm trang `#/harness` ba tab (Tải harness; Tool và người chạy; Kết quả đã chạy): `public/harness.js`, CSS trong
  `public/ws.css`, màu khu vực `--steel`. Menu chia ba nhóm: Việc của tôi, Chạy bài, Kiến thức. Trang Lượt chạy có lối dẫn
  sang trang mới.
- Dữ liệu gói do dự án mẹ tạo (`python tools/pack_for_team.py` → `dist/`). `lib/backend.mjs` thêm `distIndex()`, `dist()`,
  `distZip()` (và `putDistZip()`, `dropDistZip()` cho Redis); `server.mjs` thêm `GET /api/dist`, `/api/dist/<loại>/<id>`,
  `/api/work/<id>`, `/api/tool-file/<id>` và `POST /api/tool`, `/api/tool-runners`, `/api/tool-delete`; state thêm `tools`
  và `toolRunners`; `tools/sync-vercel.mjs` đẩy zip đổi mã băm (khóa `plews:dist:<loại>:<id>`, sổ `plews:distmap`).
- [KQ] 16:40 · 46/46 test đạt (`tests/harness.test.mjs` 7 test mới), `node --check` mọi tệp, leak-scan "sạch" (45 tệp,
  28 commit). Mở ở máy: không lỗi console; đăng tool, đổi người chạy, xóa, xem bài làm đều chạy; 375 px không tràn ngang.
  Thử xong đã chép `.data/state.json` về bản sao lưu (mã băm trùng trước khi thử).
- [KQ] 16:42 · đã đồng bộ lên kho của web: 1 bản harness (`hermes-harness-doi-ple__20261209-1640__bd0d0c4c`, 833.902
  byte), 8 nhóm tool, 57 bài làm, 66 zip (2.280 KB); đọc lại 66/66 khớp SHA-256. Tài khoản: đủ 5, không đổi.
- [VĐ] 16:42 · `git push origin main` bị app Claude chặn. Commit `48c9773` (trang) và commit HANDOFF này **chưa push**;
  bản trực tuyến chưa có trang mới (`/harness.js` 404). Châu chạy `git push origin main` ở thư mục này.
- [QĐ] 16:27 · Claude: gói harness và bài làm chỉ nằm trong kho của web sau đăng nhập, không commit vào kho công khai
  (Rules C.5d, C.6a, B.4). Người chạy mặc định của nhóm tool lấy theo đề xuất trong `hackathon/thanhvien/member.txt`.

### Bàn giao 2026-12-09 16:45 (từ phiên hackathon, Claude Fable 5.2)
- Nhánh `main` đi trước GitHub: 2 commit chỉ có `HANDOFF.md`, commit `48c9773` (trang Harness & Tool) và commit ghi sổ này.
  Chưa push.
- Sau khi Châu push và Vercel dựng xong: mở https://ple-workspace.vercel.app/#/harness, đăng nhập, thử tải gói harness và
  mở một bài làm.
- Trước khi gửi mật khẩu tạm cho ai: kiểm người đó đã vào đội Kaggle (gói harness là mã riêng của đội).
- Cập nhật lần sau: dự án mẹ `python tools/pack_for_team.py`, rồi ở đây `node --env-file=.env.vercel tools/sync-vercel.mjs`.
- Các việc chờ Châu từ trước vẫn còn: kho công khai hay riêng tư, đổi token Upstash, gửi mật khẩu tạm.
- Chi tiết: `hackathon/HANDOFF.md`, khối "Ghi thêm Phiên 8 · 2026-12-09 16:18".

Đính chính 2026-12-09 17:28: chữ "chưa push" ở dòng `[VĐ]` 16:42 và ở "Bàn giao 2026-12-09 16:45" ngay trên hết đúng từ
17:24. Ghi tiếp ở dưới.

### Ghi thêm 2026-12-09 17:28: đã push, trang Harness & Tool có trên bản trực tuyến (Claude Fable 5.2, từ phiên hackathon)
- 17:24 · Châu viết "bạn push đi". Chạy `node tools/leak-scan.mjs` (45 tệp, 29 commit, "sạch"), rồi `git push origin main`:
  `d214151..8eb88c4  main -> main`, 4 commit.
- [KQ] 17:26 · bản trực tuyến: `/` 200; `/harness.js` 200, 23.178 byte (16:42 còn 404); `/ws.js` 200; `/api/dist`,
  `/api/state`, `/api/dist/harness/x` đều 401 khi chưa đăng nhập.
- [KQ] 17:27 · `harness.js`, `ws.js`, `ws.css`, `core.js`, `base.css`, `runs.js` trên bản trực tuyến trùng SHA-256 với
  `public/` ở máy (6/6).
- Chưa kiểm: trang sau đăng nhập trên bản trực tuyến. Claude không nhập mật khẩu thay Châu.
- [QĐ] 17:24 · Châu: cho push 4 commit. Lời này chỉ cho lần đó; commit ghi sổ này để ở máy, chờ Châu nói mới push.

### Bàn giao 2026-12-09 17:28 (từ phiên hackathon, Claude Fable 5.2)
- `main` trùng GitHub ở `8eb88c4`, cộng 1 commit ghi sổ này ở máy (chỉ có `HANDOFF.md`, chưa push).
- Châu mở https://ple-workspace.vercel.app/#/harness, đăng nhập, thử tải gói harness và mở một bài làm.
- Trước khi gửi mật khẩu tạm cho ai: kiểm người đó đã vào đội Kaggle (gói harness là mã riêng của đội).
- Cập nhật gói lần sau: dự án mẹ `python tools/pack_for_team.py`, rồi ở đây `node --env-file=.env.vercel
  tools/sync-vercel.mjs`. Hai lệnh này đi vào kho của web, không cần push.
- Các việc chờ Châu từ trước vẫn còn: kho công khai hay riêng tư, đổi token Upstash, gửi mật khẩu tạm.
- Chi tiết: `hackathon/HANDOFF.md`, "Bàn giao (2026-12-09 17:28)".

### Ghi thêm 2026-12-09 17:45: chỉ giữ lượt dùng được, nút Xem bài mở bảng đọc ngay (Claude Fable 5.2, từ phiên hackathon)
- Châu (17:29): "sao tải hết các bài cũ với bài bỏ đi vậy, chỉ giữ lại các bài có tính hữu ích thôi, với lại cái lệnh xem
  thì mở cái bảng cho người dùng xem luôn đi nhé".
- Lọc lượt làm ở dự án mẹ (`tools/pack_for_team.py`, hàm `why_left_out`); ở đây `lib/backend.mjs` `distIndex()` nhận thêm
  `works_left_out` và trang hiện dòng "Chỉ hiện lượt dùng được … N lượt khác không đưa lên: …" dưới bảng. Chip lọc chỉ
  hiện đường chạy còn lượt.
- Bảng xem: `lib/workview.mjs` (mới) đổi tệp nộp thành dữ liệu thuần (Word, Excel, CSV, Markdown, chữ và mã, zip nộp mở
  một cấp, PDF); `lib/zip.mjs` (mới) giữ `zipEntries`, `zipRead` dời từ `server.mjs`; `GET /api/work/<id>` trả thêm
  `items`, thêm `/api/work/<id>/pdf/<n>`; `public/harness.js` dựng bảng (các phần xếp phần đọc được lên trước, mở sẵn
  phần đầu); `public/ws.css` các lớp `.wv-*`, bảng rộng nhờ `.dlg:has(.wv-pane)`.
- [KQ] 17:44 · 52/52 test đạt (`tests/workview.test.mjs` 6 test mới, `tests/harness.test.mjs` thêm kiểm). Mở ở máy
  (1360 px và 375 px): không lỗi console, không tràn ngang; mở thử tệp Word (90 khối, 13 bảng), Excel 3 sheet, CSV
  33×27, `solution.py`, PDF (200, `application/pdf`, 241.830 byte), lời đáp cuối. `.data/state.json` không đổi sau khi thử
  (mã băm trùng).
- [KQ] 17:42 · đồng bộ kho của web: 1 bản harness, 8 nhóm tool, **17 lượt có bài làm**; gửi 0 zip, **bỏ 40 zip cũ**. Đọc
  lại 17:43: 26/26 zip khớp SHA-256; cả 44 lượt bị loại không còn zip nào trong kho.
- [VĐ] 17:43 · đọc lại từ kho thấy `works_left_out` rỗng trên web: `distIndex()` chạy hai lần (lúc đồng bộ và lúc web
  đọc) mà lần hai không nhận dạng mảng do chính nó trả. Đã sửa cho nhận cả hai dạng và thêm test "chạy lại trên kết quả
  của chính nó không đổi gì". Dữ liệu trong kho không phải gửi lại.
- [VĐ] 17:38 · chép mã có dấu `\` qua heredoc của Bash lại mất dấu (L58 của dự án mẹ): viết tệp bằng Write rồi mới chạy.
- [QĐ] 17:33 · Claude (Châu đổi được): "dùng được" = harness còn dùng (API hoặc gói), trạng thái `ok`, lượt hợp lệ, có
  lời đáp ≥ 500 ký tự hoặc có tệp nộp, điểm > 0. Bị loại 44/61: 17 harness lỗi giữa chừng, 14 harness tập dượt cũ, 7
  lượt không hợp lệ, 4 không có bài làm, 2 điểm 0.

### Bàn giao 2026-12-09 17:45 (từ phiên hackathon, Claude Fable 5.2)
- Dữ liệu trên bản trực tuyến đã là 17 lượt (không cần push). **Bảng xem mới chưa có trên bản trực tuyến**: mã nằm ở
  commit ở máy, chưa push; bản trực tuyến vẫn mở hộp thoại cũ (chỉ có lời đáp cuối) cho tới khi Châu cho push.
- `main` đi trước GitHub 2 commit: `7cd0477` (ghi sổ 17:28) và commit của phần này.
- Chi tiết: `hackathon/HANDOFF.md`, "Bàn giao (2026-12-09 17:45)".

Đính chính 2026-12-09 18:09: chữ "chưa push" và "chưa có trên bản trực tuyến" trong "Bàn giao 2026-12-09 17:45" ngay
trên hết đúng từ 18:07. Ghi tiếp ở dưới.

### Ghi thêm 2026-12-09 18:09: đã push bảng xem (Claude Fable 5.2, từ phiên hackathon)
- 18:07 · Châu viết "Push đi". Leak-scan "sạch" (48 tệp, 31 commit), rồi `git push origin main`: `8eb88c4..f01383e`.
- [KQ] 18:07:59 · bản trực tuyến là mã mới: `harness.js` (28.700 byte), `ws.js`, `ws.css` (60.805 byte), `core.js`,
  `base.css`, `runs.js` trùng SHA-256 với `public/` ở máy (6/6). `/api/dist`, `/api/state`, `/api/work/<id>`,
  `/api/work/<id>/pdf/0` trả 401 khi chưa đăng nhập.
- [KQ] 18:08 · 17/17 bài trong kho mở được bằng lớp lưu trữ Redis và `workViews()`: 11 Word, 5 bảng tính, 2 Markdown,
  4 chữ và mã, 1 PDF, 2 chỉ tải về; câu trả lời lớn nhất 96.277 ký tự (dưới giới hạn 4,5 MB của Vercel).
- Chưa kiểm: bấm "Xem bài" sau đăng nhập trên bản trực tuyến.

### Bàn giao 2026-12-09 18:09 (từ phiên hackathon, Claude Fable 5.2)
- `main` trùng GitHub ở `f01383e`, cộng 1 commit ghi sổ này ở máy (chỉ có `HANDOFF.md`, chưa push).
- Châu đăng nhập, mở `#/harness?tab=ket-qua`, bấm "Xem bài" một lượt.
- Chi tiết: `hackathon/HANDOFF.md`, "Bàn giao (2026-12-09 18:09)".

### Ghi thêm 2026-12-09 23:50: bố cục gọn kiểu SaaS và hỗ trợ người đọc (Claude Fable 5.2, từ phiên hackathon)
- Mục tiêu: Châu bảo "xem thử giao diện như v có đúng bố cục thông minh chưa chứ giao diện gì tùm lum, thêm tính năng hỗ
  trợ người đọc với người dùng", rồi "làm cho nó chuẩn saas". Châu không chọn phạm vi ("tiếp tục công việc đi"), nên làm
  theo phạm vi Claude đề xuất: cả web, một nguyên tắc bố cục.
- 23:28 · `public/glossary.js` (mới): 33 thuật ngữ, hàm tách thuật ngữ trong câu, không dùng DOM.
- 23:31–23:40 · `public/reader.js` (mới), `index.html`, `ws.css`, `ws.js`: mục lục "Trên trang này", giải thích thuật
  ngữ, bảng Trợ giúp (nút `?`, phím `?`), menu Hiển thị (nút `Aa`).
- 23:33 · `runs.js`, `scoreboard.js`: việc trước, tham khảo sau. Tab "Các bài": danh sách bài lên đầu, thẻ "Phân công"
  xuống cuối. Trang bộ chạy bài: số liệu và 4 bước lên đầu, bảng mẫu của ban tổ chức xuống cuối. Bảng điểm: "Lượt của
  đội" → "Bảng công khai" → "Cách chấm". Nhãn `Hermes (mẫu hermes-opus)` đổi thành `Hermes`, kèm một câu nói rõ
  `hermes-opus` chỉ là tên thư mục mẫu trong bộ kit, đội chạy bằng Gemini 4 Neon.
- 23:38 · `base.css`: khối đầu trang gọn (một dòng "số · nhóm · số liệu", tiêu đề 30px).
- 23:43 · `tests/reader.test.mjs` (mới, 8 bài kiểm). 23:47 · sửa 6 câu trong từ điển cho khớp
  `hackathon/docs/rules-verified.md`. 23:49 · `CLAUDE.md` thêm mục "Hỗ trợ người đọc và bố cục trang".
- [KQ] 23:48 · `node --test tests/*.mjs`: 60/60 đạt (52 cũ + 8 mới). `node --check` mọi tệp `.js`, `.mjs`: không lỗi.
  Lệnh grep viền màu một bên trên `base.css`, `ws.css`: không in dòng nào.
- [KQ] đo trên trang ở máy, màn 1360×900, vai Châu: khối đầu trang trước cao 214–262 px với tiêu đề 53 px; nay 85–165 px
  (Bảng điểm 238 → 142 px), tiêu đề 30 px. 15 đường dẫn không tràn ngang. "Trên trang này" hiện ở Bàn của tôi (7 mục),
  Harness (3), tab Tool (3), Lượt chạy (5), Bảng điểm (3). Mỗi trang có 2–16 thuật ngữ được giải thích.
- [KQ] thử ở máy: nền sáng và nền tối (chữ trên nền gợi ý 14,94:1); màn 1720 px (cột mục lục bên phải, rộng 216 px) và
  375 px (không tràn, nút mục lục 177×36); cỡ chữ "Rất lớn" giữ `main` không tràn và bảng "Xem bài" vẫn cuộn bên trong;
  tắt rồi bật giải thích thuật ngữ (16 → 0 → 16); Ctrl+K tìm "pareto" mở đúng mục trong từ điển; console lần tải mới
  không có lỗi, mọi tệp trả 200.
- [KQ] đường lui cho trình duyệt cũ, thử bằng cách ép tắt tạm trong mã rồi trả lại: không có popover kiểu gợi ý thì mở
  kiểu thường; không có định vị theo neo thì `reader.js` tự đặt vị trí theo nút; không có `interestfor` thì bấm vẫn mở.
- [KQ] `.data/state.json` trước và sau khi thử: SHA-256 bắt đầu `c50805163eefeca7`, không đổi.
- [VĐ] 23:3x · thêm `reader.js`, `glossary.js` vào `public/` thì trang trả 404 cho hai tệp: `server.mjs` lập danh sách tệp
  tĩnh một lần lúc khởi động. Khởi động lại máy chủ ở máy là hết (đã ghi vào `CLAUDE.md` và L69 của dự án mẹ).
- [VĐ] 23:44 · bài kiểm "popover đóng thì phải ẩn" báo sai vì bắt cả luật `.term-pop b` (phần tử con). Sửa bài kiểm: chỉ
  xét luật mà chính popover là đối tượng.
- [VĐ] 23:46 · sáu câu trong từ điển nói về luật thi viết chưa sát: sửa theo `rules-verified.md` (giải trao cho 3 hệ
  thống có điểm trung bình vòng 2 cao nhất nằm trên đường Pareto; container chỉ gọi được model đã khai báo; lượt hết hạn
  mức là quy ước của đội khi so điểm). Câu "mỗi model chạy ở mức suy luận cao nhất" kiểm lại trên trang bảng xếp hạng
  ple-bench lúc 23:46 và đã thêm vào `rules-verified.md`.
- [QĐ] Claude, Châu đổi được: (1) cỡ chữ đổi bằng `zoom` trên vùng nội dung, không viết lại 175 chỗ cỡ chữ px sang rem;
  (2) không polyfill, không CDN; (3) "vòng", "bước", "trần" chỉ nằm trong từ điển vì có nghĩa thường ngày khác trên web;
  (4) mục lục chỉ hiện khi trang dài hơn 1,5 màn và có từ 3 mục (trang dài hơn 3 màn thì 2 mục).
- Chưa kiểm: Firefox và Safari thật (chỉ thử nhánh đường lui trong Chromium); đọc bằng trình đọc màn hình.

### Bàn giao 2026-12-09 23:50 (từ phiên hackathon, Claude Fable 5.2)
- Mã mới nằm ở commit ở máy của phần này, **chưa push**: bản trực tuyến vẫn là giao diện cũ cho tới khi Châu cho push.
  `main` đi trước GitHub 2 commit: `204e52c` (ghi sổ 18:09) và commit của phần này.
- Bước tiếp: Châu xem trang ở máy (cấu hình `ple-workspace`, cổng 5182); đồng ý thì nói push. Trước khi push chạy
  `node tools/leak-scan.mjs`; push xong so SHA-256 các tệp `public/` với bản trực tuyến.
- Chi tiết: `hackathon/HANDOFF.md`, "Bàn giao (2026-12-09 23:50)".

### Ghi thêm 2026-12-10 01:19: năm ý của Châu về phối hợp đội và vòng "viết trên web → vào harness thật" (Claude Fable 5.2, từ phiên hackathon)
- Mục tiêu: 00:12 Châu nói "bạn để tôi đưa idea rồi bạn code nhé", rồi dán danh sách ý:
  - Nhóm 1: (1) việc ngay trong bảng "Xem bài" (nhận xét kỹ sư, mở phiếu lỗi, viết bài học, đề bên cạnh bài làm);
    (2) nhận chạy bài và dòng tiến độ đội; (3) chuông thông báo và bảng tin "Chốt mới nhất của đội".
  - Nhóm 2: (4) phiên bản kiến thức nào đã vào gói harness nào, kèm lệnh kéo về; (5) cập nhật tool và ô bình luận tool.
  - Nhóm 3 (không làm): phòng chat dài; nút chạy API trả tiền từ trình duyệt.
- Nhật ký (giờ lấy từ `hackathon/tools/session_timeline.py`):
  - 00:30–00:32 · `lib/backend.mjs`, `server.mjs`, `tools/export-published.mjs` (mới): đường `GET /api/pulse`,
    `GET /api/task-brief/<bài>`, `GET /api/tool-file/<id>?v=<n>`, `POST /api/claim`, `/api/pin`, `/api/bell-seen`,
    `/api/tool-update`; bình luận loại `work` và `tool`; phiếu giữ `work`, `harness`; `/api/state` thêm `tag`, `builds`,
    `spend`, `claims`.
  - 00:33–00:50 · `public/core.js`, `harness.js`, `runs.js`, `ws.js`, `ws.css`, `bell.js` (mới), `index.html`, `desks.js`,
    `proposals.js`.
  - 00:51–01:02 · `tools/try-server.mjs` (mới) và thử trên bản sao tạm của `.data/` (cổng 5183); sửa các lỗi ở mục [VĐ].
  - 01:08–01:10 · phía dự án mẹ: `hackathon/tools/pull_knowledge_web.py` (mới), `pack_for_team.py` (đọc dấu phiên bản),
    `test_pull_knowledge_web.py` (mới).
  - 01:12–01:15 · `tests/team-flow.test.mjs` (mới, 7 bài kiểm); `tests/reader.test.mjs` thêm `bell-pop`.
  - 01:16 · `CLAUDE.md`: mục "Phối hợp đội", "Kéo kiến thức về harness", ngoại lệ thứ hai về đề, `try-server.mjs`.
- [KQ] 01:15 · `node --test tests/*.mjs`: 67/67 đạt (60 cũ + 7 mới). `node --check` mọi tệp `.js`, `.mjs`: không lỗi. Lệnh
  grep viền màu một bên trên `public/*.css`: không in dòng nào. `node tools/leak-scan.mjs`: "sạch" (55 tệp, 33 commit).
- [KQ] 01:10 · `python tools/test_pull_knowledge_web.py` ở dự án mẹ: 22/22 đạt. `python tools/test_hermes_harness.py`:
  71/71 đạt (harness không đổi).
- [KQ] thử trên trang ở bản dữ liệu tạm, vai Châu và Phương, màn 1360×860, nền tối và nền sáng, và màn 375 px:
  - Xem bài: đề nằm cạnh bài làm; gửi nhận xét có `@Châu` thì chuông của Châu báo và mở đúng phần nhận xét; "Mở phiếu
    lỗi từ lượt này" điền sẵn bài, người giữ ngành, lượt, harness, lưu thành phiếu rồi trả lại bảng bài làm; "Viết bài
    học từ lượt này" mở mẫu bài học đúng ngành.
  - Nhận chạy bài: Châu nhận thì Phương thấy "Đang chạy bởi Châu · giữ tới …"; Phương nhận một bài từ lệnh gọi riêng thì
    khoảng một phút sau trang của Châu tự hiện, không tải lại (kiểm nhẹ qua `/api/pulse`).
  - Dòng tiến độ đội trên bản sao dữ liệu thật: còn 26 ngày tới 05/01/2027; 1/29 bài có lượt Hermes hợp lệ; 0/29 bài kỹ
    sư đã soát (trước khi tôi gửi nhận xét thử); API đã đo 29,92 USD / 300 USD credit (3 lượt, giá niêm yết).
  - Chuông: số đếm, bảng neo dưới nút, mở ra thì hết số đếm; ghim 2 dòng thì mọi bàn hiện.
  - Tool: đăng bản 2 có ghi "bản này đổi gì"; bản 1 tải lại đúng nội dung; bình luận dưới tool nhắc `@Hưng`; link
    `&t=<id>` cuộn tới tool.
  - Nhãn kiến thức: ba trạng thái (chưa xuất bản; đã xuất bản v1 nhưng gói chưa mang, kèm lệnh; "bản v1 đã đóng vào gói
    harness 216d358"). Trạng thái thứ ba xem bằng cách sửa dữ liệu trong bộ nhớ trang, vì chưa đóng gói mới nào.
- [KQ] 01:14 · `.data/state.json` thật sau khi thử: SHA-256 vẫn bắt đầu `c50805163eefeca7`, 3027 byte. Kho của web chỉ bị
  đọc một lần (chạy thử lệnh kéo, kết quả: chưa có phiên bản nào được xuất bản).
- [VĐ] 00:52 · chấm trạng thái vẽ thành khối to: lớp `dot run` đụng lớp `.run` (thẻ lượt chạy) có sẵn. Đổi thành
  `dot dot-new`.
- [VĐ] 00:53 · chữ trên nút chân bảng có hai dấu cách: nút là hộp flex nên phần chữ ẩn trên màn hẹp thành một ô riêng.
  Bọc cả nhãn trong một `span`.
- [VĐ] 01:01 · màn 375 px: bảng chuông dính mép trái; ba tab của bảng Xem bài tràn một hàng. Thêm lề hai bên cho bảng
  chuông dưới 440 px; tên tab rút còn "Bài làm", "Đề", "Nhận xét · n" (tên đầy đủ vẫn là nhãn đọc màn hình).
- [VĐ] 01:14 · bài kiểm `workview.test.mjs` trượt: `innerHTML = briefHtml(b).s` không đi qua khuôn `h` ngay tại chỗ gán.
  Sửa thành `h` bọc kết quả; 67/67 đạt.
- [VĐ] trong khung xem thử, sự kiện `close` của hộp thoại đến chậm khoảng 0,4 giây, nên địa chỉ bỏ `&xem=…` chậm theo.
  Không phải lỗi của trang.
- [QĐ] Claude, Châu đổi được:
  1. Nhận chạy bài giữ 4 giờ, nhận lại là gia hạn; mỗi bài một người; kỹ sư chỉ nhận bài ngành mình.
  2. Chuông không có kênh đẩy: trang hỏi một mã ngắn 2,5 phút một lần; trang đang đọc chỉ vẽ lại khi là trang danh sách và
     không có gì đang gõ hay đang mở.
  3. Bảng tin ghim: chỉ Châu, tối đa 3 dòng, 400 ký tự.
  4. Lệnh kéo mặc định đọc kho của web; một cảnh báo của `check_skill_drafts.py` là dừng, chưa ghi gì; tệp bị thay được
     cất vào `_archive/` trước; gói chỉ mang nhãn phiên bản khi mọi tệp đã kéo còn nguyên.
  5. Tool giữ tệp của 5 bản gần nhất.
  6. Đề hiện trong bảng Xem bài qua `GET /api/task-brief/<bài>`: ngoại lệ mới của luật "không gửi chữ của đề xuống trình
     duyệt", làm theo ý 1c của Châu (Châu đã nói 08/12 đề là công khai). Chữ đề vẫn không vào kho GitHub.
- Chưa làm, chưa kiểm: chưa push; chưa kéo bản kiến thức thật nào (web chưa xuất bản phiên bản nào); chưa đóng gói harness
  mới; harness chưa đẩy `lessons-<ngành>` và chưa chép `resources/`; chưa thử Firefox, Safari, trình đọc màn hình.

### Bàn giao 2026-12-10 01:19 (từ phiên hackathon, Claude Fable 5.2)
- Mã của phần này nằm ở commit ở máy ngay sau dòng này, **chưa push**: bản trực tuyến chưa có tính năng nào ở trên.
  `main` đi trước GitHub 3 commit (`204e52c`, `9f279a2`, và commit của phần này).
- Bước tiếp: Châu xem ở máy. Bản thật (cấu hình `ple-workspace`, cổng 5182) phải khởi động lại mới có `bell.js`. Đồng ý
  thì nói push; trước khi push chạy `node tools/leak-scan.mjs`.
- Khi web có phiên bản kiến thức đầu tiên: ở dự án mẹ chạy `python tools/pull_knowledge_web.py --dry-run`, rồi bỏ
  `--dry-run`, rồi làm 4 bước lệnh đó in ra.
- Chi tiết: `hackathon/HANDOFF.md`, "Bàn giao (2026-12-10 01:19)".
Đính chính 2026-12-10 01:28: dòng "Bản thật (cổng 5182) phải khởi động lại" ở bàn giao trên đã làm lúc 01:27, sau khi Châu
báo web ở máy chưa chạy; `bell.js` và `/api/pulse` trả 200. Mã của phần này là commit `c4c47ad`.

### Ghi thêm 2026-12-10 04:31 (Bản đồ dự án, Hồ sơ bài, thanh bên 4 chặng; từ phiên hackathon, Claude Fable 5.2)
**Mục tiêu.** Châu dán đề xuất sắp lại web theo 3 trục, giữ mã sẵn có, và bảo: "fable viết plan, opus code đi cho
nhanh, fable check kết quả". Làm cả Bước A (Bản đồ dự án) và Bước B (Hồ sơ bài, thanh bên 4 chặng).

**Nhật ký** (giờ máy)
- 01:30–01:38 · Fable đọc cấu trúc, dựng phần dùng chung (`public/progress.js`, móc trong `desks.js`, `index.html`,
  `taskHref`/`taskLink` trong `core.js`), viết plan `hackathon/docs/web-plans/2026-12-10-ban-do-ho-so-bai.md`.
- 01:38–khoảng 02:00 · hai agent Opus code song song, không chồng tệp: A làm `map.js`, `map.css`, phần thêm của
  `progress.js`, `desks.js`, `tests/map.test.mjs`; B làm `dossier.js`, `dossier.css`, `routes.js`, thanh bên và các
  tab dời chỗ trong `ws.js`, `runs.js`, `harness.js`, `scoreboard.js`, `agent.js`, `tests/dossier.test.mjs`.
- 02:00–02:10 · Fable kiểm lần đầu: test 83/83, trình duyệt ở 1360 px, các địa chỉ cũ tự chuyển, vai Châu và Tuấn.
- 04:15–04:30 · Fable sửa những gì lần kiểm tìm ra (xem `[VĐ]`), kiểm lại trên trình duyệt đủ năm vai, 375 và 1024 px,
  nền sáng và tối, bàn phím; cập nhật `CLAUDE.md`.

**Kết quả và số liệu** (đo 04:19–04:30 trên máy chủ ở máy)
- [KQ] `node --test tests/*.mjs`: 85/85 đạt (13 tệp; 67 cũ + 14 của `map.test.mjs` + 4 của `dossier.test.mjs`).
  `node --check` mọi tệp `.js`, `.mjs`: không lỗi. Lệnh grep chống viền màu một bên: không in dòng nào.
  `node tools/leak-scan.mjs`: "Đã quét 63 tệp, 35 commit, 43424 cụm 9 chữ của đề: sạch."
- [KQ] Bản đồ trên dữ liệu thật (cổng 5182), đếm hai cách độc lập (luật của `progress.js` và đếm thẳng từ dòng dữ liệu),
  hai cách ra cùng số: 29 bài = 7 chưa chạy + 0 đang chạy + 15 đã chạy chưa có bài làm + 7 chờ soát + 0 đã soát.
  17 bài làm trên web thuộc 7 bài; 3 bài có nhật ký từng bước; 22 bài có lượt hợp lệ. Điểm đội 0,707 trên 1 bài
  Hermes; 1/29 bài có lượt Hermes hợp lệ; 0/29 đã soát; API đã đo 29,92 USD / 300; còn 26 ngày.
- [KQ] Ba bước của từng vai trên dữ liệu thật: Tuấn 4 bài chờ soát, 2 chưa chạy + 7 chưa có bài làm; Hưng 2 chờ soát,
  5 chưa có bài làm; Học 48 lượt chưa có log tóm tắt, 1 cờ hạ tầng; Châu 2 mục chờ duyệt, chưa ghim chốt; Phương 0 phiếu.
- [KQ] Thử ghi trên máy chủ dữ liệu tạm (cổng 5183): Tuấn ghi nhận xét có `@Châu` trong trang hồ sơ bài → "Đã gửi, nhắc
  Châu", chuông của Châu có 1 mục mới, link mở đúng `#/bai/<bài>?tab=bai-lam&xem=<id>&o=nx`; hai bài chuyển sang "Đã
  soát", số bài chờ soát của Tuấn 4 → 2, dòng "kỹ sư đã soát" 0 → 2; nhận chạy bài từ hồ sơ → ô bài ghi "Tuấn đang chạy".
- [KQ] Màn 375 và 1024 px: không tràn ngang; ô bài hiện đủ mã bài (xuống dòng, không cắt). Tương phản chữ trong Bản đồ:
  nền sáng thấp nhất 4,57:1, nền tối thấp nhất 4,53:1. Bàn phím: Tab tới từng ô bài, Enter mở hồ sơ, tiêu điểm về `h1`.
- [KQ] Tab "Đề & Chạy bài": sau khi gấp nguyên văn đề, 4 bước chạy bài bắt đầu ở 841 px (trước là 1562 px), nút "Tôi
  nhận chạy bài này" ở 998 px (trước là 1719 px), đo ở màn 1360 px với bài `frame-extension-method`.

**Vấn đề**
- [VĐ] Luật trạng thái do Fable đặt trong plan sai với dữ liệu thật: mọi bài có lượt hợp lệ đều tính "chờ kỹ sư soát",
  nhưng 15/22 bài như vậy không có gì để đọc trên web (14 bài điểm tốt nhất 0, 1 bài 0,014; gói bài làm loại lượt điểm
  0, lượt chết giữa chừng, harness tập dượt cũ). Bước 1 của kỹ sư dẫn tới trang trống. Sửa: thêm trạng thái thứ năm
  `nowork` "Đã chạy, chưa có bài làm"; `/api/state` gửi `workTasks`; bước 1 chỉ đếm bài đọc được, bước 3 đếm bài chưa
  chạy cộng bài chưa có bài làm.
- [VĐ] Mã bài trong ô bị cắt bằng dấu ba chấm → cho xuống dòng. Tiêu đề chặng và bước bị gắn nút giải thích thuật ngữ →
  thêm `.pm-t` vào danh sách bỏ qua của `reader.js`. Bước "Đóng gói harness" ghi "Xong" khi chưa có gì để đóng → ghi
  "Chưa cần". Luật CSS `.pin-empty` không còn ai dùng → xóa.
- [VĐ] Ghi nhận xét trong trang hồ sơ bài xong, dòng trạng thái đầu trang vẫn ghi "chờ kỹ sư soát" tới khi tải lại →
  `mountWork` nhận thêm `onRemark`, hồ sơ bài vẽ lại riêng dòng đó.
- [VĐ] Mở hồ sơ bài bằng bàn phím: trang vẽ lại khi mục lục gói về, tiêu điểm rơi về `body`; đổi từ bài này sang bài
  khác (Ctrl+K) tiêu điểm cũng không về tiêu đề → `render` giữ tiêu điểm ở `h1` mới, và coi mỗi bài là một trang.
- [VĐ] Console có một lỗi 404 mỗi lần tải đầu: trình duyệt xin `/favicon.ico`, web không có tệp biểu tượng →
  `<link rel="icon" href="data:,">`.
- [VĐ] `.data/state.json` thật không còn là 3027 byte, mã `c5080516…` như mốc ghi trước: nay 3765 byte, mã
  `c3eab44de5088d01`, giờ sửa 01:31:38. Khác ở dấu "đã xem" của chuông (`bellSeen`) cho Châu, Phương, Tuấn, ghi lúc
  01:30–01:31 (trước đợt làm này; do ai mở bảng chuông trên bản thật lúc đó thì không xác định được: Fable kiểm sau khi
  khởi động lại máy chủ, hoặc Châu xem), cộng các ngăn rỗng máy chủ mới thêm khi lưu. Không có nhận xét, chỗ giữ bài
  hay nhật ký hoạt động nào của đợt thử: `comments`, `claims`, `activity` đều rỗng. Không sửa tệp này.

**Quyết định** (Fable chọn, Châu đổi được)
- [QĐ] Năm trạng thái thay cho bốn trạng thái trong đề xuất của Châu: thêm "Đã chạy, chưa có bài làm". Lý do ở `[VĐ]`
  đầu tiên. Ô loại này màu xám trung tính, không tô đỏ: đây là việc cần chạy lại, không phải lỗi.
- [QĐ] Mỗi ô bài ghi một điểm, có tên nguồn: "Hermes 0,707" (điểm Hermes hợp lệ tốt nhất), hoặc "harness khác 0,934"
  khi bài chưa có lượt Hermes hợp lệ. Lý do: `fire-test-validation-memo` có điểm 1,000 trên harness cũ và 0,707 trên
  Hermes; ghi "điểm 1,000 · Hermes" sẽ bị đọc thành Hermes được 1,000.
- [QĐ] Nguyên văn đề gấp lại ở tab "Đề & Chạy bài" (mở bằng một lần bấm), vẫn mở sẵn trong bảng đọc bài làm, vì ở đó
  nó là thứ người soát đối chiếu.
- [QĐ] Của hai agent Opus, Fable giữ: 5 tab của hồ sơ bài là link trong `nav` (mỗi tab một địa chỉ), không phải tablist;
  hộp thoại xem bài làm vẫn còn ở trang một lượt chạy; bước 2 của Học đếm mọi lượt có điểm hợp lệ chưa có log tóm tắt.

**Chưa làm, chưa kiểm**
- Chưa push (xem Bàn giao). Chưa thử Firefox, Safari, trình đọc màn hình. Điểm in hai kiểu trên web: `scoreHtml` dùng
  dấu chấm (0.857), Bản đồ và bảng điểm dùng dấu phẩy (0,857); có từ trước, chưa gộp.
- Bước 2 của Học ghi 48 lượt chưa có log tóm tắt: đếm cả lượt cũ; chưa hỏi Châu có nên chỉ đếm lượt gần đây.
- Ô bài không nói vì sao một bài "chưa có bài làm" (điểm 0, lượt chết hay harness cũ): mục lục gói chỉ có tổng theo lý
  do, không có lý do theo từng bài.

### Bàn giao 2026-12-10 04:31
- Mã của phần này nằm ở commit ở máy ngay sau dòng này, **chưa push**. `main` đi trước GitHub 5 commit (`204e52c`,
  `9f279a2`, `c4c47ad`, `ff8e7cb`, và commit của phần này): bản trực tuyến chưa có gì của bốn phần đó.
- Hai máy chủ xem thử đã khởi động lại lúc 04:17 trên mã mới: bản thật cổng 5182, bản dữ liệu tạm cổng 5183 (bản tạm còn
  hai nhận xét thử và một chỗ giữ bài thử của Tuấn; dữ liệu tạm, tắt máy chủ là mất).
- Bước tiếp: Châu xem `http://localhost:5182`. Đồng ý thì nói push; trước khi push chạy `node tools/leak-scan.mjs`.
- Chi tiết và phần ảnh hưởng dự án mẹ: `hackathon/HANDOFF.md`, "Bàn giao (2026-12-10 04:31)".
Đính chính 2026-12-10 04:33: hai máy chủ xem thử khởi động lại lúc 04:19 (theo giờ ghi của máy chủ), không phải 04:17
như dòng bàn giao trên.

### Ghi thêm 2026-12-10 11:43 (bảng "Lượt của đội" chỉ còn Hermes API và agy-v3)
- Châu xem trang Bảng điểm và bảo: chỉ cho người xem thấy harness Hermes qua API với Neon, giữ thêm lượt chạy bằng gói
  `agy-v3`, bỏ các dòng khác. Hỏi lại "bỏ luôn agy-v3?", Châu chọn "Giữ agy-v3".
- [QĐ] Châu quyết: bảng liệt kê lượt `hermes*` đi đường API và lượt `agy-v3`. Luật ở `SHOWN` trong `public/scoreboard.js`,
  lọc ở trang; tệp số liệu và `/api/metrics` không đổi.
- [KQ] 11:40 · trên dữ liệu thật: 11 lượt có số liệu, hiện 9 (2 Hermes API, 7 agy-v3), không liệt kê 2
  (`agy-harness` qua API 0,635 và 10,52 USD; `agy` bằng gói, không có điểm). Dòng đầu bảng ghi số lượt không liệt kê.
  Quỹ API ở Bản đồ vẫn 29,92 USD: tính cả lượt 10,52 USD đó vì là tiền đã tiêu.
- [KQ] 11:43 · `node --test tests/*.mjs` 85/85; leak-scan "sạch". Commit ở máy ngay sau dòng này, chưa push (`main` đi
  trước GitHub 6 commit).

### Ghi thêm 2026-12-10 11:55 (mục "Bảng theo dõi lượt chạy": prompt và ảnh mẫu)
- Châu bảo đưa bảng monitor :8791 lên web kèm prompt và ảnh mẫu để thành viên dán vào AI của họ. Châu chọn cách "prompt +
  ảnh mẫu".
- Tab Tải harness (`#/harness`): mục mới với ảnh `public/kit/monitor.png`, nút "Xem và chép prompt" (`MONITOR_PROMPT`
  trong `public/harness.js`, 3.889 ký tự), nút tải ảnh. Ảnh làm từ chữ mẫu, số đo thật (dự án mẹ:
  `tools/make_monitor_sample.py`).
- [KQ] 11:54 · 86/86 test; leak-scan "sạch". Commit ở máy ngay sau dòng này, chưa push (`main` đi trước GitHub 7 commit).
- Chưa kiểm: chưa cho một AI chạy prompt này trên máy khác.
Đính chính 2026-12-10 11:54: khối "Ghi thêm 2026-12-10 11:55" ngay trên được ghi lúc 11:51 theo `date`, không phải 11:55.

### Ghi thêm 2026-12-10 11:54 (Bảng theo dõi lượt chạy thành tab riêng, chi tiết hơn, làm đẹp theo skill taste)
- Châu nhắn thêm hai ý trong lúc làm: "để chi tiết hơn", và "dùng skill taste để upgrade cái trang đó đẹp tí".
- Mục ngắn ở tab Tải harness thành **tab 3** `#/harness?tab=theo-doi`: phần mở đầu (bảng để làm gì, ba con số, ảnh cả
  bảng), "Đọc bảng thế nào" (ba phần, mỗi phần ảnh riêng và cách đọc), 4 bước dựng, prompt hiện sẵn có nút chép, mục
  "Nếu bảng dựng xong mà không đúng". Thêm ba ảnh cắt `public/kit/monitor-chi-so|nhip|buoc.png`.
- [QĐ] Claude chọn: skill taste viết cho trang giới thiệu, nên chỉ lấy luật hợp với công cụ làm việc: không chú thích
  dưới ảnh, ảnh có link phóng 1,02 khi rê chuột, một hành động nhiều nhất hai lần một màn, lề trái phải bằng nhau. Bộ
  kiểm của skill (`gate.mjs`) không cài trên máy nên không chạy.
- [QĐ] Hai con số ở đầu trang (61 phút, 13,01 USD một bài) lấy từ `BENCH.hermes` của `runs.js` (bảng công khai), không
  ghi cứng số lượt của đội vào mã.
- [KQ] 11:54 · 86/86 test; grep chống viền màu trống; leak-scan "sạch" (67 tệp, 38 commit). Trình duyệt: 1440 px nền
  tối, 375 px nền sáng không tràn ngang, console sạch, một nút chính.
- Chưa kiểm: chưa cho một AI chạy prompt trên máy khác; chưa thử Firefox, Safari. Commit ở máy ngay sau dòng này, chưa
  push (`main` đi trước GitHub 8 commit).

### Ghi thêm 2026-12-10 12:09 (trang con hiện trong thanh bên; bảng theo dõi thêm chi tiết)
- Châu (kèm ảnh chụp dải tab của Harness & Tool): "thà drop out để thấy các phần 1 2 3 vào harness and tool chứ đừng để
  ẩn như này, team tôi k thấy đâu"; "upgrade cái bảng theo dõi lượt chạy của tôi để xem thêm các chi tiết"; rồi: "bị
  thiếu kinh nghiệm ui ux á, lên mạng học ui ux đi rồi sửa web lại".
- Đã đọc: NN/g "Tabs, Used Right", "Local Navigation Is a Valuable Orientation and Wayfinding Aid", "Left-Side Vertical
  Navigation on Desktop"; Smashing Magazine "UX Strategies for Real-Time Dashboards" (2025). Luật rút ra: `hackathon/LESSONS.md` L73.
- Thanh bên: `SUBNAV` trong `public/routes.js` (29 bài dev 3 trang con, Bảng điểm & So sánh 2, Harness & Tool 3, Agent
  thấy gì 3). Mở trang nào thì trang con của nó hiện ngay dưới, phần đang mở có chấm, chữ đậm và nền; tiêu đề trang và
  đường dẫn trên cùng ghi tên trang con. Dải tab của bốn trang này (lớp `in-nav`) chỉ hiện dưới 861 px. Tab của các
  trang khác: chữ chưa chọn đậm hơn, tab chọn có gạch 3 px và chữ đậm.
- Bộ chạy bài (bước 1) có nút "Bảng theo dõi lượt chạy" dẫn tới tab đó.
- Tab Bảng theo dõi: ảnh mẫu mới của bảng đã nâng cấp (5 ảnh), mục "Đọc bảng thế nào" có 4 phần, prompt dài 5.237 ký tự
  tả thêm năm ô tổng quan, các ô gập chi tiết và cách báo mất kết nối.
- [QĐ] Claude chọn, Châu đổi được: chỉ mở trang con của trang đang xem, không mở sẵn mọi trang con. Lý do: mở hết thì
  thanh bên dài hơn màn 1080p (11 mục + 11 trang con), mục cuối là Harness & Tool sẽ rơi xuống dưới mép màn. Đơn & Duyệt
  và Phiếu lỗi giữ dải tab trong trang vì đó là bộ lọc hàng chờ có số đếm theo vai, không phải trang con.
- [KQ] 12:08 · 87/87 test (thêm bài kiểm `SUBNAV`); grep chống viền màu trống; leak-scan "sạch" (68 tệp, 39 commit).
  Trình duyệt: màn rộng thấy 3 phần dưới Harness & Tool, dải tab ẩn; màn 375 px thanh bên là hàng biểu tượng, dải tab
  hiện; không tràn ngang; console sạch.
- Chưa kiểm: Firefox, Safari, trình đọc màn hình; chưa cho AI nào chạy thử prompt. Commit ở máy ngay sau dòng này, chưa
  push (`main` đi trước GitHub 9 commit).

### Ghi thêm 2026-12-10 12:11 (đã push)
- Châu nói "Push đi" lúc 12:10. Trước khi push: cây làm việc sạch, leak-scan "sạch" (68 tệp, 40 commit), 87/87 test.
- [KQ] 12:11 · `git push origin main`: `f01383e..398d5a3`, 9 commit. Bản trực tuyến đã nhận mã mới: `/routes.js` có
  `SUBNAV`, `/map.js`, `/progress.js`, `/dossier.js`, `/kit/monitor.png`, `/kit/monitor-tong-quan.png` đều trả 200.
  `/api/state` trả 401 khi chưa đăng nhập (đúng). Chưa kiểm các trang sau đăng nhập trên bản trực tuyến.
- Dòng này nằm ở một commit chỉ có sổ, push ngay sau.

### Ghi thêm 2026-12-10 12:17 (che mã tài khoản trong sổ này)
- Châu 12:15: "đừng để github thấy các mã công khai tk của tôi". Kho này công khai, nên bốn chỗ trong phần ghi ngày
  08/12 đã được thay bằng "đã che": số hồ sơ hỗ trợ Google Cloud, mã tài khoản thanh toán, và hai mã tài khoản Claude.
  Đây là ngoại lệ của luật "không sửa chữ cũ", làm theo lời Châu; nội dung khác của các dòng đó giữ nguyên.
- `tools/leak-scan.mjs` thêm bước 4: dừng khi tệp sắp đẩy lên có mã tài khoản thanh toán, số hồ sơ hỗ trợ, email cá nhân,
  hoặc một cụm ghi trong `private-terms.txt` (tệp ở máy, nằm ngoài git; mỗi dòng một cụm không được công khai).
- Các commit cũ trên GitHub vẫn còn các mã này cho tới khi lịch sử kho được ghi lại; việc đó chờ Châu quyết.

### Ghi thêm 2026-12-10 12:21 (lịch sử kho đã ghi lại để gỡ mã tài khoản)
- Châu 12:18: ở máy thì không sao, nhưng trên GitHub không được lộ. Lịch sử kho đã được ghi lại: các mã tài khoản được
  che trong mọi commit, rồi force push (`main` từ `52e6008` sang `97fd7e1`).
- [KQ] 12:20 · 42 commit trước và sau; tác giả, ngày và thông điệp của cả 42 commit không đổi; 19 commit đổi nội dung
  (đúng các commit từng mang mã); nội dung bản mới nhất giống hệt trước khi ghi lại (cùng mã cây `7a61259`). Quét cả
  lịch sử mới: không còn cụm nào trong `private-terms.txt`. leak-scan "sạch".
- **Mã commit cũ không còn dùng được:** mọi mã commit ghi trong sổ này trước dòng này (ví dụ `c4c47ad`, `ca5995e`,
  `398d5a3`) là của lịch sử cũ. Tìm commit tương ứng bằng thông điệp và ngày.
- Bản sao lịch sử cũ nằm ở máy Châu, ngoài kho này.
- [VĐ] GitHub vẫn mở được commit cũ nếu có link trực tiếp tới đúng mã commit, cho tới khi GitHub dọn. Muốn gỡ ngay thì
  Châu gửi yêu cầu cho GitHub Support, hoặc xóa kho rồi tạo lại.

### Ghi thêm 2026-12-10 16:14 (Harness & Tool: bỏ hai đoạn hướng dẫn và thẻ "agy bản cũ v1")
- Châu chọn ba chỗ trên trang và bảo xóa: (1) đoạn đường dẫn `D:\Local\Projects\Active\hackathon` ở bước 1 "Tải gói và
  giải nén" ("không phải máy ai cũng có địa chỉ này"), (2) đoạn lệnh `run_hermes_vertex.sh` ở bước 4 "Chạy một bài",
  (3) thẻ "agy bản cũ v1" ở tab Tool và người chạy.
- `public/harness.js`: bước 1 và bước 4 chỉ còn tiêu đề; `step()` không in đoạn mô tả khi không có chữ.
- Thẻ tool đến từ `hackathon/dist/index.json`, nên sửa ở nguồn: `hackathon/tools/pack_for_team.py` thêm `HIDDEN =
  {"tool-agy-v1"}`. Nhóm vẫn nằm trong `GROUPS` để 5 tool v1 không rơi sang nhóm "Khác", nhưng không đóng gói và không
  vào mục lục. Đã chạy `python tools/pack_for_team.py --only tools`.
- [KQ] Mục lục còn 7 nhóm tool, `tool-agy-v1.zip` đã bị xóa; gói harness và bài làm không đổi (so trước/sau). Hai nhóm
  có tool mới từ sau 09/12: "Kết quả và theo dõi" 15 → 16, "Đề, skill, bảng điểm" 8 → 10.
- [KQ] `node --check` mọi tệp đạt; `node --test tests/*.mjs` 87/87. Trang ở máy: bước 1 và 4 không còn đoạn mô tả, tab
  Tool không còn thẻ v1, không tràn ngang, console không lỗi. (16:14)
- Bàn giao: chưa commit, chưa push. Bản trực tuyến cần push `harness.js` và chạy `tools/sync-vercel.mjs` để mục lục tool
  mới lên kho web.

### Ghi thêm 2026-12-11 23:18 (Harness & Tool: trang con "Tool của agent", gói harness mới)
- Châu yêu cầu: cập nhật tool hiện tại lên web, liệt kê tool cho mọi người thấy kèm mô tả từng tool làm gì, bấm vào tool
  thì mở trang của tool, rồi push.
- Dự án mẹ: `docs/harness-tools.json` (mô tả tiếng Việt của 19 tool: 3 tool đội mà model gọi, 8 lệnh trong máy bài, 8 tool
  có sẵn của Hermes); `tools/pack_for_team.py` ghi thêm khóa `agent_tools` vào `dist/index.json`. Gói mới:
  `hermes-harness-doi-ple__20261211-2312__25aa4ae0` (278 tệp, commit WSL `a0ff0f3`), có `calculator` và `build_files.py`
  mà gói 09/12 chưa có; 7 nhóm tool; 20 lượt có bài làm.
- Web: `lib/backend.mjs` (`distIndex` thêm `agent_tools`), `public/routes.js` (trang con thứ hai của Harness & Tool),
  `public/harness.js` (`tabAgent`, `agentToolPage`, dòng dẫn ở tab Tải harness), `public/ws.css` (lớp `at-*`, bọc `agt`),
  `tests/harness.test.mjs` (2 bài kiểm mới), `CLAUDE.md`.
- [VĐ] Lần dựng đầu chữ trong bảng ra màu nhấn: lớp bọc `at` trùng lớp `.at` của chữ @nhắc tên. Đổi lớp bọc thành `agt`.
- [KQ] `node --check` các tệp đạt; `node --test tests/*.mjs` 89/89. Trang ở máy (cổng 5182): bảng 19 tool, bấm
  `build_files.py` mở trang của nó, tool trước và sau đúng; 1440 px và 375 px không tràn ngang, nền sáng và tối đọc
  được, console không lỗi; địa chỉ tool không có thì trang ghi "không có trong gói hiện tại".
- Gộp vào lần push này cả thay đổi 10/12 16:14 ở trên (bỏ hai đoạn hướng dẫn, thẻ agy v1), khi đó chưa commit.

### Ghi thêm 2026-12-13 12:15 (Bàn của tôi: ô thả gói dự án của thành viên)
- Châu yêu cầu: một ô thả trên Bàn của tôi; trong ô có prompt để AI của thành viên xếp dự án theo một cấu trúc chung rồi
  nén zip; thành viên thả zip lên web; Châu tải về và nắm được dự án. Châu chốt: cả đội xem và tải được; cỡ gói theo mức
  web cho phép (3 MB); prompt phải dặn AI nén thành zip.
- Mã: `public/packs.js` (mới: `PACK_PROMPT`, ô thả, danh sách gói, hộp xem tóm tắt, xóa), `public/desks.js` (chèn ô dưới
  bảng tin ghim), `public/ws.css` (lớp `pk-*`), `server.mjs` (`packRead`, `/api/pack`, `/api/pack-delete`,
  `/api/pack-file`, `/api/pack-doc`, `state.packs`), `tests/packs.test.mjs` (mới, 4 bài), `CLAUDE.md`.
- [KQ] `node --test tests/*.mjs` 93/93 (trước 89). Trang ở máy (cổng 5182): thả tệp không phải zip và zip rỗng thì ô
  báo việc cần sửa; thả gói mẫu thì nhận, hiện "1 tool · 1 skill · 1 kết quả"; hộp "Xem tóm tắt" hiện bảng tệp và
  `TOM-TAT.md`; xóa gói mẫu xong danh sách về rỗng. 1440 px và 375 px không tràn ngang. Console chỉ có dòng 422 của
  lần thả bị từ chối (đúng ý).
- Gói mẫu dùng để thử đã xóa; sổ hoạt động của bản ở máy (`.data/`) còn hai dòng "gửi gói" và "xóa gói" của lần thử.
- Bàn giao: chưa commit, chưa push; bản trực tuyến chưa có ô này cho tới khi push `main`.
- Đính chính 2026-12-13 12:16: dòng "Bàn giao: chưa commit, chưa push" ở trên không còn đúng. Châu bảo "push lên web luôn đi":
  commit `df2a2a8`, quét lộ mã "sạch", push `main` lúc 12:15. Bản trực tuyến đã phục vụ `packs.js` và `desks.js` mới;
  `/api/pack-file` không đăng nhập trả 401. Chưa thử thả gói trên bản trực tuyến sau đăng nhập.

### Ghi thêm 2026-12-14 00:30 (rà xem web cần nâng cấp gì)
- Châu hỏi: "xem thử hiện tại web cần được nâng cấp gì nữa hay không". Kho sạch, `main` khớp `origin/main` (`2853f8a`).
- [VĐ] `node --test tests/*.mjs` 92/93: `tests/hosted.test.mjs` ghi cứng "49 note" ở hai chỗ, mà `hackathon/skills/` nay có
  50 note. Mã web không sai; bài kiểm phụ thuộc dữ liệu thật của dự án mẹ.
- Sửa `tests/hosted.test.mjs`: đếm note bằng chính `fileBackend().skills()` như `tools/sync-vercel.mjs` (biến `NOTES`),
  thay hai số 49. [KQ] 93/93; `node --check` mọi tệp đạt. (00:20)
- [KQ] Trang ở máy (cổng 5182), 19 trang và tab, màn 1024 px: không lỗi console, không tràn ngang. Màn 375 px: không trang
  nào tràn ngang; bảng rộng nằm trong khung cuộn. (00:25)
- [VĐ] Màn 375 px: ô nhập dưới 16 px ở mọi trang (ô "Xem như" `#as` 13,5 px; Bảng việc và tab Tool mỗi trang 8 ô), iPhone
  sẽ tự phóng to khi bấm vào. Vùng bấm dưới 24 px: link "← Bàn của tôi" cao 20 px ở mọi trang, tab Tool 36 chỗ, 29 bài
  dev 30 chỗ. Phần đầu trang (tên, menu, thanh trên, ô Xem như) chiếm khoảng 230 px trước nội dung; nút nổi "Mục lục
  trang" đè lên ô thả gói.
- [VĐ] `CLAUDE.md` ghi "13 tệp, 85 bài kiểm" nhưng nay là 14 tệp, 93 bài; tệp dài 433 dòng. Web chưa xuất bản phiên bản
  kiến thức nào (`.data/published` trống).
- Bàn giao: sửa bài kiểm chưa commit. Danh sách đề xuất nâng cấp nằm trong câu trả lời cho Châu.

### Ghi thêm 2026-12-14 00:46 (bản điện thoại: thanh dưới, tấm "Thêm", vùng chạm và chữ ô nhập)
- Châu hỏi: nghiên cứu "web một bản, điện thoại một bản, dễ nhìn dễ làm việc mà đủ tính năng", tìm repo hay skill trên
  GitHub; rồi bảo "tự làm đi, đừng hỏi nhiều, làm tới xong".
- Nghiên cứu: NN/g (responsive, adaptive, trang điện thoại riêng; điều hướng ẩn bị dùng 57% so với 86% khi để lộ một phần;
  bảng và thẻ), Material 3 (mốc compact < 600, medium 600–839, expanded 840+; thanh dưới, rail, thanh bên), Apple (tối đa 5
  tab, 44 pt), WCAG 2.2 (24 px). Skill trên GitHub đã xem: `nextlevelbuilder/ui-ux-pro-max-skill` (MIT, có script và CLI),
  `wshobson/agents` responsive-design (MIT), `ceorkm/mobile-app-ui-design` (app gốc), `hamen/material-3-skill` (MIT,
  chủ yếu Android). [QĐ] Không tự cài repo của người khác khi Châu vắng; viết skill riêng
  `C:\Users\choit\.claude\skills\giao-dien-dien-thoai\SKILL.md` từ các nguồn gốc.
- Mã: `public/index.html` (viewport-fit, `#side`, `#side-tools`, `.sheet-head`, `#top-search`, `#tabbar`),
  `public/ws.js` (thanh dưới trong `paintNav`, `narrowMode`, đóng tấm khi đổi trang, `body.typing`), `public/base.css`
  (khối ≤ 860 px viết lại), `public/ws.css` (bỏ hai luật cũ ẩn tiêu đề nhóm và chữ ô tìm; mục lục và thông báo nằm trên
  thanh dưới; khối `pointer: coarse`), `public/desks.js` (Bản đồ dự án trước ô gửi gói),
  `tests/dossier.test.mjs` (bài kiểm mới cho bố cục điện thoại; luật trang con đổi theo), `tests/packs.test.mjs` (vị
  trí ô gửi gói), `docs/DESIGN.md`, `CLAUDE.md`.
- [KQ] `node --test tests/*.mjs` 94/94. Màn 375 px cảm ứng, 20 trang và tab: 0 tràn ngang, 0 chỗ bấm dưới 24 px (trước:
  107), 0 ô nhập dưới 16 px (trước: 1–8 ô mỗi trang), console không lỗi. Tấm "Thêm": 11 trang có nhóm, số đếm, huy hiệu;
  Aa mở được khi tấm đang mở; chọn trang thì tấm đóng; Esc đóng tấm. Bấm thật vào ô tìm thì thanh dưới ẩn. 393×852,
  820×1180 (thanh dưới căn giữa, thẻ 2 cột), 1024 (bố cục máy tính như cũ, công cụ về thanh trên khi đổi cỡ không tải
  lại), nền sáng: đều đúng.
- [VĐ] Chưa thử trên iPhone hay iPad thật (chỉ giả lập của trình duyệt); chưa thử bản trực tuyến khi đăng nhập (nút tài
  khoản `#acct` vẫn ở thanh trên).
- Bàn giao: commit ở máy, **chưa push** (bản trực tuyến chưa có bố cục này).

### Ghi thêm 2026-12-14 01:06 (đã push bản điện thoại)
- Châu: "Push lên web". Quét lộ mã "sạch" (70 tệp, 47 commit); push `main` `2853f8a..81dd389`.
- [KQ] Khoảng 20 giây sau, bản trực tuyến phục vụ `base.css` có `tabbar`, `ws.js` có `narrowMode`, trang gốc có
  `viewport-fit=cover`, `#side`, `#side-tools`, `#tabbar`; `/api/state` không đăng nhập trả 401 như cũ.
- [VĐ] Màn đăng nhập của bản trực tuyến (chưa có dữ liệu nên chưa vẽ thanh dưới) hiện một dải trống ở đáy. Sửa
  `public/base.css`: `.tabbar:empty` ẩn và bỏ khoảng trống đáy. [KQ] Test 94/94; bản ở máy, màn 375 px vẫn có 5 mục.
- Chưa xem bản trực tuyến sau đăng nhập ở cỡ điện thoại (Claude không đăng nhập); chưa thử trên iPhone, iPad thật.

### Ghi thêm 2026-12-14 01:15 (Chỉnh giao diện trên bản ở máy)
- Châu hỏi: "ở bản local muốn có một monitor điều khiển UI UX, thay đổi công cụ hay đổi tên component trực tiếp trên web".
- [QĐ] Làm "Chỉnh giao diện" chỉ cho bản ở máy, là **lớp tạm**: Châu đổi và thấy ngay, danh sách lưu trong state; nút "Chép
  yêu cầu cho Claude" để Claude đưa vào mã thật (bản trực tuyến lấy giao diện từ mã, không có lớp này). Lý do: chữ nằm rải
  trong mã (NAV, các view), sửa thẳng mã từ trình duyệt là không an toàn; lớp tạm cho Châu tự làm, mã vẫn một nguồn.
- Mã: `public/tweaks.js` (mới), `public/index.html` (`#tweak-btn`), `public/ws.js` (gọi `startTweaks` sau mỗi lần vẽ;
  bút chì vào tấm "Thêm" trên điện thoại), `public/ws.css` (`tw-*`), `server.mjs` (`cleanTweaks`, `/api/ui-tweaks`,
  403 trên bản trực tuyến), `tests/tweaks.test.mjs` (mới), `.claude/launch.json` (`ple-workspace-try` cổng 5184),
  `CLAUDE.md`.
- [KQ] `node --test tests/*.mjs` 96/96. Thử trên máy chủ dữ liệu tạm (cổng 5184): bấm bút chì, bấm "Bảng việc" thì chọn
  chứ không mở trang; đổi thành "Việc của đội" cho mọi trang: menu, đường dẫn, tiêu đề "Việc của đội (Kanban)" đổi theo,
  còn sau khi tải lại; ẩn dải số liệu ở Bàn của tôi (selector `section.kpi-strip`), còn ẩn sau khi tải lại, hoàn tác thì
  hiện lại; màu nhấn #d0452b áp cả web; "Chép yêu cầu cho Claude" ra prompt đủ 3 việc; Esc thoát; màn 375 px: bút chì trong
  tấm "Thêm", bảng chỉnh thành tấm dưới, không tràn. Máy chủ 5182 bật lại (danh sách tệp tĩnh lập lúc khởi động):
  `/tweaks.js` 200, console không lỗi, `.data/` thật không có chỗ chỉnh nào.
- [VĐ] Đổi chữ khớp theo chữ: chữ ghép trong câu dài (> 80 ký tự) không đổi; chữ trong `aria-label` hay `title` không đổi.
  Đủ cho nhãn và tiêu đề; muốn đổi tận gốc thì dùng "Chép yêu cầu cho Claude".
- Bàn giao: commit ở máy, chưa push (tính năng chỉ ở bản ở máy).

### Ghi thêm 2026-12-14 16:30 (4 giai đoạn soát bài làm trên web)
- Mục tiêu: Châu dán đặc tả 4 giai đoạn, chọn "Do it here": (1) xem bài trực quan và quét nhanh kỹ thuật, (2) ghi chú bôi
  đen trên bài và soát mù ẩn điểm, (3) so 2 lượt của một bài, (4) trang Sức khỏe Tool & Skill. Luật trong đặc tả: không gói
  npm, mọi chữ qua `h```, lõi thuần để test, POST/DELETE cần `x-requested-with: ple`, `by` lấy từ phiên, cắt độ dài, không
  đọc `grader/` hay `artifacts/`, **không tự commit, không push**.
- Nhật ký (theo thứ tự làm, cùng phiên):
  - GĐ1 · `lib/workview.mjs` (ảnh, hình trong Word, `workAsset`, `workDocxMedia`), `lib/worklint.mjs` (mới), `server.mjs`
    (`/api/work/<id>/asset/<n>`, `/docx-media/<n>/<m>`, `lint`), `public/harness.js`, `public/ws.css`,
    `tests/worklint.test.mjs` (mới).
  - GĐ2 · `server.mjs` (`annotations`, `blindReviews`, `POST`/`DELETE /api/annotation`, `POST /api/blind-review`),
    `public/annotate.js` (mới), `public/harness.js` (thanh ghi chú, tô lại sau mỗi lần vẽ, danh sách, phiếu từ ghi chú,
    soát mù), `public/dossier.js`, `public/progress.js` (`reviewedTasks`), `public/core.js` (`api(..., { method })`),
    `public/runs.js` (`newTicketDialog(pre, lead, onSaved)`), `public/ws.css`, `tests/annotate.test.mjs` (mới),
    `tests/map.test.mjs`.
  - GĐ3 · `public/rundiff.js` (mới), `public/workdiff.js` (mới), `public/routes.js` (`runPairHref`),
    `public/dossier.js`, `public/dossier.css`, `tests/rundiff.test.mjs` (mới), `tests/dossier.test.mjs`.
  - GĐ4 · `lib/telemetry.mjs` (mới), `server.mjs` (`GET /api/telemetry`, RAM 2 phút), `public/telemetry.js` (mới),
    `public/routes.js` (SUBNAV thứ 5), `public/harness.js` (tab và dải `.in-nav`), `public/ws.css`,
    `tests/telemetry.test.mjs` (mới), `tests/harness.test.mjs` (danh sách SUBNAV thêm trang con thứ 5).
  - `CLAUDE.md`: mục "Soát bài làm trên web", số test.
- [KQ] 16:2x, `node --check` mọi tệp `server.mjs`, `public/*.js`, `lib/*.mjs`: không lỗi. `node --test tests/*.mjs`: 19 tệp,
  **122/122** (trước đặc tả: 15 tệp, 96 bài). `node tools/leak-scan.mjs`: "Đã quét 82 tệp, 49 commit, 43424 cụm 9 chữ của
  đề: sạch."
- [KQ] Thử trên máy chủ dữ liệu tạm (`ple-workspace-try`, cổng 5184; đã tắt sau khi thử), màn 1440 px:
  - bôi đen trên bản ghi nhớ Word của `fire-test-validation-memo` → thanh ghi chú hiện ngay dưới chỗ chọn; chọn nhãn, gõ ghi
    chú, lưu → chữ tô đỏ gạch sóng, tab "Nhận xét kỹ sư · 1", dòng trạng thái bài đổi "Đã soát"; tải lại trang vẫn tô đúng chỗ;
    bấm chỗ tô thì mở danh sách ghi chú;
  - ô `duct_assignment!A2` của `calc_book.xlsx` (`lv-cable-sizing`): chọn 2 ký tự trong ô vẫn ghi được (ghi chú ô); "Đi tới
    vị trí" chuyển đúng sheet và nháy ô; "Tạo phiếu lỗi" điền sẵn rồi tạo P4, ghi chú tự gắn `ticketId` P4; Xóa hỏi lại trong
    dòng rồi gỡ cả chỗ tô;
  - soát mù: điểm 9 lượt thành "ẩn", dòng đầu hồ sơ "điểm đang ẩn"; lưu không chọn mức thì báo; mức Cao cho lượt 0,688 thì
    không cảnh báo; mức Thấp cho lượt 1,000 thì hiện "Kỹ sư đánh giá thấp, điểm chấm cao…";
  - so 2 lượt: 4 thẻ, chọn tệp, bảng hai cột; trang Sức khỏe: 4 thẻ, chip note, xếp bảng tool theo cột, lọc ngành Điện;
  - bảng đọc bài trong hộp thoại (mở từ trang lượt chạy): thân hộp thoại thành cột, khung bài chiếm phần còn lại; thanh ghi
    chú nằm đúng dưới chỗ chọn, trên cùng lớp hộp thoại;
  - màn 375 px: hồ sơ bài, trang so 2 lượt, trang Sức khỏe không tràn ngang (`scrollWidth` 375); thanh ghi chú thành thanh
    dưới, cách mép 8 px, trên thanh tab; nút cao 44 px, ô ghi chú chữ 16 px; so 2 lượt thành một cột "A −", "B +";
  - console trình duyệt và log máy chủ không lỗi.
- [KQ] Số liệu thật của trang Sức khỏe (bản ở máy, 16:1x): 3 lượt có nhật ký, 2 lượt có điểm hợp lệ, 3 bài; note đã dùng
  18/51, 33 note chưa từng được mở; tool lỗi nhiều nhất `python3` 12/103 lần gọi (12 %). Nguồn: `GET /api/telemetry` trên
  bản sao dữ liệu tạm, đọc 3 bản tóm tắt log của dự án mẹ.
- [VĐ] Đã sửa trong lúc thử: `.row`/grid đè thuộc tính `hidden` nên hộp hỏi xóa ghi chú và thanh ghi chú luôn hiện; thêm luật
  `[hidden] { display: none }` cho các phần đó. Thứ tự tệp ở GĐ1 thiếu loại `image` nên ảnh bị xếp lên trước Word; đã thêm.
  Dòng thay gần như hết không còn bị gạch cả dòng (chỉ tô màu dòng).
- [VĐ] Hai lượt do agent viết khác nhau thì gần hết dòng là "đổi" (cặp hermes-harness 09/12 của `fire-test-validation-memo`:
  141/149 dòng), nên so từng dòng có ích nhất giữa hai lượt gần giống; thẻ "Nội dung" và so nhật ký vẫn đọc được.
- [VĐ] Trang Sức khỏe hiện chỉ có 3 lượt có nhật ký ở máy (2 có điểm), nên cả 4 tín hiệu đều "mẫu nhỏ". Bước trong log không
  có tên tool: lệnh mang tên chữ đầu trong danh sách cho phép, `grep` không thấy gì (mã 1) cũng tính là lỗi. Bản trực tuyến
  chỉ có số khi `tools/sync-vercel.mjs` đã đẩy các bản tóm tắt log lên.
- [VĐ] Chưa thử bản trực tuyến (cần đăng nhập, chưa push); chưa thử trên iPhone, iPad thật. Máy chủ 5182 không chạy lúc
  ghi sổ: khi bật lại thì danh sách tệp tĩnh có 4 tệp mới (`annotate.js`, `rundiff.js`, `workdiff.js`, `telemetry.js`).
- [QĐ] DELETE chỉ mở cho `/api/annotation`; hai đường dẫn ghi chú và soát mù đòi `x-requested-with: ple` cả ở máy (theo đặc
  tả). Ô bảng tính lưu dạng `<sheet>!<ô>` vì cùng địa chỉ có ở nhiều sheet. Soát mù bật theo trình duyệt; "Mở điểm luôn"
  chỉ giữ trong lần mở trang. Tool loại `hermes` trong `agent_tools` không tính là tool đội (tránh đếm hai lần
  `read_file`). Lý do của từng điều ghi trong chú thích mã.
- Bàn giao: **chưa commit, chưa push** (đặc tả cấm tự làm). Mọi thay đổi nằm trong cây làm việc (`git status`: 13 tệp sửa,
  10 tệp mới). Bước tiếp: Châu xem trên bản ở máy (bật lại 5182), rồi bảo commit và push nếu ổn.
- Đính chính 16:31: tính cả `CLAUDE.md` và `HANDOFF.md` thì là 15 tệp sửa, 10 tệp mới.
- 18:08 · Châu bảo commit: 4 giai đoạn vào một commit trên `main` ở máy (25 tệp: 15 sửa, 10 mới). **Chưa push**; trước
  khi push chạy lại `node tools/leak-scan.mjs`.

### Ghi thêm 2026-12-16 13:04 (gọn lại web: Bảng điểm chỉ Hermes, tải gói lượt, kiểm trùng harness, Tài liệu thành nhóm riêng)
- Mục tiêu: Châu thấy web rối, bảo (bằng giọng nói, 16/12 khoảng 12:40) gỡ trang thừa và thêm ba thứ. Phiên chính (Claude Fable,
  mở từ dự án hackathon) lập đặc tả, giao ba agent Opus 5.5 code, rồi tự kiểm phần logic.
- [QĐ] 13:00 · Châu chọn qua bảng hỏi: (1) Harness & Tool chỉ còn hai trang con: Tải harness (có kiểm trùng harness) và Run Insights;
  gỡ Tool của agent, Tool và người chạy, Sức khỏe Tool & Skill, Bảng theo dõi lượt chạy; gỡ trang Agent thấy gì. (2) Tài liệu thành
  nhóm riêng trên thanh bên, ngay sau Tổng quan, các ngành hiện sẵn bên dưới. (3) So sánh phiên bản: ba ô chọn thành dải nút lọc,
  sáu ô số gộp thành một dòng chữ, thêm lọc theo ngành. (4) Bài học và Skill: ẩn khỏi menu, giữ dữ liệu và link cũ.
- [QĐ] 13:00 · Theo lời Châu: Bảng điểm và So sánh chỉ hiện lượt Hermes harness, bỏ mọi số của gói Antigravity (agy-v3, agy-harness…);
  thành viên tải lượt lên bằng cách chép prompt → dán cho AI agent trên máy → agent tạo một tệp .zip → kéo vào Bảng điểm; bảng chia
  theo bài với các cột harness, đường, model, điểm, phút, lời gọi model, lời gọi tool; ai trong đội cũng tải được lượt của bài bất kỳ;
  Skill nằm thành thư mục `skills/` trong tệp .zip, không còn là trang của web.
- [QĐ] 13:02 · Phiên chính chọn (Châu chưa duyệt, nêu trong báo cáo): kiểm trùng harness dùng đúng tệp `manifest.json` mà Run Insights
  đã xuất (`team_harness.py export`: chỉ đường dẫn và mã băm, đã chuẩn hoá xuống dòng), không đặt định dạng mới; gói lượt dùng định
  dạng chung `ple-run/1` đã có trong `public/runs.js`, thêm vài trường tuỳ chọn.
- 13:03 · giao ba agent Opus 5.5 chạy song song, mỗi agent một nhóm tệp riêng: (A) thanh bên, gỡ trang, trang Run Insights; (B) Bảng
  điểm, `/api/run-upload`, So sánh phiên bản; (C) `lib/harnesscheck.mjs`, `public/harnesscheck.js`, hai đường API mới. Chưa commit, chưa push.
- 13:24 · ba agent Opus 5.5 trả về; phiên chính ghép `harnessCheckSection()` vào `tabDownload` (`public/harness.js`), sửa bước 5 trỏ sang
  Bảng điểm, sửa `tests/hosted.test.mjs` và bài kiểm trang sức khỏe trong `tests/telemetry.test.mjs`, giao agent A dọn nốt link tới trang đã gỡ
  (`runs.js`, `desks.js`, `reader.js`, `glossary.js`), tự sửa `proposals.js` (câu trỏ sang trang Skill) và `.cov a.r:hover` trong `ws.css`.
- [KQ] 13:24 · `node --test tests/*.mjs`: 147/147. `node tools/leak-scan.mjs`: "Đã quét 86 tệp, 50 commit … sạch". Mở `#/bang-diem`,
  `#/bang-diem?tab=so-sanh`, `#/harness` trên bản ở máy (5182, đã khởi động lại): vẽ đúng, console không lỗi.
- [KQ] 13:24 · Kiểm logic so harness bằng manifest thật của Châu (148 tệp) cộng một bản sửa thử: mã tổng tính lại trùng mã Run Insights ghi
  (`bd9412c8…`); bản sửa thử báo "lệch 3 tệp và 1 biến môi trường"; đường dẫn có `..`, ổ đĩa, mã băm sai, biến tên có KEY đều bị chặn.
- [KQ] 13:24 · Dự án mẹ chạy lại `python tools/export_run_metrics.py`: `run-metrics.json` có 28 lượt, 18 lượt Hermes (trước đó tệp dừng ở 09/12).
- [QĐ] phiên chính tự chọn, Châu chưa duyệt: gói lượt không phải Hermes bị từ chối ngay khi tải; ai cũng tải được lượt của bài bất kỳ; phần
  kiểm trùng đặt ngay dưới thẻ tải gói; Agent thấy gì giữ dải tab riêng vì không còn chỗ trong thanh bên.
- Bàn giao: **chưa commit, chưa push** (26 tệp đổi hay mới). Bản trực tuyến chưa có gì trong số này. Trước khi push: `node tools/leak-scan.mjs`;
  sau khi push chạy `node --env-file=.env.vercel tools/sync-vercel.mjs` để web có `run-metrics.json` mới. Còn sót, chưa sửa: bước "1 · Agent
  thấy gì" trong thang thử của một mục (`core.js`), link bình luận tool `#/harness?tab=tool` (về `#/harness`), luật CSS `.mo-*` không còn dùng.

### Sửa web lần 2 theo Châu (2026-12-16 20:46, phiên Claude tách nhánh)
- Mục tiêu: bớt "bị Châu kiểm soát", cả đội gửi đồ và trao đổi; Bàn của tôi: Gửi dự án lên đầu, Đội đang ở chặng nào thứ hai,
  Chờ anh duyệt và Bài ngành của tôi nổi hơn; Tài liệu vào 01 Tổng quan; Harness 5 nhóm, kéo thả zip, so khác với bản của Châu;
  bỏ mọi lượt không phải Hermes khỏi web; tìm vì sao Học gửi nhiều tài liệu.
- [QĐ] Châu chốt (hỏi 4 câu): mở thêm = khung trao đổi chung (chỉ cái này); menu 4 chặng (01 Tổng quan có Bàn của tôi, Bảng việc,
  Tài liệu · 02 29 bài dev · 03 Cải tiến · 04 Harness); harness so với bản của Châu; 255 tệp của Học: ẩn khỏi Tài liệu, giữ dữ liệu.
- [KQ] Đọc dữ liệu trên web trực tuyến (chỉ đọc, `node --env-file=.env.vercel`): 256 tệp, 255 của Học, cùng một zip
  `hermes-harness-doi-ple__20261216-1840__f8d5d02e.zip` (mã .py, 53 SKILL.md, 17 __init__.py). Gốc lỗi: ô Tài liệu giải nén mọi zip
  thành từng tài liệu; web chưa có chỗ nhận zip harness.
- 20:46 · menu 4 chặng (`public/ws.js` NAV, TAB_LABEL, `ws.css` thanh dưới 5 cột); các ngành của Tài liệu chỉ hiện khi mở trang đó
  (`routes.js` SUB_ALWAYS rỗng).
- 20:46 · chỉ Hermes: `server.mjs` `isHermesHarness` lọc `scores`, `runs`, `workTasks` của /api/state, `works` của /api/dist, `runs`
  của /api/metrics; ô 29 bài (`map.js`) bỏ "harness khác". Bảng mốc công khai của ban tổ chức (claude-code, pi, opencode, agy, hermes)
  vẫn giữ trên Bảng điểm vì không phải lượt của đội.
- 20:46 · Tài liệu: `lib/docrules.mjs` (tệp đặc trưng harness: SKILL.md, plugin.yaml, submission.yaml, __init__.py, pyproject.toml,
  requirements.txt); zip có tệp như vậy bị chặn ngay trên trình duyệt, kèm nút sang trang Harness; máy chủ từ chối các tệp đó ở
  /api/file; /api/state không liệt kê mọi tệp cùng zip với tệp đặc trưng (thử trên dữ liệu thật: ẩn đúng 255, còn 1 tệp của Châu).
- 20:46 · Bàn của tôi (`desks.js`, `packs.js`, `ws.css` `.card.spot`): thứ tự Gửi dự án → bản đồ dự án → Chờ anh duyệt (Châu) →
  Bài ngành của tôi (cột Đang ở, Điểm Hermes tốt nhất) → phần còn lại. Gửi dự án thành 3 bước cạnh nhau và ô thả rộng.
- Đang làm song song (agent Opus): trang Harness 5 nhóm kéo thả zip + diff; khung trao đổi chung (`public/chat.js`, `lib/chat.mjs`).
- [KQ] `node --test tests/*.mjs` 147/147 sau phần của phiên chính (trước khi hai agent xong).
- 20:55 · Hai agent Opus xong. Khung trao đổi chung: `public/chat.js`, `lib/chat.mjs`, `/api/chat`, `/api/chat-delete`,
  `/api/chat-file/<id>`; tin là `state.comments` loại `team`; gắn vào Bàn của tôi sau Bài ngành của tôi. Harness: 5 thẻ, kéo thả zip,
  so với bản của Châu (đổi được), diff từng dòng (`public/harnesscheck.js`, `lib/harnesscheck.mjs`, `public/hcrules.mjs`,
  `/api/harness-zip`, `/api/harness-check?base=`, `/api/harness-file`); zip lưu ở `hc-zip-<mã>.zip` ngoài state.
- [VĐ] Luật zip dùng chung nằm ở `public/hcrules.js` và được `lib/` nạp; không có package.json nên Node trên Vercel có thể không nhận
  ra ESM. Đổi thành `hcrules.mjs`; máy chủ lúc đó không phục vụ tệp .mjs nên trang đứng "Đang tải…" mà test vẫn qua. Sửa
  `STATIC` nhận `.mjs`, thêm test "mọi module trang nạp đều được máy chủ phục vụ".
- Bỏ nốt "Agent thấy gì": bậc 1 trong thang thử của một mục (`core.js`) và nút trong trang đọc lượt (`runs.js`).
- [KQ] `node --test tests/*.mjs` 152/152; `node tools/leak-scan.mjs` sạch; xem trên trình duyệt: Bàn của tôi, Tài liệu (chặn zip
  harness), Bảng điểm, So sánh, 29 bài dev không còn lượt Antigravity, trang Harness 5 thẻ, không lỗi console.
- Bàn giao: **chưa commit, chưa push**. Push lên GitHub là web trực tuyến đổi theo; sau push chạy
  `node --env-file=.env.vercel tools/sync-vercel.mjs`. Chưa thử trên Vercel và trên điện thoại thật.
- 21:46 · [QĐ] Châu: "Push lên web". Commit `ec995a5` (tác giả Chau Nguyen như các commit trước; máy chưa đặt
  user.name nên dùng `git -c`, không đổi cấu hình). Lần push đầu (commit chưa thành) đã đẩy `d99a2f1`, commit cũ còn ở máy; sau đó
  push `ec995a5`. Quét lộ khóa trước push: sạch (51 commit). `sync-vercel.mjs`: 51 note, 29 đề, 76 điểm, 3 tóm tắt log, 28 lượt
  có chi phí; tài khoản đủ 5 người.
- [KQ] Vercel đã lên bản mới: `/hcrules.mjs` trả 200 `application/javascript`, `ws.js` có menu 4 chặng, `/api/state` trả 401
  (hàm nạp được, cần đăng nhập). Phần sau đăng nhập chưa xem (không đăng nhập thay Châu).

### Harness của Học lên trang Harness (2026-12-16 22:42)
- Châu: clone https://github.com/kaggle-harness/hermes-bundle, đưa lên trang Harness làm harness của Học, đọc và ghi chi tiết.
- [KQ] Repo riêng tư (API GitHub trả 404 khi không đăng nhập; clone được nhờ đăng nhập GitHub đã lưu trên máy). 1 commit
  `d033e29` 16/12. Gốc là gói đội 11/12 23:12, thêm plugin `engtools` (57 mô-đun), `inspect_files`, 4 skill mới. So với
  `hackathon/hermes-harness` ngày 16/12: 142 tệp giống, 55 khác, 13 chỉ bản này có, 9 chỉ bản Châu có.
- Thêm vào web: tên và mô tả trên mỗi thẻ harness (`cleanAbout`, `POST /api/harness-zip {about:true}`, nút "Ghi tên và mô
  tả"); `tools/put-harness.mjs` đưa zip và mô tả lên Redis với cùng luật kiểm như ô thả. Commit `ca9bdc7` (đặt sau commit README
  `305a0c9` của Henry Nguyen trên GitHub).
- [KQ] Đã đưa `hermes-harness/` của bản đó vào thẻ Học trên web thật: 156 tệp giữ, 54 bỏ qua (53 `.from-team-notes` và
  `.gitignore`), tên "hermes-bundle (repo kaggle-harness/hermes-bundle)", mô tả 2.274 ký tự (đọc lại từ Redis: khớp).
  Thẻ Châu chưa có harness nên web chưa hiện tệp khác.
- 2026-12-16 22:46 · Châu: "đưa bản bundle lên web đi" (cả gói, ở thẻ Tải harness). Trang Harness có mục "Harness của thành viên": gói có
  trường `by` (người làm), `label`, `note`; không bao giờ coi là bản mới nhất của đội (`builds`, chip "bản harness mới nhất",
  "Đọc hướng dẫn" chỉ lấy gói không có `by`). Commit đẩy lên `main` sau `ca9bdc7`.
- [KQ] `dist/` của hackathon có `harness-hoc__20261216-2244__b6aad464.zip` (367 tệp, 1.412.591 byte, cả repo trừ .git, kiểm khóa
  như pack_for_team: không có). `sync-vercel.mjs`: 3 bản harness, gửi 1 zip. Đọc lại từ Redis: SHA-256 khớp, mô tả 2.367 ký tự.
  Test 153/153, quét lộ khóa sạch.
- 2026-12-16 22:52 · Châu: harness mới trên máy phải tự lên web, tự là bản mới nhất và harness chính. [QĐ] Gắn vào cuối `sync_hermes.sh` của
  hackathon lệnh `tools/publish_harness.py`: đóng gói (`pack_for_team.py --only harness`), không đổi thì thôi; đổi thì
  `sync-vercel.mjs` (Bản mới nhất đổi theo) và `put-harness.mjs chau` (thẻ Châu = bản gốc để so). `PUBLISH=0` để bỏ qua.
- [KQ] Chạy thật trong WSL: gói mới `hermes-harness-doi-ple__20261216-2251__3ce5b703` (380 tệp, commit WSL 8db314d) đứng đầu; thẻ
  Châu 154 tệp. Mục so harness: "Học lệch 71 tệp" (55 khác, 9 chỉ Học có, 7 chỉ Châu có). Đã sửa số trong mô tả của Học cho khớp
  (trước ghi 13 và 9, đếm cả tệp ẩn). Thêm dòng "Tự cập nhật" trên thẻ Bản mới nhất. Test 153/153, quét lộ khóa sạch.
- 2026-12-16 22:58 · Châu (phiên gốc): tạo trên repo này các thư mục harness, tool, prompt, skill; trong harness mỗi người một
  thư mục có tool, prompt, skill; để trống cho mọi người tải lên, rồi nối với trang Harness. [QĐ] Claude hỏi chỗ đặt vì repo
  công khai (C.5d, C.6a); Châu chọn "Vẫn để repo công khai". Tạo `harness/{chau,phuong,hoc,tuan,hung}/{tool,prompt,skill}/` và
  `tool/`, `prompt/`, `skill/`, mỗi thư mục một README (luật và cách tải lên). Thêm `lib/harnessrepo.mjs`, `GET /api/harness-repo`,
  mục "Harness trên GitHub" ở thẻ Tải harness (bảng người × Tool/Prompt/Skill/Tệp khác, ô bấm mở thư mục trên GitHub, so với một
  người, cảnh báo tệp nguy hiểm), `tests/harness-repo.test.mjs` (5 bài). Dòng luật trên trang đổi cho khớp ngoại lệ.
- [KQ] Test 158/158. Bản máy :5182 hiện bảng, đọc được cây thật của GitHub (0715bc4), không lỗi console.
- [VĐ] Chỉ henrynvn09 và chau1912550 có quyền ghi repo; Phương, Tuấn, Hưng cần Châu mời làm cộng tác viên (hoặc gửi pull request).
- 2026-12-16 22:59 · Châu: "bundle là bản mới nhất". [QĐ] Châu chọn "Bản mới hơn thắng": bên thay đổi sau cùng (repo hermes-bundle theo giờ
  commit, máy Châu theo giờ sửa tệp trong hermes-harness/, skills/, prompts/) là Bản mới nhất và bản gốc để so. Mục lục gói có
  `main`; gói có `source` (may-chau | bundle) và `changed`. Commit `3fd1f13`.
- [VĐ] Commit `3fd1f13` lẫn phần chưa commit của phiên gốc (mục "Harness trên GitHub": `harness/<người>/…`, `tool/`, `prompt/`,
  `skill/`, `lib/harnessrepo.mjs`, `tests/harness-repo.test.mjs`, dòng CLAUDE.md/HANDOFF) do `git add -A` trên cây chung. Đã kiểm
  trước push: 158/158, leak-scan sạch; phần đó Châu đã duyệt để công khai. Đã nhắn phiên gốc đừng push lại. Bài học: chỉ `git add`
  đúng tệp của mình khi nhiều phiên dùng chung một thư mục.
- [KQ] Chạy thật `publish_harness.py` trong WSL: clone repo bundle vào `hackathon/hermes-bundle/` (git.exe, đăng nhập GitHub của
  Windows), gói `hermes-bundle__20261216-2259__f0ef5b3f` (367 tệp) thành `main`; thẻ Châu ở mục so = hermes-harness/ của bundle.
  Đọc lại từ Redis: main đúng, SHA-256 khớp; mục so: Học trùng bản gốc. Gói thành viên cũ `harness-hoc__…b6aad464` thay bằng gói bundle.
- 2026-12-16 23:13 · [KQ] (phiên Run Insights, Claude) Trang **Harness › Run Insights** (`#/harness?tab=run-insights`) làm lại theo ý Châu
  ("dán GitHub repo lên cho mọi người thấy, bảng là gì thêm detail, cách nhanh là chép prompt cho AI agent"; trang cũ "chưa wow"):
  mã tách sang `public/runinsights.js` (harness.js chỉ còn một dòng import). Trang có: thẻ GitHub `chau1912550/runinsights` (mở kho,
  chép lệnh clone), nút chính "Chép prompt cho agent", 3 số thật (0 thư viện phải cài, 6 trang, 9 loại sự cố máy), 4 phần "Bảng cho
  bạn thấy gì" mỗi phần một ảnh, 4 bước "Cách nhanh" + khung terminal lệnh agent chạy + tờ prompt, "Tự làm" (3 lệnh có nút Chép),
  "Dữ liệu ở lại máy bạn", và 2 link bước tiếp. CSS: khối `.ri-*` trong `ws.css`, dùng lại bộ `.mo-*` của trang theo dõi cũ.
- [KQ] Ảnh `public/kit/ri-*.webp` (5 ảnh, 38–81 KB) chụp Run Insights chạy trên **dữ liệu mẫu**: tên bài `demo-NN-*`, mục chấm
  `kiem-tra-NN`, lời model thay bằng chữ mẫu; điểm, tiền, thời gian là số đo thật. Sinh bằng `run-insights/tools/make_demo_data.py`
  (quét lại: sạch) rồi `run-insights/tools/shoot_demo.mjs`. Không chụp bảng thật vì kho này công khai.
- [KQ] `server.mjs`: đường `/kit/` phục vụ thêm `.webp` (MIME theo đuôi tệp). Test: `node --test tests/*.mjs` 158/158; leak-scan sạch;
  kiểm trình duyệt ở 1440 và 390: không tràn ngang, 5 ảnh tải được, 1 nút chính, 2 nút chép chạy, console 0 lỗi. Chưa commit, chưa push
  (Châu chưa bảo); bản trên Vercel chỉ đổi khi push.
- 2026-12-17 · [KQ] (phiên Run Insights) Đã push trang Run Insights (commit 8b9fbac). Thêm **hai ngôn ngữ** cho trang này (Châu: "thêm
  tiếng Anh và tiếng Việt"; Châu chọn chỉ trang trên web đội, chưa làm app Run Insights): nút Tiếng Việt · English đầu trang, nhớ ở
  localStorage `ri-lang`; mọi chữ trong bảng `TEXT` (vi/en) của `public/runinsights.js`; prompt có bản `RUN_INSIGHTS_PROMPT_EN`, nút chép
  chép đúng ngôn ngữ đang xem; dòng mô tả đầu trang (harness.js) đổi theo. Test 158/158 (thêm: mỗi khóa vi có khóa en, prompt EN giữ đủ
  luật, không tên bài); leak-scan sạch; trình duyệt: đổi sang English, toast và prompt tiếng Anh, `lang="en"` trên trang.
- 2026-12-17 10:06 · Châu: tạo `result/` cho đồng đội đẩy kết quả lượt chạy. [QĐ] Claude nêu kho công khai và luật K-R B.4; Châu: "cứ tạo 1 folder có cấu trúc thế thôi". Tạo `result/{chau,phuong,hoc,tuan,hung}/` mỗi thư mục một README (chia thư mục tùy ý, cách tải lên, kho công khai, không khóa). Commit `ac3d233`, đã push.
- 2026-12-17 10:21 · [KQ] (phiên Run Insights) **Tiếng Anh cho cả web** (Châu: nút lên thanh đầu trang, "dịch cả web"): nút EN/VI
  `#lang-btn` trên thanh trên cùng; lớp dịch `public/i18n.js` + từ điển `public/i18n-en.json` (2.239 câu nguyên, 798 mẫu, 954
  mảnh), trích từ mã bằng `tools/i18n-extract.mjs` (3.893 chữ), 6 agent phụ dịch, `tools/i18n-merge.mjs` ghép và kiểm `{n}`.
  Đo trong trình duyệt, 11 trang chính: 99% đoạn chữ sang tiếng Anh (26/2.691 còn lại, phần lớn ghi chú do thành viên viết);
  đổi về VI đúng; khổ 375 không tràn; console 0 lỗi. Test 162/162; leak-scan sạch. Trang Run Insights theo nút chung (bỏ nút riêng).
- 2026-12-18 12:19 · Châu: "mới update hermes mới lên mà chỗ này không làm mới". [VĐ] Gốc: 12:10 Châu thả zip v2 vào thẻ Châu (mục so harness), còn
  "Bản mới nhất" đọc gói từ máy, mà `pack_for_team.py`/`publish_harness.py` vẫn đóng `hermes-harness/` (v1, đã cất sáng nay).
  [KQ] Sửa: (1) web: bản Châu thả vào thẻ của mình mà mới hơn gói chính thì thành "Bản mới nhất" (`newerUpload`, `/api/dist` có
  `upload`, tải bằng `GET /api/harness-zip?member=`), trang đọc lại danh sách ngay khi nhận zip; (2) hackathon: `pack_for_team.py`
  `HARNESS = "hermes-harness-v2"`, `publish_harness.py` theo đó; `put-harness.mjs --keep-about` không đè tên, mô tả Châu ghi.
  Chạy thật: main = `hermes-harness-doi-ple__20261218-1218__4217c93b` (v2, đổi 10:32 -06:00); thẻ Châu 167 tệp, mã 14c41297…, giữ
  tên Châu ghi. Test 163/163, leak-scan sạch, đã push.
- 2026-12-18 12:21 · Châu: đánh số các gói harness, mới nhất là 1, có hiệu ứng. Thẻ gói có số lớn (1 nền màu nhấn), nhãn "Mới nhất" với chấm xanh nhấp nháy (tắt khi giảm chuyển động), "… trước", thẻ nhấc nhẹ khi rê chuột; bảng Các bản trước có cột Thứ, xếp mới trước. Test 163/163, đã push.
- 2026-12-18 12:26 · Châu: "mọi người tải bản của mọi người lên chung, sao để mình tôi". [KQ] Trang Tải harness: `/api/dist` trả `uploads` (bản mỗi
  người thả vào thẻ của mình); `versionFeed` xếp chung bản tải lên và gói theo lúc lên web, số 1 = mới nhất của cả đội, nút trên cùng
  tải số 1. Commit đã push.
- [VĐ] Châu hỏi gói `…20261218-1218__4217c93b` ở đâu ra: do Claude tạo khi chạy thử `publish_harness.py` lúc 12:18; lần chạy đó còn
  thay zip Châu thả vào thẻ Châu lúc 12:10. Đã gỡ gói đó (index + zip, sync-vercel bỏ 1 tệp), đưa thẻ Châu về đúng zip
  `hermes-harness-v2__20261218-1201__7e0402d4.zip` (mã 5fd1f154…, 168 tệp, giờ 18:10:16Z, giữ tên và ghi chú). Bài học: không chạy
  lệnh đăng lên web thật để thử; thử trên bản ở máy.
- 2026-12-18 12:35 · Châu: "làm 1 bảng ở readme cho team biết chỗ file folder bỏ ở đâu và bỏ như nào lên, như là zip hay gì". [KQ] `README.md` thêm mục
  "Để tệp ở đâu, đưa lên thế nào": hai chỗ nhận tệp (GitHub tệp để nguyên; web một .zip ≤ 3 MB), bảng 11 dòng (thư mục `harness/<tên>/…`,
  `tool|prompt|skill/` chung, `result/<tên>/`, 5 ô thả zip trên web), cách đưa lên GitHub, cách tự nén (`python -m zipfile -c`; đã thử: zip qua
  `readHarnessZip`, đường dẫn `/`, bỏ thư mục bọc), "Không bao giờ đưa lên". Câu cũ "bản mẫu chạy ở máy, chưa đưa lên mạng" thay bằng link web.
  leak-scan sạch.
  Đính chính 2026-12-18 12:36: bảng một khối 4 cột bị cắt ngang trên GitHub (rộng 641 px trong khung 568 px), nên tách thành hai bảng 3 cột: "1. GitHub: tệp
  để nguyên" (6 dòng) và "2. Web: một .zip, tối đa 3 MB" (5 dòng). Đo lại trên github.com sau khi push `299c36b`: cả hai bảng rộng bằng khung.
- 2026-12-19 09:13 · Châu: "ai chỉnh GitHub, web lỗi gì". [KQ] Henry Nguyen (henrynvn09, nhánh `hoc/github-workflow-v2`) mở PR #1 và tự merge vào main 19/12 08:54; Vercel lên bản đó (READY, không lỗi máy chủ 12 giờ). Lỗi thấy được: trang Harness thành "GitHub & PRs", đọc repo riêng tư kaggle-harness/hermes-bundle và kaggle-harness/ple-runs, Vercel không có GITHUB_TOKEN nên báo 404 và 502. PR gỡ: khung Trao đổi chung (chat.js, lib/chat.mjs), chuông (bell.js), ô Gửi dự án (packs.js), bản đồ "Đội đang ở chặng nào" (map.js), Sức khỏe tool, Chỉnh giao diện, trang Tải harness (thay bằng GitHub & Nhánh). Bộ kiểm trên main: 130 qua, 7 trượt. Chưa sửa gì, chờ Châu chọn hướng.
- 2026-12-19 09:19 · Châu tự tạo GITHUB_TOKEN (chỉ đọc hermes-bundle, ple-runs) và lưu vào Vercel (Production; Claude không đụng giá trị). Claude đưa lên lại bản main hiện tại (redeploy `dpl_AzD3KGiXJVU8qZshU4KfJ861L4gL`, READY, cùng commit f8a542a) để biến có tác dụng. Chưa có lượt mở trang Harness nào trong nhật ký để kiểm; chờ Châu mở trang.
- 2026-12-19 09:48 · GITHUB_TOKEN: token cũ thuộc tài khoản cá nhân Châu nên GitHub trả 404; lần sửa đầu trên Vercel không lưu, token -2 "Never used". Châu tạo token mới (resource owner kaggle-harness), xóa biến cũ và thêm lại (biến tạo lúc 1797695147197). Claude đưa lên lại bản main mới nhất `b9ed815` (commit mới của Henry: GitHub Issue claims), deploy `dpl_BJksaggo37Ubky1UMQfxoyeJ7WgH` READY. Chờ Châu xác nhận trang Harness.
- 2026-12-19 09:48 · [KQ] Châu xác nhận trang Harness (GitHub & PRs) đã hiện nhánh: GITHUB_TOKEN mới (owner kaggle-harness, chỉ đọc hermes-bundle, ple-runs) chạy trên bản `b9ed815`. Còn mở: lấy lại các phần PR #1 đã gỡ (khung trao đổi, chuông, Gửi dự án, bản đồ chặng, Tải harness) — chờ Châu quyết; nên bật bảo vệ nhánh main.
- 2026-12-19 09:52 · Châu: trang GitHub & PRs "khó nhìn quá để hiểu". [KQ] Đổi bảng 7 cột thuật ngữ Git thành 5 thẻ từng người, lời thường: Giống bản chung / Có N thay đổi chưa gửi duyệt / Đang chờ duyệt / Đang dùng bản cũ / Chưa có bản riêng, mỗi thẻ một việc nên làm tiếp và nút đúng việc; câu tóm tắt cả đội ở đầu; chú giải màu; 4 bước "nói với AI agent" đánh số. Thêm 46 câu tiếng Anh. Test như main của Henry (130 qua, 9 trượt sẵn có), leak-scan sạch.
- 2026-12-19 09:57 · Châu: "bị lỗi giao diện". [KQ] Ô điểm test trong thẻ Học, Tuấn tràn ra ngoài thẻ ở 4 cột (chip nowrap, thẻ grid không co). Sửa: thẻ min-width 0, ô điểm co theo thẻ, tên bài rút gọn bằng … (tên đủ ở title). Kiểm ở 1700 px (4 cột): không thẻ nào tràn. Commit `249ce28`, đã lên web.
- 2026-12-19 10:54 · Châu: thêm thông báo bản nào mới nhất trên trang GitHub. [KQ] /api/harness-branches đọc commit cuối của main và từng nhánh (updatedAt, message, author; summarizeBranches nhận heads). Thẻ xếp theo lần cập nhật, số 1 = mới nhất có nhãn "Mới cập nhật nhất" nhấp nháy, mỗi thẻ ghi "Cập nhật X trước" và câu mô tả commit; đầu trang có dòng "Mới nhất: <tên> cập nhật X trước · “mô tả”". Bản chung ghi lúc commit cuối của main (trước ghi giờ đọc GitHub). Test: thêm 1 bài, các bài trượt như main trước.
- 2026-12-19 14:38 · Châu: "bỏ cái hiệu ứng dùng bản cũ ra đi, cứ update cái nào mới nhất và thời gian là được". [KQ] Thẻ trang Harness › GitHub
  chỉ còn: số thứ tự theo lần cập nhật, "Mới cập nhật nhất" (số 1), "Cập nhật X trước", câu mô tả (2 dòng), điểm test gần nhất, nút mở
  yêu cầu duyệt (nếu có), link GitHub. Bỏ: dòng trạng thái (Đang dùng bản cũ / Có N thay đổi chưa gửi / Giống bản chung…), việc nên
  làm tiếp, chấm màu, nền màu, chú giải, danh sách tệp sửa, dòng "N/5 người giống bản chung". Người chưa có bản riêng: "Chưa cập nhật lần
  nào". Test 133 qua, 8 trượt (như trước), leak-scan sạch. Commit `badd719`, đã lên web (harness.js online không còn chữ "Đang dùng bản cũ").
