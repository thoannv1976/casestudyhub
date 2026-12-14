# Kế hoạch 14/12/2026 — Bốc thăm sinh viên trả lời câu hỏi của lớp

Trạng thái: **đã duyệt 14/12/2026 ("Duyệt, làm đi") theo cả năm phương án khuyên dùng — đã làm xong**.

## Yêu cầu

Sau khi nhóm trình bày, lớp đã đặt câu hỏi và chấm điểm trên app, nhưng nhiều
sinh viên vẫn chưa thật sự nghe bài. Thêm chức năng:

- bốc thăm ngẫu nhiên **một sinh viên** của lớp, và
- bốc thăm ngẫu nhiên **một câu hỏi** trong các câu lớp đã đặt cho case đó,

để sinh viên được gọi trả lời ngay tại lớp. Mục đích: ai cũng có thể bị gọi,
nên ai cũng phải nghe nhóm trình bày.

## App hiện có gì (đã kiểm tra code)

| Việc               | Hiện có                                                                                                                                                    | Thiếu                                          |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Bốc thăm ở server  | Bốc **nhóm** trình bày (`packages/core/src/sessions/draw.ts`): `crypto.randomInt`, mỗi lần bốc là một bản ghi, bốc lại phải có lý do, chiếu toàn màn hình. | Không bốc được **sinh viên** hay **câu hỏi**.  |
| Câu hỏi của buổi   | Mỗi câu gắn với buổi và với case (`caseStudyId`), nên có cả kho câu hỏi của case qua các khoá. Tên người hỏi được ẩn ở server.                             | —                                              |
| Phòng thuyết trình | Điện thoại sinh viên tự cập nhật mỗi 10 giây qua `/api/sessions/[id]/room`.                                                                                | Không có chỗ hiện "ai đang được gọi, câu nào". |
| Chuyên cần         | Điểm /10 tính từ việc **có hỏi** và **có chấm** mỗi buổi ngồi nghe, cộng thưởng câu hỏi hay.                                                               | Không ghi nhận việc được gọi và trả lời.       |

## Sẽ làm

### A. Giảng viên bốc thăm trong phòng thuyết trình

- Trong phòng của một buổi (case study hoặc đồ án), giảng viên có thẻ mới **"Gọi
  sinh viên trả lời"**, dùng được khi buổi đang diễn ra, kể cả phần hỏi đáp và
  chấm. Admin cũng dùng được, như đồng hồ buổi.
- Bấm **Bốc thăm** → máy chủ bốc **một sinh viên và một câu hỏi** cùng lúc.
  Kết quả hiện chữ to, có nút **chiếu toàn màn hình**, giống bốc thăm nhóm.
- **Ai được bốc:** sinh viên đang ở trong lớp, **trừ** thành viên nhóm đang
  trình bày và những bạn đã được gọi trong buổi này (xem quyết định 4 về ưu
  tiên công bằng).
- **Câu nào được bốc:** câu hỏi của buổi này, **trừ** câu do chính sinh viên đó
  đặt và câu đã được bốc trong buổi. Hết câu thì lấy từ kho câu hỏi các khoá
  trước của case, có ghi rõ "câu hỏi khoá trước" (xem quyết định 1 và 2).
- Tên người đặt câu hỏi **không bao giờ** hiện, đúng quy tắc ẩn danh hiện nay.

### B. Ghi nhận kết quả

Sau khi sinh viên trả lời miệng, giảng viên bấm một trong bốn nút:

| Nút                     | Nghĩa                                                               |
| ----------------------- | ------------------------------------------------------------------- |
| **Trả lời tốt**         | Trả lời đúng ý, cho thấy có nghe bài                                |
| **Trả lời được**        | Trả lời ở mức chấp nhận được                                        |
| **Chưa trả lời được**   | Có mặt nhưng không trả lời được                                     |
| **Vắng — gọi bạn khác** | Không có mặt: ghi "vắng", **bốc ngay bạn khác, giữ nguyên câu hỏi** |

- Có thêm nút **Đổi câu hỏi** (giữ người, bốc câu khác), dùng khi câu bốc được
  không phù hợp. Lý do đổi là tuỳ chọn.
- Có ô **ghi chú ngắn** tuỳ chọn, chỉ giảng viên đọc được.
- Một buổi bốc được nhiều lượt. Danh sách các lượt đã gọi trong buổi hiện ngay
  dưới thẻ.
