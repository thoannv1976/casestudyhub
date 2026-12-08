# Kế hoạch 08/12/2026 — Câu hỏi không trùng, "Quan tâm", và kho tri thức của case

Trạng thái: **đã duyệt 08/12/2026** ("duyệt, làm tất") theo cả 4 đề xuất ở mục 8. **Đợt 1 xong** (kiểm tra trùng, Quan tâm, mức độ quan trọng; sửa lỗi trợ giảng hiện `<br>` và `**`), deploy bản 00041. **Đợt 2 xong** (trang Kho tri thức, AI soạn nháp, lưu theo phiên bản, chia sẻ cho khoá sau, trợ giảng dùng phần đã chia sẻ, câu hỏi khoá trước trên trang lớp, xuất Excel/Word). Đợt này không cập nhật hướng dẫn sử dụng (theo yêu cầu: làm một lần sau).

## 1. Hiện trạng (đã kiểm tra 08/12/2026)

App đã build và chạy trên production, bản `casestudyhub-web-00040-jtm`.

### Đã có và đã chạy thử trọn luồng

Hôm nay e2e chạy 163/163 và kịch bản hướng dẫn chạy hết vòng 3:

| Chức năng                                                                                                                                          | Ở đâu                            |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| Sinh viên đặt câu hỏi cho nhóm thuyết trình: mỗi người một câu mỗi buổi, sửa được khi còn mở, chọn loại câu hỏi và vai được hỏi, ẩn tên với cả lớp | Phòng thuyết trình               |
| Cả lớp bấm ▲ cho câu hỏi của người khác; tường câu hỏi xếp theo số ▲                                                                               | Phòng thuyết trình               |
| Nhóm thuyết trình chọn 2–3 câu để trả lời tại lớp, ghi câu trả lời                                                                                 | Phòng thuyết trình               |
| Hỏi và trả lời sau giờ học, trong số ngày lớp cho phép                                                                                             | Phòng thuyết trình               |
| Chấm nhanh chéo giữa các nhóm                                                                                                                      | Phòng thuyết trình               |
| Giảng viên chấm theo rubric; AI đề xuất điểm phần AI được chấm, giảng viên quyết định                                                              | Chấm điểm                        |
| AI gom các câu hỏi của một buổi thành 3–6 chủ đề                                                                                                   | Giảng viên → Hỏi đáp             |
| AI gợi ý câu trả lời cho câu chưa có đáp án; giảng viên sửa và chốt, sinh viên không thấy gợi ý chưa chốt                                          | Giảng viên → Hỏi đáp; trang case |
| Kho câu hỏi theo case, dùng chung qua các khoá; khoá sau thấy câu hỏi đã ẩn tên                                                                    | Trang case                       |
| AI gợi ý câu hỏi cho giảng viên; trợ giảng AI cho sinh viên đọc case                                                                               | Trang case                       |

### Chưa kiểm được

- **AI thật trên production.** Bộ test chạy không có AI (cố ý) và dùng AI giả lập trong test emulator. Chrome của thầy đang đăng nhập tài khoản giảng viên, không xem được trang trạng thái AI của quản trị. Đợt 1 sẽ chạy thử AI thật trên một lớp thử riêng (bước 0).
- **Lớp có thể đang hỏi đáp ở ClassInteract.** Nếu lớp đặt đường dẫn ClassInteract, sinh viên được đưa sang app đó để hỏi trong giờ, và tường câu hỏi ở đây ít được dùng. Các tính năng dưới đây chạy trên tường câu hỏi của CaseStudy Hub.

### Chưa có

- **Kiểm tra câu hỏi trùng** khi sinh viên gửi.
- **"Quan tâm" mới làm một nửa:** nút ▲ chỉ có trong buổi thuyết trình. Khoá sau không bấm được trên kho câu hỏi, và chưa có thước đo mức quan trọng.
- **Chưa có bước tổng hợp chuyên sâu** từ câu hỏi, câu trả lời và nhận xét chấm để làm dày thêm case cho khoá sau.

## 2. Đợt 1 — Câu hỏi không trùng và "Quan tâm"

### 0. Chạy thử AI thật trên production

