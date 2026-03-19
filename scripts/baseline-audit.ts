#!/usr/bin/env npx tsx
/**
 * 现网基线审计：输出配置清单、指标快照、风险项
 * 用法: npx tsx scripts/baseline-audit.ts [--output=docs/baseline-report.md]
 * 可选: BASE_URL=https://score.teach.ltd 时在报告中注明生产地址
 */

import * as fs from "fs";
import * as path from "path";

const PROJECT_ROOT = path.resolve(process.cwd());
const DEFAULT_OUTPUT = path.join(
  PROJECT_ROOT,
  "docs",
  `baseline-report-${new Date().toISOString().slice(0, 10)}.md`
);

interface EnvCheck {
  key: string;
  present: boolean;
  note?: string;
}

function loadEnvKeys(): Record<string, boolean> {
  const envPath = path.join(PROJECT_ROOT, ".env");
  const out: Record<string, boolean> = {};
  if (!fs.existsSync(envPath)) return out;
  const content = fs.readFileSync(envPath, "utf-8");
  for (const line of content.split("\n")) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/);
    if (m) out[m[1]] = true;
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

function parseLogErrors(logPath: string): { today: number; recent: string[] } {
  const result = { today: 0, recent: [] as string[] };
  if (!fs.existsSync(logPath)) return result;
  try {
    const content = fs.readFileSync(logPath, "utf-8");
    const lines = content.split("\n").filter(Boolean);
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    for (const line of lines) {
      try {
        const entry = JSON.parse(line);
        if (entry.level !== "ERROR") continue;
        const time = entry.timestamp ? new Date(entry.timestamp) : null;
        if (time && time >= todayStart) result.today++;
        result.recent.push(
          `${entry.timestamp || "-"} ${entry.action || "-"} ${(entry.error || "").slice(0, 80)}`
        );
      } catch {
        // skip
      }
    }
    result.recent = result.recent.slice(-10).reverse();
  } catch {
    // ignore
  }
  return result;
}

async function getDbStats(): Promise<Record<string, number> | null> {
  try {
    const { PrismaClient } = await import("@prisma/client");
    const prisma = new PrismaClient();
    const [users, classes, checkItems, checkRecords, dailyPlans] = await Promise.all([
      prisma.user.count(),
      prisma.class.count(),
      prisma.checkItem.count(),
      prisma.checkRecord.count(),
      prisma.dailyPlan.count(),
    ]);
    await prisma.$disconnect();
    return { users, classes, checkItems, checkRecords, dailyPlans };
  } catch {
    return null;
  }
}

function buildReport(
  envKeys: Record<string, boolean>,
  port: number | null,
  dbStats: Record<string, number> | null,
  logErrors: { today: number; recent: string[] },
  baseUrl: string | undefined
): string {
  const required = ["DATABASE_URL", "NEXTAUTH_SECRET", "NEXTAUTH_URL"];
  const optional = ["DEEPSEEK_API_KEY", "AI_CRON_SECRET", "ATTENDANCE_SYNC_URL", "ATTENDANCE_API_KEY"];
  const configRows: EnvCheck[] = [
    ...required.map((k) => ({
      key: k,
      present: !!envKeys[k],
      note: k === "NEXTAUTH_URL" && envKeys[k] ? "应与生产域名一致(如 https://score.teach.ltd)" : undefined,
    })),
    ...optional.map((k) => ({ key: k, present: !!envKeys[k] })),
  ];

  let report = `# 现网基线审计报告

生成时间: ${new Date().toISOString()}
${baseUrl ? `生产地址: ${baseUrl}` : "（未设置 BASE_URL，未标注生产地址）"}

---

## 1. 配置清单

| 变量 | 已配置 | 说明 |
|------|--------|------|
`;
  for (const { key, present, note } of configRows) {
    report += `| ${key} | ${present ? "是" : "否"} | ${note || "-"} |\n`;
  }
  report += `| 应用端口(scripts.start) | ${port != null ? port : "未检测"} | 应为 3001 |\n`;
  report += `| NEXT_PUBLIC_BASE_PATH | ${envKeys.NEXT_PUBLIC_BASE_PATH ? "已设置" : "未设置/空"} | 应为空 |\n`;

  report += `
---

## 2. 指标快照

`;
  if (dbStats) {
    report += `### 数据库统计\n\n| 表 | 数量 |\n|----|------|\n`;
    for (const [table, count] of Object.entries(dbStats)) {
      report += `| ${table} | ${count} |\n`;
    }
    report += "\n";
  } else {
    report += `### 数据库统计\n\n（本地未连接数据库，跳过）\n\n`;
  }
  report += `### 日志\n\n- 今日错误条数: ${logErrors.today}\n`;
  if (logErrors.recent.length > 0) {
    report += `- 最近错误（最多 10 条）:\n`;
    logErrors.recent.forEach((s) => {
      report += `  - ${s}\n`;
    });
  }

  report += `
---

## 3. 风险项清单

- [ ] **R1** 配置一致性：NEXTAUTH_URL 与 Nginx/域名是否一致
- [ ] **R2** 跨系统依赖：ATTENDANCE_SYNC_URL/API_KEY 成对配置，超时与重试已约定
- [ ] **R3** Nginx 生效目录：vhost 是否在 /etc/nginx/conf.d/ 或面板加载路径
- [ ] **S1** 关键接口延迟/错误率：登录、用户更新、日评、周评 p95/p99
- [ ] **S2** 部署后冒烟：健康检查与关键写操作是否自动化
- [ ] **D1** 备份恢复：每周备份校验与每月恢复演练
- [ ] **D2** 敏感数据：导出不含密码，导入强制改密策略
- [ ] **P1** 慢查询：用户/评分/仪表盘接口 p95 耗时治理
- [ ] **P3** 资源阈值：Node/PM2 内存、CPU、event loop 告警

---

*报告由 scripts/baseline-audit.ts 生成；完整服务器指标可调用 GET /api/server-monitor 后合并到本节。*
`;

  return report;
}

async function main() {
  const outputArg = process.argv.find((a) => a.startsWith("--output="));
  const outputPath = outputArg ? outputArg.split("=")[1]! : DEFAULT_OUTPUT;
  const baseUrl = process.env.BASE_URL;

  const envKeys = loadEnvKeys();
  const port = getPortFromPackageJson();
  const logPath = path.join(PROJECT_ROOT, "system.log");
  const logErrors = parseLogErrors(logPath);
  const dbStats = await getDbStats();

  const report = await buildReport(envKeys, port, dbStats, logErrors, baseUrl);
  const dir = path.dirname(outputPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(outputPath, report, "utf-8");
  console.log("基线审计报告已写入:", outputPath);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