- Mỗi lần bốc, đổi và chấm đều có bản ghi riêng và một dòng trong sổ kiểm toán,
  như bốc thăm nhóm, để không ai nói được là lượt bốc bị chọn sẵn.
- **Một lúc chỉ có một lượt đang mở** trong một buổi: bấm Bốc thăm hai lần liền
  không tạo ra hai lượt. Phải chấm hoặc huỷ lượt đang mở trước khi bốc lượt mới.

### C. Cả lớp thấy trên điện thoại

- Trong phòng thuyết trình, mọi sinh viên thấy thẻ **"Đang gọi: <tên bạn> —
  Câu hỏi: …"**, tự cập nhật trong vòng 10 giây như các phần khác của phòng.
- Sinh viên được gọi thấy thẻ nổi bật **"Bạn được gọi trả lời"**.
- **Kết quả chấm** (tốt / được / chưa được / vắng) và ghi chú: chỉ giảng viên và
  chính sinh viên đó thấy, không hiện cho cả lớp.

### D. Chuyên cần

- Trang **Tham gia & chuyên cần** thêm cột: số lần được gọi, kết quả từng lần
  (ví dụ "2 lần: Tốt, Vắng"). Có trong file CSV. Sinh viên thấy dòng của mình ở
  trang lớp như hiện nay.
- Cách tính điểm chuyên cần: xem quyết định 3.
- Điểm chuyên cần sang Moodle vẫn đi theo nút **gửi** sẵn có, không tự gửi.

## Cần thầy quyết định

1. **Bốc câu hỏi từ đâu?**
   - (khuyên dùng) Câu hỏi **của buổi này**. Buổi không có câu nào trên app (ví
     dụ lớp hỏi qua ClassInteract), hoặc đã dùng hết, thì lấy **kho câu hỏi các
     khoá trước của case**, có ghi rõ "câu hỏi khoá trước". Buổi đồ án không có
     kho, nên chỉ dùng câu của buổi.
   - Hoặc chỉ câu của buổi này; hết câu thì báo hết.
2. **Có bốc cả câu nhóm đã trả lời không?**
   - (khuyên dùng) **Có**, và khi bốc có ô tích **"Chỉ câu chưa trả lời"**.
     Mặc định là bốc mọi câu: sinh viên đã nghe nhóm trả lời thì nhắc lại được,
     và đó chính là thứ muốn kiểm tra.
   - Hoặc chỉ bốc câu chưa được trả lời. Khó hơn, gần với đi thi.
3. **Có tính vào điểm chuyên cần không?**
   - (khuyên dùng) **Có, chỉ cộng không trừ**: "Trả lời tốt" được cộng thưởng
     **0,5** mỗi lần (giảng viên chỉnh 0–2 trong cài đặt lớp; đặt 0 là không
     tính), vẫn tối đa 10 điểm. "Chưa trả lời được" và "Vắng" **không trừ**: việc
     vắng đã làm thiếu phần hỏi và chấm của buổi đó, trừ thêm thì sinh viên sợ
     bị gọi hơn là chịu nghe.
   - Hoặc chỉ ghi nhận để giảng viên tham khảo, không đổi điểm.
   - Hoặc thêm một trọng số thứ ba "trả lời khi được gọi" vào công thức, có trừ
     điểm khi vắng.
4. **Bốc ngẫu nhiên hoàn toàn hay ưu tiên công bằng?**
   - (khuyên dùng) **Ưu tiên công bằng**: chỉ bốc trong số các bạn **được gọi ít
     lần nhất trong lớp từ đầu kỳ**. Ai cũng được gọi một lần rồi mới có người bị
     gọi lần hai. Vẫn là ngẫu nhiên trong nhóm đó, nên không ai đoán trước được
     mình bị gọi lúc nào.
   - Hoặc ngẫu nhiên hoàn toàn trong buổi: có bạn bị gọi nhiều lần trong kỳ, có
     bạn không lần nào.
5. **Hiện tên sinh viên được gọi cho cả lớp trên điện thoại?**
   - (khuyên dùng) **Có**: đằng nào cũng gọi tên trên lớp, và thấy tên bạn mình
     trên điện thoại là thứ làm cả lớp chú ý. Kết quả chấm thì không hiện.
   - Hoặc chỉ hiện trên màn chiếu của giảng viên.

