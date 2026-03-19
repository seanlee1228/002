/**
 * 黄金信号监控（SRE）：按路径记录延迟与错误，供 server-monitor 输出 p50/p95/p99、错误率
 * 仅进程内、最近 N 条，不落盘；重启后清零
 */

const MAX_SAMPLES_PER_PATH = 500;
const KEY_PATHS = [
  "auth.login",
  "api.scoring.get",
  "api.scoring.post",
  "api.weekly-review.get",
  "api.weekly-review.post",
  "api.users.put",
  "api.daily-plan.post",
] as const;

const latencies: Record<string, number[]> = {};
const counts: Record<string, { total: number; errors: number }> = {};

function ensurePath(pathKey: string) {
  if (!latencies[pathKey]) {
    latencies[pathKey] = [];
    counts[pathKey] = { total: 0, errors: 0 };
  }
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, idx)] ?? 0;
}

/**
 * 记录一次请求（延迟 ms、HTTP 状态码）
 */
export function recordRequest(pathKey: string, durationMs: number, status: number): void {
  ensurePath(pathKey);
  const arr = latencies[pathKey];
  arr.push(durationMs);
  if (arr.length > MAX_SAMPLES_PER_PATH) arr.shift();
  counts[pathKey].total += 1;
  if (status >= 400) counts[pathKey].errors += 1;
}

/**
 * 返回关键路径的黄金信号汇总（p50/p95/p99、请求数、错误数）
 */
export function getGoldenSignals(): {
  byPath: Record<
    string,
    { p50: number; p95: number; p99: number; count: number; errors: number; errorRate: string }
  >;
} {
  const byPath: Record<
    string,
    { p50: number; p95: number; p99: number; count: number; errors: number; errorRate: string }
  > = {};
  for (const pathKey of Object.keys(latencies)) {
    const arr = [...(latencies[pathKey] ?? [])].sort((a, b) => a - b);
    const c = counts[pathKey] ?? { total: 0, errors: 0 };
    const rate =
      c.total > 0 ? ((c.errors / c.total) * 100).toFixed(2) + "%" : "0%";
    byPath[pathKey] = {
      p50: percentile(arr, 50),
      p95: percentile(arr, 95),
      p99: percentile(arr, 99),
      count: c.total,
      errors: c.errors,
      errorRate: rate,
    };
  }
  return { byPath };
}

export function getKeyPaths(): readonly string[] {
  return KEY_PATHS;
}

/** 关键写链路分段耗时（最近 N 条，供 server-monitor 展示） */
const MAX_WRITE_SEGMENTS = 50;
const writeSegmentsStore: Record<string, Array<{ authMs: number; validateMs: number; dbMs: number }>> = {};

export function recordWriteSegments(
  pathKey: string,
  segments: { authMs: number; validateMs: number; dbMs: number }
): void {
  if (!writeSegmentsStore[pathKey]) writeSegmentsStore[pathKey] = [];
  const arr = writeSegmentsStore[pathKey];
  arr.push(segments);
  if (arr.length > MAX_WRITE_SEGMENTS) arr.shift();
}

export function getWriteSegments(): Record<string, { last: { authMs: number; validateMs: number; dbMs: number }; count: number }> {
  const out: Record<string, { last: { authMs: number; validateMs: number; dbMs: number }; count: number }> = {};
  for (const [pathKey, arr] of Object.entries(writeSegmentsStore)) {
    if (arr.length > 0) {
      out[pathKey] = { last: arr[arr.length - 1]!, count: arr.length };
    }
  }
  return out;
}

/**
 * 包装 API 路由 handler，自动记录该路径的延迟与状态码
 */
export function withGoldenSignals(
  pathKey: string,
  handler: (req: Request) => Promise<Response>
): (req: Request) => Promise<Response> {
  return async (req: Request) => {
    const start = Date.now();
    try {
      const res = await handler(req);
      recordRequest(pathKey, Date.now() - start, res.status);
      return res;
    } catch (e) {
      recordRequest(pathKey, Date.now() - start, 500);
      throw e;
    }
  };
}
