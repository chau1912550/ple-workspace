# Workspace kiến thức ngành cho harness · phân tích tính năng (bản sửa)

Ngày 2026-12-07 02:20. Bản này sửa bản 02:10 (commit `fbbd6ef`) theo ý Châu:
1. **Tải lên được tệp .zip**: gom nhiều tài liệu, tải một lần, web tự giải nén.
2. **Bài học vào thẳng harness**, không phải gộp vào note skill trước.
3. **Tệp cũng vào harness**: bảng tra, script tính, mẫu, ví dụ đã giải để agent dùng khi làm bài, không chỉ làm nguồn.
4. **Có bước tự thử** trước khi gửi duyệt.
5. **Gọn lại**: chỉ giữ tính năng cần cho bản đầu.

Lựa chọn đã chốt:
- Bài học viết tiếng Việt, AI chuyển sang tiếng Anh.
- Bản đầu chỉ có bản đồ độ phủ, chưa có trang Đo đầy đủ.

## 1. Harness dùng kiến thức thế nào (đọc từ `agy-harness/harness.py`)
- `skills/` có 49 note, khoảng 70.300 chữ:
  - 3 note luôn đẩy vào prompt;
  - note theo dạng bài;
  - note của 2 ngành khớp đề nhất;
  - 38 note tham khảo `ref-*`: agent chỉ thấy danh mục (tiêu đề + dòng "Use when") và tự quyết định mở.
- Khi bắt đầu bài, harness chép mọi note vào container (`/tmp/skills/`) bằng lệnh ghi file **dạng chữ**. Vì vậy tệp đưa
  vào harness phải là tệp chữ (csv, json, md, txt, py). Bảng xlsx phải đổi sang csv trước.
- Luật kiểm có sẵn (`tools/check_skill_drafts.py`):
  - tiêu đề và dòng "Use when" tối đa 30 chữ;
  - note lõi tối đa 1.900 chữ, note tham khảo tối đa 1.700;
  - không tên công cụ, không mã bài;
  - không trùng 9 từ liên tiếp với đề, không tên riêng lấy từ đề.
- **Repo nộp bài công khai khi cuộc thi đóng** (`docs/rules-verified.md`). Mọi thứ vào harness (bài học, note, tệp) phải là
  kiến thức chung và không có văn bản hay bảng có bản quyền.
- Độ phủ hiện tại, tính bằng chữ trên mỗi bài ẩn:

  | Ngành | Chữ trên mỗi bài ẩn |
  |---|---|
  | Điện | **713** |
  | Cơ khí gồm Phòng cháy | **1.021** |
  | Xây dựng | 1.472 |
  | Kết cấu | 2.063 |

  Điện và Cơ khí mỏng nhất, trong khi chiếm 41/56 bài ẩn.

## 2. Vòng đi kiến thức (sửa)
Ba loại kiến thức **đều vào harness**, đi chung một đường: **viết → tự thử → duyệt → xuất bản → đo**.

| Loại | Thành viên làm gì | Vào harness dưới dạng | Agent gặp nó thế nào |
|---|---|---|---|
| **Bài học** | Viết một quy tắc nhỏ: **Khi** → **Làm** → **Kiểm** · Vì sao · Nguồn. Viết tiếng Việt, AI chuyển sang tiếng Anh | Web gom các bài học đã duyệt của mỗi ngành thành một file `skills/lessons-<ngành>.md` (tự sinh, không sửa tay) | Đẩy vào prompt cùng note ngành khi ngành đó được chọn |
| **Note skill** | Soạn trong web hoặc tải lên file `.md` viết sẵn | `skills/<tên>.md` như hiện nay | Như hiện nay: đẩy vào prompt hoặc nằm trong danh mục |
| **Tài nguyên** | Tải tệp hay .zip, chọn đích "vào harness", viết một dòng "Use when" cho tệp | `resources/<ngành>/<tệp>` + danh mục `resources/INDEX.md` | Harness chép vào `/tmp/resources/`; danh mục nằm trong prompt để agent biết mở tệp nào |

Tệp chỉ để tham khảo (sách, tiêu chuẩn có bản quyền) **không vào harness**. Nó chỉ nằm trong kho riêng của đội làm
nguồn cho bài học.

**Các bước:**
1. **Viết.** Bài học, note hay tài nguyên được kiểm tự động ngay khi gõ hoặc khi tải lên: rò rỉ, ngân sách chữ, định
   dạng, bản quyền.
