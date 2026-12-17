# PLE · Workspace kiến thức ngành

Nơi thành viên đội PLE đưa kiến thức ngành vào harness: tải tài liệu (cả .zip), viết bài học, viết note skill. Mọi thứ
đi chung một đường: **Viết → Tự thử → Châu duyệt → Vào harness**. Đặc tả: `docs/WORKSPACE.md`.

Đây là **bản mẫu chạy ở máy**, chưa đưa lên mạng. Nó tách ra từ `hackathon/team-web/ws-proto` ngày 2026-12-07.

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
