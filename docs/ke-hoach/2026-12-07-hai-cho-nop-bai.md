# Kế hoạch 07/12/2026 — Hai chỗ nộp bài riêng: case study và đồ án nhóm

Trạng thái: **đã duyệt (07/12) và đã làm xong**, chưa deploy.

Khi duyệt, chủ dự án thêm hai yêu cầu, đã làm trong cùng đợt:

- **Màu nền riêng cho từng loại khối.** Case study màu xanh dương, đồ án màu cam, lớp và nhóm màu xanh lá. Trang lớp của giảng viên cũng tô màu theo cách này.
- **Dashboard sinh viên.** Mỗi lớp có ba khối: _Việc còn phải làm_, _Đã làm_ và _Thống kê lớp_. Thống kê chỉ là số đếm và trung bình, không nêu tên nhóm hay sinh viên nào khác.

Hai câu hỏi ở mục 4 được hiểu là duyệt như đề xuất: giữ cả 10 mục, chỉ nhận link, không nhận MP4/ZIP. Khi giảng viên tạo đồ án mới, mẫu đề xuất sẵn là "ECOM OCT 2026". Đồ án đã đặt trước đó vẫn giữ mẫu A.

## 1. Hiện trạng (đã đọc mã và hai đề bài)

Về dữ liệu, app **đã tách** hai bài:

| Bài                                    | Trong app                                  | Nộp gì                                                                                     |
| -------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Thuyết trình case study (thư mục 002C) | "assignment" của từng nhóm, khung bốc thăm | Slide (PPT/PPTX/PDF hoặc link Google Slides, Canva…) + link YouTube; các mục khác tuỳ chọn |
| Đồ án nhóm (thư mục 009)               | "class project", một hạn chung cho cả lớp  | Pitch deck, báo cáo, link video                                                            |

Nhưng trang lớp của sinh viên làm hai bài trông như một, nên sinh viên dễ hiểu sai hoặc nộp nhầm:

1. **Ô nộp case study chỉ hiện khi nhóm đã được giao case.** Nhóm chưa có case thì sinh viên chỉ thấy ô "Class group project", như ảnh thầy gửi.
2. Ô case study có tiêu đề chung chung "Your group's work", không có chữ "case study".
3. Thẻ "Volunteer to present the group project" nằm trên ô đồ án, và đọc như thể đó là bài thuyết trình case.
4. **Danh mục nộp đồ án đang theo đề cũ (thư mục 008):** deck 12–15 slide, báo cáo 20–30 trang, video 3–5 phút. Đề ECOM OCT 2026 (thư mục 009) yêu cầu:
   - báo cáo **Word + PDF**, 15–20 trang;
   - **PPTX + PDF**, 12–15 slide;
   - video **3 phút mỗi người**, nộp MP4 hoặc link, kèm **bảng thời gian** của từng người;
   - **URL app** trên Cloud Run, **mã nguồn**, **README** và **ảnh minh chứng** cloud/Firebase.
5. Ô nhập link video đồ án lại gợi ý "docs.google.com/presentation…", là mẫu link slide.
6. Nút chọn tệp hiện "Chọn tệp / Không có tệp nào được chọn" theo ngôn ngữ trình duyệt, không theo EN/VI của app.

## 2. Sẽ làm

### A. Trang lớp của sinh viên: hai khối cố định, đánh số, luôn hiện

- **Assignment 1 — Case study presentation**
  - Chưa có case: hiện dòng trạng thái thay cho ô nộp, tuỳ lớp:
    - "Your group has not been given a case yet."
    - "Choose a case in the list above" (lớp cho nhóm tự chọn case).
    - "Join a group first" (sinh viên chưa vào nhóm).
  - Có case: ô nộp giữ như hiện nay (slide hoặc link, YouTube, các mục tuỳ chọn), thêm hạn nộp và tình trạng, ví dụ "2 of 2 required items handed in".
- **Assignment 2 — Group project**
  - Chưa mở: hiện dòng "The lecturer has not opened the group project yet."
  - Đã mở: ô nộp, hạn nộp, tình trạng. Thẻ "Volunteer to present the group project" chuyển vào trong khối này, đặt dưới ô nộp.
- Mỗi khối có một câu phân biệt, ví dụ "Hand in your case study here, not in the group project", và câu ngược lại ở khối kia.
- Đầu trang có hai dòng tóm tắt, bấm vào thì nhảy tới khối tương ứng:
  - "Case study: due …, 1 of 2 handed in"
  - "Group project: due …, 0 of 7 handed in"

### B. Danh mục nộp đồ án theo đề ECOM OCT 2026, chọn theo lớp

Không ghi đè danh mục cũ, vì lớp khác có thể vẫn dùng đề 008. Khi đặt hạn đồ án, giảng viên chọn **mẫu đồ án**:

