#!/bin/bash
# ============================================================
# SSH 一键部署：本机打包 → SCP 上传 → 服务器备份 DB、解压、构建、PM2 重启
# 用法: DEPLOY_SSH_KEY=path npm run deploy:ssh
# 不覆盖服务器 .env 与 *.db
# ============================================================

set -e

SERVER="${DEPLOY_SERVER:-score.teach.ltd}"
USER="${DEPLOY_USER:-root}"
REMOTE_DIR="${DEPLOY_REMOTE_DIR:-/www/wwwroot/scoring-system}"
# 默认使用项目约定 PEM 密钥（可覆盖：DEPLOY_SSH_KEY=path npm run deploy:ssh）
KEY="${DEPLOY_SSH_KEY:-/Users/seanlee/Desktop/00-Cursor与AI工具/密钥与部署/部署0228SSH.pem}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

if [ -n "$KEY" ] && [ -f "$KEY" ]; then
  SSH_OPTS=(-o StrictHostKeyChecking=no -i "$KEY")
else
  SSH_OPTS=(-o StrictHostKeyChecking=no)
fi

cd "$PROJECT_DIR"
ARCHIVE="/tmp/deploy-scoring-$$.tar.gz"

echo "[1/6] 本地打包（排除 node_modules/.next/.env/.git 等）..."
tar czf "$ARCHIVE" \
  --exclude='node_modules' \
  --exclude='.next' \
  --exclude='.env' \
  --exclude='.env.*' \
  --exclude='*.db' \
  --exclude='*.db-journal' \
  --exclude='.git' \
  --exclude='_archive' \
  --exclude='.DS_Store' \
  --exclude='system.log' \
  .

echo "[2/6] 上传到服务器 $SERVER ..."
scp "${SSH_OPTS[@]}" "$ARCHIVE" "$USER@$SERVER:/tmp/deploy-scoring.tar.gz"

echo "[3/6] 服务器备份数据库（若存在）..."
ssh "${SSH_OPTS[@]}" "$USER@$SERVER" "cd $REMOTE_DIR && mkdir -p prisma/backups && DB_FILE=''; if [ -s prisma/prod.db ]; then DB_FILE=prisma/prod.db; elif [ -s prisma/prisma/prod.db ]; then DB_FILE=prisma/prisma/prod.db; fi; if [ -n \"\$DB_FILE\" ]; then cp \"\$DB_FILE\" prisma/backups/prod.db.\$(date +%Y%m%d_%H%M%S) && ls -t prisma/backups/prod.db.* 2>/dev/null | tail -n +11 | xargs rm -f 2>/dev/null; echo \"备份完成: \$DB_FILE\"; else echo '无 prod.db 跳过'; fi"

echo "[4/6] 服务器解压 + npm install + build ..."
ssh "${SSH_OPTS[@]}" "$USER@$SERVER" "cd $REMOTE_DIR && rm -rf src/components/ui 2>/dev/null; tar xzf /tmp/deploy-scoring.tar.gz && rm /tmp/deploy-scoring.tar.gz && npm install && npm run build"

echo "[5/6] 重启 PM2 ..."
ssh "${SSH_OPTS[@]}" "$USER@$SERVER" "cd $REMOTE_DIR && pm2 restart scoring-system && sleep 2 && pm2 logs scoring-system --lines 3 --nostream"

echo "[6/6] 部署后冒烟（健康检查）..."
SMOKE_URL="${SMOKE_URL:-https://$SERVER}"
if ssh "${SSH_OPTS[@]}" "$USER@$SERVER" "curl -sS --connect-timeout 5 --max-time 10 http://127.0.0.1:3001/api/health" | grep -q '"status":"ok"'; then
  echo "冒烟通过: 健康检查 OK"
else
  echo "冒烟失败: /api/health 未返回 ok。请检查 PM2 日志或手动回滚（恢复 prisma/backups 并重启）。"
  rm -f "$ARCHIVE"
  exit 1
fi

rm -f "$ARCHIVE"
echo ""
echo "部署完成。访问: http://score.teach.ltd"
echo "数据库备份: $REMOTE_DIR/prisma/backups/"