- Tôi tạo một lớp thử riêng (không đụng ECOM OCT 2026), chạy gom chủ đề và gợi ý trả lời bằng AI thật.
- Ghi lại AI nào đang chạy và mất bao lâu.
- Xong thì lưu trữ lớp thử.

### A. Kiểm tra trùng khi sinh viên bấm Gửi

1. **Tìm câu giống nhau, hai lớp lọc:**
   - Lọc nhanh theo từ ngữ: không tốn tiền, có kết quả ngay.
   - Sau đó AI xét nghĩa: hai câu khác chữ nhưng cùng ý.
   - Phạm vi tìm:
     - các câu đã có trong buổi thuyết trình này;
     - kho câu hỏi của case từ các khoá trước.
2. **Nếu thấy câu giống, chưa lưu mà hiện cảnh báo:** "Câu hỏi này gần giống câu bạn khác đã hỏi: …". Câu đã ẩn tên thì vẫn ẩn tên. Câu của khoá trước đã có câu trả lời thì hiện luôn câu trả lời. Sinh viên chọn một trong ba:
   - **Quan tâm câu này**: cộng 1 quan tâm cho câu đã có;
   - **Sửa câu của tôi**: AI gợi ý một hướng đào sâu hơn, ví dụ "hỏi về số liệu…", "so với đối thủ…";
   - **Vẫn gửi**: câu được lưu, kèm dấu "trùng ý với câu …" mà chỉ giảng viên thấy.
3. **Không bao giờ chặn.** Nếu AI lỗi hoặc chậm quá 5 giây thì chỉ dùng lọc từ ngữ. Nếu cả hai không thấy gì thì gửi như bình thường.

### B. Nút "Quan tâm" thay cho ▲

1. Đổi ▲ thành nút **"Quan tâm"** có số đếm. Mỗi người quan tâm một câu một lần; không quan tâm câu của chính mình (như hiện nay).
2. Mở thêm cho **khoá sau, trên kho câu hỏi của case.** Đếm tách hai số: quan tâm trong lớp hỏi, và quan tâm cộng dồn mọi khoá.
3. **Mức độ quan trọng** của một câu, tính từ:
   - số quan tâm;
   - số câu trùng ý đã gộp vào nó;
   - giảng viên đánh dấu nổi bật.

   Tường câu hỏi và kho xếp theo mức này. Nhóm thuyết trình nhìn đó để chọn câu trả lời tại lớp.

4. **Phía giảng viên:**
   - nhãn "trùng ý" trên từng câu;
   - cột mức độ quan trọng;
   - mỗi chủ đề AI gom có tổng quan tâm.

## 3. Đợt 2 — Kho tri thức của case

Một trang **"Kho tri thức"** cho mỗi case, dồn lại qua mọi khoá.

1. **Chủ đề qua các khoá:** AI gom toàn bộ câu hỏi của case thành chủ đề. Mỗi chủ đề có:
   - mức quan tâm;
   - các câu tiêu biểu;
   - câu trả lời đã chốt.
2. **Báo cáo chuyên sâu sau mỗi khoá.** AI đọc:
   - nội dung case;
   - câu hỏi, câu trả lời, mức quan tâm;
   - nhận xét chấm đã bỏ tên;
   - các câu AI đánh dấu "case không nói tới".

   Báo cáo đề xuất:
   - chủ đề sinh viên quan tâm nhất;
   - chỗ sinh viên hay hiểu sai;
   - **chỗ case thiếu dữ liệu**;
   - câu hỏi thảo luận cho lớp sau;
   - phần nên bổ sung vào case hoặc ghi chú giảng dạy.

3. **Giảng viên duyệt, sửa, rồi mới lưu.** Mỗi lần lưu là một phiên bản mới, ghi rõ khoá, không ghi đè bản cũ (giống cách lưu khung đánh giá).
4. **Khoá sau dùng lại:**
   - sinh viên thấy phần đã duyệt (hỏi đáp thường gặp, câu hỏi thảo luận) trên trang case;
   - trợ giảng AI lấy phần đã duyệt làm tư liệu;
   - nhóm sắp thuyết trình thấy "câu hỏi các khoá trước quan tâm nhất" để chuẩn bị;
   - kiểm tra trùng ở Đợt 1 tìm cả trong kho.
