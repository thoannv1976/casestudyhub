# Kế hoạch 07/12/2026 — Đề xuất nâng cấp sau đợt bốc thăm

Trạng thái: **đã duyệt 07/12/2026** với mọi đề xuất mặc định. Đợt 4 (nhóm A) đang làm:

- A1, A2: `scripts/setup-backups.sh`, `scripts/check-restore.sh`, `scripts/setup-monitoring.sh`.
  Thêm vào A1: bật **chống xoá database** (miễn phí). Rà production 07/12 xác nhận: chưa có lịch
  sao lưu, chưa bật chống xoá, chưa có uptime check.
- A3: biên bản `docs/tong-duyet-production.md` — chủ dự án làm (cần đăng nhập và điện thoại thật).
- A4: test trượt vì bấm "Đăng nhập" trước khi trang tải xong hoá ra là **lỗi thật**: lúc đó trình
  duyệt tự gửi form bằng GET và **mật khẩu hiện trên thanh địa chỉ** (lưu vào lịch sử, log). Đã
  sửa: bốn form đăng nhập / đăng ký / đổi mật khẩu / quên mật khẩu chỉ bấm được khi trang đã sẵn
  sàng, và gửi bằng POST.

## Bối cảnh

Ba đợt của kế hoạch 06/12 đã lên production (revision `casestudyhub-web-00035-8sf`): nhập
danh sách lớp, đăng nhập bằng MSSV, nộp bài cho lớp bốc thăm, bốc thăm, phòng thuyết trình có
video YouTube, khán giả chấm nhanh, AI xếp câu hỏi theo chủ đề.

Từ giờ lớp ECOM OCT 2026 sẽ dùng app **hằng tuần, trước cả lớp, với điểm thật**. Rà lại toàn bộ
app, chỗ yếu nhất không còn là thiếu tính năng mà là **vận hành**:

| Rủi ro                                                                                       | Hiện trạng                                                                                    |
| -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Mất dữ liệu (xoá nhầm, lỗi ghi) — điểm, câu hỏi, phiếu chấm của cả học kỳ                    | **Chưa thấy cấu hình sao lưu Firestore** trong repo hay tài liệu                              |
| App lỗi giữa buổi học mà không ai biết cho tới khi sinh viên báo                             | Không có cảnh báo; chỉ có trang `/api/health`                                                 |
| Luồng đợt 1–3 chưa một lần chạy thật trọn vẹn trên production (nộp file thật, điểm → Moodle) | Tài liệu `06-chuc-nang-da-build.md` còn ghi "Còn phải thử thật trên production"               |
| Deploy phụ thuộc Cowork hoặc Claude chạy tay                                                 | `deploy.yml` trên GitHub đỏ mọi lần đẩy vì chưa cấu hình quyền (Workload Identity Federation) |

Vì vậy kế hoạch xếp **vận hành an toàn lên trước**, rồi mới tới tính năng trên lớp và AI.

## Bốn nhóm đề xuất

Mức công: **nhỏ** = vài giờ, **vừa** = khoảng một ngày, **lớn** = vài ngày. Đều gồm viết test và
chạy đủ bốn lớp kiểm chứng.

### Nhóm A — Vận hành an toàn (nên làm trước buổi bốc thăm đầu tiên)

**A1. Sao lưu Firestore hằng ngày, giữ 14 tuần** (nhỏ). Dùng lịch sao lưu có sẵn của Firestore
(không viết code), cộng một lần **thử khôi phục** vào một database phụ để chắc bản sao lưu đọc
được. Chi phí lưu trữ không đáng kể với lượng dữ liệu một lớp. Ghi cách khôi phục vào tài liệu.

**A2. Cảnh báo khi app lỗi** (nhỏ). Uptime check gọi `/api/health` mỗi 5 phút, và cảnh báo khi
tỉ lệ lỗi 5xx tăng — gửi email cho anh. Nằm trong hạn mức miễn phí của Cloud Monitoring.

**A3. Buổi tổng duyệt trên production** (vừa). Trước buổi học thật, chạy trọn một vòng trên
một **lớp thử** riêng (không đụng ECOM OCT): import 3 sinh viên thử → nộp file PDF thật + link
YouTube → bốc thăm → phòng thuyết trình trên điện thoại → hỏi, chấm nhanh → chấm, công bố →
**điểm sang Moodle** → lưu trữ lớp thử. Kết quả ghi thành biên bản; lỗi tìm được sửa ngay. Đây
là cách duy nhất chứng minh bucket file, AI và đường điểm sang Moodle chạy thật.

