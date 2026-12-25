# Chấm phiếu TA — app chạy trên iPhone

App web cài được lên màn hình chính iPhone (PWA), dùng camera để chấm phiếu **Phiếu TLTN Sở GDĐT Phú Thọ** (nhận cả bản in đỏ và bản đen trắng, app tự nhận biết) (40 câu nhiều lựa chọn · 8 câu Đ/S · 6 câu trả lời ngắn · SBD 8 số · mã đề 4 số). Mọi xử lý chạy ngay trên máy, không gửi dữ liệu đi đâu, dùng được khi mất mạng.

## 1. Đưa app lên iPhone (làm một lần)

iPhone chỉ cho phép camera trực tiếp với trang **https://**, nên cần đặt thư mục này lên một nơi lưu trữ web miễn phí:

**Cách nhanh nhất — Netlify Drop**
1. Mở <https://app.netlify.com/drop> trên máy tính, kéo cả thư mục `cham-phieu` vào khung.
2. Đăng nhập miễn phí (nếu được hỏi) để link không bị xoá sau ít giờ. Bạn sẽ có địa chỉ dạng `https://ten-gi-do.netlify.app`.

*(Thay thế: GitHub Pages hoặc Cloudflare Pages — đều miễn phí, tải các tệp trong thư mục này lên là được.)*

**Trên iPhone**
1. Mở địa chỉ đó bằng **Safari**.
2. Bấm nút **Chia sẻ** (ô vuông có mũi tên) → **Thêm vào Màn hình chính**.
3. Mở app từ biểu tượng mới, khi hỏi quyền camera bấm **Cho phép**.

Dữ liệu (đáp án, kết quả) lưu trong app trên chính chiếc iPhone đó. Nhớ dùng **Cài đặt → Sao lưu** định kỳ.

## 2. Cách dùng

| Bước | Làm gì |
|---|---|
| 1. Tạo bài | Nhập tên bài; chọn số câu từng phần và thang điểm. Mặc định: Phần I 12 câu × 0,25 · Phần II 4 câu (đúng 1/2/3/4 ý = 0,1/0,25/0,5/1) · Phần III 6 câu × 0,5 = 10 điểm. |
| 2. Nhập đáp án | Tab **Đáp án** → *Thêm mã đề*. Có 3 cách: chạm chọn từng câu · dán chuỗi ở *Nhập nhanh* (`ABCD…`, `ĐSĐS SSĐĐ…`, `-1,5; 12,5; …`) · **quét một phiếu đã tô sẵn đáp án**. Nhiều mã đề: thêm từng mã, hoặc *Nhân bản*. |
| 3. Danh sách lớp (tuỳ chọn) | Tab **Lớp** → nhập tệp Excel/CSV có cột “Họ và tên”, “Số báo danh”, “Lớp” (đúng mẫu Azota) để hiện tên và biết ai chưa nộp. |
| 4. Quét phiếu | Tab **Chấm bài** → *Quét bằng camera*: đưa phiếu vào khung, giữ yên → app tự chụp, chấm, lưu, rồi chờ phiếu kế tiếp. Hoặc chụp bằng camera hệ thống / chọn nhiều ảnh trong thư viện. |
| 5. Kiểm tra | Bài có nghi vấn (tô mờ, nhiều ô, SBD/mã đề đọc thiếu, chưa có đáp án…) được gắn **Cần xem**. Mở bài → *Xem phiếu đã quét* (xanh = đúng, đỏ = sai, xanh dương = đáp án đúng) → chạm ô để sửa tay. |
| 6. Xuất | Tab **Kết quả** → *Xuất bảng điểm Excel* (2 sheet: bảng điểm và đúng/sai từng câu kèm tỉ lệ đúng mỗi câu). |

Điểm luôn tự tính lại khi bạn sửa đáp án, sửa ô hoặc đổi cấu hình bài.

## 3. Mẹo để nhận dạng chính xác
- Camera cần thấy **đủ các ô vuông đen ở mép phiếu** (đủ cả 10 ô ở hai bên là tốt nhất; **đề chỉ có Phần I** thì chỉ cần chụp từ đầu phiếu đến hết Phần I, thấy 6 ô phía trên). App chịu được xoay, nghiêng nhẹ, ngược chiều.
- Phiếu phẳng, đủ sáng, tránh bóng tay; cách khoảng 30–40 cm.
- Nếu máy bỏ sót ô tô nhạt → giảm **Độ nhạy** trong Cài đặt; nếu bắt nhầm vết tẩy/bẩn → tăng.

## 4. Thử nhanh không cần phiếu thật
Trong thư mục `mau/` có 3 ảnh phiếu giả lập: mở app → Chấm bài → *Chọn ảnh từ thư viện* → chọn ảnh.

## 5. Tệp trong thư mục
`index.html`, `style.css`, `app.js` (giao diện) · `omr.js` (nhận dạng phiếu) · `grade.js` (chấm điểm) · `lib.js` (Excel, lưu trữ) · `template.js` (toạ độ phiếu lấy từ PDF) · `sw.js` + `manifest.webmanifest` + `icons/` (cài đặt & chạy offline).
Khi cập nhật app, đổi `VER` trong `sw.js` để điện thoại tải bản mới.