5. **Xuất Word/Excel** kho tri thức để giảng viên cập nhật case hoặc dùng cho nghiên cứu.

## 4. Ý tưởng khai thác thêm (chọn cho đợt sau, chưa làm)

- **Phân loại câu hỏi theo mức tư duy Bloom** (nhớ, hiểu, áp dụng, phân tích, đánh giá, sáng tạo). Từ đó có hồ sơ tư duy của lớp và của từng sinh viên qua các buổi. Chỉ để tham khảo, không vào điểm.
- **Bản đồ nhiệt theo vai thuyết trình:** vai nào bị hỏi nhiều, câu khó nhất rơi vào ai.
- **So sánh giữa các case** trong một học phần: chủ đề chung, chủ đề riêng.
- **Theo dõi case qua các phiên bản:** sau khi bổ sung dữ liệu, các câu "case không nói tới" có giảm không.
- **Sổ câu hỏi cá nhân** của sinh viên: các câu mình đã hỏi, được quan tâm bao nhiêu, câu trả lời đã chốt.

## 5. Không làm, và vì sao

- **Không chặn sinh viên gửi câu hỏi.** Câu hỏi tính vào điểm chuyên cần, nên cảnh báo trùng chỉ là gợi ý.
- **AI không chấm và không trừ điểm câu hỏi.** Dấu "trùng ý" chỉ giảng viên thấy và chỉ để tham khảo. Không đường code nào cho AI chạm vào điểm.
- **Khoá sau không bao giờ thấy tên người hỏi.** Sinh viên cũng không thấy gợi ý AI chưa được giảng viên chốt.
- **Không đổi ClassInteract.** Đó là app khác.
- **Không cập nhật hướng dẫn sử dụng đợt này**, theo yêu cầu.

## 6. Chi phí AI ước tính

| Việc                              | Tần suất                                            | Ước tính                            |
| --------------------------------- | --------------------------------------------------- | ----------------------------------- |
| Kiểm tra trùng (lớp 50 sinh viên) | Một lần gọi nhỏ mỗi câu khi lọc từ ngữ chưa đủ chắc | Vài trăm lần mỗi học kỳ, dưới 1 USD |
| Báo cáo chuyên sâu                | Một lần gọi mỗi case mỗi khoá                       | Vài cent                            |

## 7. Kiểm chứng

- Bốn lớp kiểm chứng như mọi đợt.
- Test mới cho các trường hợp:
  - câu trùng cùng buổi;
  - câu trùng với khoá trước;
  - AI tắt hoặc lỗi thì vẫn gửi được;
  - không quan tâm câu của chính mình;
  - khoá sau không thấy tên;
  - báo cáo chuyên sâu không ghi đè bản cũ.
- Thêm composite index cho truy vấn mới vào `firebase/firestore.indexes.json`.
- Deploy sau mỗi đợt; kiểm tra trên lớp thử, không đụng lớp thật.

## 8. Cần thầy quyết định

1. **Sinh viên chỉ bấm "Quan tâm" mà không tự hỏi câu khác thì có tính là đã hỏi (chuyên cần) không?**
   - Đề xuất: **không**. Vẫn phải gửi một câu của mình; câu "vẫn gửi" dù trùng ý vẫn được tính. Như vậy cảnh báo đẩy sinh viên hỏi sâu hơn mà không ai mất điểm.
2. **Kiểm tra trùng tìm ở đâu?**
   - Đề xuất: **cả buổi hiện tại lẫn kho các khoá trước**. Gặp câu cũ đã có câu trả lời thì sinh viên đọc luôn.
3. **Ai thấy báo cáo chuyên sâu?**
   - Đề xuất: **giảng viên thấy toàn bộ**; khoá sau chỉ thấy phần giảng viên đã duyệt (hỏi đáp thường gặp, câu hỏi thảo luận).
4. **Thứ tự:** làm **Đợt 1 trước, deploy, rồi Đợt 2** (đề xuất), hay làm cả hai một lần?