**A4. Ổn định bộ test E2E** (nhỏ). Hai test thỉnh thoảng trượt vì bấm trước khi trang tải xong
(một chỗ đã sửa trong đợt 3). Test chập chờn làm mất lòng tin vào dấu xanh — đúng thứ chặn lỗi
lên production.

### Nhóm B — Trên lớp

**B1. Màn hình chiếu** (vừa). Một trang riêng cho máy chiếu, không có nút điều khiển: kết quả
bốc thăm chữ to → khi bắt đầu thì chuyển sang tên nhóm, case, đồng hồ to, **mã QR dẫn thẳng vào
phòng thuyết trình**, và hai con số "đã hỏi x/y", "đã chấm x/y" tự cập nhật. Hiện giờ anh chiếu
chính trang quản lý (có nút, có tên người chưa hỏi), và sinh viên phải tự tìm phòng trên điện
thoại.

**B2. Báo cho nhóm khi được bốc** (nhỏ). Thông báo trong app và dòng trên dashboard của thành
viên: "Nhóm bạn được bốc trình bày thứ 1 hôm nay". Bốc lại thì báo nhóm bị rút ra.

**B3. Đánh dấu phiếu chấm bất thường** (vừa). Cho giảng viên thấy những phiếu đáng ngờ: chấm mọi
nhóm cùng một điểm, chấm lệch hẳn so với cả lớp ở nhiều buổi, hay luôn cho nhóm "đối thủ" điểm
thấp nhất. Chỉ **đánh dấu để anh xem**; không tự loại phiếu nào (đã có bỏ 10% điểm lệch).

**B4. Báo cáo cuối kỳ đủ cột** (nhỏ). File Excel báo cáo lớp thêm: điểm khán giả của nhóm và
của từng thành viên, số câu hỏi đã đặt, số buổi đã chấm, chuyên cần. Một file để anh tổng kết
học phần.

### Nhóm C — AI (chỉ đề xuất, giảng viên quyết — như mọi phần AI hiện có)

**C1. AI xem video YouTube của nhóm** (vừa). Gemini đọc được video YouTube công khai. Trước giờ
học, anh bấm cho từng nhóm: AI tóm tắt nội dung video, nhận xét theo đúng rubric **kèm mốc thời
gian** (ví dụ "phút 4:10 — số liệu không có nguồn"), và gợi ý 3–5 câu hỏi để hỏi nhóm. Không chạm
vào điểm. Ước chi phí dưới 2.000đ cho một video 10 phút với Gemini 2.5 Flash — sẽ đo thật trên
một video trước khi mở cho cả lớp. Cần thử trước rằng Vertex AI nhận link YouTube trong vùng đang
dùng; nếu không, báo lại anh trước khi làm tiếp.

**C2. AI đọc được link Google Slides** (vừa). Hiện AI chỉ đọc file, nên nhóm nộp link Google
Slides thì AI chỉ dựa vào tài liệu case. Nếu link được chia sẻ "ai có link đều xem được", server
tải bản PDF của bài đó để AI đọc. Chỉ nhận đúng địa chỉ `docs.google.com/presentation`, giới hạn
dung lượng — không tải địa chỉ tuỳ ý (tránh lỗ hổng cho server đi tải link lạ). Canva không có
đường xuất PDF công khai, nên vẫn khuyên nhóm nộp thêm PDF.

**C3. AI gợi ý "câu hỏi hay"** (nhỏ). Trên trang câu hỏi của từng buổi, AI đánh dấu gợi ý 3–5
câu hỏi sắc nhất; anh bấm xác nhận mới thành "câu hỏi nổi bật" (đang được tính vào chuyên cần).

### Nhóm D — Hạ tầng (làm lúc nào cũng được)

