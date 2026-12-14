# CaseStudy Hub — các chức năng đã build

Cập nhật: 14/12/2026 trên `main` — thêm mục 8c (gọi sinh viên trả lời).

Tài liệu này liệt kê những gì **đã chạy được**, kèm chỗ nhìn thấy nó trong app.
Phần cuối nói rõ cái gì chưa làm. Kế hoạch chi tiết của từng đợt nằm ở
`docs/ke-hoach/`.

---

## 1. Tài khoản, vai trò, phân quyền

| Chức năng                                                                            | Ai dùng               |
| ------------------------------------------------------------------------------------ | --------------------- |
| Đăng ký bằng email + mã sinh viên, đổi mật khẩu                                      | Sinh viên             |
| **Đăng nhập bằng email hoặc MSSV**                                                   | Mọi người             |
| **Quên mật khẩu**: Firebase gửi thư đặt lại                                          | Mọi người             |
| Buộc đổi mật khẩu lần đầu với tài khoản do admin / giảng viên tạo                    | Giảng viên, sinh viên |
| Tạo tài khoản giảng viên / sinh viên, đặt lại mật khẩu hộ                            | Admin                 |
| Tạo hàng loạt từ danh sách dán vào, xem trước rồi mới tạo, mật khẩu hiện **một lần** | Admin                 |
| Sửa tên mà không đổi địa chỉ đăng nhập                                               | Admin                 |
| Tìm người bằng tên gõ không dấu                                                      | Admin                 |
| Đóng / mở cổng đăng ký                                                               | Admin                 |

Ba vai trò với bảng quyền cố định (21 quyền). Điều đáng nói: **admin cố ý không
có quyền `grade.draft` và `grade.publish`** — admin chạy được đồng hồ buổi thuyết
trình để hỗ trợ lớp, nhưng chấm điểm là việc của giảng viên. Mọi kiểm tra quyền
chạy hai lớp: server (`requirePermission`) và Firestore Security Rules. Nút bị ẩn
không phải là một quyền.

Về an toàn đăng nhập:

- MSSV được đổi ra email **ở server**, nên không ai dò được email từ MSSV; số
  lần thử bị giới hạn theo MSSV và theo IP.
- Quên mật khẩu trả lời giống nhau dù tài khoản có tồn tại hay không.
- Form đăng nhập / đăng ký / đổi mật khẩu / quên mật khẩu chỉ bấm được khi trang
  đã sẵn sàng và luôn gửi bằng POST — mật khẩu không bao giờ lên thanh địa chỉ.

Trang: `/register`, `/login`, `/forgot-password`, `/change-password`, `/profile`,
`/admin/users`.

## 2. Cấu trúc học vụ và trang lớp

- Khoa / ngành / môn học / lớp học phần, nhiều giảng viên một lớp.
- Sinh viên vào lớp bằng **mã lớp**; giảng viên duyệt hoặc gỡ khỏi danh sách.
- **Nhập danh sách lớp một lần**: MSSV, họ tên, email, nhóm, case — dán từ
  Excel hoặc file CSV, luôn xem trước. App tạo tài khoản với mật khẩu tạm (hiện
  một lần, tải được CSV), cho vào lớp ngay, xếp hoặc chuyển nhóm, tạo nhóm còn
  thiếu, nới sĩ số khi cần, ghi nhận case nhóm đã chọn. Tài khoản đã có thì giữ
  nguyên; MSSV và email thuộc hai tài khoản khác nhau, hoặc sinh viên đã bị gỡ,
  thì báo để giảng viên xử lý, không tự gộp.
- **Mở lớp khoá mới từ lớp cũ**: chép học phần, bộ case, cài đặt; không chép
  người.
- Lưu trữ lớp đã xong.

**Trang lớp của giảng viên** chia thành bảy mục trên một thanh menu chung, mỗi
mục một địa chỉ riêng: **Tổng quan**, **Sinh viên & nhóm**, **Case study**,
**Thuyết trình** (kèm Hỏi đáp), **Đồ án nhóm**, **Theo dõi** (bảng nộp bài, báo
cáo, chuyên cần), **Cài đặt lớp**. Số việc đang chờ hiện cạnh mục menu.

Trang Tổng quan có bốn ô số liệu, danh sách **Việc cần làm** (nhóm đã chọn case
chờ xác nhận, sinh viên chưa có nhóm, bài đủ chưa chấm, bài có thể nộp nhầm…) và
các hạn trong 14 ngày tới.

Trang: `/admin/academic`, `/classes`, `/teaching/[classId]` và các mục con
`/students`, `/cases`, `/presentations`, `/group-project`, `/overview`,
`/settings`.

## 3. Nhóm và phân vai

