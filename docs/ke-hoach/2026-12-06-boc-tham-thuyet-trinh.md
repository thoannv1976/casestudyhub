# Kế hoạch 06/12/2026 — Thuyết trình bốc thăm, khán giả chấm điểm, đăng nhập hai cách

Trạng thái: **đã duyệt 06/12/2026** với mọi đề xuất mặc định. Đợt 1 (phần A) đã lên
production 07/12/2026 (revision `casestudyhub-web-00033-pch`). Đợt 2 (phần B) lên production
07/12/2026 (revision `casestudyhub-web-00034-mnn`). Đợt 3 (phần C + D + E) đã code xong.

Đợt 3 làm đúng như phần C, D, E, với ba cách hiện thực cần biết:

- **Cách khán giả chấm do giảng viên chọn khi mở chấm**, gắn vào từng buổi: nút "Mở chấm nhanh
  (1–10)" hoặc "Mở chấm theo rubric". Chọn một lần, không đổi được cho buổi đó (để mọi điểm của
  một buổi cùng một loại). Không sửa khung `ecom-2026-draw` 2026.1 đã phát hành — khung là dữ
  liệu có phiên bản.
- **Bốc thăm mới = buổi học mới**: nhóm được bốc lần trước mà chưa bắt đầu trình bày tự quay về
  danh sách chờ. "Bốc lại" chỉ áp cho lần bốc gần nhất và chỉ khi nhóm chưa bắt đầu; nếu không
  còn nhóm nào khác thì nhóm bị bốc lại chỉ được rút ra.
- **"Bỏ điểm lệch"** = bỏ 10% điểm cao nhất và 10% thấp nhất, làm tròn xuống, nên chỉ có tác dụng
  từ 10 lượt chấm trở lên. Nhóm thấy điểm trung bình (đã bỏ điểm lệch) và mỗi bạn thấy điểm khán
  giả chấm cho mình, chỉ sau khi giảng viên công bố điểm.

Đợt 2 làm đúng như phần B, với hai cách hiện thực cần biết:

