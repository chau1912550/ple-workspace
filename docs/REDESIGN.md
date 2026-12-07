# Redesign workspace: bàn theo vai và vòng thử agent (đề xuất, chờ Châu chốt)

Ngày 2026-12-07 09:53. Viết sau khi đọc `server.mjs`, `public/ws.js`, `docs/WORKSPACE.md`, `hackathon/agy-harness/harness.py`
(cách chọn note), `hackathon/tools/run_digest.py` (15 mã cờ lỗi), và mở trang ở http://localhost:5182 theo từng vai.
Bản này **không thay** `WORKSPACE.md`: nó thêm phần còn thiếu. Câu cần Châu chốt ở mục 5.

## 1. Bản hiện tại thiếu gì
1. **Mọi người thấy cùng 5 trang.** Chỉ Châu có thêm tab Duyệt và Xuất bản.
   - Phương (harness) và Học (hạ tầng) không có công cụ riêng nào.
   - Tuấn, Hưng không thấy agent làm bài ngành mình sai ở đâu.
2. **Bước Tự thử là giả.**
   - "Hỏi thử" chỉ chép prompt sang AI khác, không phải Neon.
   - "Chạy thử" chỉ hiện lượt cũ có log của bài đó.
   - Không ai thấy agent thật sự nhận được gì trong prompt, đã mở note nào, sai ở bước nào.
3. **Lỗi của agent có dữ liệu nhưng web không hiện.** `run_digest.py` đã tách 15 mã cờ trong 6 lớp (hết hạn mức, lệnh
   bị cắt, lặp lỗi, giả định, chọn tài liệu…), mỗi lớp đã có người nhận. Web chưa dùng.
4. **Không có vòng ngược:** lỗi → bài học → thử lại → điểm trước/sau.

## 2. Workflow chung: vòng sửa lỗi
Một đường cho mọi người, mọi loại kiến thức. Bước nào cũng biết ai làm và bước tiếp theo là gì.

| # | Bước | Ai | Web làm gì |
|---|---|---|---|
| 1 | **Thấy lỗi** | máy + mọi người | Lượt chạy có cờ lỗi, hoặc người viết từ kinh nghiệm. Bấm cờ → **phiếu lỗi**, tự giao theo lớp cờ |
| 2 | **Viết** | người nhận phiếu | Bài học, note hay tài nguyên, gắn với phiếu lỗi. Kiểm luật khi gõ (đã có) |
| 3 | **Thử** | người viết | 4 mức, rẻ trước đắt sau (bảng dưới) |
| 4 | **Đọc kết quả** | người viết | Phòng xem lượt chạy: agent làm gì, mở note nào, cờ lỗi mới |
| 5 | **Duyệt** | Châu | Hộp duyệt có sẵn bằng chứng thử của mức 2–4 và phần so sánh |
| 6 | **Xuất bản và đo** | Châu, Học | Phiên bản kiến thức; điểm trước/sau theo bài; phiếu lỗi đóng khi điểm lên |

**4 mức thử:**

| Mức | Tên | Tốn gì | Cho biết gì |
|---|---|---|---|
| 1 | Kiểm luật | không | Rò rỉ đề, ngân sách chữ, định dạng (đã có) |
| 2 | **Xem agent thấy gì** | không, tức thì | Chọn 1 bài dev → web ghép đúng như `notes_for` và `catalog` của harness: note nào được đẩy, bài học của mình nằm ở đâu, dòng danh mục agent đọc, tổng chữ. Đề chỉ dùng ở máy chủ, không gửi xuống trình duyệt |
| 3 | **Hỏi nhanh Neon** | vài chục giây, ít hạn mức | Web gọi thật model, hỏi 2 lần (không kèm và có kèm kiến thức mới), hiện 2 câu trả lời cạnh nhau, model tự kết luận có ích, không rõ hay có hại |
| 4 | **Chạy thử thật** | 40–60 phút mỗi bài | Harness chạy 1–2 bài dev với bản kiến thức đang thử. Hiện điểm trước/sau, agent có mở kiến thức đó không, cờ lỗi mới |