- Tạo nhóm, chia nhóm ngẫu nhiên, chuyển thành viên, khoá nhóm, đổi tên nhóm.
- Sinh viên tự chọn nhóm khi nhóm chưa khoá.
- **Công cụ cho cả lớp**: xếp người chưa có nhóm, khoá / mở khoá tất cả, gộp
  nhóm ít người (không đụng nhóm đã có case hoặc bài nộp).
- Mỗi nhóm một dòng, bấm Sửa để mở; phần xếp nhóm mặc định chỉ hiện sinh viên
  chưa có nhóm, có ô tìm.
- Sáu vai thuyết trình (R1–R6) theo Guide, gán cho từng thành viên; bản đồ 16
  slide ↔ vai nào nói slide nào nằm trong khung đánh giá.

Trang: `/classes/[classId]`, `/teaching/[classId]/students`.

## 4. Tình huống (case study)

- Tải case lên, xuất bản, **sửa case thành phiên bản mới** — phiên bản cũ không
  bị ghi đè, vì bài đã giao phải giữ nguyên bản case nó được giao.
- File kèm theo case (đề bài, số liệu, phụ lục), tải xuống qua route đã kiểm
  quyền.
- **Sinh viên tự chọn case**: giảng viên mở cổng chọn, nhóm nào nhận trước được
  trước, case đã có người nhận hiện là đã nhận chứ không mời lần nữa; giảng viên
  xem ai chọn gì và thu hồi được. Nhóm đã chọn thấy "đang chờ giảng viên xác
  nhận", không bị nhắc chọn lại.
- **Bộ case của lớp**: thư viện case là dùng chung; mỗi lớp tick chọn các case
  mình dùng (từ bất kỳ học phần nào), hoặc **sao chép bộ case của lớp khác** —
  lớp kỳ sau không phải tải lại file. Lớp chưa lưu bộ case thì dùng các case đã
  công bố cùng học phần. Không bỏ được case đang có nhóm chọn.
- **Nhiều nhóm cùng một case**: giảng viên đặt "Số nhóm tối đa mỗi case" (1–6,
  mặc định 1). Mỗi chỗ là một document riêng ghi bằng `create`, nên hai nhóm
  tranh chỗ cuối cùng thì chỉ một nhóm được. Sinh viên thấy "Còn 1/2 chỗ".
- **Quyền đọc case**: sinh viên mở được case đã công bố khi case nằm trong bộ
  case của lớp mình, hoặc nhóm mình đã nhận / được giao case đó — kể cả case
  thuộc học phần khác. Thư viện, trang chọn case và đường tải file dùng chung
  một quy tắc.
- **Quản lý thư viện**: tìm theo mã/tên/doanh nghiệp, lọc theo học phần và trạng
  thái, mỗi case hiện "Đang dùng: N lớp · M bài giao"; **lưu trữ / khôi phục**
  (case lưu trữ không còn được mời chọn nhưng nhóm đang giữ vẫn mở được tài
  liệu); tải **nhiều file một lần**, **chọn loại file**, **gỡ file** (file đã
  giao thì chỉ ẩn).
- **Tạo case hàng loạt**: chọn nhiều file → mỗi file thành một case nháp, mã tự
  đánh số tiếp (CASE28, CASE29…), tên lấy từ tên file, xem trước rồi mới tạo.

Trang: `/cases`, `/cases/[caseId]`, `/classes/[classId]`,
`/teaching/[classId]/cases`.

## 5. Giao bài và nộp bài — bài case study

- Giao case cho nhóm kèm **ngày thuyết trình**; hạn nộp **tính từ khung đánh
  giá** ("24 giờ trước buổi") chứ không gõ tay.
- **Đổi ngày thuyết trình** đã giao: hạn nộp tính lại theo đúng phiên bản khung
  bài đó đã đóng băng, nhóm được thông báo cả hai mốc. Không cho đổi khi điểm đã
  công bố hoặc buổi đã mở.
- Gia hạn riêng cho một nhóm, kèm lý do, ghi vào sổ kiểm toán.
- Nộp bài theo từng loại tài liệu, **có phiên bản**: nộp lại là phiên bản mới,
  bản cũ vẫn còn. Muộn hay không do **đồng hồ server** quyết, không phải đồng hồ
  máy sinh viên. Trừ điểm nộp muộn chỉ tính các mục bắt buộc.
- Bảy loại tài liệu của bài case study (slide PDF, file nguồn, phiếu phân vai,
  danh mục tài liệu, phiếu khai báo dùng AI — bắt buộc; video, báo cáo phân tích
  — tuỳ chọn). Video nộp bằng **link**.
- Nhóm được giao hai case thì có hai khu làm việc riêng, sắp theo ngày thuyết
  trình.

