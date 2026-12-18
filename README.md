# PLE · Workspace kiến thức ngành

Nơi thành viên đội PLE đưa kiến thức ngành vào harness: tải tài liệu (cả .zip), viết bài học, viết note skill. Mọi thứ
đi chung một đường: **Viết → Tự thử → Châu duyệt → Vào harness**. Đặc tả: `docs/WORKSPACE.md`.

Web của đội: https://ple-workspace.vercel.app (đăng nhập bằng tài khoản Châu cấp). Muốn chạy ở máy thì xem mục
[Chạy](#chạy).

## Để tệp ở đâu, đưa lên thế nào

> **Kho GitHub này công khai: ai cũng đọc được.** Đọc mục "Không bao giờ đưa lên" ở cuối phần này trước khi tải gì lên.

Có hai chỗ nhận tệp:
- **GitHub (kho này):** đưa **tệp để nguyên, không nén**. Web so từng tệp giữa các thành viên, nên giữ đúng tên tệp và thư
  mục con như trong harness của bạn.
- **Web của đội:** nhận **một tệp `.zip`, tối đa 3 MB**. Ô nào cũng có nút **Chép prompt**: dán cho AI agent trên máy bạn
  (Claude Code, Antigravity…) để nó đóng gói đúng dạng ô đó cần.

`<tên>` là thư mục của bạn: `chau`, `phuong`, `hoc`, `tuan` hoặc `hung`.

| Bạn có gì | Để ở đâu | Dạng | Lưu ý |
|---|---|---|---|
| Tool, plugin, toolkit bạn viết | GitHub · `harness/<tên>/tool/` | tệp để nguyên | giữ thư mục con như trong `plugins/`, `toolkit/` của harness |
| Prompt của agent | GitHub · `harness/<tên>/prompt/` | tệp để nguyên | |
| Skill (note kiến thức) | GitHub · `harness/<tên>/skill/` | tệp `.md` để nguyên | chỉ công thức, hằng số chuẩn, cách làm chung |
| Phần còn lại của harness (`serve.py`, `submission.yaml`…) | GitHub · `harness/<tên>/` | tệp để nguyên | không bắt buộc |
| Bản cả đội đã chốt | GitHub · `tool/`, `prompt/`, `skill/` ở gốc kho | tệp để nguyên | Châu chép vào khi đội chốt; đừng tự đẩy vào đây |
| Tóm tắt lượt chạy (điểm, tiền, thời gian, cấu hình) | GitHub · `result/<tên>/<bài>/<lượt>/` | `summary.md`, `.csv` | tệp trên 50 MB thì nén; GitHub chặn tệp trên 100 MB |
| Cả thư mục harness, để so với bản của Châu | Web · Harness › Tải harness › thẻ của bạn | `harness-<tên>.zip` | tối đa 2.000 tệp; web tự bỏ `.git/`, `runs/`, `artifacts/`, `__pycache__/` |
| Một lượt Hermes đã chạy xong (điểm và log) | Web · Bảng điểm & So sánh › ô thả | `.zip` do nút Chép prompt tạo | chỉ nhận lượt chạy bằng Hermes |
| Log một lượt, để Châu đọc từng bước | Web · 29 bài dev › mở bài › tab Đề & Chạy bài › bước 4 | `.zip` do nút Chép prompt tạo | |
| Cả dự án riêng của bạn | Web · Bàn của tôi › Gửi dự án của bạn cho đội | `ple-pack-<tên>-<ngày>.zip` | |
| Tài liệu tham khảo (PDF, bảng tra, script mẫu) | Web · Tài liệu | tệp lẻ hoặc `.zip` | mỗi tệp tối đa 3 MB; lớn hơn thì dán link |

**Đưa tệp lên GitHub**
1. Trên GitHub mở đúng thư mục, bấm **Add file → Upload files**, kéo tệp hoặc cả thư mục vào, rồi bấm **Commit changes**.
2. Hoặc ở máy: `git pull`, chép tệp vào đúng thư mục, rồi `git add <thư mục>`, `git commit -m "…"`, `git push`.
3. Chưa có quyền ghi vào kho: nhờ Châu mời làm cộng tác viên, hoặc gửi pull request.

Web đọc lại thư mục `harness/` sau tối đa 5 phút; bấm **Đọc lại** trên trang Harness để thấy ngay.

**Tự nén `.zip`** (khi không dùng prompt): `python -m zipfile -c harness-<tên>.zip <thư-mục>/`. Đừng dùng
`Compress-Archive` của PowerShell: nó ghi đường dẫn trong zip bằng dấu `\`, web đọc sai. Hai ô lượt chạy cần tệp `.json` đúng
mẫu bên trong, nên với hai ô đó hãy dùng nút Chép prompt.

**Không bao giờ đưa lên (cả GitHub lẫn web)**
- Khóa, token, mật khẩu: `.env`, `local.env`, `vertex.env`, `config.json`, `*.pem`, `*.key`.
- Đề bài, tệp của bộ dữ liệu, đáp án, thư mục `grader/`, `artifacts/`, `tests/` của bài.
- Trong skill, prompt, tool: số hay tên riêng của một bài.

Web từ chối gói có những thứ trên. **GitHub thì không chặn gì**, nên tự xem lại danh sách tệp trước khi commit. Lỡ đưa khóa
lên: thu hồi khóa đó ngay rồi báo Châu (xóa tệp ở commit sau không đủ, lịch sử vẫn còn).

## Chạy
1. Chép `config.example.json` thành `config.json`, sửa `project` thành đường dẫn dự án hackathon.
2. Chạy `node server.mjs`, rồi mở http://localhost:5181. Ô "Xem như" ở góc trên đổi người dùng.

Cần Node 22 trở lên. Không cần cài gói nào.

## Cấu trúc
| Đường dẫn | Việc |
|---|---|
| `server.mjs` | Máy chủ: dữ liệu, bộ kiểm, tải tệp, xuất bản |
| `public/` | Giao diện: `index.html`, `core.js` (dùng chung), `ws.js` (khung, trang Tài liệu, Bài học, Skill, Thử và duyệt), `desks.js` (bàn theo vai), `runs.js` (Lượt chạy, Phiếu lỗi), `agent.js` (Agent thấy gì), `ws.css`, `base.css` (token thiết kế) |
| `docs/` | `WORKSPACE.md` (đặc tả), `REDESIGN.md` (bàn theo vai, vòng sửa lỗi), `DESIGN.md` (quy tắc giao diện), `SPEC.md` (tài khoản, kho GitHub của bản trước) |
| `.data/` | Dữ liệu chạy thử, không vào git |

Máy chủ đọc từ dự án hackathon (đường dẫn trong `config.json`):
- `skills/`: 49 note;
- `docs/tasks/_briefs/`: đề tóm tắt, chỉ để kiểm rò rỉ, không gửi xuống trình duyệt;
- `results/*/run-*/summary.json`: điểm;
- `team-web/prototype/data/`: bản tóm tắt log của `tools/run_digest.py`.

Máy chủ chỉ ghi vào `.data/` của folder này. Nút xuất bản ghi vào `.data/published/`, **không ghi vào `skills/` thật**.

## Luật
- Không đọc output bộ chấm, đáp án hay `artifacts/`.
- Không đưa nội dung đề lên repo công khai.
- Không đọc hay in key, token.
- Chưa push khi Châu chưa đồng ý.


---