- **Group Project A**: danh mục hiện tại, giữ nguyên. Lớp đã đặt hạn trước đây mặc định dùng mẫu này.
- **ECOM OCT 2026 — build an app**: danh mục mới. Dấu \* là bắt buộc.

| #   | Mục                                                  | Nộp dạng                                             |
| --- | ---------------------------------------------------- | ---------------------------------------------------- |
| 1   | Product report (Word)\*                              | DOCX                                                 |
| 2   | Product report (PDF)\*                               | PDF                                                  |
| 3   | Pitch deck (PPTX)\*                                  | PPTX                                                 |
| 4   | Pitch deck (PDF)\*                                   | PDF                                                  |
| 5   | Team video, 3 minutes per member\*                   | Link YouTube / Drive / OneDrive, giảng viên xem được |
| 6   | Video timing sheet: who speaks from–to\*             | PDF, DOCX hoặc ảnh                                   |
| 7   | App URL on Google Cloud\*                            | Link                                                 |
| 8   | Source code: repository or Drive link\*              | Link                                                 |
| 9   | Handover pack: README + cloud/Firebase screenshots\* | PDF                                                  |
| 10  | AI usage log / disclosure                            | PDF hoặc DOCX (tuỳ chọn)                             |

- Giảng viên **đổi được mẫu cho đến khi có nhóm nộp bài đầu tiên**. Sau đó mẫu khoá lại, để danh mục không đổi dưới tay nhóm đã nộp.
- Ngay dưới danh mục có một dòng nhắc: "Do not hand in demo-account passwords here — send them to your lecturer privately". Đề 009 yêu cầu gửi tài khoản demo qua kênh riêng, còn app thì không lưu mật khẩu.

### C. Sửa nhỏ trong ô nộp

- Gợi ý link theo từng mục:
  - video: "YouTube, Google Drive or OneDrive link";
  - app: "https://…run.app";
  - mã nguồn: "GitHub or Drive link";
  - slide: giữ nguyên.
- Nút chọn tệp tự vẽ, chữ theo ngôn ngữ app (EN "Choose file"; VI "Chọn tệp").

### D. Phía giảng viên

- Ô "Đặt hạn đồ án" có thêm lựa chọn mẫu đồ án (mục B).
- Bảng tổng quan, bảng theo dõi và nút "nhắc nhóm còn thiếu bài" đếm theo danh mục của lớp đó, tự động, không cần làm thêm. Sẽ kiểm tra lại bằng test.

### E. Tài liệu hướng dẫn

- Cập nhật hướng dẫn sinh viên: mục "Hand in" tách thành 4a (case study) và 4b (group project), chụp lại ảnh.
- Hướng dẫn giảng viên thêm bước chọn mẫu đồ án.
- Xuất lại Word/PDF vào thư mục TEACH, ghi đè ba file cũ cùng tên.

### F. Kiểm chứng và giao

- Bốn lớp kiểm chứng:
  - unit: danh mục mới, mặc định cho lớp cũ;
  - emulator: nộp theo mẫu mới, khoá đổi mẫu khi đã có bài, quyền;
  - `npm run check`;
  - e2e: sinh viên chưa có case vẫn thấy đủ hai khối; nộp được từng khối.
- Commit và push `main`, rồi viết sẵn prompt deploy cho Cowork. **Chỉ deploy khi thầy bảo.**

## 3. Không làm, và vì sao

- **Không cho tải lên MP4 hoặc ZIP.** Video 3 phút × 5 người thường vượt 1 GB, tốn dung lượng và chậm với mạng sinh viên; đề cho phép nộp link. Mã nguồn nộp link kho mã hoặc link Drive tới file ZIP.
- **Không đổi phần nộp case study.** Khung bốc thăm đã đúng yêu cầu "PPT hoặc link + link video".
- **Không đổi rubric chấm đồ án** (thang 100 điểm hiện có). Đợt này chỉ đổi _cái phải nộp_. Nếu đề 009 chấm theo thang khác thì làm kế hoạch riêng, vì rubric là dữ liệu có phiên bản.
- **Không làm phần nộp minh chứng hằng tuần** (đề 009 mục 5) trong đợt này.
- **Không đụng lớp ECOM OCT 2026 thật.** Sau khi deploy, thầy tự vào lớp chọn mẫu "ECOM OCT 2026 — build an app". Lớp đã đặt hạn 31/12 nên mặc định đang ở mẫu A. Lớp cũng cần đang dùng khung bốc thăm thì phần case mới là "PPT/link + YouTube".

## 4. Cần thầy quyết định

1. Danh mục 10 mục ở bảng B: giữ tất cả là bắt buộc như trên, hay bỏ hoặc gộp mục nào? Ví dụ gộp Word + PDF thành một mục "Word hoặc PDF".
2. Đồng ý không nhận MP4/ZIP tải lên, chỉ nhận link?