**Lớp bốc thăm thuyết trình** (khung dựng sẵn `ecom-2026-draw` 2026.1):

- Bắt buộc bài thuyết trình (file PPT/PPTX/PDF hoặc link) và **video YouTube**;
  bốn tài liệu còn lại tuỳ chọn. Giảng viên đổi khung cho lớp khi lớp chưa giao
  case.
- **Giao case cho cả lớp** theo case nhóm đã chọn, không có ngày thuyết trình,
  một hạn nộp chung; bấm lại để giao cho nhóm chọn muộn hoặc đổi hạn chung —
  không giao trùng, kể cả khi bấm đồng thời.
- Mục YouTube chỉ nhận link tới đúng một video YouTube. Mục nhận cả file lẫn
  link hiện cả hai cách nộp.

**Chống nộp nhầm**:

- Hộp chọn tệp chỉ hiện loại tệp mục đó nhận; đuôi và dung lượng được kiểm trên
  máy sinh viên trước khi gửi; có bước xác nhận "Nộp X vào mục Y?".
- Mỗi mục ghi rõ "nộp gì ở đây" và "Nhận: .pdf / .pptx…". Lỗi hiện ngay dưới
  mục, bằng câu song ngữ nói mục nhận gì, bạn chọn gì.
- Cảnh báo mềm, không chặn: tệp giống hệt tệp đã nộp cho mục khác; PDF ở ô slide
  có số trang không giống một bộ slide.
- Máy chủ lưu dấu vân tay (sha256) và số trang PDF slide. Trang Tổng quan có thẻ
  **"Có thể nộp nhầm"** (cùng tệp hai mục, giống hệt nhóm khác, PDF slide quá ít
  hoặc quá nhiều trang).

Trang: `/classes/[classId]`, `/teaching/[classId]/cases`.

## 6. Đồ án nhóm (group project)

Một bài cho cả lớp, một hạn cho mọi nhóm, nộp tuần cuối học phần — khác hẳn bài
case study giao rải trong kỳ.

- **Mẫu đồ án theo lớp**: _Group Project A_ (PPT pitch deck, báo cáo, link
  video) hoặc _ECOM OCT 2026_ (10 mục, video và mã nguồn chỉ nhận link). Không
  đổi mẫu được khi đã có bài nộp.
- Một hạn duy nhất cho cả lớp; đổi hạn có lý do và ghi sổ.
- Rubric riêng **10 thành phần** (không phải 6 tiêu chí của bài thuyết trình),
  cộng **điểm thưởng** MVP (10) và video (5), cộng xong mới cắt trần 100.
- Giảng viên chấm trên trang riêng, mở được từng file nhóm đã nộp.

Trang lớp của sinh viên có **hai khối đánh số luôn hiện**: (1) case study,
(2) đồ án nhóm, kèm tóm tắt tiến độ ở đầu trang; khối trống nói rõ vì sao trống.

Trang: `/classes/[classId]`, `/teaching/[classId]/group-project`,
`/teaching/[classId]/project/[groupId]`.

## 7. Xung phong thuyết trình đồ án

- Giảng viên đặt **số nhóm được thuyết trình** và **hạn xung phong**; để 0 là
  chưa mở.
- Nhóm bấm xung phong, nhận số thứ tự (Số 1, Số 2…). Một nhóm không thể xung
  phong hai lần, **kể cả hai thành viên bấm cùng một giây**; chỗ cuối cùng chỉ
  về đúng một nhóm.
- Giảng viên không cắt số chỗ xuống dưới số nhóm đã xung phong; rút tên nhóm chỉ
  được trước khi buổi mở.
- Mở buổi thuyết trình cho nhóm đã xung phong — và **chỉ** nhóm đã xung phong.

Trang: `/classes/[classId]` (sinh viên), `/teaching/[classId]/group-project`
(giảng viên).

## 8. Buổi thuyết trình

Dùng chung một cỗ máy cho cả case study và đồ án: đồng hồ, tường câu hỏi, nút
Quan tâm, điểm chéo.

- Đồng hồ theo vai, tạm dừng, chuyển vai, giới hạn thời gian lấy từ khung.
- **Bài thuyết trình mở cho cả lớp từ lúc buổi bắt đầu** — đúng một tài liệu
  đó, và chỉ từ lúc đó: link mở tab mới, PDF xem ngay trong trang, PPTX tải về.
  **Video YouTube phát ngay trong phòng** (youtube-nocookie). Báo cáo phân tích,
  phiếu phân vai, phiếu khai báo AI vẫn là của nhóm.
- **Mỗi sinh viên một câu hỏi**, sửa được khi cổng còn mở; nhóm đang thuyết trình
  không đặt câu hỏi cho chính mình.
