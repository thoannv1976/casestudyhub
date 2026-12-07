# Prompt deploy cho Claude Cowork — Đợt 3: bốc thăm, phòng thuyết trình, khán giả chấm

Kế hoạch: `docs/ke-hoach/2026-12-06-boc-tham-thuyet-trinh.md`, phần C, D, E. Production
hiện chạy `89d907f` / revision `casestudyhub-web-00034-mnn` (đợt 2).

Đợt này **có sửa Firestore rules** (thêm khối đóng `presentationDraws` — chỉ server đọc/ghi),
**không thêm index**, không đổi biến môi trường.

Copy toàn bộ phần trong khung dưới đây, dán vào Claude Cowork.

---

Bạn đang chạy trên máy của tôi và có Cloud Shell. Việc của bạn trong phiên này là **deploy và báo cáo** bản mới nhất của CaseStudy Hub.

**Giới hạn — đọc trước khi làm gì:**

- **Bạn KHÔNG sửa code, KHÔNG sửa script, KHÔNG sửa file cấu hình.** Gặp lỗi thì chép nguyên văn vào báo cáo cho tôi, để tôi chuyển về cho Claude Code sửa. Đừng "vá tạm" bất cứ thứ gì.
- **KHÔNG bấm "Bốc thăm", "Bốc lại", "Bắt đầu trình bày", "Mở chấm nhanh", "Mở chấm theo rubric"**, và cũng không bấm "Đổi khung", "Giao case cho cả lớp" ở bất kỳ lớp nào. Các nút đó ghi dữ liệu thật (một lần bốc thăm được ghi vào sổ kiểm toán vĩnh viễn) và là việc của tôi. Bạn chỉ nhìn.
- **KHÔNG nộp bài, KHÔNG chấm điểm, KHÔNG đặt câu hỏi, KHÔNG tạo tài khoản, KHÔNG đổi mật khẩu của ai.**
- **KHÔNG tự dán khóa API nào**, không đổi biến môi trường.
- **Đừng tự tạo bucket, đừng chạy `scripts/setup-firebase.sh`.**
- **KHÔNG dùng `SKIP_FIRESTORE=1`** — đợt này có rules mới, phải được đẩy lên.

**Các lệnh cần chạy, đúng thứ tự:**

```bash
cd ~/casestudyhub && git checkout main && git pull
git log --oneline -3          # dòng trên cùng phải là commit "Đợt 3: …"
npx --yes firebase-tools@latest login --no-localhost
bash scripts/deploy-cloudshell.sh
```

Dự án GCP `casestudy1-509414`, vùng `asia-southeast1`.

**Báo cáo lại cho tôi, nguyên văn:**

1. Commit đang deploy (`git log --oneline -1`) và revision Cloud Run mới. Lần trước là `89d907f` / `casestudyhub-web-00034-mnn`; lần này phải là commit "Đợt 3…" và revision số cao hơn. Nếu dòng trên cùng **không** phải commit "Đợt 3…" thì dừng và báo.
2. Kết quả `/api/health` — phải là `status: ok`.
3. Biến môi trường Cloud Run sau deploy: **`LTI_ENABLED` phải vẫn là `true`**, các biến `LTI_*` khác còn nguyên. Mất thì báo ngay, đừng tự đặt lại.
4. Firestore rules: lần này **phải thấy rules được tải lên** (`released rules` hoặc tương đương), **không phải** `already up to date`. Chép nguyên dòng đó.
5. Số index Firestore ở trạng thái READY phải **bằng** lần deploy trước.
6. Bất cứ dòng đỏ hay cảnh báo nào khác, chép nguyên văn.

## Kiểm sau khi deploy — chỉ nhìn, không bấm nút ghi

Đăng nhập https://casestudyhub.web.app bằng tài khoản giảng viên tôi đã có, vào lớp **ECOM OCT 2026** ở trang Giảng dạy.

