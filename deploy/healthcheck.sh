#!/usr/bin/env bash
set -euo pipefail

: "${APP_URL:?Set APP_URL to the public HTTPS app URL}"
: "${API_URL:?Set API_URL to the public HTTPS Supabase URL}"

curl --fail --silent --show-error --max-time 10 "${APP_URL%/}/healthz" >/dev/null
curl --fail --silent --show-error --max-time 10 "${API_URL%/}/auth/v1/health" >/dev/null

printf 'App and Supabase Auth are healthy.\n'