- Ẩn danh **làm ở server**: trình duyệt của bạn cùng lớp không nhận được tên
  người hỏi; giảng viên vẫn thấy.
- Giảng viên thấy **ai chưa hỏi** ngay trong phòng; điện thoại sinh viên chưa
  hỏi hiện lời nhắc.
- Nhóm chọn câu để trả lời tại lớp và ghi lại câu trả lời.
- Danh sách kiểm Q&A của Guide: đủ số câu hỏi chưa, thành viên nào chưa trả lời
  câu nào.
- Đường dẫn hỏi–đáp **ClassInteract** đặt trong cài đặt lớp, hiện trong phòng.

**Chấm của lớp**, hai cách, chọn khi mở chấm và cố định cho buổi:

- Điểm chéo theo rubric giữa các nhóm.
- **Khán giả chấm nhanh**: nhóm 1–10 và từng thành viên 1–10 (bỏ qua được).

Tổng hợp bỏ 10% điểm lệch, tính theo từng thành viên, hiện cạnh ô điểm của
giảng viên. **Nhóm xem điểm lớp chấm** (trung bình, từng tiêu chí, phần riêng khi
chấm nhanh) khi buổi đã kết thúc và đã đóng chấm; dưới 3 lượt thì không hiện, và
con số giữ nguyên sau lần xem đầu cho đến khi có thêm ít nhất 3 lượt. Sinh viên
chỉ đọc lại điểm chéo của chính mình.

Trang: `/sessions/[sessionId]`.

## 8b. Bốc thăm nhóm trình bày

- Bốc 1–2 nhóm **ở server** (`crypto.randomInt`), chỉ trong các nhóm chưa trình
  bày và đã nộp đủ (tích để bốc cả nhóm chưa đủ).
- Mỗi lần bốc là một bản ghi `presentationDraws` và một dòng sổ kiểm toán. Bốc
  lại phải có lý do, và chỉ khi nhóm chưa bắt đầu.
- Kết quả chữ to, **chiếu toàn màn hình**; danh sách đã trình bày / còn chờ.
- Bắt đầu trình bày ngay từ kết quả bốc; nhóm thứ hai nối tiếp từ phòng.

Trang: `/teaching/[classId]/presentations`.

## 8c. Gọi sinh viên trả lời câu hỏi của lớp

Để cả lớp phải nghe nhóm trình bày: ai cũng có thể bị gọi trả lời (kế hoạch
`docs/ke-hoach/2026-12-14-goi-sinh-vien-tra-loi.md`).

- Trong phòng thuyết trình, giảng viên bấm **Bốc thăm sinh viên**: máy chủ bốc
  một sinh viên và một câu hỏi, chữ to, chiếu toàn màn hình được. Dùng được khi
  buổi đang diễn ra (trình bày, hỏi đáp, chấm).
- **Ai được bốc**: sinh viên của lớp, trừ nhóm đang trình bày và bạn đã được gọi
  trong buổi; chỉ trong số các bạn **được gọi ít lần nhất từ đầu kỳ** — ai cũng
  được gọi một lần rồi mới có người lần hai. Vắng và huỷ không tính lượt.
- **Câu nào được bốc**: câu hỏi của buổi, trừ câu của chính bạn đó và câu đã bốc
  trong buổi; tích được "Chỉ câu chưa có câu trả lời". Hết câu (hoặc lớp hỏi
  qua ClassInteract) thì lấy **kho câu hỏi của case từ buổi / khoá trước**, có
  ghi rõ. Tên người hỏi không bao giờ hiện.
- Giảng viên ghi kết quả: **Trả lời tốt / Trả lời được / Chưa trả lời được**,
  kèm ghi chú chỉ giảng viên đọc; **Vắng — gọi bạn khác** (giữ nguyên câu hỏi);
  **Đổi câu hỏi** (lý do tuỳ chọn); **Huỷ lượt này**. Kết quả sửa được.
- Một lúc chỉ một lượt đang mở; bấm hai lần cùng lúc vẫn chỉ ra một lượt.
- Điện thoại cả lớp thấy **"Đang gọi: tên — câu hỏi"** trong vòng 10 giây; bạn
  được gọi thấy thẻ nổi bật. Kết quả chỉ giảng viên và chính bạn đó thấy.
- **Chuyên cần**: mỗi lần trả lời tốt cộng **0,5** (giảng viên chỉnh 0–2, 0 là
  tắt), tối đa vẫn 10; chưa trả lời được và vắng **không trừ**. Trang Tham gia &
  chuyên cần có cột "Được gọi", có trong CSV; sinh viên thấy dòng của mình ở
  trang lớp. Điểm sang Moodle vẫn qua nút gửi như cũ.