**Phiếu lỗi** (mới): lớp cờ → người nhận, lấy từ `run_digest.py`:
- Hạ tầng (H1–H3) → Học.
- Công cụ, Nhịp, Kết thúc (T1–T4, N1–N3, K1) → Phương.
- Cần kỹ sư xem (D1 giả định, D2 chọn/loại tài liệu) → người giữ ngành của bài.
- Code agent tự viết (A1, A2) → chỉ ghi khi agent không tự sửa.

## 3. Bàn theo vai: công cụ cho từng người
Trang đầu khác nhau theo người. Các trang chung (Tài liệu, Bài học, Skill, Thử và duyệt) vẫn giữ.

**Châu · Điện, người duyệt**
- Hàng duyệt kèm bằng chứng thử (mức 2–4) và phần so sánh với bản đang dùng.
- Duyệt yêu cầu chạy thử; hạn mức chạy thử còn lại hôm nay.
- Phiên bản kiến thức và điểm trước/sau theo bài.
- Ai đang kẹt: mục bị trả lại chưa sửa, phiếu lỗi quá hạn.
- Bài ngành Điện (giống bàn của Tuấn, Hưng).

**Phương · harness, note chung**
- **Xem prompt ghép:** chọn bài → toàn bộ note được đẩy, danh mục, tổng chữ so với ngân sách.
- **Ma trận định tuyến:** 29 bài × note được đẩy. Thấy ngay bài nào không nhận note ngành nào, note nào không bài nào
  nhận.
- **Kiểm danh mục:** dòng "Use when" trùng nhau hay mơ hồ giữa các note `ref-*`.
- Phiếu lỗi lớp Công cụ, Nhịp, Kết thúc, gom theo mã cờ và đếm số lượt.
- 4 việc sửa harness (`WORKSPACE.md` mục 4) có trạng thái.

**Học · hạ tầng, note chung**
- **Máy chạy bài:** hàng đợi sống hay chết, bài đang chạy, đang chờ hạn mức tới mấy giờ.
- Hàng chạy thử: thứ tự, giờ dự kiến xong, không chạy song song bài nặng (L31).
- Cờ Hạ tầng theo lượt; lượt nào không hợp lệ.
- Ngân sách tài nguyên (MB, số tệp); trạng thái bước kéo về harness.
- Nút nhập lượt mới (chạy `run_digest.py` cho trace mới).

**Tuấn · Xây dựng, Kết cấu** và **Hưng · Cơ khí, Phòng cháy** (kỹ sư ngành)
- **Bài của ngành tôi:** bài dev ngành mình, điểm mới nhất, số cờ cần kỹ sư xem.
- **Hàng "cần kỹ sư xem":** từng giả định hay lựa chọn tài liệu của agent → bấm Đúng, Sai, hoặc **Viết bài học từ đây**
  (khung Khi → Làm → Kiểm điền sẵn ngữ cảnh; bộ kiểm rò rỉ vẫn chạy).
- Note ngành tôi giữ: chữ trên ngân sách, số lượt agent mở note đó.
- Độ phủ ngành mình.

**Đồ chơi chung trong khung soạn** (mọi người)
- Nút AI gọi thật: dịch sang tiếng Anh, rút gọn cho vừa ngân sách, gợi ý dòng "Use when".
- Tìm trùng: bài học hay note đã có nói cùng chuyện → cảnh báo trùng hoặc mâu thuẫn.
- Bình luận ngay trên mục, lịch sử bản (đang ở danh sách "để sau" của `WORKSPACE.md`).

