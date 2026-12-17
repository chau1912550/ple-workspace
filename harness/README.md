# Harness của từng thành viên

Mỗi người một thư mục: `chau/` (Châu), `phuong/` (Phương), `hoc/` (Học), `tuan/` (Tuấn), `hung/` (Hưng).
Trang **Harness** trên web của đội đọc thẳng thư mục này từ GitHub: ai tải gì lên, có bao nhiêu tool, prompt, skill,
và harness của mỗi người khác bản của Châu bao nhiêu tệp.

## Trong thư mục của bạn
| Thư mục | Đặt gì vào | Lấy từ đâu trong gói harness |
|---|---|---|
| `<tên>/tool/` | Tool, plugin, toolkit của bạn | `hermes-harness/plugins/`, `hermes-harness/toolkit/`, `tools/` |
| `<tên>/prompt/` | Prompt của agent | `prompts/task-agent.md`, `hermes-harness/prompt.md` |
| `<tên>/skill/` | Note kiến thức (skill) | `skills/*.md` |
| `<tên>/` (gốc) | Phần còn lại của harness nếu muốn: `serve.py`, `submission.yaml`, `routing.py`… | `hermes-harness/` |

Giữ nguyên tên tệp và thư mục con như trong gói, để web so được từng tệp giữa các thành viên.

## Tải lên thế nào
1. Trên GitHub mở `harness/<tên của bạn>/<tool|prompt|skill>/`, bấm **Add file → Upload files**, kéo tệp vào, rồi commit.
2. Hoặc trên máy: chép tệp vào đúng thư mục, `git add`, `git commit`, `git push`.
3. Chưa có quyền ghi vào kho thì nhờ Châu mời làm cộng tác viên, hoặc gửi pull request.

Web cập nhật trong vòng 5 phút sau khi commit (bấm **Đọc lại** trên trang Harness để xem ngay).

## Luật trước khi tải lên (kho này công khai trên GitHub)
- Không đưa khóa, token, mật khẩu, tệp `.env`, `local.env`, `vertex.env`, `config.json`.
- Không đưa đề bài, tệp của bộ dữ liệu, phần chấm (`grader/`), đáp án hay `artifacts/`.
- Không đưa log hay kết quả lượt chạy; những thứ đó gửi qua Bảng điểm trên web.
- Skill và tool chỉ chứa công thức, hằng số chuẩn và cách làm chung; không có số hay tên của một bài.
