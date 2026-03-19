/**
 * 客户端 fetch 使用的 API 根路径。
 * 项目规则：NEXT_PUBLIC_BASE_PATH 留空，应用仅使用根路径（/api/...）；本函数等价于返回 path。
 */
export function getApiUrl(path: string): string {
  const base = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(/\/+$/, "");
  const p = path.startsWith("/") ? path : `/${path}`;
  return base ? `${base}${p}` : p;
}