## 4. Trang mới: Phòng xem lượt chạy
Dữ liệu có sẵn trong bản tóm tắt log (`run_digest.py`): các vòng, dòng thời gian bước, cờ lỗi, sổ tay agent
(`progress.md`, `contract.md`, `sources.md`), ảnh, tin nhắn cuối, note đã đẩy và đã mở.
- Thanh trên: bài, model, phút dùng, token, điểm, hợp lệ hay không.
- Cột trái: cờ lỗi theo lớp; bấm một cờ → nhảy tới bước đó trong dòng thời gian.
- Giữa: dòng thời gian bước; lọc theo vòng, theo loại.
- Cột phải: kiến thức agent dùng (đẩy sẵn, tự mở, không mở); sổ tay agent; tin nhắn cuối.
- Nút chính: **Tạo phiếu lỗi** từ cờ đang chọn.

Không bao giờ đọc output bộ chấm, `results/*/grader/` hay `artifacts/`.

## 5. Câu cần Châu chốt
1. Hỏi nhanh (mức 3) gọi model nào: Neon qua `agy` (hạn mức gói), Gemini API key (trả tiền), hay giữ chép prompt.
2. Chạy thử thật (mức 4) ở bản này: giả lập trước, hay nối hàng đợi WSL ngay.
3. Bàn riêng theo vai, hay một bàn chung.
4. Dựng phần nào trước.

## 6. Châu đã chốt (2026-12-07 09:59)
1. **Hỏi nhanh: giữ chép prompt.** Web không gọi AI. Thêm ô dán câu trả lời về; web đọc dòng KẾT LUẬN và lưu làm
   bằng chứng thử.
2. **Chạy thử thật: giả lập trước.** Đủ giao diện xin, bật, xem kết quả; kết quả lấy từ lượt có log gần nhất của bài.
   Nối máy chạy bài thật sau khi Phương sửa harness.
3. **Bàn riêng theo vai.**
4. **Dựng cả 4 phần** (Phòng xem lượt chạy, Xem agent thấy gì, Bàn theo vai, Phiếu lỗi), và Claude tự nghĩ thêm tính
   năng.

Tính năng Claude thêm (ghi lý do):
- **Bằng chứng thử** gắn vào từng mục (hỏi thử đã dán câu trả lời, xem agent thấy gì, chạy thử). Gửi duyệt cần ít nhất
  một bằng chứng; Châu thấy hết trong hộp duyệt. Lý do: điều 5 của danh sách duyệt ("đã tự thử") hiện không kiểm được.
- **Kỹ sư chấm giả định của agent** (cờ D1, D2): Đúng, Sai, Chưa rõ. Chấm Sai thì mở phiếu lỗi. Lý do: đây là chỗ
  duy nhất người ngành bắt được lỗi mà máy không thấy.
- **Tìm trùng** khi viết bài học hay note: hiện mục đã có nói gần giống, để tránh trùng hay mâu thuẫn.
- **Hoạt động gần đây** của đội trên mỗi bàn.
- **Lịch sử phiên bản kiến thức** (thay vì chỉ giữ bản mới nhất).
- **Kiểm máy chạy bài** cho Học: nút đọc dòng cuối log hàng đợi và tình trạng sống/chết (`tools/queue_alive.sh`, chỉ
  đọc). Chỉ chạy khi bấm, không tự gọi WSL.

## 7. Đã dựng (2026-12-07 10:17, phiên 2)
- **Trang mới:** Lượt chạy (`#/luot`, `#/luot/<trace>`), Phiếu lỗi (`#/phieu`), Agent thấy gì (`#/agent`: Một bài, Ma
  trận 29 bài, Danh mục note). Điều hướng chia 2 nhóm: "Agent và lỗi", "Kiến thức".
- **Bàn của tôi theo vai:** Châu (chờ duyệt kèm bằng chứng, đội đang kẹt, bài ngành Điện, độ phủ); Phương (cờ công cụ và
  nhịp chưa có phiếu, định tuyến note, 4 việc sửa harness, note giữ); Học (kiểm máy chạy bài, cờ hạ tầng, lượt gần đây,
  hàng chạy thử, ngân sách tài nguyên); Tuấn, Hưng (cần kỹ sư xem, bài ngành của tôi, note giữ, độ phủ). Ai cũng có Việc
  của tôi (gồm phiếu lỗi), Hoạt động của đội, dải "Vòng sửa lỗi của đội".
