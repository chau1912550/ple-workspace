# Quy tắc giao diện (v6 · "studio toolkit")

Từ 2026-12-07 14:40, giao diện theo skill **`/frontend-vip-chuyen-nghiep`** (`~/.claude/skills/frontend-vip-chuyen-nghiep/`).
Châu chọn: lấy trang tham khảo kiểu bộ công cụ, bố cục "hao hao như vậy". Chi tiết từng thành phần nằm trong skill:
`references/layout.md`, `references/components.md`, `references/checklist.md`.

Bản v3 trước đó (team-web, OKLCH, cấm khối đầu trang và màu tím) đã thay. Những điểm khác v3:
- trang danh sách có khối đầu trang tô màu khu vực;
- chữ meta xuống tới 12px;
- tab đang chọn gạch chân màu mực.

## Tính cách
Công cụ làm việc yên, dày thông tin, đọc lâu không mỏi. Màu pastel chỉ để **định vị** (đang ở trang nào), chữ màu mực mang
nội dung, ba màu trạng thái (`--ok`, `--warn`, `--bad`) chỉ dùng cho trạng thái.

## Token (`public/base.css`, `:root`)
- **Nền:** giấy ấm `--paper` / đêm ấm, mặt thẻ `--surface`, `--surface-2`.
  - Chữ: `--ink`, `--ink-2`, `--ink-3` (chữ nhạt), `--ink-4` (chỉ trang trí).
  - Viền: `--edge`, `--edge-strong`.
  - Không dùng đen hay trắng tuyệt đối.
- **Sáng/tối:**
  - Mọi màu viết bằng `light-dark()`.
  - `<meta name="color-scheme">` quyết định nền. `:root` ánh xạ thẻ meta sang `color-scheme`, nên CSS chạy đúng cả khi
    JS chưa chạy.
- **Màu nhấn** `--accent` (liên kết, focus, nút chính) và chữ trên màu nhấn `--accent-fg`.
- **Màu khu vực** (pastel), mỗi trang một màu. Bảng này là `AREA` trong `ws.js`:

  | Trang | Màu | Trang | Màu |
  |---|---|---|---|
  | Bàn của tôi | `--yellow` | Tài liệu | `--orange` |
  | Bảng việc | `--mint` | Bài học | `--acid` |
  | Lượt chạy | `--blue` | Skill | `--tan` |
  | Phiếu lỗi | `--coral` | Đơn & Duyệt | `--rose` |
  | Agent thấy gì | `--cyan` | Bảng điểm | `--lilac` |

  Chữ trên pastel dùng `--on-area`. `--lilac` thêm ngày 2026-12-09 cho trang Bảng điểm: chữ `--on-area` trên nền này
  đạt 11,1 (nền sáng) và 6,7 (nền tối).
- **Tên cũ** (`--bg --text --muted --line --line-strong --brass --c-* --d-*`) giữ làm bí danh, để các view cũ không phải
  sửa.
- **Bẫy:** đừng đặt ở `:root` một biến pha `var(--area)` (kiểu `--hero-bg`). Biến ở `:root` tính màu một lần rồi chốt,
  nên trang nào cũng ra cùng một màu. Phép pha phải nằm trong luật vẽ (`.ph.hero`).
- **Chữ:** Inter nếu máy có, không thì Segoe UI Variable. Không tải phông từ mạng.

  | Vai | Cỡ / đậm |
  |---|---|
  | Chữ thân | 14px |
  | Ô nhập | 14.5px |
  | Tiêu đề trang chi tiết | 24px / 800 |
  | Tiêu đề khối đầu trang | `clamp(32px, 3.9vw, 54px)` / 800 |
  | Con số ô KPI | 36px / 800 |
  | Meta, số đếm | ≥ 11.5px |

- **Chuyển động:** 120, 180, 240 ms, đường cong `cubic-bezier(.2,.8,.2,1)`. Chỉ động `transform`, `opacity`, màu.
  `prefers-reduced-motion` tắt hết.

## Khung trang (`public/index.html` + phần khung của `ws.js`)
- **Thanh bên trái** `aside.side` (252px):
  - thương hiệu;
  - nút Tìm mọi thứ (`#cmd-btn`, Ctrl+K);
  - điều hướng `#nav`: mỗi mục có ô biểu tượng màu khu vực, nhãn, và tổng số hoặc huy hiệu việc của tôi (huy hiệu thắng);
  - chân thanh bên.
