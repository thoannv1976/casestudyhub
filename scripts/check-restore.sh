#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# CaseStudy Hub — thử khôi phục bản sao lưu Firestore (kế hoạch 07/12/2026, A1)
#
# Một bản sao lưu chưa từng khôi phục thử thì chưa biết có dùng được không.
# Script này khôi phục bản sao lưu MỚI NHẤT vào một database PHỤ, tên
# restore-check-<ngày>. Database đang chạy của app KHÔNG bị đụng tới.
#
# Kiểm tra: mở Firebase console → Firestore → chọn database restore-check-…,
# thấy các bộ sưu tập (classes, assignments, grades…) là được.
# Sau đó xoá database phụ (tốn tiền lưu trữ khi còn giữ):
#   bash scripts/check-restore.sh --delete restore-check-<ngày>
#
#   bash scripts/check-restore.sh
# ---------------------------------------------------------------------------
set -euo pipefail

PROJECT_ID="${PROJECT_ID:-$(gcloud config get-value project 2>/dev/null)}"
ACCOUNT_FLAG=()
[[ -n "${GCLOUD_ACCOUNT:-}" ]] && ACCOUNT_FLAG=(--account "$GCLOUD_ACCOUNT")
g() { gcloud "$@" --project "$PROJECT_ID" "${ACCOUNT_FLAG[@]}"; }

if [[ "${1:-}" == "--delete" ]]; then
  target="${2:?Cho biết tên database phụ cần xoá, ví dụ restore-check-20261208}"
  # Chỉ xoá đúng loại database script này tạo ra, không bao giờ (default).
  [[ "$target" == restore-check-* ]] || { echo "✗ Chỉ xoá database tên restore-check-…" >&2; exit 1; }
  g firestore databases delete --database="$target"
  exit 0
fi

backup="$(g firestore backups list --format='value(name)' --sort-by=~snapshotTime --limit=1 \
  --filter='database~"/databases/\(default\)$" AND state=READY')"
if [[ -z "$backup" ]]; then
  echo "✗ Chưa có bản sao lưu nào ở trạng thái READY. Đợi lịch chạy lần đầu (tối đa 24 giờ)." >&2
  exit 1
fi
target="restore-check-$(date +%Y%m%d)"
echo "▶ Khôi phục $(basename "$backup") vào database phụ $target..."
g firestore databases restore --source-backup="$backup" --destination-database="$target"
echo
echo "Đang khôi phục (vài phút). Xem trạng thái:"
echo "  gcloud firestore databases describe --database=$target --project $PROJECT_ID"
echo "Kiểm xong thì xoá:  bash scripts/check-restore.sh --delete $target"