- **Thang thử trên mỗi mục đang thử:** Agent thấy gì → Hỏi thử (chép prompt, dán câu trả lời về) → Chạy thử (giả lập).
  Gửi duyệt khóa tới khi có ít nhất một bằng chứng. Hộp duyệt hiện bằng chứng, điều 5 tự tích khi có.
- **Phiếu lỗi:** mở từ cờ (người sửa gợi ý theo lớp cờ và ngành bài), viết bài học từ phiếu (khung ngữ cảnh, bộ kiểm rò rỉ
  vẫn chạy), xuất bản chuyển phiếu sang Chờ đo lại, đóng phải ghi kết quả. Cột "Điểm lúc mở → mới nhất".
- **Máy chủ:** `/api/run/<trace>`, `/api/route`, `/api/routes`, `/api/ticket`, `/api/verdict`, `/api/test`,
  `/api/similar`, `/api/harness-todo`, `/api/machine`. Lượt hợp lệ theo trường `measured` như `collect_results.py`.
- **Đã kiểm:** luật chọn note chép sang JS cho ra đúng `notes_pushed` của cả 3 lượt thật; cả vòng cờ → phiếu → bài học
  → thử → duyệt → xuất bản → phiếu chờ đo chạy đúng; 375px và 1440px không tràn ngang; console không lỗi.

Để sau:
- nối chạy thử thật vào hàng đợi (sau sửa đổi số 3 của Phương);
- bình luận trên mục;
- tìm trùng tốt hơn cho tiếng Việt (hiện so chữ từ 4 ký tự trở lên, ngưỡng 40%).

## 8. Thêm 5 tính năng (2026-12-07 10:43, Châu yêu cầu)
| # | Tính năng | Ở đâu | Ghi chú |
|---|---|---|---|
| 3 | So sánh phiên bản | `#/do` (`compare.js`) | Hai mốc harness, 3 cách lấy điểm (mới nhất, cao nhất, trung bình), chỉ lượt measured; bài tụt lên đầu, trung bình theo ngành; ô "Bỏ lượt lỗi harness"; nút chép bảng Markdown. Mốc "kiến thức vN" hiện nhưng khóa: lượt chạy chưa ghi phiên bản kiến thức |
| 4 | Đối chiếu kỹ sư | tab trong Lượt chạy | Hạng mục, agent tính, kỹ sư tính, đơn vị, % lệch; lệch ≤ 1% gợi ý Đúng; dòng Sai mở phiếu lỗi gắn sẵn chỗ lệch (mã KS, lớp Cần kỹ sư xem); tự lưu |
| 5 | Trao đổi theo mục | phiếu lỗi, bài học, note | `@Tên` nhắc người; thẻ "Nhắc tên bạn" và số trên Bàn của tôi; mở mục là đánh dấu đã đọc |
| 6 | Gộp bài học vào note | trang Bài học (nút ở đầu trang; hiện cạnh thanh ngân sách khi ≥ 850/1.000 chữ) | Chỉ Châu hay người giữ ngành; tạo bản nháp note đích (đi vòng thử, duyệt như mọi note); prompt gộp gọn cho AI; xuất bản note thì bài học thành "Đã gộp vào note"; có "Bỏ gộp" |
| 7 | Thử luật định tuyến | Agent thấy gì, tab Ma trận | Ngưỡng ngành thứ hai (% và số từ), số ngành tối đa, thêm hay bỏ từ khóa; tính lại 29 bài ở máy chủ; báo bài mất note ngành của chính nó; chép đoạn Python sang harness.py |