- Mỗi lượt bốc, đổi câu, chấm, vắng, huỷ là một bản ghi `answerCalls` và một
  dòng sổ kiểm toán. Security Rules chặn mọi client.

Trang: `/sessions/[sessionId]`, `/teaching/[classId]/participation`,
`/classes/[classId]`.

## 9. Câu hỏi: trùng ý, Quan tâm, mức độ quan trọng

- **Cảnh báo câu trùng**: khi sinh viên gửi câu hỏi, app so với các câu trong
  buổi và trong kho câu hỏi của case từ các khoá trước — lọc theo từ ngữ trước,
  rồi AI xét nghĩa (tối đa 6 giây; lỗi thì chỉ dùng từ ngữ). Thấy câu giống thì
  hiện câu đó (không tên người hỏi) kèm câu trả lời đã có; sinh viên chọn
  **Quan tâm**, **Sửa câu** (AI gợi ý hướng hỏi sâu hơn) hoặc **Vẫn gửi**.
  Không bao giờ chặn gửi; câu vẫn gửi vẫn tính chuyên cần và có dấu "trùng ý"
  mà chỉ giảng viên thấy.
- **Quan tâm** (thay nút ▲): khoá sau bấm được trên kho câu hỏi của case, đếm
  riêng.
- **Mức độ quan trọng** = lượt quan tâm + 2 × số câu trùng ý + 3 nếu giảng viên
  đánh dấu. Tường câu hỏi và kho câu hỏi xếp theo mức này; bảng của giảng viên
  hiện mức quan trọng từng câu và từng chủ đề AI gom.
- **Top 10 câu hỏi**: ở trang phiên sau buổi, trang lớp, trang case (qua các
  khoá), bảng câu hỏi và trang Hỏi đáp của giảng viên; có cột hạng trong CSV.

## 9b. Hỏi–đáp trong và sau buổi

- **Hỏi sau buổi**: giảng viên đặt "Số ngày còn được đặt câu hỏi" (0–14) sau
  khi buổi kết thúc. Để 0 là hết buổi thì đóng.
- **Nhóm thuyết trình trả lời mọi câu**, trong và sau buổi, hạn do giảng viên
  đặt (0 = không hạn). Mỗi câu trả lời ghi rõ **trên lớp** hay **trong app**.
- **Giảng viên trả lời ngay trên tường câu hỏi**, lưu thành câu trả lời chính
  thức.
- **Nhóm nhờ AI gợi ý** từng câu, có giới hạn lượt mỗi buổi (mặc định 20, giảng
  viên chỉnh, 0 là tắt; đếm trong transaction, lỗi thì hoàn lượt). Máy chủ tự gắn
  nhãn "có tham khảo AI" hoặc "câu trả lời của AI, nhóm đã duyệt". Chỉ nhóm thấy
  gợi ý của chính nhóm; lớp và người hỏi không thấy.
- **AI gợi ý, giảng viên chốt**: AI viết gợi ý cạnh câu hỏi — không bao giờ ghi
  đè câu trả lời, không đổi trạng thái. Giảng viên chốt (lấy của nhóm, lấy gợi ý
  AI, hoặc tự viết); app ghi lại chốt từ đâu và báo cho người hỏi. Đánh dấu
  **Câu hỏi hay** / **Câu trả lời tốt**.
- **Tổng hợp câu hỏi**: bảng ai đã hỏi, ai chưa (nêu tên, nhóm đang thuyết trình
  được loại khỏi mẫu số); AI **xếp câu hỏi thành 3–6 chủ đề**; AI trả lời những
  câu lớp chưa kịp trả lời, đọc từ tài liệu nhóm đã nộp (nhóm chỉ nộp link thì
  ghi rõ AI chỉ dựa vào tài liệu case). Câu sinh viên đã trả lời tại lớp không
  bị ghi đè.
- **Báo cáo**: trang Hỏi–đáp lọc theo tất cả / chưa chốt / hay và tốt; tải CSV
  toàn bộ hoặc chỉ câu hay (có BOM để Excel đọc đúng tiếng Việt).
- **Tham gia & chuyên cần**: mỗi sinh viên, mỗi buổi ngồi nghe (trừ buổi nhóm
  mình): có đặt câu hỏi, có chấm chéo; số câu hỏi, câu hay, lượt quan tâm, câu
  trả lời trên lớp / trong app, câu trả lời tốt. **Điểm chuyên cần** /10 = tỷ lệ
  (trọng số hỏi × có hỏi + trọng số chấm × có chấm) trên số buổi, cộng thưởng
  mỗi câu hỏi hay và mỗi lần được gọi trả lời tốt (mục 8c), tối đa 10; giảng
  viên chỉnh trọng số theo lớp. Tải CSV.
  Sinh viên thấy dòng của chính mình ở trang lớp.

