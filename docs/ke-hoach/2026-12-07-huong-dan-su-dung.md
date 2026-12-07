# Kế hoạch 07/12/2026 — Chạy thử theo vai và bộ hướng dẫn sử dụng

Trạng thái: **đã duyệt và đã làm xong** (07/12/2026). Chủ dự án duyệt kèm hai điều
chỉnh: cả ba tài liệu viết bằng tiếng Anh (lớp học bằng tiếng Anh); Moodle chụp
từ Chrome đang đăng nhập sẵn.

Khác với kế hoạch ban đầu:

- Máy không mở được cửa sổ trình duyệt hiện hình, nên mỗi lượt được **quay video
  có chú thích từng bước** (thư mục `Demo videos`) thay cho việc xem trực tiếp.
- Nhóm do danh sách lớp tạo ra thì sinh viên không tự vào được (giảng viên xếp).
  Để tài liệu có cảnh "vào nhóm" và "chọn case", ba sinh viên nhóm 4 được nhập
  không kèm nhóm; giảng viên tạo một nhóm tự vào và cho nhóm tự chọn case.
- Không có trang xem sổ ghi thay đổi: tài liệu admin chỉ nói rằng mọi thay đổi
  đều được ghi lại kèm lý do.
- Ảnh Moodle: trang đăng nhập (trang công khai) và hoạt động CaseStudy Hub trong
  khoá 33. Không chụp lúc sinh viên mở từ Moodle (Claude không nhập mật khẩu trên
  site thật).

Chạy lại: bật emulator và `scripts/guide/serve.mjs`, rồi
`GUIDE_OUT=<thư mục> bash scripts/guide/run.sh 3` (thêm `GUIDE_DEMO=1` để quay
video lượt cuối). Dựng tài liệu: `scripts/guide/build-guides.mjs`.

Yêu cầu của chủ dự án:

- Chạy thử app từng bước với ba vai: admin, giảng viên, sinh viên, để thầy xem.
- Viết hướng dẫn cho sinh viên **bằng tiếng Anh**, có ảnh màn hình và ghi chú. Nội dung: đăng nhập LMS, đăng nhập app, vào nhóm, nộp bài, đặt câu hỏi cho nhóm thuyết trình, chấm điểm.
- Viết **riêng** hướng dẫn cho admin và hướng dẫn cho giảng viên.
- Lưu vào `D:\TEACH 2026\003 - APPS 2 - Case study HUB`.

## Sản phẩm

Mỗi hướng dẫn có hai bản: file Word để thầy sửa, và file PDF để gửi đi. Khổ A4.

| File                                            | Cho ai     | Ngôn ngữ (chữ và giao diện trong ảnh)    |
| ----------------------------------------------- | ---------- | ---------------------------------------- |
| `CaseStudyHub_Student_Guide_EN.docx / .pdf`     | Sinh viên  | Tiếng Anh                                |
| `CaseStudyHub_Huong_dan_Giang_vien.docx / .pdf` | Giảng viên | Tiếng Việt (đề xuất, xem mục quyết định) |
| `CaseStudyHub_Huong_dan_Admin.docx / .pdf`      | Admin      | Tiếng Việt (đề xuất)                     |

## Phần 1 — Chạy thử từng bước để thầy xem

**Chạy ở đâu.** Trên một bản app chạy ngay trên máy này (localhost). Bản này dùng **đúng mã nguồn đang chạy production** (`246920c`), nhưng có dữ liệu mẫu riêng.

Không chạy trên production, vì ba lẽ:

- Không tạo tài khoản và lớp giả trong hệ thống thật, và lớp ECOM OCT 2026 không bị đụng tới.
- Không gửi email thật (thư quên mật khẩu, thông báo).
- Claude không được gõ mật khẩu trên một trang web thật. Trên bản chạy trên máy thì được, với mật khẩu thử.

**Dữ liệu mẫu** (tên người đều là tên giả):

- 1 admin và 1 giảng viên.
- Lớp **"ECOM DEMO 2026"**, dùng khung "Lớp bốc thăm thuyết trình", giống ECOM OCT.
- 2–3 case mẫu, 4 nhóm, khoảng 12 sinh viên.

**Cách xem.**

- Claude điều khiển trình duyệt trong khung **Browser** của app Claude, thầy nhìn trực tiếp.
- Trước mỗi lần bấm, chỗ sắp bấm được khoanh **khung đỏ có số**, rồi Claude nói đang làm gì.
- Chạy **ba lượt**, mỗi lượt một vai. **Hết mỗi lượt thì dừng** để thầy xem lại và góp ý trước khi sang vai tiếp theo.

