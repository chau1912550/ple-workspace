# Kết quả lượt chạy của từng thành viên

Mỗi người một thư mục: `chau/` (Châu), `phuong/` (Phương), `hoc/` (Học), `tuan/` (Tuấn), `hung/` (Hưng).
Trong thư mục của mình, mỗi người tự chia theo cách hợp với việc mình làm. Ví dụ:

```
result/<tên>/
  <bài>/
    <lượt hay ngày giờ>/
      summary.md      điểm, tiền, thời gian, số lần gọi model, cấu hình harness
      ...             tệp khác của lượt đó
  bang-tong-hop.csv   bảng gom nhiều lượt (tùy chọn)
```

## Tải lên thế nào
1. Trên GitHub mở `result/<tên của bạn>/`, bấm **Add file → Upload files**, kéo tệp hoặc thư mục vào, rồi commit.
2. Hoặc trên máy: chép vào đúng thư mục, rồi `git add result/<tên>/`, `git commit`, `git push`.
3. Chưa có quyền ghi vào kho thì nhờ Châu mời làm cộng tác viên, hoặc gửi pull request.

## Trước khi tải lên
- Kho này **công khai** trên GitHub: ai cũng đọc được.
- Không đưa khóa, token, mật khẩu, tệp `.env`, `local.env`, `vertex.env`, `config.json`.
- Mỗi tệp tối đa 100 MB (giới hạn của GitHub); tệp trên 50 MB nên nén hoặc để ngoài kho.
