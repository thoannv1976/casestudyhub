# Kế hoạch 08/12/2026 — Trả lời câu hỏi, gợi ý AI, điểm trung bình, top 10

Trạng thái: **đã duyệt 08/12/2026 ("Duyệt, làm đi") theo các phương án khuyên dùng — đã làm xong**.

## Yêu cầu

1. Giảng viên trả lời được câu hỏi, hoặc nhờ AI gợi ý.
2. Sinh viên (nhóm thuyết trình) chọn câu hỏi của lớp để trả lời.
3. Sinh viên dùng được gợi ý của AI, hoặc câu trả lời của AI.
4. Sinh viên xem điểm tổng hợp (trung bình) sau khi phiên trình bày và phiên
   chấm của nhóm đã kết thúc.
5. Tổng hợp top 10 câu hỏi của case đã trình bày.

## App hiện có gì (đã kiểm tra code)

| Việc                     | Hiện có                                                                                                                                | Thiếu                                                                                                                        |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| GV trả lời               | Trang "Hỏi đáp" của lớp: GV chốt câu trả lời (lấy của nhóm / của AI / tự viết). Nút "AI gợi ý" chạy **cả phiên** một lượt.             | Không có nút AI gợi ý **cho từng câu**. Trên bảng câu hỏi của phiên, GV bấm "Trả lời" thì bị ghi như **nhóm** trả lời (lỗi). |
| Nhóm chọn câu để trả lời | Nhóm chọn tối đa 3 câu trả lời miệng; viết câu trả lời được cho 3 câu đó, hoặc mọi câu sau khi phiên kết thúc.                         | Trong lúc trình bày, nhóm không viết trả lời được cho câu ngoài 3 câu đã chọn.                                               |
| Sinh viên dùng AI        | Không. Theo thiết kế cũ, sinh viên **không bao giờ** thấy gợi ý AI chưa được GV chốt.                                                  | Toàn bộ. Đây là thay đổi nguyên tắc — xem mục quyết định 2.                                                                  |
| Điểm trung bình          | Nhóm thấy điểm lớp chấm (trung bình cắt 10% hai đầu) **chỉ sau khi GV công bố điểm** (quyết định 4, kế hoạch 06/12).                   | Xem sớm hơn: ngay khi phiên kết thúc và đã đóng chấm.                                                                        |
| Top câu hỏi              | Trang lớp: 5 câu nổi bật của **các khoá trước**. Kho tri thức của case: chủ đề, FAQ. Xếp hạng theo Quan tâm + câu trùng + GV đánh dấu. | Không có "top 10 câu hỏi" của **buổi đã trình bày** cho sinh viên xem.                                                       |

## Sẽ làm

### A. Giảng viên trả lời và nhờ AI gợi ý từng câu

- Mỗi câu hỏi (trên bảng câu hỏi của phiên và trang "Hỏi đáp") có thêm:
  - nút **"AI gợi ý câu này"**: gọi AI cho riêng câu đó, dựa trên tài liệu case
    và bài nhóm nộp, như lượt chạy cả phiên hiện nay. Gợi ý hiện trong ô soạn để
    GV sửa;
  - ô **"Giảng viên trả lời"**: lưu thẳng thành câu trả lời chính thức, ghi
    nguồn "giảng viên". Cả lớp và các khoá sau đọc được ngay.
- Sửa lỗi: GV trả lời trên bảng câu hỏi không còn bị ghi là nhóm trả lời và
  không còn được tính vào bằng chứng "thành viên nào đã trả lời".
- Nút AI chạy cả phiên giữ nguyên.

### B. Nhóm thuyết trình chọn câu để trả lời

- Nhóm viết trả lời được cho **bất kỳ câu nào**, cả trong lúc trình bày lẫn sau
  đó (đến hạn lớp đã đặt). Việc chọn 3 câu trả lời miệng giữ nguyên.
- Bảng câu hỏi của nhóm có bộ lọc "Chưa trả lời" và xếp theo mức quan trọng,
  để nhóm thấy câu nào lớp quan tâm nhất mà chưa có lời đáp.
- Mỗi câu trả lời vẫn ghi tên người trả lời, làm bằng chứng cho điểm cá nhân
  như hiện nay.

### C. Nhóm thuyết trình dùng AI

- Mỗi câu hỏi có nút **"AI gợi ý"** cho thành viên nhóm thuyết trình. Gợi ý
  hiện trong ô trả lời; nhóm chọn một trong hai:
  - **sửa rồi gửi** — ghi "có tham khảo gợi ý AI";
  - **gửi nguyên văn** — ghi "câu trả lời của AI, nhóm đã duyệt".
- Nhãn đó hiện cho cả lớp và GV. GV thấy thêm câu nào nhóm tự viết, câu nào
  sửa từ AI, câu nào nguyên văn AI.
- Chỉ nhóm thuyết trình thấy gợi ý AI. Người hỏi và các bạn khác vẫn chỉ thấy
  câu trả lời đã gửi.
- Giới hạn chi phí: mỗi nhóm tối đa **20 lượt AI gợi ý mỗi phiên** (GV đổi
  được trong cài đặt Hỏi đáp của lớp, đặt 0 là tắt). Mọi lượt đều trừ vào ngân
  sách AI hằng tháng như hiện nay.
- AI không bao giờ tự trả lời thay nhóm và không chạm vào điểm.

### D. Sinh viên xem điểm trung bình

- Khi phiên **đã kết thúc** và **đã đóng chấm**, mỗi thành viên nhóm thuyết
  trình thấy trên trang phiên và trang lớp:
  - điểm trung bình lớp chấm cho nhóm (trung bình cắt 10% hai đầu, như hiện
    nay), và số bạn đã chấm;
  - chấm theo rubric: trung bình từng tiêu chí;
  - chấm nhanh: thêm điểm trung bình lớp chấm cho **riêng bạn đó**.
