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
