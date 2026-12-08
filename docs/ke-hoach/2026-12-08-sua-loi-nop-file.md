# Kế hoạch 08/12/2026 — Sinh viên nộp file bị báo "That file type is not accepted here"

Trạng thái: **đã duyệt 08/12/2026** theo cả 3 đề xuất (giữ khung chuẩn, có bước xác nhận, làm A–E một lần). **Đã làm xong.**

Sau khi làm, 68 agent rà soát độc lập và xác nhận 27 điểm; đã sửa hết, trừ việc cho giảng viên "tắt" một cảnh báo (tính năng mới, để sau). Thêm so với kế hoạch:

- máy chủ nhận file đúng đuôi khi trình duyệt không khai báo loại file, nếu vài byte đầu của file khớp với đuôi (file đổi đuôi vẫn bị từ chối);
- gợi ý "nộp ở mục …" chỉ chắc chắn khi đó là bản kia của cùng mục (PDF ↔ bản gốc), còn lại liệt kê các mục nhận loại file đó;
- đếm trang PDF không bị đếm đôi khi file được lưu nhiều lần;
- dòng gợi ý theo tên mục, nên khung bốc thăm và đồ án mẫu cũ có gợi ý đúng;
- trang Tổng quan đọc bài nộp theo lô 30 bài giao một lần và dùng đúng khung của từng bài giao.

## 1. Đã kiểm tra những gì

Có 58 agent kiểm tra theo bốn hướng: giao diện nộp bài, phần kiểm tra file ở máy chủ, log và dữ liệu production (chỉ đọc), và cách đặt tên các mục nộp. Mỗi nguyên nhân tìm được đều có hai agent khác cố bác bỏ. 23/27 nguyên nhân đứng vững. Không có gì bị ghi hay sửa trên production.

## 2. Chuyện gì đã xảy ra

**Máy chủ từ chối đúng luật.** Sinh viên chọn một file **PDF** cho mục **"Source slides (PPTX or link)"**. Mục này chỉ nhận file PowerPoint (.pptx/.ppt) hoặc link, nên máy chủ trả về "(PPTX · .pdf)", nghĩa là "mục này cần PPTX, bạn gửi .pdf".

**Nhóm 23 (case TikTok), sáng 08/12, giờ Việt Nam:**

| Giờ      | Việc                                                                                             |
| -------- | ------------------------------------------------------------------------------------------------ |
| 08:56:38 | Nộp **file bảng phân vai** (`01---Bang-phan-vai-kich-ban.pdf`) vào ô "Presentation slides (PDF)" |
| 08:56:45 | Nộp một file PDF khác vào ô "Source slides" → **bị từ chối** (lúc chụp màn hình)                 |
| 08:57:30 | Nộp `02---Slide-thuyet-trinh---Netflix.pptx` vào ô "Source slides"                               |
| 08:57:43 | Nộp lại file bảng phân vai, lần này vào đúng ô "Role allocation sheet"                           |
| 08:57:50 | Nộp bản khai báo dùng AI vào **ô "Reference list"** (nhầm ô)                                     |

**Không chỉ một nhóm.** Trong 3 ngày có 6 lần nộp bị từ chối, không có lỗi nào khác (không quá dung lượng, không lỗi máy chủ):

- 4 lần ở 3 nhóm (23, 22, 8), cùng kiểu "PDF vào ô PPTX". Cả ba nhóm sau đó đều nộp được PPTX.
- 2 lần ở mục đồ án nhóm (nhóm 2 và 3): sai định dạng, log không đủ để biết file gì.

**Nộp nhầm tài liệu mà app không báo:**

- Nhóm 22 và 23 đang có **file bảng phân vai nằm trong ô "Presentation slides (PDF)"**. Ô này là bản chiếu cho cả lớp và là bản AI đọc khi chấm, nên phải sửa trước buổi thuyết trình.
- Hai nhóm đó cũng để bản khai báo AI trong ô "Reference list".
- Hai nhóm (khác người nộp, khác case: Shopify2 và TikTok) nộp **ba file giống hệt nhau từng byte**: 01 bảng phân vai, 02 slide **Netflix**, 03 khai báo AI. Trông như một bộ file mẫu được nộp thay bài thật.

**Nguyên nhân gốc:**