- **Thanh trên** `.top`, dính:
  - đường dẫn `#crumb`: `← Bàn của tôi │ 03 / 10 · Lượt chạy / <mã mục>`;
  - chip `Local`;
  - nút đổi nền `#theme-btn`;
  - ô Xem như `#as`.
- **Thanh trạng thái** `#statusbar`, dính đáy:
  - trái: máy chủ local, chỉ ghi vào `.data/`, không ghi `skills/` thật;
  - phải: bản kiến thức `v<N>`, số mục chờ duyệt, người đang xem.
- **Đầu trang** (`decorateHead()` trong `ws.js`, chạy sau mỗi lần vẽ view; các view không phải sửa):
  - Trang chính của một mục điều hướng: `.ph.hero`. Gồm số thứ tự, tên nhóm, tiêu đề to, các chip số liệu
    (`HERO_FACTS`), dòng "Chạy ở máy", và hình chìm là biểu tượng khu vực.
  - Đang mở một mục (`#/skill/general`, `#/don/D3`): `.ph.compact`, gồm ô biểu tượng 40px, dòng `08 · Skill`, tiêu đề
    24px.
- **Dưới 860px:**
  - Thanh bên thành thanh dính trên cùng: thương hiệu, nút tìm, và một dải điều hướng cuộn ngang.
  - Thanh trên và thanh trạng thái thôi dính.
  - Đính chính 2026-12-14: hai dòng trên là bố cục cũ, đã thay bằng mục "Điện thoại và máy tính bảng dọc" ngay dưới.

## Điện thoại và máy tính bảng dọc (≤ 860 px, thêm 2026-12-14; skill `giao-dien-dien-thoai`)
Cùng một mã, bố cục riêng (adaptive). **Không bỏ tính năng nào**: thứ không có chỗ trên màn nhỏ được dời vào tấm "Thêm".

| Phần | Máy tính (> 860 px) | Điện thoại, iPad dọc (≤ 860 px) |
|---|---|---|
| Điều hướng | Thanh bên 4 chặng, 11 trang, trang con | **Thanh dưới** cố định: 4 chặng (Tổng quan, 29 bài, Kiến thức, Harness) và "Thêm" |
| Mọi trang | Thanh bên | Tấm "Thêm" (thanh bên mở thành popover từ dưới lên), có nhóm, số đếm, huy hiệu |
| Trang con | Dưới trang trong thanh bên | Dải tab `in-nav` trong trang (tấm "Thêm" không lặp lại) |
| Tìm (Ctrl+K) | Nút trong thanh bên | Nút kính lúp trên thanh trên, và ô tìm trong tấm "Thêm" |
| Local, ?, Aa, sáng/tối, Xem như | Thanh trên | Trong tấm "Thêm" (`narrowMode` trong `ws.js` dời vào và trả về) |
| Thanh trên | Đường dẫn đủ, các công cụ | Một dòng: bước cuối của đường dẫn, nút tìm, chuông; dính, chừa tai thỏ |
| Mục lục trang, thông báo | Góc dưới phải | Nằm trên thanh dưới, không đè |

- Thanh dưới: cao 60 px cộng `env(safe-area-inset-bottom)`, mỗi mục ≥ 48 px, tối đa 112 px rộng và căn giữa trên iPad.
  Chặng đang ở: chữ đậm màu mực và viên nền màu khu vực (hai dấu hiệu), `aria-current="true"`. Huy hiệu của chặng là tổng
  huy hiệu các trang trong chặng.
- Khi một ô nhập đang được gõ (`body.typing`), thanh dưới và nút mục lục ẩn để bàn phím không che chữ.
- Một mốc duy nhất 860 px, dùng chung cho CSS và `matchMedia` trong `ws.js`.
- **Màn cảm ứng** (`@media (pointer: coarse)`, cuối `ws.css`): ô nhập, ô chọn, ô soạn ≥ 16 px (dưới mức này iPhone tự phóng
  to); nút, nút biểu tượng, mục gấp ≥ 44 px; link đứng riêng (tên bài, "Mở…", tiêu đề thẻ) có vùng chạm cao hơn; ô đánh
  dấu 22 px trong nhãn cao 44 px. Chuột vẫn giữ mật độ cũ.
- Bàn của tôi: Bản đồ dự án đứng trước ô "Gửi dự án của bạn cho đội" (việc trước, tham khảo sau).

