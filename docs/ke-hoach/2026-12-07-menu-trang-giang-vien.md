# Kế hoạch 07/12/2026 — Trang lớp của giảng viên: chia theo menu

Trạng thái: **đã duyệt (07/12) theo cả ba đề xuất** (menu ngang, có trang Tổng quan, mở lớp vào Tổng quan) và đã làm xong.

## 1. Hiện trạng (đo trên lớp ECOM OCT 2026 thật, 07/12)

Trang lớp của giảng viên cao **16.600 px, khoảng 19 màn hình**. Mọi thứ nằm trên một trang, theo thứ tự sau:

| #   | Khối                                |  Cao (px) |
| --- | ----------------------------------- | --------: |
| 1   | Moodle connection                   |       612 |
| 2   | Teaching staff                      |       232 |
| 3   | How students join                   |        94 |
| 4   | Student list                        |     1.960 |
| 5   | **Groups**                          | **5.950** |
| 6   | Draw the presenting groups          |       470 |
| 7   | Presentations                       |       728 |
| 8   | Class case set                      |       872 |
| 9   | How cases are chosen                |       567 |
| 10  | **Class group project**             | **2.235** |
| 11  | Class framework and shared deadline |       422 |
| 12  | Case assignments                    |     1.397 |
| 13  | Open a class for a new cohort       |       460 |

Bốn trang phụ (Class overview, Class report, Questions & answers, Participation & attendance) chỉ là bốn link chữ nhỏ cạnh tên lớp. Khi đã vào một trang phụ thì không còn menu để sang trang khác.

Vì sao trang dài và khó dùng:

1. **Khối Groups chiếm 36% trang.** Mỗi nhóm trong 23 nhóm là một thẻ đủ bộ: danh sách thành viên, ô sức chứa, nút "Save capacity", "Auto assign roles" và "Lock". Thầy thường chỉ cần nhìn nhóm nào đủ người, chưa cần sửa.
2. **Ô nhập danh sách lớp luôn mở.** Ô dán dữ liệu Excel to, lại nằm trên bảng sinh viên, dù việc nhập chỉ làm một lần đầu khoá.
3. **Thứ tự trộn việc làm một lần với việc làm hằng ngày.** Các việc làm một lần (Moodle, giảng viên, cách vào lớp) nằm trên cùng. Các việc dùng mỗi buổi (bốc thăm, buổi thuyết trình) nằm giữa trang. Các phần của case study lại nằm rải rác: khối 6–9 ở một chỗ, khối 11–12 ở chỗ khác, xen giữa là đồ án.
4. Không có chỗ nào cho biết **lớp đang cần thầy làm gì**. Ví dụ hôm nay có nhiều nhóm đã chọn case nhưng chưa được xác nhận, mà thầy phải cuộn tìm mới thấy.

## 2. Sẽ làm

### A. Thanh menu chung cho mọi trang của lớp

Dưới tên lớp có một thanh menu ngang, giữ nguyên ở mọi trang của lớp, kể cả các trang phụ hiện có:

| Menu                 | Gồm những gì                                                                                                              | Màu        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------- | ---------- |
| **Tổng quan**        | Trang mới, ngắn (mục B)                                                                                                   | —          |
| **Sinh viên & nhóm** | Danh sách sinh viên, Nhóm, Cách sinh viên vào lớp                                                                         | xanh lá    |
| **Case study**       | Khung đánh giá và hạn chung, Bộ case của lớp, Cách chọn case, Giao case cho nhóm                                          | xanh dương |
| **Thuyết trình**     | Bốc thăm nhóm trình bày, Các buổi thuyết trình. Bên trong có menu con: _Hỏi đáp_ (trang Questions & answers hiện có)      | xanh dương |
| **Đồ án nhóm**       | Hạn, mẫu đồ án, bảng nộp bài của các nhóm, đăng ký trình bày                                                              | cam        |
| **Theo dõi**         | Menu con: _Bảng nộp bài_ (Class overview), _Báo cáo lớp_, _Tham gia & điểm danh_. Đây là ba trang hiện có, chỉ chuyển chỗ | —          |
| **Cài đặt lớp**      | Kết nối Moodle, Giảng viên của lớp, Mở lớp mới cho khoá sau từ lớp này                                                    | xám        |

Cách menu hoạt động:

- **Mỗi mục là một địa chỉ riêng**, ví dụ `…/teaching/<lớp>/groups`. Nhờ vậy nút Back của trình duyệt dùng được, gửi link cho trợ giảng được, và lưu bookmark được.
- **Mỗi trang chỉ đọc dữ liệu của mục đó**, nên mở nhanh hơn trang hiện nay (hiện mỗi lần mở là đọc dữ liệu của cả 13 khối).
- Cạnh tên mục có **số cần chú ý** khi có việc chờ. Ví dụ: _Case study **8**_ khi 8 nhóm đã chọn case mà chưa được xác nhận; _Sinh viên & nhóm **3**_ khi 3 sinh viên chưa vào nhóm.
- Mục đang mở được tô đậm và có gạch chân theo màu của nó.
- Trên điện thoại, thanh menu cuộn ngang được.

