#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# CaseStudy Hub — sao lưu Firestore (kế hoạch 07/12/2026, A1)
#
# Chạy một lần cho mỗi project; chạy lại không sao (bước nào đã có thì bỏ qua).
#   1. Bật chống xoá database (delete protection): không ai xoá nhầm được cả
#      database, kể cả chủ project, nếu chưa tắt cờ này trước.
#   2. Lịch sao lưu hằng ngày, giữ 14 tuần: điểm, câu hỏi, phiếu chấm của cả
#      một học kỳ có bản sao để khôi phục.
#
# Không đổi dữ liệu nào, không đổi app. Bản sao lưu đầu tiên có trong vòng
# 24 giờ; sau đó chạy scripts/check-restore.sh để thử khôi phục.
#
#   bash scripts/setup-backups.sh
#   GCLOUD_ACCOUNT=ten@gmail.com bash scripts/setup-backups.sh   # chọn tài khoản
# ---------------------------------------------------------------------------
set -euo pipefail

PROJECT_ID="${PROJECT_ID:-$(gcloud config get-value project 2>/dev/null)}"
DATABASE="${DATABASE:-(default)}"
RETENTION="${RETENTION:-14w}"
ACCOUNT_FLAG=()
[[ -n "${GCLOUD_ACCOUNT:-}" ]] && ACCOUNT_FLAG=(--account "$GCLOUD_ACCOUNT")

if [[ -z "$PROJECT_ID" ]]; then
  echo "✗ Chưa đặt project. Chạy: gcloud config set project <PROJECT_ID>" >&2
  exit 1
fi
g() { gcloud "$@" --project "$PROJECT_ID" "${ACCOUNT_FLAG[@]}"; }

echo "▶ [1/2] Bật chống xoá database $DATABASE..."
g firestore databases update --database="$DATABASE" --delete-protection --quiet >/dev/null
echo "  ✓ $(g firestore databases describe --database="$DATABASE" --format='value(deleteProtectionState)')"

echo "▶ [2/2] Lịch sao lưu hằng ngày, giữ $RETENTION..."
existing="$(g firestore backups schedules list --database="$DATABASE" --format='value(name)' 2>/dev/null || true)"
if [[ -n "$existing" ]]; then
  echo "  (đã có lịch sao lưu, không tạo thêm)"
else
  g firestore backups schedules create --database="$DATABASE" \
    --recurrence=daily --retention="$RETENTION" >/dev/null
  echo "  ✓ đã tạo"
fi
g firestore backups schedules list --database="$DATABASE" \
  --format='table(name.basename(),dailyRecurrence,retention)'

echo
echo "Xong. Bản sao lưu đầu tiên có trong vòng 24 giờ; xem bằng:"
echo "  gcloud firestore backups list --project $PROJECT_ID --format='table(name.basename(),database,snapshotTime,state)'"