**D1. Deploy từ GitHub** (vừa, cần anh chạy một lệnh cấp quyền). Cấu hình Workload Identity
Federation để `deploy.yml` chạy được: CI xanh trên `main` → deploy (tự động, hoặc anh bấm nút
"Run workflow" trên GitHub — anh chọn ở mục quyết định). Hết phụ thuộc Cowork/Claude, hết dấu X
đỏ mỗi lần đẩy. Giữ nguyên các bước bảo vệ hiện có: không đẩy env thiếu `LTI_*`, rules đẩy cùng.

**D2. Vòng đời file** (nhỏ). File nộp quá 180 ngày tự chuyển sang lớp lưu trữ rẻ hơn (Nearline);
không xoá gì. Nằm trong danh sách "Chưa làm" từ trước.

## Không làm, vì sao

- **Không hiện file PPTX ngay trong trang.** Phải chạy LibreOffice chuyển đổi trên server: image
  nặng thêm vài trăm MB, thêm một dịch vụ phải giữ. Cách rẻ hơn đã có: khuyên nhóm nộp PDF hoặc
  link Google Slides (C2 làm cho AI đọc được loại link này).
- **Không làm "Live Polling" riêng.** Lớp đã dùng ClassInteract cho tương tác trực tiếp (link ở
  phòng thuyết trình); làm lại trong app là trùng việc.
- **Không bật xác thực hai lớp (MFA) lúc này.** Cần nâng Firebase Auth lên Identity Platform, đổi
  cách đăng nhập của cả giảng viên lẫn admin. Đáng làm khi có nhiều giảng viên hơn; với một admin
  hiện nay, mật khẩu mạnh và cảnh báo (A2) là đủ.
- **Không tự cộng điểm khán giả hay điểm AI vào điểm cuối** — giữ nguyên tắc người quyết điểm là
  giảng viên.
- **Không làm app di động riêng.** Bản web đã chạy trên điện thoại và có test kích thước màn hình
  360px.

## Cần anh quyết trước khi làm

1. **Chọn mục.** Đề xuất: làm cả nhóm A và B; nhóm C làm C1 trước (thử 1 video), C2 và C3 sau;
   nhóm D khi anh rảnh chạy lệnh cấp quyền.
2. **Buổi bốc thăm đầu tiên là ngày nào?** Nhóm A (nhất là A3 tổng duyệt) phải xong trước ngày đó.
3. **A3 tổng duyệt**: anh đồng ý tạo **một lớp thử và 3 tài khoản sinh viên thử trên production**
   (lưu trữ lớp sau khi xong, không xoá)? Điểm thử sẽ sang Moodle — cần một **hoạt động Moodle
   thử** trong một khoá không phải khoá 33, hoặc anh chấp nhận chỉ kiểm đến bước Hub nhận điểm.
4. **D1 deploy**: tự động mỗi lần `main` xanh, hay chỉ khi anh bấm nút trên GitHub? Đề xuất:
   **bấm nút** — giữa học kỳ, deploy nên là việc có chủ ý.
5. **C1 AI xem video**: anh bấm cho từng nhóm (đề xuất — kiểm soát chi phí), hay tự chạy cho mọi
   nhóm khi hết hạn nộp?
6. **A2 cảnh báo** gửi về email nào? (Đề xuất: email tài khoản quản trị hiện tại.)

## Thứ tự, kiểm chứng, deploy

| Đợt | Nội dung                   | Lý do thứ tự                                           |
| --- | -------------------------- | ------------------------------------------------------ |
| 4   | A1, A2, A3, A4             | Dữ liệu điểm thật bắt đầu có từ buổi bốc thăm đầu tiên |
| 5   | B1, B2, B3, B4             | Dùng ngay trên lớp từ buổi thứ hai                     |
| 6   | C1 (thử 1 video) → C2 → C3 | Phụ thuộc đo chi phí và thử Vertex AI                  |
| 7   | D1, D2                     | Cần anh chạy lệnh cấp quyền; không gấp                 |

Mỗi đợt như cũ: viết test (unit, emulator, E2E), chạy `npm run check`, `npm run test:rules`,
`npm run test:e2e`; đưa lên `main`; viết prompt deploy cho Cowork, hoặc Claude deploy khi anh
bảo. A1, A2, D2 là cấu hình Google Cloud chứ không phải code: Claude viết sẵn lệnh vào
`scripts/`, chạy khi anh đồng ý (hoặc anh chạy nếu lệnh cần quyền cấp IAM).