1. **Lớp ECOM OCT 2026 vẫn dùng khung đánh giá chuẩn, chưa chuyển sang khung bốc thăm.** Khung chuẩn bắt nộp **cùng một bộ slide hai lần**:
   - "Presentation slides (PDF)" chỉ nhận PDF;
   - "Source slides (PPTX or link)" chỉ nhận PPTX hoặc link.

   Khung bốc thăm chỉ có một mục "Presentation" nhận cả PDF, PPTX và link. Cả 16 bài giao đã cố định khung chuẩn từ 07/12.

2. **Giao diện không giúp sinh viên chọn đúng:**
   - hộp chọn file hiện mọi loại file;
   - file được gửi ngay khi chọn, không có bước xác nhận;
   - lỗi hiện ở đầu khối, không nói mục nào bị lỗi;
   - "(PPTX · .pdf)" khó hiểu và không nói phải làm gì tiếp.
3. **Tên mục không nói rõ** hai ô slide là cùng một bộ slide ở hai dạng, và không ghi đuôi file mỗi ô nhận.

**Thêm hai lỗi nhỏ:**

- Bấm lại đúng file vừa bị từ chối thì không có gì xảy ra, vì ô chọn file không được xoá sau lỗi.
- Nhóm có hai case trong cùng lớp (nhóm 8 hiện có) có thể bấm nút ở case thứ hai mà file lại nộp vào case thứ nhất, vì trùng mã ô chọn file.

## 3. Sẽ sửa

### A. Chọn đúng file ngay từ đầu

1. **Hộp chọn file chỉ hiện loại file mục đó nhận.** Ví dụ ô "Source slides" chỉ hiện .pptx/.ppt.
2. **Kiểm tra trên máy sinh viên trước khi gửi** (đuôi file và dung lượng). File sai không bị gửi đi, và lỗi hiện ngay dưới mục đó. Máy chủ vẫn kiểm tra như cũ.
3. **Bước xác nhận trước khi nộp:** "Nộp **01-Bang-phan-vai.pdf** vào mục **Slide thuyết trình (PDF)**?" kèm hai nút [Nộp] [Chọn lại].

### B. Thông báo lỗi dễ hiểu, đặt đúng chỗ

4. **Lỗi hiện dưới đúng mục bị lỗi**, không còn ở đầu khối.
5. **Viết thành câu, song ngữ, có gợi ý bước tiếp theo.** Ví dụ:
   - VI: "Mục **Slide gốc** chỉ nhận file **.pptx** hoặc **link** (Google Slides, Canva…). Bạn vừa chọn file **.pdf** — file PDF hãy nộp ở mục **Slide thuyết trình (PDF)**."
   - EN: "**Source slides** takes a **.pptx** file or a **link** (Google Slides, Canva…). You chose a **.pdf** file — hand PDFs in under **Presentation slides (PDF)**."
6. **Xoá ô chọn file sau mỗi lần gửi**, kể cả khi lỗi, để chọn lại cùng file vẫn chạy. Chữ "Đang tải lên…" chỉ hiện ở mục đang tải.
7. **Mã ô chọn file gắn theo từng bài giao**, để nhóm có hai case không nộp nhầm sang case kia.

### C. Tên và hướng dẫn từng mục

Chỉ đổi phần chữ hiển thị, không đụng khung đánh giá đã cố định.

8. **Mỗi mục có thêm một dòng "nộp gì ở đây" và dòng đuôi file nhận.** Ví dụ:
   - **Slide thuyết trình — bản PDF (bản chiếu cho cả lớp).** "Xuất bộ slide của nhóm ra PDF: File → Save As → PDF." Nhận: .pdf
   - **Cùng bộ slide đó — bản gốc để chỉnh sửa.** "File .pptx, hoặc link Google Slides/Canva." Nhận: .pptx, .ppt hoặc link
   - Tương tự cho bảng phân vai, danh mục tài liệu tham khảo, khai báo dùng AI, và các mục của đồ án nhóm (đồ án cũng có cặp Word/PDF, PPTX/PDF dễ nhầm như vậy).

### D. Báo khi có vẻ nộp nhầm (chỉ cảnh báo, không chặn)

