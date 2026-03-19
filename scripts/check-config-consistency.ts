#!/usr/bin/env npx tsx
/**
 * 域名/端口/env 一致性自动检查（CI 可用，失败时 exit 1）
 * 检查项：NEXTAUTH_URL 与预期域名一致、NEXT_PUBLIC_BASE_PATH 为空、start 脚本端口为 3001
 * 用法: npx tsx scripts/check-config-consistency.ts
 * 可选: EXPECTED_DOMAIN=score.teach.ltd EXPECTED_PORT=3001
 */

import * as fs from "fs";
import * as path from "path";

const PROJECT_ROOT = path.resolve(process.cwd());
const EXPECTED_PORT = parseInt(process.env.EXPECTED_PORT ?? "3001", 10);
const EXPECTED_DOMAIN = process.env.EXPECTED_DOMAIN ?? "score.teach.ltd";

function loadEnv(): Record<string, string> {
  const envPath = path.join(PROJECT_ROOT, ".env");
  const out: Record<string, string> = {};
  if (!fs.existsSync(envPath)) return out;
  const content = fs.readFileSync(envPath, "utf-8");
  for (const line of content.split("\n")) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "").trim();
  }
  return out;
}

function getPortFromPackageJson(): number | null {
  const pkgPath = path.join(PROJECT_ROOT, "package.json");
  if (!fs.existsSync(pkgPath)) return null;
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
    const start = pkg?.scripts?.start;
    if (typeof start === "string") {
      const match = start.match(/-p\s+(\d+)/);
      if (match) return parseInt(match[1], 10);
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * 判断 NEXTAUTH_URL 是否与预期域名一致（允许 http/https，允许尾部斜杠）
 */
function urlMatchesDomain(url: string, domain: string): boolean {
  if (!url) return false;
  const u = url.replace(/\/+$/, "").toLowerCase();
  const d = domain.toLowerCase();
  return u === `http://${d}` || u === `https://${d}`;
}

function main(): { ok: boolean; messages: string[] } {
  const messages: string[] = [];
  const env = loadEnv();
  const port = getPortFromPackageJson();
  const nextAuthUrl = env.NEXTAUTH_URL ?? "";
  const basePath = env.NEXT_PUBLIC_BASE_PATH ?? "";

  if (!nextAuthUrl) {
    messages.push("FAIL: NEXTAUTH_URL 未配置");
  } else if (!urlMatchesDomain(nextAuthUrl, EXPECTED_DOMAIN)) {
    messages.push(
      `FAIL: NEXTAUTH_URL 应与预期域名一致。当前=${nextAuthUrl}，预期=http(s)://${EXPECTED_DOMAIN}`
    );
  } else {
    messages.push(`OK: NEXTAUTH_URL 与 ${EXPECTED_DOMAIN} 一致`);
  }

  if (basePath !== "" && basePath !== "''" && basePath !== '""') {
    messages.push("FAIL: NEXT_PUBLIC_BASE_PATH 应为空（项目约定根路径，不使用 basePath）");
  } else {
    messages.push("OK: NEXT_PUBLIC_BASE_PATH 为空");
  }

  if (port === null) {
    messages.push("FAIL: 无法从 package.json scripts.start 解析端口");
  } else if (port !== EXPECTED_PORT) {
    messages.push(`FAIL: 应用端口应为 ${EXPECTED_PORT}，当前为 ${port}`);
  } else {
    messages.push(`OK: 应用端口为 ${EXPECTED_PORT}`);
  }

  const failed = messages.some((m) => m.startsWith("FAIL:"));
  return { ok: !failed, messages };
}

const result = main();
result.messages.forEach((m) => console.log(m));
process.exit(result.ok ? 0 : 1);
