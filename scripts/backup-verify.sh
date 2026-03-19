#!/bin/bash
# ============================================================
# 备份校验：检查 prisma/backups 下最新备份存在且通过 SQLite 完整性检查
# 用于每周 cron 或手动执行，失败时 exit 1 便于告警
# 用法: 在项目根目录执行 ./scripts/backup-verify.sh
# ============================================================

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
cd "$PROJECT_DIR"
BACKUP_DIR="${BACKUP_DIR:-prisma/backups}"

if [ ! -d "$BACKUP_DIR" ]; then
  echo "FAIL: 备份目录不存在 $BACKUP_DIR"
  exit 1
fi

LATEST="$(ls -t "$BACKUP_DIR"/prod.db.* 2>/dev/null | head -1)"
if [ -z "$LATEST" ]; then
  echo "FAIL: 未找到任何 prod.db.* 备份"
  exit 1
fi

echo "校验最新备份: $LATEST"
if command -v sqlite3 >/dev/null 2>&1; then
  RESULT="$(sqlite3 "$LATEST" "PRAGMA integrity_check;" 2>/dev/null || true)"
  if [ "$RESULT" != "ok" ]; then
    echo "FAIL: 完整性检查未通过: $RESULT"
    exit 1
  fi
  echo "OK: 完整性检查通过"
else
  echo "WARN: 未安装 sqlite3，仅检查文件存在且可读"
  [ -r "$LATEST" ] || exit 1
fi
echo "备份校验通过"