Trang: `/teaching/[classId]/questions`, `/teaching/[classId]/questions/[sessionId]`,
`/teaching/[classId]/project/[groupId]/questions`,
`/teaching/[classId]/participation`, `/sessions/[sessionId]`, `/classes/[classId]`.

## 9c. Kho tri thức của case qua các khoá

- Giảng viên mở **Kho tri thức** của một case: AI đọc tài liệu case, toàn bộ câu
  hỏi kèm mức độ quan trọng, câu trả lời đã chốt, các câu "case không nói tới" và
  nhận xét chấm (không tên người), rồi soạn nháp: chủ đề, chỗ hay hiểu sai, chỗ
  case thiếu dữ liệu, câu hỏi thảo luận, đề xuất bổ sung case, câu hỏi thường
  gặp.
- Giảng viên sửa rồi lưu; **mỗi lần lưu là một phiên bản mới** (`create`, không
  ghi đè), ghi rõ khoá.
- Khoá sau chỉ thấy câu hỏi thảo luận và câu hỏi thường gặp của phiên bản mới
  nhất được chia sẻ; trợ giảng AI trả lời thống nhất với phần đó.
- Trang lớp của sinh viên hiện **5 câu hỏi các khoá trước quan tâm nhất** về
  case của nhóm, để chuẩn bị trước khi thuyết trình.
- Xuất kho câu hỏi ra Excel (CSV UTF-8) và báo cáo ra Word, không có tên sinh
  viên; chỉ giảng viên tải được.

Trang: `/cases/[caseId]/knowledge`, `/cases/[caseId]`, `/classes/[classId]`.

## 10. Chấm điểm

- Chấm theo rubric của **đúng phiên bản khung** bài đó đã đóng băng.
- Điểm nhóm 80% + điểm cá nhân 20%; trừ điểm nộp muộn; **cộng thưởng trước khi
  cắt trần**.
- Nháp → công bố. Điểm đã công bố không đổi được bằng cách sửa khung.
- Ghi đè điểm có lý do, miễn trừ trừ muộn có lý do — vào sổ kiểm toán.
- Sinh viên xem điểm và nhận xét ở thẻ cá nhân.

Trang: `/teaching/[classId]/grade/[assignmentId]`,
`/teaching/[classId]/project/[groupId]`, `/portfolio`.

## 11. Theo dõi, báo cáo, dashboard

- **Bảng nộp bài cả lớp**: mỗi dòng một việc một nhóm phải làm, cả hai loại bài
  — nộp mấy trên mấy, **còn thiếu mục nào**, có muộn không, chấm tới đâu, điểm
  nhóm, điểm trung bình đã công bố. Tải CSV. Tốn **8 truy vấn database cho lớp
  bao nhiêu nhóm cũng vậy**, và có test ghim con số đó.
- **Nhắc nhóm còn thiếu bài**: một nút gửi thông báo trong app, tối đa một lần
  mỗi 12 giờ.
- **Báo cáo lớp**: chỉ điểm đã công bố, phân bố điểm, tiêu chí cả lớp yếu nhất,
  mức đạt chuẩn đầu ra (kèm câu nhắc phải đối chiếu với đề cương), ai không tham
  gia gì.
- **Hồ sơ buổi thuyết trình**: mọi câu hỏi và mọi điểm chéo sau khi buổi kết thúc.
- Tải xuống dạng bảng tính, công thức bị vô hiệu hoá (không để file CSV chạy được
  công thức trên máy người mở).
- **Dashboard sinh viên**: việc còn làm, việc đã làm, điểm mới, thống kê lớp (chỉ
  số đếm). **Dashboard giảng viên**: việc đang chờ mình. Cả hai thấy buổi đang
  diễn ra.

Trang: `/teaching/[classId]/overview`, `/teaching/[classId]/report`,
`/teaching/[classId]/presentation/[assignmentId]`, `/dashboard`.

## 12. AI

Một cửa duy nhất (`getAiProvider`) có đếm hạn mức tháng. **AI đề xuất, con người
quyết định — không đường code nào cho điểm AI chạm vào `grades`.**

| Việc                                                   | Cho ai     |
| ------------------------------------------------------ | ---------- |
| Đọc bài nộp và đề xuất điểm theo rubric, kèm dẫn chứng | Giảng viên |
| Gợi ý câu hỏi để chất vấn nhóm                         | Giảng viên |
| Xếp câu hỏi thành chủ đề                               | Giảng viên |
| Gợi ý câu trả lời (giảng viên chốt)                    | Giảng viên |
| Soạn nháp kho tri thức của case                        | Giảng viên |
| Gợi ý câu trả lời cho nhóm thuyết trình (có hạn lượt)  | Sinh viên  |
| Xét câu hỏi trùng ý, gợi ý hỏi sâu hơn                 | Sinh viên  |
| Gia sư hỏi đáp về case (không làm bài hộ)              | Sinh viên  |

