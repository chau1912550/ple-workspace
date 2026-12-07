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
