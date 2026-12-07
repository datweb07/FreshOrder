#!/usr/bin/env bash
# NFR-03: Script sao lưu CSDL PostgreSQL (Linux/macOS/CI)
# Yêu cầu: pg_dump và biến môi trường DATABASE_URL

set -euo pipefail

if [ -z "${DATABASE_URL:-}" ]; then
  echo "Lỗi: Chưa đặt biến môi trường DATABASE_URL" >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OUTPUT_DIR="${1:-$SCRIPT_DIR/../backups}"
mkdir -p "$OUTPUT_DIR"

TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
DUMP_FILE="$OUTPUT_DIR/freshorder_${TIMESTAMP}.dump"

echo "[backup] Đang sao lưu CSDL ra ${DUMP_FILE}..."
pg_dump --format=custom --no-owner --no-privileges --file="$DUMP_FILE" "$DATABASE_URL"

echo "[backup] Hoàn tất: ${DUMP_FILE}"
echo "[restore] Lệnh khôi phục:"
echo "  pg_restore --clean --if-exists --no-owner --no-privileges --dbname=\"\$DATABASE_URL\" \"${DUMP_FILE}\""