- Chọn **OpenAI, Gemini hoặc Claude (Anthropic)** trong Quản trị, nhập khóa API
  ngay trên web, không cần deploy lại. Gemini chạy được cả đường Vertex AI
  (không cần khóa).
- Nút **Thử gọi mô hình** để biết khóa có tới được nhà cung cấp hay không.
- Hạn mức lượt gọi mỗi tháng, đếm và chặn.
- Đọc được PDF, ảnh, văn bản — và **.pptx**: file zip, mỗi slide một phần XML,
  nên biết chắc câu trích nằm ở slide nào. Biểu đồ và số nằm trong ảnh thì không
  đọc được, và mô hình nói thẳng là thiếu bằng chứng chứ không đoán.
- Tiêu chí _Pitch + Q&A + làm việc nhóm_ **không bao giờ** được gửi cho mô hình —
  nó chỉ đề xuất được 95 trên 100 điểm.

Trang: `/admin/system`, `/cases/[caseId]`, các trang chấm bài và hỏi đáp.

## 13. Khung đánh giá là dữ liệu có phiên bản

- Thời lượng, sáu vai, bản đồ 16 slide, danh sách tài liệu phải nộp, rubric
  (6 tiêu chí / 100 điểm), rubric đồ án (10 thành phần), điểm thưởng, mức trừ
  muộn, chuẩn đầu ra CLO — tất cả nằm trong **một phiên bản khung**, ghi bằng
  `create` và **không bao giờ ghi đè**.
- Có khung dựng sẵn cho **lớp bốc thăm thuyết trình** (mục 5).
- Xuất bản phiên bản mới **không làm động điểm đã công bố**.
- Xác nhận bản đồ chuẩn đầu ra thì câu nhắc trong báo cáo lớp biến mất.

Trang: `/framework`.

## 14. Thông báo, sổ kiểm toán, cài đặt hệ thống

- Thông báo trong app: được giao bài, đổi ngày, sắp tới hạn, nhắc thiếu bài,
  được duyệt vào lớp, câu hỏi được chọn, câu trả lời được chốt, điểm công bố
  (case study và đồ án riêng). **Mọi thông báo lưu bằng khoá i18n**, không lưu
  câu đã dịch.
- Sổ kiểm toán ~40 loại hành động: ai làm gì, lúc nào, lý do gì.
- Cài đặt hệ thống: đóng/mở đăng ký, giới hạn dung lượng nhập, hạn mức AI, cấu
  hình mô hình — mọi thay đổi có lý do và vào sổ.

Trang: `/notifications`, `/admin`, `/admin/system`.

## 14b. Kết nối Moodle qua UniGame Hub (LTI 1.3)

Không cần khoá LTI riêng của trường: UniGame Hub đã là công cụ LTI đăng ký với
Moodle; nền tảng này là một "game" trong danh mục của Hub. Tắt mặc định
(`LTI_ENABLED`), bật bằng biến môi trường khi Hub đã sẵn sàng. Production đang
bật cho tenant `aiedu2026`.

- Giảng viên thêm hoạt động trong Moodle: **UniGame Hub → Select content →
  CaseStudy Hub**, chọn một trong bốn loại: **Vào lớp** (không gửi điểm),
  **Điểm bài case study**, **Điểm đồ án**, **Điểm chuyên cần**.
- **Một khoá Moodle = một lớp.** Lần đầu giảng viên mở, trang `/lti/link` hỏi
  gắn khoá với lớp nào trong các lớp mình dạy; ghi sổ.
- **Chuyển khoá Moodle sang lớp khác**: hoạt động và nơi gửi điểm đi theo; từ
  chối khi lớp cũ đã công bố điểm. Khung Kết nối Moodle **cảnh báo khi phần lớn
  sinh viên mở từ Moodle không có trong danh sách lớp** (dấu hiệu gắn nhầm lớp).
- **Ghép tài khoản**: lần trước đã ghép → theo email → (chỉ sinh viên) tạo mới,
  mã sinh viên = username Moodle (trùng thì thêm đuôi), **không mật khẩu**. Người
  vào từ Moodle không bị bắt đổi mật khẩu tạm. **Giảng viên không bao giờ được
  tạo từ Moodle**: chưa có tài khoản giảng viên thì báo liên hệ quản trị.
- Sinh viên mở từ Moodle **vào lớp ngay, không cần mã lớp hay duyệt**; sinh
  viên đã bị gỡ khỏi lớp thì vẫn bị chặn.
