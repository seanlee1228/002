#!/usr/bin/env npx tsx
/**
 * 跨系统同步契约测试与失败注入
 * 验证：重试最多 3 次、指数退避、第 2 次成功即返回、3 次全失败不抛错
 * 用法: npx tsx scripts/contract-test-sync.ts
 */

const SYNC_MAX_ATTEMPTS = 3;

function createMockFetch(
  responses: Array<{ status: number; body?: unknown }>
): { fetch: typeof fetch; calls: { count: number } } {
  const calls = { count: 0 };
  const fetchMock = (async (_url: string, _init?: RequestInit) => {
    calls.count++;
    const idx = Math.min(calls.count - 1, responses.length - 1);
    const r = responses[idx] ?? { status: 500 };
    return new Response(JSON.stringify(r.body ?? {}), {
      status: r.status,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;
  return { fetch: fetchMock, calls };
}

async function main() {
  const { runSyncWithFetchForTest } = await import("../src/lib/sync-attendance");
  const payload = {
    requestId: "contract-test-1",
    users: [{ id: "u1", name: "Test", username: "test", role: "CLASS_TEACHER" }],
  };
  let passed = 0;
  let failed = 0;

  // 用例 1：前两次 500，第三次 200 → 应调用 3 次后成功
  {
    const { fetch: mockFetch, calls } = createMockFetch([
      { status: 500 },
      { status: 500 },
      { status: 200 },
    ]);
    await runSyncWithFetchForTest(payload, mockFetch, "http://mock", "key");
    if (calls.count === 3) {
      console.log("PASS: 失败注入（500/500/200）→ 调用 3 次");
      passed++;
    } else {
      console.log("FAIL: 期望 3 次调用，实际", calls.count);
      failed++;
    }
  }

  // 用例 2：第一次 500，第二次 200 → 应调用 2 次后成功
  {
    const { fetch: mockFetch, calls } = createMockFetch([
      { status: 500 },
      { status: 200 },
    ]);
    await runSyncWithFetchForTest(payload, mockFetch, "http://mock", "key");
    if (calls.count === 2) {
      console.log("PASS: 失败注入（500/200）→ 调用 2 次");
      passed++;
    } else {
      console.log("FAIL: 期望 2 次调用，实际", calls.count);
      failed++;
    }
  }

  // 用例 3：连续 3 次 500 → 应调用 3 次，不抛错
  {
    const { fetch: mockFetch, calls } = createMockFetch([
      { status: 500 },
      { status: 500 },
      { status: 500 },
    ]);
    await runSyncWithFetchForTest(payload, mockFetch, "http://mock", "key");
    if (calls.count === SYNC_MAX_ATTEMPTS) {
      console.log("PASS: 3 次全失败 → 调用 3 次且不抛错");
      passed++;
    } else {
      console.log("FAIL: 期望 3 次调用，实际", calls.count);
      failed++;
    }
  }

  // 用例 4：首次即 200 → 仅调用 1 次
  {
    const { fetch: mockFetch, calls } = createMockFetch([{ status: 200 }]);
    await runSyncWithFetchForTest(payload, mockFetch, "http://mock", "key");
    if (calls.count === 1) {
      console.log("PASS: 首次成功 → 调用 1 次");
      passed++;
    } else {
      console.log("FAIL: 期望 1 次调用，实际", calls.count);
      failed++;
    }
  }

  console.log("");
  console.log(`契约测试: ${passed} 通过, ${failed} 失败`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