### B. Trang "Tổng quan" của lớp (trang mở ra đầu tiên)

Trang này chỉ một đến hai màn hình:

- **Bốn ô số liệu:**
  - sinh viên đã vào / tổng số;
  - số nhóm, và số sinh viên chưa có nhóm;
  - case study: số nhóm đã được giao case / đã nộp đủ / đã trình bày;
  - đồ án: hạn nộp, số nhóm đã nộp đủ.
- **"Việc cần làm"**: danh sách tự sinh, mỗi dòng có link tới đúng mục. Ví dụ:
  - "8 nhóm đã chọn case, chưa có hạn nộp → Case study";
  - "Đồ án đang dùng mẫu Group Project A → Đồ án nhóm";
  - "3 sinh viên chưa vào nhóm → Sinh viên & nhóm";
  - "Buổi thuyết trình 09/12 chưa bốc thăm → Thuyết trình".

  Không có việc gì thì ghi "Không có việc gì đang chờ".

- **Sắp tới:** các buổi thuyết trình và hạn nộp trong 14 ngày tới.

### C. Thu gọn ba khối dài nhất

- **Nhóm** (hiện 5.950 px, dự kiến còn khoảng 1.200 px):
  - Mỗi nhóm thành một dòng trong bảng: tên nhóm, số người / sức chứa, mã nhóm, đã khoá hay chưa, tên thành viên.
  - Bấm "Sửa" thì dòng đó mở ra đủ các nút hiện có: đổi tên, sức chứa, phân vai, khoá, bỏ thành viên.
  - Các nút cho cả lớp ("Whole-class tools", tạo nhóm) giữ nguyên trên đầu bảng.
- **Danh sách sinh viên:**
  - Ô nhập danh sách lớp thu lại thành nút "Nhập danh sách lớp". Lớp chưa có sinh viên nào thì ô vẫn mở sẵn.
  - Thêm ô tìm theo tên, MSSV hoặc email.
- **Đồ án nhóm:** lớp đã đặt hạn rồi thì phần đặt hạn và chọn mẫu thu lại, chỉ hiện một dòng "Hạn 31/12 · mẫu … · Đổi". Bảng nộp bài của các nhóm giữ nguyên.

### D. Giữ nguyên

Mọi nút, mọi biểu mẫu và mọi quyền hiện có vẫn còn đủ, chỉ chuyển sang đúng mục. Link cũ `…/teaching/<lớp>` vẫn dùng được, giờ mở ra trang Tổng quan. Link từ Moodle và từ thông báo không bị gãy.

### E. Kiểm chứng, tài liệu

- **Bốn lớp kiểm chứng:**
  - unit: phần "việc cần làm" và các số đếm;
  - emulator: số đếm đúng, và giảng viên lớp khác không xem được;
  - `npm run check`;
  - e2e: sửa các bài test đang cuộn tìm khối trên trang dài để bấm menu thay vào, thêm test cho từng mục.
- **Hướng dẫn giảng viên:** viết lại theo menu mới, chụp lại ảnh, xuất lại Word/PDF vào thư mục TEACH (ghi đè file cũ). Hướng dẫn sinh viên và quản trị không đổi.
- Commit và push `main`, rồi **tôi tự deploy**. Sau đó mở lớp ECOM OCT 2026 bằng Chrome của thầy để kiểm tra, chỉ xem, không bấm gì.

## 3. Không làm, và vì sao

- **Không đổi trang của sinh viên.** Trang này vừa làm lại trong đợt trước.
- **Không đổi logic, dữ liệu hay quyền.** Đợt này chỉ sắp xếp lại giao diện, nên không có rủi ro mất dữ liệu.
- **Không gộp hay bỏ khối nào**, kể cả các khối ít dùng: chỉ chuyển chúng vào "Cài đặt lớp".
- **Không đổi trang chấm điểm** (grade, presentation, project/[nhóm]). Các trang này vốn đã tách riêng và không dài.
- **Không quay lại video demo** trong đợt này.

## 4. Cần thầy quyết định

1. Mở lớp thì vào thẳng **Tổng quan** (đề xuất), hay vào **Sinh viên & nhóm** như phần đầu trang hiện nay?
2. Thanh menu **ngang dưới tên lớp** (đề xuất: màn hình rộng hơn cho các bảng), hay **dọc bên trái**, cạnh menu chính của app?
3. Có làm trang **Tổng quan** với "Việc cần làm" (mục B) không? Bỏ mục này thì khối lượng giảm khoảng một phần ba, và mở lớp sẽ vào thẳng "Sinh viên & nhóm".