9. **Sau khi nộp, mỗi mục hiện tên file và số trang** (với PDF).
10. **Cảnh báo mềm cho sinh viên:**
    - file PDF ở ô slide có số trang ngoài khoảng 14–18 slide của khung;
    - cùng một file đã nộp cho một mục khác.

    Ví dụ: "Tệp này giống hệt tệp nhóm đã nộp cho mục 'Bảng phân vai'. Mỗi mục cần một tài liệu riêng — nếu nhầm, hãy chọn phiên bản mới."

11. **Phía giảng viên:** trong "Việc cần làm" của trang Tổng quan và ở bảng nộp bài, có nhãn **"có thể nộp nhầm"** khi:
    - một file nằm ở hai mục;
    - một file giống hệt file của nhóm khác;
    - PDF ở ô slide có số trang quá ít.

### E. Để lần sau tra được ngay

12. **Ghi log mỗi lần từ chối file:** mục nào, đuôi file, loại file trình duyệt khai báo, dung lượng; không ghi tên sinh viên. Lần này phải đoán file từ số byte vì không có log.

## 4. Không làm, và vì sao

- **Không nới luật máy chủ.** Ô "Source slides" vẫn chỉ nhận PPTX hoặc link. Luật đúng; vấn đề nằm ở cách hiển thị.
- **Không tự chuyển khung đánh giá của 16 bài giao đã cố định.** Khung đánh giá là dữ liệu có phiên bản, không ghi đè. Hơn nữa khung bốc thăm không có mục "Source slides", nên chuyển sang thì 4 bài đã nộp ở mục đó sẽ biến mất khỏi màn hình sinh viên. Xem quyết định 1.
- **Không tự sửa hay xoá bài đã nộp của nhóm 22 và 23.** Bài nộp là của nhóm. Nhóm tự nộp phiên bản mới; lịch sử phiên bản vẫn giữ.
- **Không thêm nút "rút bài nộp".** Lịch sử phiên bản là bằng chứng chấm điểm. Nộp phiên bản mới là đủ.
- **Không sửa phần đoán loại file theo nội dung** cho trình duyệt không khai báo loại file. Các agent kiểm chứng bác bỏ khả năng này gây lỗi, và cả 5 file PPTX trong lớp đều có loại file chuẩn.
- **Không cập nhật hướng dẫn sử dụng đợt này**, theo yêu cầu trước của thầy (để làm một lần sau).

## 5. Việc thầy làm ngay (không cần code)

- Nhắn **nhóm 22 và 23**:
  - nộp **phiên bản mới** của "Presentation slides (PDF)" bằng PDF bộ slide thật;
  - nộp bản khai báo AI vào đúng mục "AI usage disclosure".
- Kiểm tra bộ file **"Slide thuyết trình – Netflix"** mà hai nhóm khác case nộp giống hệt nhau: có phải file mẫu thầy phát không?

## 6. Kiểm chứng

- **Unit test:**
  - danh sách loại file cho hộp chọn;
  - kiểm tra file trên máy sinh viên;
  - câu báo lỗi gợi ý đúng mục cần nộp;
  - cảnh báo trùng file và số trang.
- **Test trên Firestore giả lập:**
  - cảnh báo file trùng giữa các mục và giữa các nhóm;
  - log từ chối không có tên sinh viên.
- **E2E:**
  - chọn PDF ở ô PPTX → lỗi hiện dưới đúng mục, đúng câu, không có gì được gửi;
  - bước xác nhận;
  - hộp chọn file có giới hạn loại file;
  - chọn lại cùng file sau lỗi vẫn chạy;
  - nhóm hai case nộp đúng case.
- Xong thì deploy và kiểm tra trên lớp thật bằng Chrome, chỉ xem.

## 7. Cần thầy quyết định

1. **Khung đánh giá của ECOM OCT 2026:**
   - (a) **Giữ khung chuẩn, chỉ sửa giao diện như trên.** Đề xuất: an toàn, không mất bài đã nộp.
   - (b) Thêm một phiên bản khung bốc thăm mới có mục "Source slides" tuỳ chọn, rồi chuyển 16 bài giao sang, có ghi nhật ký.
2. **Bước xác nhận trước khi nộp** (mục 3): làm (đề xuất) hay bỏ để nộp nhanh hơn?
3. **Phạm vi:** làm hết A–E một lần (đề xuất), hay làm A–B trước (chặn lỗi ngay), C–E sau?
