# HANDOFF · sổ bàn giao theo phiên (ple-workspace)

**Chỉ ghi thêm: không ghi đè, không xoá, không rút gọn phiên cũ.** Sai thì thêm dòng `Đính chính <ngày giờ>: …`.
Luật đầy đủ: `CLAUDE.md`. Sổ của dự án mẹ: `D:\Local\Projects\Active\hackathon\HANDOFF.md`.

## Mục lục phiên

| Phiên | Bắt đầu | Mục tiêu chính |
|---|---|---|
| 1 | 2026-12-07 09:47 | Tách workspace ra folder riêng, ghi để folder biết nó là gì |
| 2 | 2026-12-07 09:50 | Redesign: bàn theo vai, vòng thử agent và bắt lỗi |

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
