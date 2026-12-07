#!/usr/bin/env bash
# Runs the guide walkthrough from an empty emulator up to the round named.
#   GUIDE_OUT=<dir> bash scripts/guide/run.sh 2        # admin, then lecturer
#   GUIDE_DEMO=1 records only the last round on video.
# The emulators (firebase/firebase.local-test.json) and serve.mjs must be running.
set -euo pipefail
cd "$(dirname "$0")/../.."
last="${1:-1}"
export FIRESTORE_EMULATOR_HOST=127.0.0.1:8181 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
node scripts/guide/reset.mjs
node scripts/guide/seed-guide.mjs
rm -f "$GUIDE_OUT/state.json" "$GUIDE_OUT/manifest.jsonl"
demo="${GUIDE_DEMO:-}"
for round in 1-admin 2-lecturer 3-class; do
  n="${round%%-*}"
  [ "$n" -gt "$last" ] && break
  if [ "$n" = "$last" ]; then export GUIDE_DEMO="$demo"; else export GUIDE_DEMO=; fi
  npx playwright test -c scripts/guide/guide.config.ts "$round"
done