## Không làm (và vì sao)

- **Không ghi câu trả lời miệng thành câu trả lời của câu hỏi.** Câu trả lời
  chính thức vẫn là của nhóm hoặc giảng viên chốt; lượt gọi chỉ ghi kết quả.
- **AI không chấm câu trả lời của sinh viên được gọi**, theo nguyên tắc "AI đề
  xuất, con người quyết định".
- **Không bốc trong trình duyệt.** Bốc ở máy chủ, như bốc thăm nhóm: một lượt
  bốc do trang của giảng viên tự tính thì bấm lại được tới khi ra "đúng người".
- **Không gửi thông báo** vào hộp thông báo hay điện thoại: lượt gọi chỉ có ý
  nghĩa trong vài phút trên lớp, thông báo đến sau thì vô ích.
- **Không cập nhật hướng dẫn sử dụng** (bản Word) lần này, như các đợt trước —
  làm một lần sau.
- **Không đụng lớp ECOM OCT 2026 thật** khi kiểm thử: chỉ xem, không bấm.

## Cách làm và kiểm chứng

- **Dữ liệu:** bảng mới `answerCalls`, mỗi lượt gọi một bản ghi: buổi, lớp, sinh
  viên, câu hỏi, câu lấy từ buổi hay từ kho, ai bốc, lúc nào, số người và số câu
  trong lượt bốc, các lần đổi người / đổi câu kèm lý do, kết quả, ghi chú.
  Security Rules **đóng với mọi client** (như `presentationDraws`); mọi thứ đi
  qua API đã kiểm quyền.
- **Phần logic thuần** (ai vào danh sách bốc, câu nào vào danh sách, ưu tiên công
  bằng, cộng thưởng chuyên cần) viết riêng trong `packages/shared`, để test
  được mà không cần database.
- **Không cần index Firestore mới**: chỉ truy vấn theo một trường (`sessionId`
  hoặc `classId`), sắp xếp trong bộ nhớ. Lúc làm mà phát hiện truy vấn nhiều điều
  kiện thì thêm vào `firestore.indexes.json`.
- **Mọi chữ hiển thị là khoá i18n**, có đủ tiếng Việt và tiếng Anh.
- **Test ở cả bốn lớp:**
  - unit: danh sách bốc loại đúng người (nhóm trình bày, đã gọi, chính người
    hỏi), ưu tiên công bằng, chuyển sang kho khoá trước khi hết câu, cộng
    thưởng không vượt 10;
  - emulator: client không đọc / ghi được `answerCalls`; bấm bốc hai lần cùng
    lúc chỉ ra một lượt; sinh viên không xem được kết quả của bạn khác;
  - e2e: giảng viên bốc → điện thoại sinh viên thấy tên và câu → chấm "Tốt" →
    cột mới ở trang chuyên cần; "Vắng" thì bốc bạn khác với cùng câu;
  - image: job CI build container như mọi lần.
- Xong thì: `npm run check`, `npm run test:rules`, `npm run test:e2e` → commit →
  đưa lên `main` → viết prompt deploy cho Cowork kèm việc cần kiểm tra sau khi
  deploy.

## Bổ sung khi làm (14/12/2026)

- **Huỷ lượt** có trạng thái riêng ("đã huỷ"): không tính cho ai, không tính vào
  ưu tiên công bằng. **Vắng** cũng không tính vào ưu tiên công bằng: bạn vắng
  chưa được nghe, nên vẫn đứng đầu hàng ở buổi sau.
- Giảng viên **sửa được kết quả** đã chấm (ví dụ bấm nhầm "Trả lời được"); mỗi
  lần sửa vào sổ kiểm toán. Lượt đã vắng hoặc đã huỷ thì không chấm được.
- Khi bạn vắng và bạn được gọi tiếp lại chính là người đặt câu hỏi đó, app bốc
  câu khác cho bạn này.
- **MSSV** của bạn được gọi chỉ gửi cho giảng viên; điện thoại các bạn khác chỉ
  nhận tên (tên được đọc trên lớp, MSSV thì không cần).
- Sửa kèm: test Security Rules đọc cổng emulator từ biến môi trường
  (`FIRESTORE_EMULATOR_HOST`) thay vì ghi cứng 8080, để chạy được trên máy có
  Docker chiếm cổng 8080. CI không đổi.