**Lượt 1 — Admin** (khoảng 10 bước):

1. Đăng nhập.
2. Tạo tài khoản giảng viên, có mật khẩu tạm.
3. Tạo khoa, ngành, môn, lớp học phần.
4. Thư viện case: tải case lên, công bố, tạo case hàng loạt.
5. Khung đánh giá: xem khung "Lớp bốc thăm thuyết trình".
6. Cài đặt hệ thống: đóng/mở đăng ký; AI (chọn hãng, nhập khoá, thử gọi, hạn mức).
7. Quản lý người dùng: tìm người, đặt lại mật khẩu, tạo tài khoản hàng loạt.
8. Sổ kiểm toán.

**Lượt 2 — Giảng viên** (khoảng 15 bước):

1. Lớp của tôi. Mở lớp khoá mới từ lớp cũ.
2. Đổi lớp sang khung bốc thăm.
3. Nhập danh sách lớp: xem trước, tạo tài khoản, tải CSV mật khẩu tạm.
4. Bộ case của lớp. Giao case cho cả lớp với hạn nộp chung.
5. Theo dõi nộp bài, nhắc các nhóm còn thiếu.
6. Bốc thăm, chiếu toàn màn hình, bốc lại có lý do.
7. Bắt đầu buổi:
   - phòng thuyết trình, đồng hồ;
   - mở chấm nhanh;
   - xem "Ai chưa đặt câu hỏi";
   - kết thúc buổi;
   - thẻ "Nhóm tiếp theo".
8. Chấm điểm:
   - rubric;
   - AI đề xuất (chỉ là gợi ý);
   - điểm khán giả để tham khảo;
   - công bố.
9. Hỏi–đáp: AI xếp chủ đề, AI gợi ý trả lời, giảng viên chốt, đánh dấu câu hỏi hay.
10. Tham gia và chuyên cần, gửi điểm về Moodle.
11. Bảng tổng hợp, báo cáo lớp, tải CSV.
12. Ô kết nối Moodle trên trang lớp.

**Lượt 3 — Sinh viên** (khoảng 12 bước):

1. Đăng nhập bằng MSSV và mật khẩu tạm, rồi đổi mật khẩu.
2. Quên mật khẩu.
3. Trang chủ. Trang lớp: nhóm, case, vai.
4. Nộp bài thuyết trình (PDF, PPTX hoặc link Google Slides) và link video YouTube. Nộp lại thành phiên bản 2.
5. Vào phòng thuyết trình: xem slide và video ngay trong trang.
6. Đặt câu hỏi cho nhóm đang trình bày, rồi sửa câu hỏi.
7. Chấm nhanh nhóm và từng thành viên.
8. Xem điểm và nhận xét của khán giả. Xem thông báo.

Bước 6–7 dùng điện thoại: chạy ở cỡ màn hình 390 px.

## Phần 2 — Ba file hướng dẫn

**Ảnh màn hình** chụp tự động từ chính bản app ở phần 1, bằng bộ công cụ đã dựng tháng 9/2026 (`scripts/guide/`, nâng cấp lên). Không ảnh nào vẽ tay.

- Mỗi ảnh có **khung đỏ đánh số** quanh chỗ cần bấm hoặc cần đọc.
- Dưới ảnh là ghi chú đánh số tương ứng, và một dòng **"Lưu ý"** cho chỗ dễ nhầm.
- Khi giao diện đổi, chụp lại được tự động.

**Hướng dẫn sinh viên (tiếng Anh)**, khoảng 10–12 trang:

1. **Before you start**: what CaseStudy Hub is; what you need (LMS account, a phone in class).
2. **Open CaseStudy Hub from the LMS**:
   - Log in at aiedu2026.com.
   - Open course _Ecommerce 2026 OCT_, then the activity _CaseStudy Hub – Vào lớp_.
   - The app opens already signed in and already in your class. No password, no class code.
3. **Or sign in directly** at casestudyhub.web.app:
   - Student ID and temporary password.
   - Change your password.
   - Forgot password.
4. **Your group and case**:
   - Check your group, case and role.
   - If you have no group: join one (while groups are unlocked).
5. **Submit your work**:
   - Presentation: PDF recommended; PPTX or a Google Slides link also accepted.
   - YouTube video: Public or Unlisted, not Private.
   - Versions and the deadline. Late is decided by the server clock.
   - How to check that everything is submitted.