2. **Tự thử.** Người viết thử trước khi gửi duyệt, có 2 mức:
   - *Hỏi thử* (không tốn lượt chạy): prompt điền sẵn hỏi AI một câu kiểu bài của ngành, lần không kèm và lần có kèm
     kiến thức mới, rồi so hai câu trả lời.
   - *Chạy thử* (tốn lượt): chọn 1–2 bài dev liên quan, gửi yêu cầu vào hàng đợi thử trên máy chạy bài. Harness chạy với
     bản kiến thức đang thử. Web hiện điểm so với lượt trước cùng bài, và agent có mở hay dùng bài học, note, tệp đó
     không (đọc từ log bằng `tools/run_digest.py`).
3. **Duyệt.** Châu kiểm 5 điều: chung cho mọi bài, không nội dung đề, không mâu thuẫn, agent làm được, đã thử. Rồi nhận,
   hoặc trả lại kèm nhận xét.
4. **Xuất bản.** Web ghi vào kho GitHub. Máy chạy bài kéo về `skills/` và `resources/`, chạy bộ kiểm, rồi sync harness.
5. **Đo.** Bản đầu chỉ có bản đồ độ phủ. Trang Đo đầy đủ (trước/sau theo phiên bản) để sau.

Ngân sách đề xuất (Châu chốt):
- **Bài học:** tối đa 1.000 chữ mỗi file `lessons-<ngành>.md` (khoảng 25–30 bài học). Đầy thì người giữ note gộp bài
  học cũ vào note skill.
- **Tài nguyên:**
  - tối đa 40 tệp và 5 MB toàn bộ;
  - mỗi tệp tối đa 1 MB, chỉ tệp chữ;
  - script chỉ dùng thư viện có sẵn trong container, không gọi mạng.

## 3. Tính năng bản đầu: 21 tính năng, 5 trang
Quy tắc trang giữ như cũ: một việc chính, một nút chính, tối đa 7 tính năng nhìn thấy cùng lúc.

### Trang 1 · Bàn của tôi (3) · nút chính: Viết bài học
| # | Tính năng |
|---|---|
| 1 | **Việc của tôi:** bản nháp, bị trả lại, kết quả thử mới về; với Châu, thêm hàng chờ duyệt |
| 2 | **Bản đồ độ phủ:** chữ kiến thức trên mỗi bài ẩn theo ngành, số bài học và tài nguyên mỗi ngành |
| 3 | **Lối tắt:** Tải tài liệu, Viết bài học, Soạn skill |

### Trang 2 · Tài liệu (5) · nút chính: Tải lên
| # | Tính năng |
|---|---|
| 4 | **Tải lên** nhiều tệp, hoặc **một tệp .zip**. Web giải nén ngay trên trình duyệt, hiện danh sách tệp bên trong để chọn giữ tệp nào, rồi tải từng tệp |
| 5 | **Phiếu tệp** (điền cho từng tệp hay cả gói): ngành, chủ đề, loại (tiêu chuẩn, sách, catalogue, bảng tra, script tính, mẫu, ví dụ đã giải, ghi chú), bản quyền (tự làm / công khai miễn phí / có bản quyền), **đích** (chỉ tham khảo / vào harness) |
| 6 | **Kiểm tệp vào harness:** đúng loại tệp chữ, trong ngân sách cỡ, bản quyền là tự làm hay công khai, không nội dung đề, có dòng "Use when"; script không gọi mạng |
| 7 | **Xem trước:** PDF bằng trình xem có sẵn của trình duyệt, ảnh, văn bản, bảng csv |
| 8 | **Lọc và tìm** theo tên, ngành, loại, đích, người tải |

### Trang 3 · Bài học (4) · nút chính: Gửi thử
| # | Tính năng |
|---|---|
| 9 | **Phiếu bài học** theo khung Khi → Làm → Kiểm → Vì sao → Nguồn. Chọn mẫu theo loại (quy trình, công thức và đơn vị, bẫy hay gặp, cách đọc tài liệu hay bản vẽ, giá trị mặc định có nguồn); Nguồn chọn từ trang Tài liệu |
| 10 | **Viết tiếng Việt, nút AI chuyển sang tiếng Anh.** Bản tiếng Anh là bản vào harness; người viết sửa lại được |
| 11 | **Kiểm khi gõ:** rò rỉ (mã bài, 9 từ trùng đề, tên riêng trong đề) và đồng hồ ngân sách chữ của file bài học ngành đó |
| 12 | **Trạng thái:** nháp → đang thử → chờ duyệt → trong harness |

### Trang 4 · Skill (4) · nút chính: Gửi thử
| # | Tính năng |
|---|---|
| 13 | **Thư viện note:** 49 note theo ngành, số chữ trên ngân sách, người giữ |
| 14 | **Soạn trong web, hoặc tải lên file `.md` viết sẵn**, có xem trước |
| 15 | **Kiểm luật khi gõ:** tiêu đề, "Use when" tối đa 30 chữ, ngân sách chữ, không tên công cụ, không mã bài, không chép đề. Hiện đúng dòng danh mục agent sẽ thấy |
| 16 | **So sánh với bản đang dùng** |

