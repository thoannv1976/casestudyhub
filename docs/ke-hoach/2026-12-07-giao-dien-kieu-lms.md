# Kế hoạch 07/12/2026 — Giao diện kiểu LMS: chữ rõ cấp, tông xanh + vàng cam, hình minh hoạ

Trạng thái: **đã duyệt 08/12/2026** theo đề xuất: (b) Claude tạo hình trên Gemini bằng Chrome của thầy, phông Be Vietnam Pro, làm toàn bộ app một lần. **Đã làm xong**, chờ thầy xem 8 hình trước khi deploy.

## Kết quả (08/12/2026)

- 8 hình gốc PNG (2336×1752) ở `D:\TEACH 2026 - APPS 2 - Case study HUB\hinh-minh-hoa`, kèm ảnh xem trước `xem-truoc-8-hinh.jpg`. Bản đưa vào app là WebP 800×600, 9–52 KB mỗi hình, tạo lại bằng `node scripts/illustrations/build.mjs "<thư mục PNG>"`. Đoạn này cắt bỏ dấu sao nhỏ Gemini đặt ở góc dưới phải.
- Hình là trang trí bên cạnh chữ đã nói đủ ý, nên để `alt=""` (trình đọc màn hình bỏ qua) thay vì mô tả song ngữ như dự kiến: đọc mô tả hình chỉ làm người khiếm thị nghe thừa.
- Cỡ chữ: tiêu đề trang 26–32 px, tiêu đề khối 20 px, nội dung chính 16 px. Bảng, nút và chữ phụ dùng 15 px (trước là 14 px), ghi chú 13 px (trước là 12 px): đưa bảng lên 16 px làm bảng 8 cột của giảng viên tràn ngang.
- Menu lớp của giảng viên đổi từ tab sang nút bo tròn tự xuống dòng: thêm biểu tượng thì bảy mục không còn vừa một dòng, và tab bị cắt ở mép thì không ai biết là có.
- Banner trang lớp của giảng viên nằm ở mọi mục của lớp; hình minh hoạ chỉ hiện ở Tổng quan, không hiện ở trang chấm điểm và phòng thuyết trình.
- Hình "bốc thăm" đặt cạnh khối Bốc thăm ở mục Thuyết trình; hình "khen thưởng" ở banner trang Hồ sơ học tập; hình "trang trống" ở danh sách lớp/lớp giảng dạy khi chưa có lớp.

Mẫu tham chiếu là LMS aiedu2026.com (ảnh thầy gửi 07/12):

- thanh đầu trang màu xanh đậm có logo;
- tiêu đề to, đậm, phía trên có dòng chữ nhỏ in hoa kiểu "INTRODUCTION";
- mỗi thẻ có ô biểu tượng màu bo góc (xanh lá, xanh dương, cam);
- số đếm màu cam, ví dụ "To grade 54";
- banner cam có hình minh hoạ, như banner "CaseStudy Hub" trong khoá Moodle.

## 1. Hiện trạng

- App dùng màu xanh lá đậm làm màu chính, xanh dương làm màu phụ, nền trắng xám. Gần như không có hình ảnh và biểu tượng.
- Chữ gần như cùng một cỡ: tiêu đề trang 24 px, tiêu đề thẻ 16 px, nội dung 14 px. Mắt khó biết đâu là chính.
- Menu trái chỉ có chữ, không có biểu tượng. Đầu trang màu trắng, không giống LMS nên sinh viên đi từ Moodle sang thấy như hai nơi khác nhau.

## 2. Sẽ làm

### A. Bộ nhận diện chung (mọi trang)

- **Đầu trang xanh đậm** chuyển màu (gradient), giống LMS: logo "CH", tên app chữ trắng, các nút ngôn ngữ, sáng/tối và đăng xuất dạng nút viền trắng.
- **Màu nhấn vàng cam** thay màu xanh dương phụ: nút hành động chính phụ, số đếm, nhãn "mới", vạch chọn menu. Màu chính vẫn là xanh lá cho khớp LMS.
- **Thang chữ rõ cấp:**

  | Loại                          | Cỡ                                                |
  | ----------------------------- | ------------------------------------------------- |
  | Tiêu đề trang                 | 30–32 px, đậm                                     |
  | Dòng chữ nhỏ in hoa phía trên | 12 px, màu cam (ví dụ "CASE STUDY", "ĐỒ ÁN NHÓM") |
  | Tiêu đề khối                  | 20 px                                             |
  | Nội dung                      | 16 px                                             |
  | Ghi chú                       | 13 px                                             |

- **Phông Be Vietnam Pro:** dấu tiếng Việt đẹp và đều hơn Inter. Phông được nhúng vào app, không tải từ Google lúc chạy.
- **Ô biểu tượng màu** ở đầu mỗi khối và mỗi mục menu, theo màu đã dùng: case study xanh dương, đồ án cam, lớp và nhóm xanh lá, việc cần làm đỏ. Biểu tượng vẽ bằng SVG trong mã, không dùng thư viện ngoài.
- **Menu trái có biểu tượng.** Mục đang mở là khối xanh đậm chữ trắng, giống mục "General" trong LMS.