- Không bao giờ hiện ai chấm bao nhiêu. Dưới **3 lượt chấm** thì không hiện số
  (một hai lượt thì trung bình lộ ra điểm của từng người).
- Ghi rõ "Điểm lớp chấm — tham khảo, chưa phải điểm chính thức". Điểm của GV
  vẫn chỉ hiện sau khi GV công bố, như hiện nay.
- Nếu GV mở lại chấm sau khi phiên kết thúc, số liệu tạm ẩn đến khi đóng lại.

### E. Top 10 câu hỏi của case đã trình bày

- **Trang phiên, sau khi phiên kết thúc**: thẻ "Top 10 câu hỏi" cho cả lớp,
  kèm câu trả lời (của GV nếu đã chốt, nếu không thì của nhóm, có nhãn AI nếu
  dùng AI). Tên người hỏi ẩn như quy tắc hiện nay.
- **Trang lớp**, dưới mỗi case đã trình bày: top 10 của buổi đó.
- **Trang case** (kho tri thức): top 10 câu hỏi qua các khoá, thay cho 5 câu
  hiện nay.
- **GV**: top 10 ở đầu trang "Hỏi đáp" của mỗi phiên, và thêm vào bản xuất
  CSV/Word.
- Xếp hạng dùng chung cách tính hiện có: lượt Quan tâm (khoá này và khoá sau),
  số câu trùng ý, câu GV đánh dấu.

## Cần thầy quyết định

1. **Ai được trả lời?**
   - (khuyên dùng) Chỉ nhóm thuyết trình và GV — đúng tinh thần "nhóm bảo vệ
     bài của mình".
   - Hoặc mở cho cả lớp góp ý trả lời. Làm thế thì một câu hỏi có nhiều câu trả
     lời và cần thêm bình chọn. Phần này lớn hơn nhiều, nên tách làm đợt sau.
2. **Đổi nguyên tắc "sinh viên không thấy gợi ý AI chưa chốt"** cho riêng nhóm
   thuyết trình, có nhãn minh bạch như mục C. Thầy đồng ý không? Nếu không,
   mục C bỏ, chỉ làm A, B, D, E.
3. **Ai xem điểm trung bình?**
   - (khuyên dùng) Chỉ nhóm được chấm.
   - Hoặc cả lớp xem điểm trung bình của mọi nhóm. Dễ thành so bì, nên em
     không khuyên.
4. **Điểm xem sớm hơn công bố.** Mục D thay quyết định 4 của kế hoạch 06/12:
   trước đây chờ GV công bố điểm, nay xem ngay khi đóng chấm. Thầy đồng ý
   không?

## Không làm (và vì sao)

- **Không cập nhật hướng dẫn** admin/GV/SV — theo ý thầy, làm một lần sau.
- **AI không tự trả lời thay nhóm, không chấm điểm.** Theo nguyên tắc "AI đề
  xuất, con người quyết định".
- **Không hiện điểm từng người chấm**, kể cả cho GV ở trang sinh viên.
- **Không đụng lớp ECOM OCT 2026 thật** khi kiểm thử: chỉ xem, không bấm thao
  tác.

## Cách làm và kiểm chứng

- Làm cả A–E trong một đợt, deploy một lần.
- Test thêm ở cả bốn lớp:
  - unit: xếp hạng top 10, ngưỡng 3 lượt chấm, nhãn AI;
  - emulator: quyền xem gợi ý AI theo vai trò, giới hạn 20 lượt, GV trả lời
    không bị tính là nhóm;
  - e2e: nhóm nhờ AI rồi gửi, sinh viên lớp không thấy gợi ý, điểm hiện sau khi
    đóng chấm, thẻ top 10.
- Không cần index Firestore mới, trừ khi lúc làm phát hiện truy vấn nhiều điều
  kiện — có thì thêm vào `firestore.indexes.json` và deploy index.
- Deploy xong: kiểm tra chỉ-xem trên production bằng tài khoản sinh viên, rồi
  báo thầy.

## Bổ sung sau rà soát (08/12/2026)

Vòng rà soát độc lập xác nhận 12 điểm, đã sửa hết:

- Nhóm thuyết trình chỉ nhận **gợi ý AI do chính nhóm yêu cầu**, và chỉ khi lớp
  bật (số lượt > 0). Gợi ý GV chạy cho cả phiên hay soạn để chốt vẫn là của GV.
- Nhãn "có tham khảo AI" xét từ phía câu trả lời (tỉ lệ cụm từ của câu trả lời
  có trong gợi ý, câu từ 8 từ trở lên), để câu tự viết ngắn không bị gắn nhầm.
- Câu nhóm gõ trong lúc trình bày cho câu **không chọn trả lời miệng** ghi là
  "trong app", không phải "trên lớp".
- Điểm trung bình **giữ nguyên** sau lần nhóm xem đầu cho tới khi có thêm ít nhất
  3 lượt chấm (lưu ở bộ sưu tập chỉ máy chủ đọc), để mở lại chấm hay sửa một
  điểm không làm lộ điểm của một bạn.
- Buổi chấm trước khi có lựa chọn kiểu chấm vẫn hiện điểm (coi là rubric); buổi
  không ai chấm báo "không chấm trên app" thay vì "chưa đủ 3 lượt".
- Sửa giao diện: ô đang soạn không mất khi bật lọc "chưa trả lời"; ô khoá khi AI
  đang viết; nhóm không còn ô trả lời cho câu GV đã chốt; nút AI ở trang Hỏi đáp
  báo đúng trạng thái.
