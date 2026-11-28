#!/usr/bin/env bash
set -euo pipefail
umask 077

: "${SUPABASE_DIR:?Set SUPABASE_DIR to the official self-hosted Supabase directory}"
: "${RESTIC_REPOSITORY:?Set RESTIC_REPOSITORY to an encrypted Restic repository}"
: "${RESTIC_PASSWORD_FILE:?Set RESTIC_PASSWORD_FILE to a protected password file}"

if [[ "${STORAGE_BACKEND:-file}" != "file" ]]; then
  printf 'This backup script covers local Supabase Storage only; configure a separate backup for the S3 bucket.\n' >&2
  exit 1
fi

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
network_override="${SUPABASE_NETWORK_OVERRIDE:-${repo_root}/deploy/supabase-network.override.yaml}"
storage_dir="${SUPABASE_DIR}/volumes/storage"
staging_dir="$(mktemp -d)"
trap 'rm -rf "$staging_dir"' EXIT

if [[ ! -d "$storage_dir" ]]; then
  printf 'Local Storage directory not found: %s\n' "$storage_dir" >&2
  exit 1
fi

compose=(docker compose --project-directory "$SUPABASE_DIR" \
  -f "${SUPABASE_DIR}/docker-compose.yml" \
  -f "$network_override")

"${compose[@]}" exec -T db pg_dump -U postgres -d postgres -Fc --no-owner --no-acl \
  > "${staging_dir}/database.dump"
"${compose[@]}" exec -T db pg_dumpall -U postgres --globals-only \
  > "${staging_dir}/database-globals.sql"

restic backup --tag museum-de-locht "$staging_dir" "$storage_dir"
restic forget --tag museum-de-locht \
  --keep-daily 14 --keep-weekly 8 --keep-monthly 12 --prune