### B. Banner có hình minh hoạ

Đặt ở các trang chính, mỗi trang một hình:

| Trang                            | Banner                                                                    |
| -------------------------------- | ------------------------------------------------------------------------- |
| Trang đầu / đăng nhập            | "CaseStudy Hub — Case study & đồ án nhóm", hình lớp học thuyết trình      |
| Dashboard sinh viên              | Lời chào, số việc còn phải làm, hình sinh viên làm nhóm                   |
| Trang lớp của sinh viên          | Tên lớp; khối 1 có hình nhỏ "thuyết trình case", khối 2 có hình "xây app" |
| Trang Tổng quan lớp (giảng viên) | Tên lớp và ba ô số liệu trên nền banner                                   |
| Phòng thuyết trình               | Không thêm hình: phòng chiếu lên máy chiếu, cần gọn                       |
| Trang trống (chưa có gì)         | Hình nhỏ minh hoạ thay cho một dòng chữ xám                               |

Banner cam chuyển đỏ như banner Moodle. Chữ nằm trên nền màu, hình nằm bên phải; trên điện thoại hình ẩn đi cho gọn.

### C. Hình minh hoạ từ Gemini

Cần khoảng **8 hình**, cùng một phong cách (minh hoạ phẳng, tông xanh lá + cam, nền trong hoặc nền nhạt, **không có chữ trong hình**, vì Gemini hay viết sai chữ tiếng Việt):

1. Lớp học, một nhóm đang thuyết trình trước màn hình (trang đầu)
2. Nhóm sinh viên làm việc quanh laptop (dashboard sinh viên)
3. Slide phân tích case với biểu đồ (khối case study)
4. Điện thoại và laptop hiện một app bán hàng (khối đồ án nhóm)
5. Giảng viên với bảng theo dõi tiến độ (Tổng quan lớp)
6. Bốc thăm: hai lá thăm và đồng hồ (bốc thăm)
7. Hộp thư trống, cây xanh nhỏ (trang trống)
8. Bằng khen / điểm số (trang điểm)

Tôi sẽ soạn sẵn prompt tiếng Anh cho từng hình. Sau khi có hình, tôi:

- cắt theo khung;
- nén sang WebP, mỗi hình dưới 150 KB để sinh viên mở bằng 4G vẫn nhanh;
- đặt vào `apps/web/public/illustrations/`;
- viết mô tả thay thế (alt) song ngữ cho từng hình.

### D. Giữ nguyên chất lượng

- **Độ tương phản** chữ/nền vẫn đạt 4,5:1. App đã có test kiểm tra từng cặp màu; màu cam mới cũng phải qua test đó.
- **Chế độ tối** vẫn dùng được, kể cả banner.
- Bốn lớp kiểm chứng như mọi đợt; e2e đo thêm để chắc chắn banner không làm trang cuộn ngang trên điện thoại.
- **Hướng dẫn sử dụng:** chụp lại ảnh cho cả ba bản (sinh viên, giảng viên, quản trị), vì giao diện đổi khắp nơi, rồi xuất lại Word/PDF.
- Xong thì tôi tự deploy và kiểm tra trên lớp thật bằng Chrome của thầy, chỉ xem.

## 3. Không làm, và vì sao

- **Không đổi bố cục và chức năng.** Đợt này chỉ đổi phần nhìn: màu, chữ, biểu tượng, hình. Menu lớp vừa làm và hai khối nộp bài giữ nguyên.
- **Không dùng logo hay hình của AI Education / aiedu2026.** App là sản phẩm riêng; chỉ học phong cách: màu, cỡ chữ, thẻ có biểu tượng.
- **Không gọi Gemini từ trong app.** Hình tạo một lần rồi đóng gói theo app. Không tốn phí API, không phụ thuộc mạng lúc chạy.
- **Không đặt hình trong phòng thuyết trình và trang chấm điểm.** Hai trang này cần gọn, dễ đọc trên máy chiếu.

## 4. Cần thầy quyết định

1. **Ai tạo hình trên Gemini?**
   - (a) Tôi gửi 8 prompt, thầy tạo trên Gemini rồi lưu hình vào một thư mục, ví dụ `D:\TEACH 2026\003 - APPS 2 - Case study HUB\hinh-minh-hoa`.
   - (b) Tôi mở Gemini trên Chrome của thầy (tài khoản thầy đang đăng nhập), gõ từng prompt và tải hình về. Thầy xem lại trước khi tôi đưa vào app.
2. **Phông chữ:** đổi sang **Be Vietnam Pro** (đề xuất), hay giữ Inter?
3. **Phạm vi đợt đầu:** làm **toàn bộ app** một lần (đề xuất, để giao diện đồng nhất), hay làm trước các trang sinh viên hay mở (đăng nhập, dashboard, trang lớp)?
