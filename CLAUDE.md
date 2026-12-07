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
- **Trạng thái:** bản mẫu chạy ở máy, chưa đưa lên mạng, chưa push. Tách ra từ `hackathon/team-web/ws-proto` ngày
  2026-12-07 (Châu chọn).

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
  trong app Claude dùng cấu hình `ple-workspace` (nằm trong `hackathon/.claude/launch.json`).
- **Máy chủ đọc từ dự án mẹ, chỉ đọc:**
  - `skills/*.md`;
  - `docs/tasks/_briefs/`: đề tóm tắt, **chỉ dùng ở máy chủ** để kiểm rò rỉ, không bao giờ gửi xuống trình duyệt;
  - `results/*/run-*/summary.json`: chỉ đọc điểm;
  - `team-web/prototype/data/*.json`: bản tóm tắt log do `hackathon/tools/run_digest.py` tạo, để biết agent đã mở note
    nào.
- **Máy chủ chỉ ghi vào `.data/` của folder này:**
  - `state.json`: bài học, tệp, nháp note, yêu cầu chạy thử;
  - `files/`: tệp tải lên;
  - `published/v<N>/`: bản xuất bản.

  **Không bao giờ ghi vào `hackathon/skills/`.** Đưa kiến thức đã duyệt vào harness thật là việc của script
  `pull_knowledge_web.py` sẽ viết sau, chạy trên máy chạy bài.
- `public/`: giao diện, gồm một file JS (`ws.js`) không framework, và `base.css` chứa token thiết kế.
- Những gì bản mẫu chưa làm thật:
  - **Đăng nhập:** chỉ có ô "Xem như" để đổi người dùng.
  - **"Bật chạy thử":** chưa chạy bài; chỉ hiện lượt gần nhất đã có log của bài đó.
  - **"Hỏi thử" và nút dịch tiếng Anh:** chỉ tạo prompt để người dùng chép sang AI của họ, không gọi API.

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
  1. `node --check server.mjs public/ws.js`.
  2. Mở trang, chạy thử cả vòng (bài học → gửi thử → duyệt → xuất bản) và nhìn console.
  3. Thử màn 375px, không được tràn ngang.
  4. Trước khi tự thử, sao lưu `.data/` để trả lại dữ liệu Châu đang dùng.
- **Commit:** máy chưa cấu hình danh tính git. Dùng lại danh tính của commit trước, và không in email ra:

  ```
  AN="$(git log -1 --format=%an)"; AE="$(git log -1 --format=%ae)"; git -c user.name="$AN" -c user.email="$AE" commit
  ```
- **Chia việc:** việc suy nghĩ nhỏ giao Neon XHIGH qua `hackathon/tools/ask_agy.sh`; thiết kế và cấu trúc web do Claude
  làm.

## Việc tiếp theo (theo `docs/WORKSPACE.md`)
1. Châu chốt 3 câu ở mục 6: ngân sách chữ và cỡ tệp, số lượt chạy thử mỗi ngày, người giữ note theo ngành.
2. **Đưa lên nền thật:**
   - các hàm Vercel và Upstash Redis;
   - kho GitHub riêng;
   - đăng nhập theo người.
   Bộ kiểm chạy ở máy chủ và chặn gửi thử hay xuất bản khi còn lỗi đỏ.
3. **Phương sửa harness 4 chỗ** (mục 4):
   - đẩy `lessons-<ngành>`;
   - chép `resources/` vào container;
   - biến môi trường cho bản đang thử;
   - luật kiểm mới.
4. **Script `pull_knowledge_web.py`:** chạy trên máy chạy bài, kéo bản đã xuất bản về `skills/` và `resources/`, chạy bộ
   kiểm, rồi sync harness.