1. Nếu lớp đã có case được giao: phải thấy thẻ mới **"Bốc thăm nhóm trình bày"**, ngay trên thẻ "Các buổi thuyết trình". Chép nguyên văn dòng **"Còn … nhóm chưa trình bày, trong đó … nhóm đã nộp đủ bài."** và hai cột **"Đã trình bày (…)"** / **"Còn chờ (…)"**. Xác nhận thấy nút **"Bốc thăm"** — **không bấm**. (Nếu lớp chưa giao case nào thì thẻ này không hiện — đó là đúng, chỉ cần báo lại.)
2. Mở trang **Hỏi–đáp** của lớp (link "Hỏi–đáp" trên đầu trang lớp): mỗi buổi đã diễn ra phải có link **"Ai chưa hỏi · AI xếp chủ đề →"**. Bấm vào link đó (chỉ mở trang, không bấm nút AI): trang phải mở được, có mục "Ai đã đặt câu hỏi". Nếu chưa có buổi nào thì báo "chưa có buổi".
3. Thẻ "Giao Case Study" và "Khung đánh giá và hạn nộp chung của lớp" vẫn mở bình thường.

Chỗ nào không chạy: chép nguyên văn màn hình hoặc thông báo lỗi, **đừng sửa**.

---

## Việc của chủ dự án sau khi deploy (không phải của Cowork)

**Trước buổi bốc thăm đầu tiên:** lớp đã ở khung "Lớp bốc thăm thuyết trình", đã bấm "Giao case cho
cả lớp", các nhóm đã nộp bài thuyết trình + link YouTube (thẻ "Giao Case Study" cho biết nhóm nào
còn thiếu gì).

**Trên lớp, mỗi buổi:**

1. Trang lớp → thẻ **"Bốc thăm nhóm trình bày"** → chọn **1 nhóm** hoặc **2 nhóm** → **Bốc thăm**.
   Chỉ bốc trong nhóm chưa trình bày và đã nộp đủ; tích "Bốc cả nhóm chưa nộp đủ" nếu muốn.
   Bấm **"Chiếu toàn màn hình"** để chiếu kết quả lên máy chiếu.
2. Nhóm vắng: **Bốc lại** → ghi lý do → xác nhận. Nhóm đó quay về danh sách chờ.
3. **Bắt đầu trình bày** → vào phòng. Cả lớp (trên điện thoại) thấy bài thuyết trình (link mở tab
   mới / PDF xem ngay / PPTX tải về) và **video YouTube phát ngay trong trang**.
4. Trong lúc trình bày: thẻ **"Ai chưa đặt câu hỏi"** trong phòng nêu tên từng bạn chưa hỏi; sinh
   viên chưa hỏi thấy lời nhắc màu vàng trên điện thoại.
5. Trình bày xong: bấm **"Mở chấm nhanh (1–10)"** — mỗi sinh viên chấm nhóm 1–10 và từng bạn
   trình bày 1–10 (được bỏ qua). Lựa chọn này cố định cho buổi đó. Kết thúc buổi thì cổng tự đóng.
6. Nhóm thứ hai: trong phòng có thẻ **"Nhóm tiếp theo"** → **Bắt đầu nhóm tiếp theo**.
7. Chấm điểm: trang chấm bài hiện điểm khán giả (đã bỏ điểm lệch) và điểm từng thành viên, ngay cạnh
   ô điểm của thầy. **Điểm cuối vẫn do thầy nhập**; điểm khán giả không tự cộng vào.
8. Sau khi thầy công bố điểm: nhóm thấy điểm khán giả trung bình, mỗi bạn thấy điểm khán giả chấm
   cho mình — không thấy ai chấm bao nhiêu.
9. Trang **Hỏi–đáp** → "Ai chưa hỏi · AI xếp chủ đề →" để AI gom câu hỏi theo chủ đề. Nhóm chỉ nộp
   link bài thuyết trình thì AI chỉ dựa vào tài liệu case (trang ghi rõ điều này).
