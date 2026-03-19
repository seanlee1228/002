/**
 * 登录失败速率限制（ASVS L2：防暴力）
 * 按 IP 统计失败次数，时间窗口内超过阈值则拒绝登录
 */

const WINDOW_MS = 15 * 60 * 1000; // 15 分钟
const MAX_FAILURES = 5;

interface Entry {
  count: number;
  resetAt: number;
}

const store = new Map<string, Entry>();

function prune() {
  const now = Date.now();
  for (const [key, entry] of store.entries()) {
    if (entry.resetAt <= now) store.delete(key);
  }
}

/**
 * 检查该 key（通常为 IP）是否已被限流
 */
export function isRateLimited(key: string): boolean {
  prune();
  const entry = store.get(key);
  if (!entry) return false;
  if (entry.resetAt <= Date.now()) {
    store.delete(key);
    return false;
  }
  return entry.count >= MAX_FAILURES;
}

/**
 * 记录一次登录失败
 */
export function recordFailure(key: string): void {
  prune();
  const now = Date.now();
  const entry = store.get(key);
  if (entry) {
    if (entry.resetAt <= now) {
      store.set(key, { count: 1, resetAt: now + WINDOW_MS });
    } else {
      entry.count += 1;
    }
  } else {
    store.set(key, { count: 1, resetAt: now + WINDOW_MS });
  }
}

/**
 * 登录成功后清除该 key 的计数（可选，便于正常用户重试）
 */
export function clearFailures(key: string): void {
  store.delete(key);
}
