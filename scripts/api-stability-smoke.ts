#!/usr/bin/env npx tsx
/**
 * API 轻量抽检：健康检查、未登录时受保护接口应 401
 * 用法: npm run test:api-stability
 * 可选: BASE_URL=http://127.0.0.1:3001
 */

const BASE_URL = (process.env.BASE_URL || "http://127.0.0.1:3001").replace(/\/$/, "");

function fail(msg: string): never {
  console.error("FAIL:", msg);
  process.exit(1);
}

async function main() {
  let passed = 0;
  let failed = 0;

  // 1) GET /api/health
  try {
    const res = await fetch(`${BASE_URL}/api/health`);
    const json = (await res.json()) as { status?: string; db?: string };
    if (res.status !== 200 || json.status !== "ok") {
      console.error("FAIL: /api/health", res.status, json);
      failed++;
    } else {
      console.log("PASS: GET /api/health → 200, status=ok, db=", json.db ?? "?");
      passed++;
    }
  } catch (e) {
    console.error("FAIL: /api/health 请求异常", e);
    failed++;
  }

  // 2) GET /api/scores/dashboard 无 Cookie → 401
  try {
    const res = await fetch(`${BASE_URL}/api/scores/dashboard`, { headers: { Accept: "application/json" } });
    const body = await res.text();
    if (res.status !== 401) {
      console.error("FAIL: /api/scores/dashboard 无登录应 401，实际", res.status, body.slice(0, 120));
      failed++;
    } else {
      console.log("PASS: GET /api/scores/dashboard（无 Cookie）→ 401");
      passed++;
    }
  } catch (e) {
    console.error("FAIL: /api/scores/dashboard 请求异常", e);
    failed++;
  }

  // 3) GET /api/users 无 Cookie → 401
  try {
    const res = await fetch(`${BASE_URL}/api/users`, { headers: { Accept: "application/json" } });
    if (res.status !== 401) {
      const t = await res.text();
      console.error("FAIL: /api/users 无登录应 401，实际", res.status, t.slice(0, 120));
      failed++;
    } else {
      console.log("PASS: GET /api/users（无 Cookie）→ 401");
      passed++;
    }
  } catch (e) {
    console.error("FAIL: /api/users 请求异常", e);
    failed++;
  }

  console.log(`\nAPI 抽检: ${passed} 通过, ${failed} 失败`);
  if (failed > 0) fail("存在失败项");
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});

// 使本文件成为 ES 模块，避免与 scripts 下其他脚本的 main 在全局作用域冲突（tsconfig 含通配 ts）
export {};
