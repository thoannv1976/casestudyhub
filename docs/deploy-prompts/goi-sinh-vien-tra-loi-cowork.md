# Prompt deploy cho Claude Cowork — Gọi sinh viên trả lời câu hỏi của lớp

Kế hoạch: `docs/ke-hoach/2026-12-14-goi-sinh-vien-tra-loi.md`. Production hiện chạy `576f047`
(revision `casestudyhub-web-00044-h75`, deploy ngày 08/12).

Đợt này **có sửa Firestore rules** (thêm khối đóng `answerCalls` — chỉ server đọc/ghi),
**không thêm index**, không đổi biến môi trường.

Copy toàn bộ phần trong khung dưới đây, dán vào Claude Cowork.

---

Bạn đang chạy trên máy của tôi và có Cloud Shell. Việc của bạn trong phiên này là **deploy và báo cáo** bản mới nhất của CaseStudy Hub.

**Giới hạn — đọc trước khi làm gì:**

- **Bạn KHÔNG sửa code, KHÔNG sửa script, KHÔNG sửa file cấu hình.** Gặp lỗi thì chép nguyên văn vào báo cáo cho tôi, để tôi chuyển về cho Claude Code sửa. Đừng "vá tạm" bất cứ thứ gì.
- **KHÔNG bấm "Bốc thăm sinh viên"**, "Trả lời tốt", "Trả lời được", "Chưa trả lời được", "Vắng — gọi bạn khác", "Đổi câu hỏi", "Huỷ lượt này", và cũng không bấm "Bốc thăm", "Bắt đầu trình bày", "Mở chấm" ở bất kỳ lớp nào. Mỗi lượt gọi được ghi vào sổ kiểm toán vĩnh viễn và tính vào điểm chuyên cần của sinh viên thật. Bạn chỉ nhìn.
- **KHÔNG lưu** ô "Thưởng mỗi lần được gọi trả lời tốt" hay bất kỳ ô cài đặt chuyên cần nào.
- **KHÔNG nộp bài, KHÔNG chấm điểm, KHÔNG đặt câu hỏi, KHÔNG tạo tài khoản, KHÔNG đổi mật khẩu của ai.**
- **KHÔNG tự dán khóa API nào**, không đổi biến môi trường.
- **KHÔNG dùng `SKIP_FIRESTORE=1`** — đợt này có rules mới, phải được đẩy lên.

**Các lệnh cần chạy, đúng thứ tự:**

```bash
cd ~/casestudyhub && git checkout main && git pull
git log --oneline -4          # trong 4 dòng này phải có "Thanh menu dưới điện thoại…" và "Gọi sinh viên trả lời câu hỏi của lớp…"
npx --yes firebase-tools@latest login --no-localhost
bash scripts/deploy-cloudshell.sh
```

Dự án GCP `casestudy1-509414`, vùng `asia-southeast1`.

**Báo cáo lại cho tôi, nguyên văn:**

1. Commit đang deploy (`git log --oneline -1`) và revision Cloud Run mới. Lần trước là `576f047` / `casestudyhub-web-00044-h75`; lần này `git log --oneline -4` phải có cả commit "Gọi sinh viên trả lời câu hỏi của lớp…" (`539b171`) lẫn "Thanh menu dưới điện thoại không còn đẩy trang lệch ngang 5px" (`a2b7b91`), và revision có số cao hơn. Thiếu một trong hai commit đó thì dừng và báo.
2. Kết quả `/api/health` — phải là `status: ok`.
3. Biến môi trường Cloud Run sau deploy: **`LTI_ENABLED` phải vẫn là `true`**, `LTI_TENANTS` vẫn là `aiedu2026`, các biến `LTI_*` và `VERTEX_AI_*` khác còn nguyên. Mất thì báo ngay, đừng tự đặt lại.
4. Firestore rules: lần này **phải thấy rules được tải lên** (`released rules` hoặc tương đương), **không phải** `already up to date`. Chép nguyên dòng đó.
5. Số index Firestore ở trạng thái READY phải **bằng** lần deploy trước.
6. Bất cứ dòng đỏ hay cảnh báo nào khác, chép nguyên văn.

## Kiểm sau khi deploy — chỉ nhìn, không bấm nút ghi

Đăng nhập https://casestudyhub.web.app bằng tài khoản giảng viên tôi đã có.

1. Vào lớp **ECOM OCT 2026** → **Theo dõi** → **Tham gia & chuyên cần**:
   - Ô cài đặt phải có thêm ô **"Thưởng mỗi lần được gọi trả lời tốt"**, giá trị **0.5**. **Không bấm Lưu.**
   - Bảng phải có cột mới **"Được gọi"**; mọi dòng đang là **"—"** (chưa ai được gọi).
   - Điểm chuyên cần của các bạn **không đổi** so với trước deploy (chưa ai được gọi nên chưa ai được cộng). Chép điểm của 3 dòng đầu.
2. Nếu lớp có một buổi thuyết trình **đã kết thúc**, mở phòng của buổi đó: phải thấy thẻ **"Gọi sinh viên trả lời"**, với dòng _"Gọi sinh viên được khi buổi đang diễn ra…"_ và **không có** nút "Bốc thăm sinh viên" (vì buổi đã kết thúc). Nếu chưa có buổi nào thì báo "chưa có buổi".
3. Nếu **đang có buổi diễn ra**: chỉ xác nhận thấy nút **"Bốc thăm sinh viên"** và ô tích "Chỉ câu chưa có câu trả lời". **Không bấm.**
4. Thẻ "Bốc thăm nhóm trình bày", trang Hỏi–đáp và trang Tham gia & chuyên cần vẫn mở bình thường.

Chỗ nào không chạy: chép nguyên văn màn hình hoặc thông báo lỗi, **đừng sửa**.

---

## Việc của chủ dự án sau khi deploy (không phải của Cowork)

1. **Thử trên lớp thử** (ví dụ lớp "ZZ Tổng duyệt"), không phải lớp thật: bắt đầu một buổi, bấm
   **Bốc thăm sinh viên**, mở điện thoại bằng tài khoản sinh viên được gọi — phải thấy thẻ vàng
   **"Bạn được gọi trả lời câu hỏi này"** trong vòng 10 giây. Bấm **Trả lời tốt**, rồi xem cột "Được
   gọi" ở trang Tham gia & chuyên cần.
2. Muốn **không cộng điểm** cho việc trả lời tốt: đặt ô thưởng về 0 ở trang Tham gia & chuyên cần
   rồi Lưu. Mặc định đang là 0,5 cho mọi lớp.
3. Điểm chuyên cần sang Moodle vẫn chỉ đi khi bấm nút **Gửi điểm chuyên cần** — sau khi có lượt
   gọi trả lời tốt, bấm gửi lại nếu muốn Moodle có điểm mới.