Số đo thật (phiên 2, máy chủ thử cổng 5183, bản kiến thức đang dùng):
- Luật "ngành thứ hai ≥ 30% và ≥ 3 từ": 9/29 bài đổi, bớt 15.880 chữ (548 chữ mỗi prompt), nhưng
  `frame-extension-method` (Xây dựng) mất note `civil`. Thêm từ khóa `\bframe extension` cho civil thì 8/29 bài đổi, không
  bài nào mất ngành. Đây là kết quả mô phỏng, chưa có lượt chạy nào kiểm điểm.
- So `agy-local` với `agy-v3` (lượt mới nhất): 4 bài so được, trung bình 0,533 → 0,160; nhưng 3/4 bài có lượt lỗi harness
  ở một bên. Bỏ lượt lỗi harness thì còn 1 bài (`fire-test-validation-memo` 0,639 → 0,639).

## 9. Sửa sau rà soát (2026-12-07 11:07, Châu bảo sửa hết)
Kết quả đối chiếu danh sách lỗi Châu đưa (phần lớn đúng; kiểm bằng code và trình duyệt), và cách sửa:

| Lỗi | Sửa |
|---|---|
| Hộp Gộp để lại `dlg.onchange` | `openDialog` xóa cả `onchange`, `oninput` |
| Bài đã gộp in `undefined.md`; Bỏ gộp không ẩn ngay | Truyền `mergeInto`, `mergedIn`, `live` vào cột Vòng đời; tải lại thì chép vào bài đang mở |
| Chép prompt gộp gọn bị cụt | Bài đang chờ gộp chọn được để chép prompt; trang note có nút "Chép prompt gộp gọn"; câu hướng dẫn sửa đúng thứ tự |
| Thử định tuyến phải bấm 2 lần | Ô số chỉ đánh dấu "kết quả cũ" tại chỗ, không vẽ lại trang |
| `num()` đọc `1,200` thành 1,2 | Đọc được dấu nghìn và dấu thập phân kiểu Việt và kiểu Mỹ; ô Lệch ghi số web đã đọc |
| Số nhắc tên không đổi ngay; gửi trao đổi vẽ lại cả trang | Vẽ lại riêng thanh điều hướng; chỉ vẽ lại khung trao đổi |
| So bộ chấm không sắp xếp; thiếu cột Log | Sắp xếp trước khi so; thêm cột Log |
| Hộp Gộp dùng lưới 3 cột | Lưới 2 cột |
| Hộp Duyệt thiếu nội dung | Bài học: Khi, Làm, Kiểm, Vì sao, Nguồn, bản tiếng Anh, so với bản trong harness; note: phần đổi so với bản đang dùng; tệp: thông tin và Use when; kiểm của máy, còn lỗi đỏ thì khóa Nhận |
| Phiếu chỉ gắn bài học | Gắn được note và tài nguyên; gắn là phiếu sang Đang sửa |
| Thiếu xóa, rút, từ chối | Rút về nháp, Rút lại để sửa, Xóa nháp (có xác nhận), Bỏ bản sửa, Từ chối chạy thử (bắt buộc lý do) |
| Sửa bài học trong harness lọt khâu duyệt | Mở bản sửa, giữ bản cũ trong file tới khi duyệt xong (mục `live`) |
| Bàn Châu thiếu Cần kỹ sư xem; dải 6 bước | Thêm khối; dải 6 bước thu gọn được thành một dòng |
| Chặn kiểm ở máy chủ | `/api/status` và `/api/publish` chạy lại kiểm |
| Thiếu tìm, lọc; sáng tối | Bài học: tìm, ngành, trạng thái, của tôi; Tài liệu: tìm, loại, người tải; nút Giao diện Theo máy, Sáng, Tối |

Không sửa: `S.engEdit` giữ khi đổi "Xem như" (bảng đối chiếu là của lượt chạy, không của người).
Chưa làm (cần quyết định hay việc của người khác): đưa lên mạng có đăng nhập; 4 sửa đổi harness của Phương; cầu nối
máy chạy bài.