- **Điểm**: khi giảng viên **công bố**, điểm cuối (thang 100) của sinh viên
  được gửi về cột Moodle tương ứng (Moodle quy về thang của nó). Cột case study
  = **trung bình các bài case study đã công bố** của lớp; cột đồ án = điểm đồ
  án. Điểm nháp, điểm AI, điểm từng tiêu chí **không bao giờ** được gửi. Lỗi gửi
  không làm hỏng việc công bố.
- **Điểm chuyên cần** (mục 9b, thang 10) đi sang Moodle là số × 10 trên thang
  100, **chỉ khi giảng viên bấm gửi** — nó đổi sau mỗi buổi, nên không tự gửi.
  Nút ở trang **Tham gia & chuyên cần** chỉ gửi cột chuyên cần; nút **Gửi điểm
  cả lớp** gửi mọi cột, kể cả chuyên cần. Sinh viên chưa có buổi nào để ngồi
  nghe thì ô để trống, không phải 0. Giảng viên mở hoạt động chuyên cần từ
  Moodle thì vào thẳng trang Tham gia & chuyên cần.
- Mọi dữ liệu kết nối nằm trong các bảng `lti*`, **Security Rules chặn mọi
  client**; vé đăng nhập dùng một lần.

Trang: `/lti-launch`, `/lti/link`, `/teaching/[classId]/settings`. Mã:
`packages/core/src/lti/`.

## 15. Nền tảng và vận hành

- **Song ngữ Việt / Anh** toàn bộ, chuyển ngôn ngữ tức thì.
- **Giao diện kiểu LMS**: phông Be Vietnam Pro đóng gói theo app, đầu trang xanh,
  màu nhấn vàng cam, biểu tượng SVG tự vẽ, banner có hình minh hoạ (8 hình WebP,
  tạo lại bằng `scripts/illustrations/build.mjs`). Có test độ tương phản màu.
- Chạy được trên điện thoại (thanh menu dưới) — lớp học dùng điện thoại để theo
  buổi thuyết trình, đặt câu hỏi và chấm nhanh.
- Bàn phím đi hết được, mỗi trang khai báo ngôn ngữ cho trình đọc màn hình.
- **File không bao giờ công khai**: mọi byte đi qua route handler đã kiểm tư cách.
  Cố ý không dùng signed URL.
- Deploy lên Cloud Run, vùng `asia-southeast1`, dự án `casestudy1-509414`, giữ
  sẵn 1 máy chủ (`--min-instances 1`).
- **Sao lưu**: `scripts/setup-backups.sh` (chống xoá database, sao lưu hằng ngày
  giữ 14 tuần), `scripts/check-restore.sh` (khôi phục thử vào database phụ).
- **Giám sát**: `scripts/setup-monitoring.sh` (uptime check `/api/health` mỗi 5
  phút, cảnh báo qua email khi hỏng và khi lỗi 5xx tăng).
- **Hướng dẫn sử dụng** ba tài liệu Word (sinh viên, giảng viên, admin), dựng tự
  động từ ảnh chụp app chạy trên emulator với lớp mẫu: `scripts/guide/`.

---

## Chưa làm

Chưa duyệt, hoặc còn vướng:

- **Live Polling** trong buổi thuyết trình.
- **So sánh nhận xét AI với nhận xét giảng viên**.
- **Tập duyệt thuyết trình** (rehearsal).
- **Theo dõi mức đóng góp** của từng thành viên trong nhóm.
- **Chính sách vòng đời file** trên Cloud Storage (file cũ tự chuyển lớp lưu trữ).
- File kèm theo case **chưa đánh phiên bản theo từng phiên bản case**.
- Trình soạn khung đánh giá **chưa thêm / bớt được tiêu chí rubric** và chưa sửa
  được danh sách tài liệu phải nộp. Danh sách tài liệu mô hình được đọc đang cố
  định trong mã, chờ đúng cái cờ này.
- **Hồ sơ buổi thuyết trình chưa có bản cho đồ án** — bảng tổng hợp câu hỏi ở
  mục 9b đang làm việc đó.

## Còn phải thử thật trên production

Những việc code không tự chứng minh được — file thật vào bucket thật, điện thoại
thật, AI thật, điểm thật sang Moodle — gom thành một buổi **tổng duyệt** khoảng
45 phút trên một lớp thử: xem `docs/tong-duyet-production.md`. Trong đó có:

1. **Mô hình AI trả lời thật** lần đầu trên production.
2. **File thật đầu tiên được tải lên** bucket `casestudy1-509414-files`.
3. **Chấm và công bố bằng tài khoản giảng viên**, không phải admin: admin cố ý
   không có quyền chấm.
4. **Điểm sang Moodle** — nếu không có hoạt động Moodle thử, kiểm ở lần công bố
   thật đầu tiên.
