#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# CaseStudy Hub — cảnh báo khi app lỗi (kế hoạch 07/12/2026, A2)
#
# Chạy một lần; chạy lại không tạo trùng (tìm theo tên hiển thị).
#   1. Kênh email nhận cảnh báo.
#   2. Uptime check: gọi https://casestudyhub.web.app/api/health mỗi 5 phút,
#      từ nhiều nơi trên thế giới, phải thấy "status":"ok".
#   3. Cảnh báo khi uptime check hỏng ở từ 2 nơi trở lên.
#   4. Cảnh báo khi Cloud Run trả hơn 10 lỗi 5xx trong 5 phút.
#
# Nằm trong hạn mức miễn phí của Cloud Monitoring. Không đổi app.
#
#   ALERT_EMAIL=ten@gmail.com bash scripts/setup-monitoring.sh
#   (thêm GCLOUD_ACCOUNT=… để chọn tài khoản gcloud)
#
# Email cố ý không ghi trong repo: repo nằm trên GitHub.
# ---------------------------------------------------------------------------
set -euo pipefail

PROJECT_ID="${PROJECT_ID:-$(gcloud config get-value project 2>/dev/null)}"
SERVICE="${SERVICE:-casestudyhub-web}"
HOST="${HOST:-casestudyhub.web.app}"
ALERT_EMAIL="${ALERT_EMAIL:?Đặt ALERT_EMAIL=địa chỉ nhận cảnh báo}"
ACCOUNT_FLAG=()
[[ -n "${GCLOUD_ACCOUNT:-}" ]] && ACCOUNT_FLAG=(--account "$GCLOUD_ACCOUNT")
g() { gcloud "$@" --project "$PROJECT_ID" "${ACCOUNT_FLAG[@]}"; }

if [[ -z "$PROJECT_ID" ]]; then
  echo "✗ Chưa đặt project. Chạy: gcloud config set project <PROJECT_ID>" >&2
  exit 1
fi

TOKEN="$(gcloud auth print-access-token "${ACCOUNT_FLAG[@]}")"
API="https://monitoring.googleapis.com/v3/projects/${PROJECT_ID}"
call() { # method path [json-body]
  curl -sS --fail-with-body -X "$1" "${API}/$2" \
    -H "Authorization: Bearer ${TOKEN}" -H "Content-Type: application/json" \
    ${3:+--data "$3"}
}
# Tên đầy đủ của mục đầu tiên có displayName trùng, hoặc rỗng.
find_named() { # path displayName
  call GET "$1" | python3 -c '
import json, sys
name = sys.argv[1]
# Read as bytes: the names are Vietnamese, and a console code page other than
# UTF-8 (Windows) would garble them so that nothing ever matched.
items = next((v for v in json.loads(sys.stdin.buffer.read()).values() if isinstance(v, list)), [])
print(next((i["name"] for i in items if i.get("displayName") == name), ""))
' "$2"
}

CHANNEL_NAME="CaseStudy Hub — cảnh báo"
CHECK_NAME="CaseStudy Hub — /api/health"

echo "▶ [1/4] Kênh email..."
channel="$(find_named notificationChannels "$CHANNEL_NAME")"
if [[ -z "$channel" ]]; then
  channel="$(call POST notificationChannels "$(python3 -c '
import json, sys
print(json.dumps({"type": "email", "displayName": sys.argv[1],
                  "labels": {"email_address": sys.argv[2]}}))
' "$CHANNEL_NAME" "$ALERT_EMAIL")" | python3 -c 'import json,sys; print(json.load(sys.stdin)["name"])')"
  echo "  ✓ đã tạo"
else
  echo "  (đã có)"
fi

echo "▶ [2/4] Uptime check ${HOST}/api/health mỗi 5 phút..."
check="$(find_named uptimeCheckConfigs "$CHECK_NAME")"
if [[ -z "$check" ]]; then
  g monitoring uptime create "$CHECK_NAME" \
    --resource-type=uptime-url --resource-labels="host=${HOST},project_id=${PROJECT_ID}" \
    --protocol=https --path=/api/health --period=5 --timeout=10 \
    --matcher-type=contains-string --matcher-content='"status":"ok"' >/dev/null
  check="$(find_named uptimeCheckConfigs "$CHECK_NAME")"
  echo "  ✓ đã tạo"
else
  echo "  (đã có)"
fi
CHECK_ID="${check##*/}"

policy() { # displayName json
  if [[ -n "$(find_named alertPolicies "$1")" ]]; then
    echo "  (đã có)"
  else
    call POST alertPolicies "$2" >/dev/null
    echo "  ✓ đã tạo"
  fi
}

echo "▶ [3/4] Cảnh báo khi /api/health hỏng..."
DOWN_NAME="CaseStudy Hub — app không trả lời"
policy "$DOWN_NAME" "$(python3 -c '
import json, sys
name, check_id, channel = sys.argv[1:4]
print(json.dumps({
  "displayName": name,
  "combiner": "OR",
  "notificationChannels": [channel],
  "documentation": {"mimeType": "text/markdown",
    "content": "https://casestudyhub.web.app/api/health không trả lời đúng từ ít nhất 2 nơi kiểm tra. Xem Cloud Run → casestudyhub-web → Logs."},
  "conditions": [{
    "displayName": "Uptime check hỏng",
    "conditionThreshold": {
      "filter": "metric.type=\"monitoring.googleapis.com/uptime_check/check_passed\" AND resource.type=\"uptime_url\" AND metric.label.check_id=\"%s\"" % check_id,
      "aggregations": [{"alignmentPeriod": "1200s", "perSeriesAligner": "ALIGN_NEXT_OLDER",
                        "crossSeriesReducer": "REDUCE_COUNT_FALSE",
                        "groupByFields": ["resource.label.project_id", "resource.label.host"]}],
      "comparison": "COMPARISON_GT", "thresholdValue": 1, "duration": "60s",
      "trigger": {"count": 1}}}]}))
' "$DOWN_NAME" "$CHECK_ID" "$channel")"

echo "▶ [4/4] Cảnh báo khi lỗi 5xx tăng..."
ERR_NAME="CaseStudy Hub — nhiều lỗi 5xx"
policy "$ERR_NAME" "$(python3 -c '
import json, sys
name, service, channel = sys.argv[1:4]
print(json.dumps({
  "displayName": name,
  "combiner": "OR",
  "notificationChannels": [channel],
  "documentation": {"mimeType": "text/markdown",
    "content": "Cloud Run casestudyhub-web trả hơn 10 lỗi 5xx trong 5 phút. Xem Cloud Run → Logs, lọc severity>=ERROR."},
  "conditions": [{
    "displayName": "Hơn 10 lỗi 5xx / 5 phút",
    "conditionThreshold": {
      "filter": "metric.type=\"run.googleapis.com/request_count\" AND resource.type=\"cloud_run_revision\" AND resource.label.service_name=\"%s\" AND metric.label.response_code_class=\"5xx\"" % service,
      "aggregations": [{"alignmentPeriod": "300s", "perSeriesAligner": "ALIGN_SUM",
                        "crossSeriesReducer": "REDUCE_SUM"}],
      "comparison": "COMPARISON_GT", "thresholdValue": 10, "duration": "0s",
      "trigger": {"count": 1}}}]}))
' "$ERR_NAME" "$SERVICE" "$channel")"

echo
echo "Xong. Xem ở Cloud Console → Monitoring → Alerting và → Uptime checks."
