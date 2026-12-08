# Đưa web lên Vercel (bản trực tuyến cho cả đội)

Web trên Vercel chạy cùng mã với bản ở máy (`server.mjs`), khác ở chỗ lưu dữ liệu và đăng nhập:

| | Ở máy (`node server.mjs`) | Trên Vercel |
|---|---|---|
| Dữ liệu của đội (bài học, tệp, lượt chạy tải lên, bản xuất bản) | `.data/` | Upstash Redis của dự án Vercel |
| Note, đề, điểm, log của dự án `hackathon` | đọc thẳng thư mục `hackathon` | Châu đẩy lên bằng `tools/sync-vercel.mjs` |
| Người dùng | ô "Xem như" | mỗi người đăng nhập bằng mật khẩu riêng |
| Nút "Kiểm máy chạy bài" | chạy được (cần WSL) | báo chỉ chạy ở máy |

Kho GitHub công khai chỉ có mã. Note, đề và log không vào GitHub; chúng nằm trong Redis, chỉ máy chủ của web đọc được.

## Việc Châu làm một lần

1. **Nối Redis cho dự án.** Vercel → dự án `ple-workspace` → tab **Storage** → **Create Database** (hay Connect) →
   **Upstash for Redis**:
   - chọn gói miễn phí;
   - để tiền tố biến môi trường mặc định;
   - nối vào dự án `ple-workspace` cho cả Production và Preview.

   Vercel tự thêm biến `KV_REST_API_URL` và `KV_REST_API_TOKEN` (hay `UPSTASH_REDIS_REST_URL` và
   `UPSTASH_REDIS_REST_TOKEN`); web nhận cả hai kiểu tên.
   Dùng lại kho có sẵn (như `upstash-kv-citrine-bucket`) cũng được: mọi khóa của web này bắt đầu bằng `plews:`, không
   đụng tới khóa của web khác trong cùng kho (web cũ `team-web` dùng `ple:`). Hai web dùng chung hạn mức miễn phí của kho.
2. **Redeploy.** Vercel → tab **Deployments** → bản mới nhất → **Redeploy**. Biến môi trường mới chỉ có hiệu lực ở lần
   deploy sau khi thêm.
3. **Đẩy dữ liệu và tạo tài khoản**, trên máy có thư mục `hackathon`. Lấy hai giá trị ở Storage → kho Upstash →
   **.env.local** (Show secret), rồi chạy trong PowerShell ở thư mục `ple-workspace`:

   ```powershell
   $env:KV_REST_API_URL="<dán KV_REST_API_URL>"; $env:KV_REST_API_TOKEN="<dán KV_REST_API_TOKEN>"; node tools/sync-vercel.mjs --import-state
   ```

   - Script in số note, đề, điểm, bản tóm tắt log đã đẩy.
   - Lần đầu, script in **5 mật khẩu tạm**, chỉ hiện một lần. Gửi riêng cho từng người. Mỗi người đăng nhập rồi đặt mật
     khẩu của mình.
   - `--import-state` chép dữ liệu đang có trong `.data/` (bài học, tệp, lượt chạy tải lên) lên web. Lệnh chỉ chép khi
     web chưa có dữ liệu, không ghi đè.

   Muốn khỏi dán lại mỗi lần, thêm vào `config.json` (tệp này không vào git):

   ```json
   "redis": { "url": "<KV_REST_API_URL>", "token": "<KV_REST_API_TOKEN>" }
   ```

## Việc làm thường xuyên

- **Note hay log mới ở `hackathon`** (sửa `skills/`, lượt chạy mới, `run_digest.py` tạo bản tóm tắt mới): chạy lại
  `node tools/sync-vercel.mjs`. Lệnh này không động vào tài khoản hay dữ liệu của đội.
- **Thành viên quên mật khẩu hay bị khóa** (sai 5 lần thì khóa 15 phút):
  - Cách 1: Châu bấm nút tên mình ở góc phải trên → **Cấp mật khẩu tạm cho thành viên**.
  - Cách 2: chạy `node --env-file=.env.vercel tools/sync-vercel.mjs --accounts-only --reset <tên>`. Nhiều tên thì cách
    nhau bằng dấu phẩy (`phuong,hoc,tuan,hung`); dùng được cả cho `chau`.
- **Sửa mã:** push lên nhánh `main` là Vercel tự deploy. Trước khi push, quét lại như ghi ở `HANDOFF.md`, vì kho là
  công khai.

## Giới hạn cần biết

- Mỗi tệp hay gói tải lên tối đa **3 MB**. Lý do: Vercel nhận tối đa 4,5 MB mỗi lần gửi, và tệp đi dưới dạng base64 nên
  lớn thêm một phần ba.
- Gói miễn phí của Upstash có hạn mức về dung lượng và số lệnh mỗi tháng. Xem trang Upstash của kho nếu web báo lỗi kho
  dữ liệu.
- Trên web, bản xuất bản nằm trong Redis (`plews:pub:v<N>:…`). Script `pull_knowledge_web.py` (chưa viết) sẽ phải đọc từ
  đó, không đọc từ `.data/published/` như bản ở máy.
