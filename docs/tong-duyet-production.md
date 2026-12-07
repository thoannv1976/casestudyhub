# Tổng duyệt trên production (kế hoạch 07/12/2026, A3)

Chạy **một lần, trước buổi bốc thăm đầu tiên** của ECOM OCT 2026, trên một **lớp thử** riêng.
Mục đích: chứng minh những thứ test tự động không chứng minh được — file thật vào bucket thật,
điện thoại thật, AI thật, điểm thật sang Moodle.

**Không đụng lớp ECOM OCT 2026.** Mọi bước làm trên lớp thử. Xong thì **lưu trữ** lớp thử
(không xoá).

Người làm: chủ dự án (giảng viên/admin), cùng 1–2 điện thoại. Khoảng 45 phút. Ghi kết quả vào cột
cuối: ✓, hoặc chép nguyên văn lỗi để chuyển cho Claude Code.

## Chuẩn bị

| #   | Việc                                                                                                                                                                                                                                 | Kết quả |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- |
| 0.1 | Giảng dạy → tạo lớp **"ZZ Tổng duyệt"** (mã `ZZ-TONGDUYET`), cùng học phần với ECOM OCT                                                                                                                                              |         |
| 0.2 | Thẻ "Khung đánh giá…" → chọn **Lớp bốc thăm thuyết trình** → Đổi khung                                                                                                                                                               |         |
| 0.3 | Nhập danh sách lớp: 3 dòng `ZZSV01`–`ZZSV03`, họ tên "Thử Một/Hai/Ba", email **thật của anh** dạng `ten+zz1@gmail.com`, `+zz2`, `+zz3` (Gmail nhận chung một hộp thư), nhóm `ZZ1`, `ZZ1`, `ZZ2`, case: chọn 2 case bất kỳ đã công bố |         |
| 0.4 | Lưu file CSV mật khẩu tạm được tải về                                                                                                                                                                                                |         |
| 0.5 | Đặt **Hạn nộp chung** = ngày mai → **Giao case cho cả lớp**. Phải thấy dòng báo đã giao case cho 2 nhóm                                                                                                                              |         |

## Sinh viên (điện thoại 1, tài khoản ZZSV01)

| #   | Việc                                                                                                                                      | Kết quả |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| 1.1 | Đăng nhập bằng **MSSV `ZZSV01`** + mật khẩu tạm → bị yêu cầu đổi mật khẩu → đổi                                                           |         |
| 1.2 | Đăng xuất → "Quên mật khẩu" bằng `ZZSV01` → thư đặt lại về hộp `+zz1` → đặt lại được                                                      |         |
| 1.3 | Vào lớp → mục Bài thuyết trình: **tải lên một file PDF thật** (vài MB). Phải thấy "phiên bản 1". _(Đây là lần đầu file thật vào bucket.)_ |         |
| 1.4 | Mục Video thuyết trình: dán link YouTube **công khai** của một video bất kỳ → "phiên bản 1"                                               |         |
| 1.5 | Tài khoản ZZSV03 (nhóm ZZ2): nộp **link Google Slides** cho bài thuyết trình và link YouTube                                              |         |

## Trên lớp (máy giảng viên + điện thoại 2 là ZZSV03)

| #   | Việc                                                                                                                                                | Kết quả |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| 2.1 | Trang lớp → "Bốc thăm nhóm trình bày": thấy "Còn 2 nhóm chưa trình bày, trong đó 2 nhóm đã nộp đủ bài"                                              |         |
| 2.2 | Chọn 2 nhóm → Bốc thăm → Chiếu toàn màn hình → thoát                                                                                                |         |
| 2.3 | Bốc lại nhóm thứ hai, lý do "thử" → nhóm đó được bốc lại hoặc quay về danh sách chờ; lịch sử ghi lý do                                              |         |
| 2.4 | Bắt đầu trình bày nhóm ZZ1. Trên điện thoại 2: vào phòng, **PDF hiện ngay trong trang**, **video YouTube phát được**                                |         |
| 2.5 | Điện thoại 2: thấy lời nhắc vàng "chưa đặt câu hỏi" → đặt 1 câu → lời nhắc biến mất (trong 10 giây). Máy giảng viên: "Ai chưa đặt câu hỏi" cập nhật |         |
| 2.6 | Giảng viên: **Mở chấm nhanh (1–10)**. Điện thoại 2: chấm nhóm 8, thành viên 9 → "Đã ghi nhận"                                                       |         |
| 2.7 | Giảng viên: kết thúc buổi. Thẻ "Nhóm tiếp theo" → bắt đầu nhóm ZZ2: link Google Slides mở tab mới                                                   |         |

## Chấm điểm, AI, Moodle

| #   | Việc                                                                                                                                                                                             | Kết quả |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- |
| 3.1 | Trang chấm của nhóm ZZ1: thấy "Khán giả chấm nhanh: 1 lượt, 8.0/10" và điểm từng thành viên                                                                                                      |         |
| 3.2 | Trang Hỏi–đáp → "Ai chưa hỏi · AI xếp chủ đề →" → bấm gợi ý trả lời bằng AI: **AI trả lời thật** (lần đầu trên production)                                                                       |         |
| 3.3 | Trang câu hỏi của nhóm ZZ2: thấy dòng "Nhóm chỉ nộp link… AI chỉ dựa vào tài liệu case"                                                                                                          |         |
| 3.4 | Chấm nhóm ZZ1 bằng **tài khoản giảng viên** (không phải admin) → Công bố                                                                                                                         |         |
| 3.5 | ZZSV01: thấy điểm, thấy "Khán giả chấm nhóm bạn…"                                                                                                                                                |         |
| 3.6 | **Điểm sang Moodle**: chỉ làm nếu lớp thử được nối với một **hoạt động Moodle thử ngoài khoá 33**. Nếu không có, ghi "bỏ qua" — đường điểm sẽ được kiểm ở lần công bố thật đầu tiên của ECOM OCT |         |

## Dọn dẹp

| #   | Việc                                                                                      | Kết quả |
| --- | ----------------------------------------------------------------------------------------- | ------- |
| 4.1 | Lưu trữ lớp "ZZ Tổng duyệt" (không xoá: điểm đã công bố không xoá được, và không cần xoá) |         |
| 4.2 | Ghi lại mọi lỗi ở trên, gửi cho Claude Code                                               |         |
