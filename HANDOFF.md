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
