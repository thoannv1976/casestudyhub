# Prompt deploy cho Claude Cowork — Đợt 2: nộp bài cho lớp bốc thăm

Kế hoạch: `docs/ke-hoach/2026-12-06-boc-tham-thuyet-trinh.md`, phần B. Production
hiện chạy `b912861` / revision `casestudyhub-web-00033-pch` (đợt 1).

Đợt này **không thêm index, không sửa Firestore rules**, không đổi biến môi trường.

Copy toàn bộ phần trong khung dưới đây, dán vào Claude Cowork.

---

Bạn đang chạy trên máy của tôi và có Cloud Shell. Việc của bạn trong phiên này là **deploy và báo cáo** bản mới nhất của CaseStudy Hub.

**Giới hạn — đọc trước khi làm gì:**

- **Bạn KHÔNG sửa code, KHÔNG sửa script, KHÔNG sửa file cấu hình.** Gặp lỗi thì chép nguyên văn vào báo cáo cho tôi, để tôi chuyển về cho Claude Code sửa. Đừng "vá tạm" bất cứ thứ gì.
- **KHÔNG bấm "Đổi khung", KHÔNG bấm "Giao case cho cả lớp"** ở bất kỳ lớp nào. Hai nút đó ghi dữ liệu thật và là việc của tôi. Bạn chỉ nhìn.
- **KHÔNG nộp bài, KHÔNG tạo tài khoản, KHÔNG đổi mật khẩu của ai.**
- **KHÔNG tự dán khóa API nào**, không đổi biến môi trường.
- **Đừng tự tạo bucket, đừng chạy `scripts/setup-firebase.sh`.**
- **KHÔNG dùng `SKIP_FIRESTORE=1`.**

**Các lệnh cần chạy, đúng thứ tự:**

```bash
cd ~/casestudyhub && git checkout main && git pull
git log --oneline -3          # dòng trên cùng phải là commit "Đợt 2: …"
npx --yes firebase-tools@latest login --no-localhost
bash scripts/deploy-cloudshell.sh
```

Dự án GCP `casestudy1-509414`, vùng `asia-southeast1`.

**Báo cáo lại cho tôi, nguyên văn:**

1. Commit đang deploy (`git log --oneline -1`) và revision Cloud Run mới. Lần trước là `b912861` / `casestudyhub-web-00033-pch`; lần này phải là commit "Đợt 2…" và revision số cao hơn. Nếu dòng trên cùng **không** phải commit "Đợt 2…" thì dừng và báo.
2. Kết quả `/api/health` — phải là `status: ok`.
3. Biến môi trường Cloud Run sau deploy: **`LTI_ENABLED` phải vẫn là `true`**, các biến `LTI_*` khác còn nguyên. Mất thì báo ngay, đừng tự đặt lại.
4. Số index Firestore ở trạng thái READY phải **bằng** lần deploy trước.
5. Firestore rules: dòng `already up to date, skipping upload` là đúng.
6. Bất cứ dòng đỏ hay cảnh báo nào khác, chép nguyên văn.

## Kiểm sau khi deploy — chỉ nhìn, không bấm nút ghi

Đăng nhập https://casestudyhub.web.app bằng tài khoản giảng viên tôi đã có, vào lớp **ECOM OCT 2026** ở trang Giảng dạy.

1. Phải thấy thẻ mới **"Khung đánh giá và hạn nộp chung của lớp"**, ngay trên thẻ "Giao Case Study". Trong thẻ:
   - dòng **"Lớp đang dùng: …"** và **"Mỗi nhóm phải nộp: …"** — chép nguyên văn hai dòng này;
   - ô chọn **"Đổi sang khung"**: mở ra xem, chép tên các khung có trong danh sách (phải có một khung tên bắt đầu bằng **"Lớp bốc thăm thuyết trình"**). **Đừng bấm "Đổi khung".**
   - dòng **"x/y nhóm đã chọn case"** — chép nguyên văn.
   - ô **"Hạn nộp chung"** và nút **"Giao case cho cả lớp"** — chỉ xác nhận thấy, **không bấm**.
2. Thẻ "Giao Case Study" vẫn mở ra bình thường, không có lỗi.

Chỗ nào không chạy: chép nguyên văn màn hình hoặc thông báo lỗi, **đừng sửa**.

---

## Việc của chủ dự án sau khi deploy (không phải của Cowork)

1. Lớp ECOM OCT 2026 → thẻ "Khung đánh giá…" → chọn **"Lớp bốc thăm thuyết trình…"** → **Đổi khung**.
   Chỉ đổi được khi lớp **chưa giao case nào**.
2. Khi các nhóm đã có case (nhóm tự chọn, hoặc thầy nhập cột Case trong danh sách lớp) →
   đặt **Hạn nộp chung** → **Giao case cho cả lớp**. Nhóm nào chọn case muộn: bấm lại, app chỉ
   giao thêm cho nhóm mới, không giao trùng. Đổi hạn nộp chung cũng bằng cách bấm lại với hạn mới.
3. Sinh viên vào lớp sẽ thấy hai mục bắt buộc: **Bài thuyết trình** (tải file PPT/PPTX/PDF lên,
   hoặc dán link Google Slides/Canva) và **Video thuyết trình** (chỉ nhận link YouTube).