- Bộ tài liệu nộp mới là một **khung dựng sẵn thứ hai** (`ecom-2026-draw` 2026.1, "Lớp bốc thăm
  thuyết trình"), cùng rubric và luật chấm với khung chuẩn. Giảng viên đổi khung cho lớp ở thẻ
  "Khung đánh giá và hạn nộp chung của lớp" — chỉ khi lớp chưa giao case nào.
- Mục "Bài thuyết trình" giữ mã nội bộ `slides-pdf` để phòng thuyết trình và AI nhận ra nó là
  slide mà không cần sửa thêm. Mục video chỉ nhận link tới **một** video YouTube.

## Cách lớp sẽ chạy (theo yêu cầu)

1. Lớp có 16–20 nhóm. Nhóm đã lập, đã chọn case, đã có PPT và video trên YouTube.
2. Nhóm vào app, nộp **bài thuyết trình** (file PPT hoặc link) và **link video YouTube**.
3. Mỗi buổi học, giảng viên **bốc thăm ngẫu nhiên 1–2 nhóm** lên trình bày.
4. Trong lúc nhóm trình bày, mỗi sinh viên còn lại đặt **1 câu hỏi** trong app.
5. Hết phần trình bày, khán giả **chấm điểm**. App tổng hợp điểm khán giả; **điểm
   cuối do giảng viên quyết**.
6. Câu hỏi được tổng hợp; AI gợi ý câu trả lời.
7. Sinh viên đăng nhập hai cách: từ Moodle aiedu2026.com (khoá ECOM OCT), hoặc
   bằng tài khoản + mật khẩu từ danh sách giảng viên import vào app.

## Hiện trạng dữ liệu trên production (đọc ngày 06/12/2026)

Lớp **ECOM OCT 2026** (mã ECOM-OCT-2026) đã gắn với khoá Moodle 33, nhưng gần như
trống: 15 nhóm chưa có ai, 1 sinh viên (vào từ Moodle), chưa nhóm nào nhận case,
chưa bài nộp nào. Việc lập nhóm và chọn case của khoá này đang nằm ngoài app, nên
kế hoạch có bước đưa dữ liệu đó vào.

Moodle gửi sang email trường (`@ftu.edu.vn`). Danh sách import phải dùng **đúng
email trường đó** thì một sinh viên vào bằng hai cách mới là **một** tài khoản.

## Rà soát: cái đã có, cái còn thiếu

| Yêu cầu                                          | Hiện trạng                                                                                                                                                                                          | Còn thiếu                                                                                                                                                                             |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nộp PPT hoặc link bài thuyết trình               | Có mục "file nguồn slide" (PPTX hoặc link), nhưng mục **bắt buộc** lại là slide PDF                                                                                                                 | Lỗi giao diện: mục cho phép cả file lẫn link **chỉ hiện ô dán link**, không chọn file được. Danh sách tài liệu nộp cố định cho mọi lớp (7 mục, 5 bắt buộc), giảng viên không đổi được |
| Link video YouTube                               | Có mục video (link, tuỳ chọn)                                                                                                                                                                       | Không kiểm có phải YouTube; không phát video trong app; phòng thuyết trình không hiện video                                                                                           |
| Nộp bài khi chưa biết ngày trình bày             | Không được: muốn nộp phải có "bài giao", mà bài giao bắt buộc có **ngày thuyết trình** trong tương lai; hạn nộp = 24 giờ trước ngày đó                                                              | Cần giao bài **không ngày**, một hạn nộp chung cho cả lớp                                                                                                                             |
| Bốc thăm 1–2 nhóm                                | **Chưa có.** Giảng viên chỉ bấm "Bắt đầu" cho từng nhóm                                                                                                                                             | Bốc thăm, ghi lại kết quả, theo dõi nhóm nào đã/chưa trình bày                                                                                                                        |
| Phòng thuyết trình cho cả lớp                    | Có: đồng hồ theo vai, câu hỏi, chấm chéo. Cả lớp chỉ thấy slide PDF dưới dạng **tải về**                                                                                                            | Hiện bài thuyết trình (link / PDF xem ngay / PPT tải về) và video YouTube ngay trong phòng                                                                                            |
| Mỗi sinh viên 1 câu hỏi                          | **Có**: tối đa 1 câu/người/buổi, sửa được, ẩn danh với bạn học (giảng viên vẫn thấy tên), nhóm đang trình bày không tự hỏi mình, có upvote                                                          | Bảng "ai chưa hỏi" mới có ở bài tập lớn, chưa có ở buổi case study                                                                                                                    |
| Khán giả chấm điểm                               | **Có một phần**: mỗi sinh viên chấm **nhóm** theo đúng rubric giảng viên (6 tiêu chí / 100 điểm). Giảng viên mở/đóng cổng chấm                                                                      | Form 6 tiêu chí quá nặng để chấm trên điện thoại trong vài phút. **Không có điểm cho từng thành viên**                                                                                |
| Tổng hợp điểm khán giả                           | **Có**: trung bình, trung vị, thấp/cao nhất, từng tiêu chí — chỉ giảng viên thấy                                                                                                                    | Nhóm được chấm không bao giờ thấy điểm khán giả                                                                                                                                       |
| Điểm cuối do giảng viên                          | **Có**: 80% điểm nhóm + 20% điểm cá nhân, nháp → công bố, điểm công bố tự sang Moodle                                                                                                               | Không cần thêm                                                                                                                                                                        |
| Tổng hợp câu hỏi + AI gợi ý                      | **Có**: trang Hỏi–đáp của lớp, AI gợi ý trả lời (đọc case + bài nhóm nộp), giảng viên chốt, xuất CSV. AI xếp câu hỏi thành chủ đề                                                                   | Nút xếp chủ đề chỉ có ở bài tập lớn, chưa có ở case study. AI **không đọc được link** (Google Slides/Canva) — chỉ đọc file                                                            |
| Đăng nhập từ Moodle                              | **Có và đang chạy**: tự tạo tài khoản, tự vào lớp                                                                                                                                                   | Không tự xếp nhóm. Nếu tài khoản import còn "phải đổi mật khẩu", vào từ Moodle cũng bị bắt đổi mật khẩu                                                                               |
| Đăng nhập bằng ID + mật khẩu từ danh sách import | **Có một phần**: admin tạo tài khoản hàng loạt (mật khẩu tạm hiện một lần) — nhưng **không xếp vào lớp, không xếp nhóm**. Import danh sách lớp thì ngược lại: xếp lớp nhưng **không tạo tài khoản** | Một lần import làm đủ: tạo tài khoản + vào lớp + vào nhóm (+ case). Đăng nhập chỉ bằng email, chưa bằng MSSV. **Không có "Quên mật khẩu"**                                            |

## Làm gì — bốn phần, theo thứ tự

### Phần A — Đưa sinh viên vào và đăng nhập (làm trước tiên)

**A1. Một lần import cho cả lớp.** Trên trang lớp, giảng viên dán hoặc tải file có
các cột: **MSSV, Họ tên, Email trường, Nhóm, Case** (Nhóm và Case có thể để trống).

- Xem trước toàn bộ: ai sẽ được tạo mới, ai đã có tài khoản (ví dụ đã vào từ
  Moodle), ai trùng, dòng nào lỗi — rồi mới bấm tạo.
- Người chưa có tài khoản: tạo tài khoản với **mật khẩu tạm**, hiện **một lần**
  và tải về được file CSV để phát cho sinh viên.
- Người đã có tài khoản: không tạo mới, không đổi mật khẩu — chỉ xếp lớp, xếp nhóm.
- Vào lớp ngay (không cần mã lớp), vào đúng nhóm; nhóm chưa có thì tự tạo (lớp
  cần 16–20 nhóm, hiện có 15).
- Cột Case: ghi nhận case nhóm đã chọn, dùng cho phần B.
- Ghi sổ kiểm toán.

**A2. Đăng nhập bằng MSSV hoặc email.** Ô đăng nhập nhận cả hai. Việc tra MSSV ra
tài khoản làm ở server, không để lộ email của người khác.

**A3. "Quên mật khẩu".** Sinh viên tự nhận thư đặt lại mật khẩu về email của mình.
Giảng viên/admin vẫn đặt lại hộ được như hiện nay.

**A4. Hai đường vào là một tài khoản.** Khớp bằng email trường. Vào từ Moodle thì
không bắt đổi mật khẩu tạm (Moodle đã xác thực rồi). Tài khoản nào không khớp được
(ví dụ email trong danh sách khác email Moodle) thì hiện thành danh sách cảnh báo
trên trang lớp để giảng viên sửa, không tự gộp.

### Phần B — Nộp bài cho lớp bốc thăm

**B1. Giao case không cần ngày.** Một nút "Giao case cho cả lớp theo case nhóm đã
chọn", với **một hạn nộp chung** (ví dụ trước buổi bốc thăm đầu tiên). Bài giao
không có ngày thuyết trình; ngày được ghi lại lúc nhóm được bốc.

**B2. Bộ tài liệu nộp của lớp này** (một phiên bản khung đánh giá mới, áp cho lớp
khi lớp chưa có bài giao — đúng nguyên tắc "khung là dữ liệu có phiên bản"):

| Mục                                                                    | Dạng nộp                                                          | Đề xuất                            |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------- | ---------------------------------- |
| Bài thuyết trình                                                       | File PPT/PPTX/PDF **hoặc** link (Google Slides, Canva, OneDrive…) | Bắt buộc                           |
| Video thuyết trình                                                     | Link YouTube (kiểm đúng là link YouTube)                          | Bắt buộc                           |
| Phiếu phân vai, danh mục tài liệu, khai báo dùng AI, báo cáo phân tích | File                                                              | Tuỳ chọn (hoặc bỏ hẳn — anh quyết) |

**B3. Sửa lỗi**: mục cho phép cả file lẫn link thì hiện cả hai cách nộp.

**B4. Trừ điểm nộp muộn chỉ tính mục bắt buộc.** Hiện nay một mục tuỳ chọn nộp
muộn cũng làm cả nhóm bị trừ 10 điểm.

**B5. Bảng theo dõi nộp bài**: giảng viên thấy nhóm nào đã nộp đủ, thiếu gì.

### Phần C — Bốc thăm và phòng thuyết trình

**C1. Nút "Bốc thăm nhóm trình bày"** trên trang lớp của giảng viên.

- Chọn bốc 1 hay 2 nhóm. Chỉ bốc trong các nhóm **chưa trình bày**.
- Bốc ở **server**, không ở trình duyệt, để không ai can thiệp được kết quả.
- Kết quả hiện chữ to, chiếu lên màn hình lớp được.
- "Bốc lại" một nhóm (ví dụ nhóm vắng) phải ghi lý do; nhóm đó quay về danh sách chờ.
- Mỗi lần bốc ghi lại: ngày, ai bốc, kết quả — vào sổ kiểm toán.

**C2. Bắt đầu trình bày** ngay từ kết quả bốc thăm; nhóm thứ hai nối tiếp nhóm thứ nhất.

**C3. Phòng thuyết trình hiện cho cả lớp** từ lúc bắt đầu: bài thuyết trình (mở
link, xem PDF ngay trong trang, hoặc tải PPT) và **video YouTube phát ngay trong
trang**.

**C4. Danh sách tiến độ**: nhóm đã trình bày (ngày nào), nhóm còn chờ.

### Phần D — Khán giả hỏi, chấm; giảng viên tổng hợp

**D1. Câu hỏi**: giữ nguyên cơ chế 1 câu/người. Thêm bảng "ai chưa hỏi" (nêu tên)
cho buổi case study, và lời nhắc trên điện thoại sinh viên chưa hỏi.

**D2. Phiếu chấm khán giả ngắn, chấm được trên điện thoại trong 1–2 phút**
(đề xuất — anh quyết ở mục "Cần anh quyết"):

- Điểm nhóm: thang 1–10.
- Điểm từng thành viên đã trình bày: thang 1–10 (được bỏ qua người mình không đánh giá được).
- Nhận xét ngắn (tuỳ chọn).

Giảng viên bấm "Mở chấm điểm" khi nhóm trình bày xong; cổng tự đóng khi kết thúc buổi.

**D3. Tổng hợp điểm khán giả** cho giảng viên: số người chấm, trung bình, trung vị,
điểm trung bình **từng thành viên**, và bỏ bớt điểm quá lệch (ví dụ bỏ 10% cao nhất
và thấp nhất) để một vài người chấm bừa không kéo lệch kết quả. Hiện ngay trên
trang chấm bài, cạnh ô điểm giảng viên.

**D4. Điểm cuối vẫn do giảng viên nhập**: điểm khán giả chỉ để tham khảo, không tự
cộng vào điểm. Moodle chỉ nhận điểm giảng viên đã công bố — như hiện nay.

### Phần E — Tổng hợp câu hỏi và AI (việc nhỏ, đi kèm D)

- Trang Hỏi–đáp của lớp: thêm nút **AI xếp câu hỏi thành chủ đề** cho buổi case
  study (hiện chỉ có ở bài tập lớn).
- AI gợi ý trả lời: giữ nguyên. Nếu nhóm chỉ nộp **link** bài thuyết trình, AI chỉ
  dựa vào tài liệu case — trang sẽ ghi rõ điều đó. Muốn AI đọc được bài nhóm, nhóm
  nộp thêm file PDF/PPTX.

## Không làm, vì sao

- **Không kiểm video YouTube có tồn tại / có công khai không** — cần khoá YouTube
  API. Chỉ kiểm đúng dạng link YouTube; video để riêng tư thì khung phát báo lỗi
  ngay trong phòng.
- **Không hiển thị file PPTX ngay trong trang** — trình duyệt không đọc được PPTX,
  phải có dịch vụ chuyển đổi riêng. PPTX tải về; PDF và link xem ngay được. Nên
  khuyên nhóm nộp link Google Slides/Canva hoặc thêm bản PDF.
- **Không tự tính điểm cuối từ điểm khán giả** — giữ nguyên tắc người quyết điểm là
  giảng viên.
- **Không tự gộp hai tài khoản có email khác nhau** — gộp sai là mất bài của sinh
  viên; chỉ cảnh báo để giảng viên xử lý.
- Không đổi kết nối Moodle (khoá 33 đã gắn với lớp ECOM OCT 2026).

## Cần anh quyết trước khi làm

1. **Khán giả chấm gì?** Đề xuất: điểm nhóm 1–10 + điểm từng thành viên 1–10.
   (Khác: chỉ chấm nhóm; hoặc giữ form 6 tiêu chí / 100 như rubric.)
2. **Tài liệu bắt buộc?** Đề xuất: chỉ bài thuyết trình + video YouTube; bốn mục
   còn lại tuỳ chọn.
3. **Chỉ bốc trong nhóm đã nộp đủ?** Đề xuất: có, nhưng giảng viên được tích "bốc
   cả nhóm chưa nộp đủ".
4. **Nhóm có được xem điểm khán giả của mình không?** Đề xuất: được xem điểm trung
   bình (không thấy ai chấm bao nhiêu) sau khi giảng viên công bố điểm.
5. **Danh sách import** có đủ MSSV, họ tên, **email trường**, nhóm, case không? Nếu
   có, import một lần là xong phần dữ liệu.

## Thứ tự, kiểm chứng, deploy

| Đợt | Nội dung       | Lý do thứ tự                                  |
| --- | -------------- | --------------------------------------------- |
| 1   | Phần A         | Sinh viên phải vào được app trước mọi thứ     |
| 2   | Phần B         | Nhóm cần nộp bài trước buổi bốc thăm đầu tiên |
| 3   | Phần C + D + E | Dùng trên lớp                                 |

Mỗi đợt: viết test (unit, emulator rules, E2E), chạy `npm run check`,
`npm run test:rules`, `npm run test:e2e`; đưa lên `main`; viết prompt deploy cho
Cowork (hoặc Claude deploy nếu anh bảo). Thêm truy vấn mới thì thêm composite
index vào `firebase/firestore.indexes.json`.

Sau đợt 1: anh import danh sách lớp ECOM OCT 2026 ngay trên app; Claude kiểm tra
một sinh viên vào bằng cả hai đường và ra cùng một tài khoản.
