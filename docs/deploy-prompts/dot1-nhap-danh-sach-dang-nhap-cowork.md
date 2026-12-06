# Prompt deploy cho Claude Cowork — Đợt 1: nhập danh sách lớp, đăng nhập bằng MSSV, quên mật khẩu

Kế hoạch: `docs/ke-hoach/2026-12-06-boc-tham-thuyet-trinh.md`, phần A. Production
hiện chạy `6f4134d` / revision `casestudyhub-web-00032-58m`.

Copy toàn bộ phần trong khung dưới đây, dán vào Claude Cowork.

---

Bạn đang chạy trên máy của tôi và có Cloud Shell. Việc của bạn trong phiên này là **deploy và báo cáo** bản mới nhất của CaseStudy Hub.

**Giới hạn — đọc trước khi làm gì:**

- **Bạn KHÔNG sửa code, KHÔNG sửa script, KHÔNG sửa file cấu hình.** Gặp lỗi thì chép nguyên văn vào báo cáo cho tôi, để tôi chuyển về cho Claude Code sửa. Đừng "vá tạm" bất cứ thứ gì.
- **KHÔNG nhập danh sách lớp thật, KHÔNG tạo tài khoản, KHÔNG đổi mật khẩu của ai.** Việc nhập danh sách lớp ECOM OCT 2026 là của tôi. Bạn chỉ được bấm **Xem trước** (không ghi gì), không bao giờ bấm **Nhập**.
- **KHÔNG tự dán khóa API nào**, không đổi biến môi trường.
- **Đừng tự tạo bucket, đừng chạy `scripts/setup-firebase.sh`.**
- **KHÔNG dùng `SKIP_FIRESTORE=1`.**

**Các lệnh cần chạy, đúng thứ tự:**

```bash
cd ~/casestudyhub && git checkout main && git pull
git log --oneline -3          # dòng trên cùng phải là commit "Đợt 1: nhập danh sách lớp…"
npx --yes firebase-tools@latest login --no-localhost
bash scripts/deploy-cloudshell.sh
```

Dự án GCP `casestudy1-509414`, vùng `asia-southeast1`.

**Báo cáo lại cho tôi, nguyên văn:**

1. Commit đang deploy (`git log --oneline -1`) và revision Cloud Run mới. Lần trước là `6f4134d` / `casestudyhub-web-00032-58m`; lần này phải là commit "Đợt 1…" và revision số cao hơn. Nếu dòng trên cùng **không** phải commit "Đợt 1…" thì dừng và báo.
2. Kết quả `/api/health` — phải là `status: ok` kèm revision mới.
3. Biến môi trường Cloud Run sau deploy: **`LTI_ENABLED` phải vẫn là `true`**, và các biến `LTI_*` khác phải còn nguyên. Nếu mất thì báo ngay — sinh viên sẽ không vào được từ Moodle. Đừng tự đặt lại.
4. Số index Firestore ở trạng thái READY. Đợt này **không thêm index nào**, nên con số phải bằng lần deploy trước. Tụt xuống thì báo.
5. Firestore rules: đợt này không sửa rules, nên dòng `already up to date, skipping upload` là đúng.
6. Bất cứ dòng đỏ hay cảnh báo nào khác, chép nguyên văn.

## Kiểm sau khi deploy

Mở https://casestudyhub.web.app — không cần đăng nhập cho việc 1 và 2.

**1. Trang đăng nhập.** Với mỗi điểm chỉ cần trả lời **thấy** hay **không thấy**:

- Ô đầu tiên ghi **"Email hoặc mã sinh viên"** (bản tiếng Anh: "E-mail or student ID").
- Dưới nút Đăng nhập có link **"Quên mật khẩu?"**.
- Gõ một mã sinh viên bịa, ví dụ `KHONGCO999`, và mật khẩu bất kỳ → phải báo **"Email hoặc mật khẩu không đúng"**, không phải lỗi hệ thống.

**2. Trang quên mật khẩu.** Bấm "Quên mật khẩu?", gõ **`KHONGCO999`** (mã không tồn tại — đừng gõ mã hay email của người thật), bấm gửi. Phải hiện câu bắt đầu bằng **"Nếu có tài khoản khớp…"**. Không có thư nào được gửi đi vì tài khoản không tồn tại.

**3. Ô nhập danh sách lớp — CHỈ xem trước.** Đăng nhập bằng tài khoản giảng viên tôi đã có, vào lớp **ECOM OCT 2026** ở trang Giảng dạy. Trong thẻ danh sách sinh viên phải thấy khung **"Nhập danh sách lớp"** có ô dán, nút chọn file, ô tích "Tạo tài khoản…" và nút **Xem trước**. Dán đúng hai dòng sau (cách nhau bằng phím Tab hoặc dấu phẩy):

```
MSSV,Họ tên,Email,Nhóm
KIEMTRA001,Kiem Tra Mot,kiemtra001@example.invalid,1
```

Bấm **Xem trước** và chép lại nguyên văn phần kết quả (phải có dòng "Xem trước — chưa ghi gì", "Tài khoản: 1 tạo mới…"). **Sau đó KHÔNG bấm nút "Nhập 1 sinh viên"** — xoá ô dán đi là xong.

Chỗ nào không chạy: chép nguyên văn màn hình hoặc thông báo lỗi, **đừng sửa**.

---
