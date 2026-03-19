#!/bin/bash
# ============================================================
# 稳定性流水线：lint → build → 健康检查 → playwright
# 用法: 在项目根目录执行 ./scripts/stability-loop.sh
# 需先启动 dev（或本脚本仅执行 lint/build，健康与 E2E 需另起终端）
# 输出重定向到 test-results/stability-run.log，失败项追加到 stability-errors.ndjson
# ============================================================

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
REPORT_DIR="$PROJECT_DIR/test-results"
LOG_FILE="$REPORT_DIR/stability-run.log"
ERRORS_FILE="$REPORT_DIR/stability-errors.ndjson"
BASE_URL="${PLAYWRIGHT_BASE_URL:-http://localhost:3001}"

mkdir -p "$REPORT_DIR"
ts() { date -u +"%Y-%m-%dT%H:%M:%SZ"; }
append_err() {
  echo "{\"timestamp\":\"$(ts)\",\"phase\":\"$1\",\"moduleOrStep\":\"$2\",\"action\":\"$3\",\"expected\":\"$4\",\"actual\":\"$5\"}" >> "$ERRORS_FILE"
}

exec > >(tee -a "$LOG_FILE") 2>&1
echo "===== stability run $(ts) ====="

# 阶段一：lint
echo "[1/4] npm run lint ..."
if ! npm run lint 2>&1; then
  append_err "lint" "eslint" "npm run lint" "0 error" "exit non-zero"
  echo "FAIL: lint"
  exit 1
fi

# 阶段一：build
echo "[2/4] npm run build ..."
if ! npm run build 2>&1; then
  append_err "build" "next build" "npm run build" "成功" "构建失败"
  echo "FAIL: build"
  exit 1
fi

# 阶段二：健康检查（需 dev 已启动）
echo "[3/4] 健康检查 $BASE_URL ..."
HTTP_ROOT=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL" 2>/dev/null || echo "000")
HTTP_HEALTH=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/api/health" 2>/dev/null || echo "000")
if [ "$HTTP_ROOT" != "200" ] && [ "$HTTP_ROOT" != "307" ]; then
  append_err "health" "GET $BASE_URL" "curl" "200 或 307" "status $HTTP_ROOT"
  echo "FAIL: 根路径返回 $HTTP_ROOT，请先 npm run dev"
  exit 1
fi
if [ "$HTTP_HEALTH" != "200" ]; then
  append_err "health" "GET $BASE_URL/api/health" "curl" "200" "status $HTTP_HEALTH"
  echo "FAIL: /api/health 返回 $HTTP_HEALTH"
  exit 1
fi

# 阶段三：E2E
echo "[4/4] npx playwright test ..."
export PLAYWRIGHT_BASE_URL="$BASE_URL"
if ! npx playwright test 2>&1; then
  echo "FAIL: playwright 有失败用例，详见 $ERRORS_FILE 与 playwright-report/"
  exit 1
fi

echo "===== 全部通过 $(ts) ====="