## Thành phần
- **Một nút chính mỗi màn** (`.btn.primary`). Nút bị khóa ghi lý do.
- **Chip và nút chọn** (`.seg`, `.kb-pill`): chọn thì đảo màu mực. Không dùng màu nhấn cho chip.
- **Huy hiệu trạng thái** `.st`: nền trạng thái nhạt, có chấm màu.
- **Ô KPI** `.kpi`: nhãn có ô vuông màu, số 36px, một dòng giải thích.
- **Bảng lệnh Ctrl+K:**
  - tìm bỏ qua dấu ("bai hoc" ra "Bài học");
  - dòng đang chọn tô vàng, có ↵;
  - ↑ ↓ đổi dòng, Enter mở;
  - hộp thoại gốc `<dialog>` mở bằng `showModal()`.
- **Hộp thoại:** `overscroll-behavior: contain` trên hộp thoại và trên nền mờ phía sau.
- **Bảng rộng** (trang Bảng điểm, lớp `.bd-scroll` và `.bd-tbl`):
  - bảng cuộn ngang trong thẻ của nó, trang không cuộn ngang; cột đầu đứng yên, nền đặc;
  - hàng và cột "của đội" tô nhạt bằng màu khu vực (pha với `--surface`, không trong suốt), không dùng màu trạng thái;
  - số tốt nhất trong hàng in đậm màu mực, các số khác màu `--ink-2`; số phụ (±, "ước tính") 11,5px nằm dưới số chính;
  - ô "Trúng cache" là chỗ duy nhất dùng màu trạng thái: dưới 50% `--bad`, 50 đến 80% `--warn`, trên 80% `--ok`.

## Kiểm (đã đo ngày 2026-12-07)
- **Tương phản**, nền sáng / nền tối:
  - chữ thân: 14,1 / 14,3;
  - chữ nhạt trên giấy: 5,3 / 6,5;
  - chữ nhạt trên thanh bên: 4,98 / 6,8;
  - chữ trên pastel, thấp nhất: 9,8 / 6,0;
  - chữ nút chính: 6,3 / 8,2.
- **Màn 375px:** `scrollWidth = 375` trên 11 đường dẫn.
- **Đo lại 2026-12-14, màn 375 px cảm ứng, 20 trang và tab:** 0 trang tràn ngang; 0 chỗ bấm dưới 24 px (trước khi sửa:
  107); 0 ô nhập dưới 16 px (trước: 1–8 ô mỗi trang); console không lỗi. Đã xem thêm 393×852, 820×1180, 1024 và nền sáng.

## Chống "AI slop" và màu có nghĩa (cập nhật 2026-12-07 15:04)
Châu thấy giao diện trông "do AI làm", nhất là các thanh viền màu ở mép trên và mép trái. Luật đầy đủ nằm ở mục "Chống
AI slop" trong `SKILL.md` của skill.

- **Không viền màu một bên ở bất kỳ đâu.** Trạng thái báo bằng chữ, bằng chấm nhỏ, hay bằng cả nền nhạt của khối. Lệnh
  grep trong skill phải không in ra dòng nào.
- **Câu "chạy ở máy, không ghi skills/" chỉ nói ở thanh trạng thái.** Số liệu trong khối đầu trang viết thành câu.
- **Không ô vuông màu trang trí trước nhãn KPI. Số đếm cột Kanban để dạng chữ thường.**
- **Ô "Xem như"** dùng `<select>` gốc với `appearance: base-select`:
  - có ảnh đại diện, tên và vai trò; người đang xem có nền nhạt, tên đậm và dấu ✓;
  - Firefox vẫn thấy danh sách thường, chữ "Tên. Vai trò".
- **Nút chấm của kỹ sư:**

  | Nút | Màu | Dấu |
  |---|---|---|
  | Đúng | `--ok` | ✓ |
  | Sai | `--bad` | ✕ |
  | Chưa rõ | `--warn` | ? |

  Chọn rồi thì cả nút đổi sang màu đó.
- **Nhóm cờ lỗi**, mỗi nhóm một màu (`--c-*` trong `base.css`). Chip có nền nhạt cùng màu, tiêu đề nhóm cũng cùng màu.

  | Nhóm | Màu |
  |---|---|
  | Cần kỹ sư xem | đỏ cam |
  | Hạ tầng | xanh dương |
  | Công cụ và cách làm | vàng |
  | Thời gian và nhịp | xanh ngọc |
  | Code agent tự viết | hồng |
  | Kết thúc | đỏ |

  Tương phản chữ trên nền chip của nó: thấp nhất 4,91:1 ở nền sáng, 5,6:1 ở nền tối.