6. **Presentation day**:
   - Open the room from the Home page.
   - Slides and video show in the page.
7. **Ask the presenting group a question**:
   - One question per student; you can edit it while the room is open.
   - Your classmates do not see your name, but the lecturer does.
   - You may keep asking for a few days after class if the lecturer allows it.
   - The group answers in the app.
8. **Score the presenting group**:
   - Quick score 1–10 for the group and for each presenter.
   - You cannot score your own group.
   - Sometimes the lecturer opens the full rubric instead.
9. **Your marks**: your grade, comments, and the audience score for your group; notifications.
10. **FAQ and troubleshooting**: forgot password; video will not play; wrong group; the deadline has passed.

**Hướng dẫn giảng viên** theo đúng thứ tự một học phần: chuẩn bị lớp → giao case → theo dõi nộp → buổi bốc thăm và thuyết trình → chấm và công bố → hỏi–đáp và chuyên cần → gửi điểm về Moodle → cuối kỳ. Khoảng 15–18 trang.

**Hướng dẫn admin** có các phần:

- tài khoản và vai trò;
- cấu trúc học vụ;
- thư viện case;
- khung đánh giá;
- cài đặt AI;
- sổ kiểm toán;
- kết nối Moodle (thêm hoạt động UniGame Hub → Select content → CaseStudy Hub, chọn một trong 4 loại);
- vận hành: sao lưu hằng ngày, cảnh báo qua email, buổi tổng duyệt. Phần này chỉ viết chữ, không có ảnh.

Khoảng 10–12 trang.

**Ảnh phía Moodle.** Bản trên máy không có Moodle, nên ảnh Moodle phải chụp từ aiedu2026.com:

- **Trang đăng nhập Moodle** là trang công khai, Claude tự chụp được.
- **Trang khoá học có hoạt động CaseStudy Hub**: thầy tự đăng nhập Moodle trong khung Browser, Claude chỉ chụp phần có các hoạt động. Ảnh không được có tên sinh viên. Claude không bấm vào hoạt động, vì bấm vào là mở lớp thật trên production.

**Kiểm tra trước khi giao file:**

- Chuyển từng file sang PDF bằng Word trên máy này.
- Xem lại từng trang PDF: ảnh rõ, khung đỏ đúng chỗ, số ghi chú khớp với số trên ảnh.
- Tiếng Anh của bản sinh viên khớp đúng chữ trên nút bấm trong app.

**Mã nguồn:**

- Bộ công cụ chụp ảnh và dựng file (dữ liệu mẫu, kịch bản chụp, dựng Word) đưa lên `main`, để lần sau chụp lại khi giao diện đổi.
- **Không sửa code app, không deploy.**
- File hướng dẫn không đưa vào repo, chỉ lưu trong thư mục TEACH.

## Không làm, vì sao

- **Không chạy thử và không chụp ảnh trên production**: lý do nêu ở phần 1. Ảnh từ bản trên máy giống production vì cùng mã nguồn.
- **Không đưa vào hướng dẫn những tính năng chưa có**: màn hình máy chiếu có QR, báo cho nhóm khi được bốc (đợt 5), AI xem video (đợt 6). Làm xong đợt nào thì chụp lại và bổ sung.
- **Không quay video hướng dẫn** lúc này. Nếu thầy cần, làm sau, dùng chính kịch bản chạy thử.

## Cần thầy quyết

1. **Hướng dẫn giảng viên và admin bằng tiếng Việt** (đề xuất), hay tiếng Anh như bản sinh viên?
2. **Ảnh Moodle**:
   - (a) Thầy đăng nhập Moodle trong khung Browser để Claude chụp (đề xuất);
   - (b) thầy tự chụp rồi gửi;
   - (c) bỏ ảnh, chỉ mô tả bằng chữ.
3. **Chạy thử**: dừng sau mỗi vai để thầy góp ý (đề xuất), hay chạy liền cả ba vai.
4. **Cách đăng nhập trong bản sinh viên**: vào qua LMS là cách chính, MSSV và mật khẩu là cách phụ (đề xuất)? Hay ngược lại?

## Thời gian

- Dựng dữ liệu mẫu và chạy thử: khoảng 1 giờ, cộng thời gian thầy xem ba lượt.
- Chụp ảnh, viết ba file, kiểm tra PDF: thêm vài giờ.