### Trang 5 · Thử và duyệt (5) · nút chính: Nhận và xuất bản (Châu) hoặc Gửi duyệt (người viết)
| # | Tính năng |
|---|---|
| 17 | **Hỏi thử:** prompt điền sẵn, so câu trả lời của AI khi có và không có kiến thức mới |
| 18 | **Xin chạy thử:** chọn 1–2 bài dev, gửi vào hàng đợi thử. Châu bật, có giới hạn lượt mỗi ngày vì dùng chung hạn mức Antigravity |
| 19 | **Kết quả thử:** điểm so với lượt trước cùng bài, agent có mở hay dùng bài học, note, tệp đó không |
| 20 | **Duyệt:** danh sách kiểm 5 điều, nhận hoặc trả lại kèm nhận xét |
| 21 | **Xuất bản** vào kho GitHub, đánh số phiên bản kiến thức |

Đăng nhập theo người và vai trò lấy từ `SPEC.md` (v3), không tính là tính năng của workspace.

**Để sau** (không làm ở bản đầu):
- bình luận;
- lịch sử phiên bản;
- tìm toàn văn trong tệp;
- thử định tuyến;
- giao chủ đề;
- trang Đo trước/sau đầy đủ;
- kiểm bản quyền tự động;
- thuật ngữ.

## 4. Thay đổi cần làm ở harness (việc của Phương)
1. **Bài học:** trong `notes_for`, với mỗi ngành được chọn, đẩy thêm `lessons-<ngành>` nếu file tồn tại. Thay đổi nhỏ,
   chung cho mọi bài, không rẽ nhánh theo tên bài.
2. **Tài nguyên:**
   - chép `resources/` vào `/tmp/resources/` giống cách chép note hiện nay;
   - thêm danh mục `resources/INDEX.md` vào prompt;
   - giới hạn số tệp và cỡ như mục 2.
3. **Bản đang thử:**
   - biến môi trường (ví dụ `PLE_KNOWLEDGE=staging`) cho harness dùng thêm thư mục kiến thức đang thử;
   - chỉ dùng trên máy chạy thử, bản nộp không đặt biến này.
4. Bộ kiểm `tools/check_skill_drafts.py` thêm luật cho `lessons-*.md` và cho tệp trong `resources/`.

## 5. Kỹ thuật
- **Lưu trữ:**
  - tài khoản và phiên đăng nhập như `SPEC.md`;
  - bài học, trạng thái, yêu cầu chạy thử: Upstash Redis;
  - tệp, note, bài học đã xuất bản: kho GitHub riêng tư.
- **Tệp .zip:** giải nén ngay trên trình duyệt bằng `DecompressionStream` có sẵn, không cần thư viện ngoài.
  - Bỏ đường dẫn có `..`; không giải nén zip lồng trong zip.
  - Giới hạn tổng sau giải nén (đề xuất 50 MB, tối đa 200 tệp).
  - Sau đó tải từng tệp, vì mỗi lần gửi lên hàm Vercel chỉ được khoảng 4,5 MB (cần kiểm lại khi làm). Tệp lớn hơn thì
    gắn link ngoài.
- **Cầu nối về harness:** script `tools/pull_knowledge_web.py` (sẽ viết) chạy trên máy chạy bài, chỉ kéo về, không đẩy lên:
  - kéo bản đã xuất bản về `skills/` và `resources/`, và bản đang thử về `skills-staging/`;
  - chạy bộ kiểm;
  - sync harness.
- **Hàng đợi thử:**
  - máy chạy bài đọc yêu cầu chạy thử từ web (chỉ kéo về), chạy bằng bản đang thử, rồi đẩy kết quả và bản tóm tắt log
    lên (`push_runs_web.py` + `run_digest.py`);
  - không chạy song song với hàng đợi chính bài 8–12 GB (L31).

## 6. Câu hỏi còn lại cho Châu
1. **Ngân sách:** 1.000 chữ cho mỗi file bài học ngành; 40 tệp, 5 MB cho tài nguyên. Có đúng mức anh muốn không?
2. **Chạy thử:** mỗi người tối đa bao nhiêu lượt mỗi ngày (đề xuất 2), và có cần anh bấm duyệt từng yêu cầu không?
3. **Người giữ:** người giữ note và file bài học theo ngành như hiện nay?
   - Điện: Châu.
   - Xây dựng và Kết cấu: Tuấn.
   - Cơ khí và Phòng cháy: Hưng cùng Tuấn và Châu.
   - Note chung: Phương và Học.
