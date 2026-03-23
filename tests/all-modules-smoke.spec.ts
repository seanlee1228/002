/**
 * 全模块冒烟测试：按「全面测试项目稳定性」计划覆盖所有模块，
 * 每模块至少访问一次并执行至少一次关键点击，收集 console error 与 requestfailed 写入稳定性报告。
 */
import { test, expect } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3001";
const REPORT_DIR = path.join(process.cwd(), "test-results");
const ERRORS_FILE = path.join(REPORT_DIR, "stability-errors.ndjson");

interface StabilityError {
  timestamp: string;
  phase: "module";
  moduleOrStep: string;
  action: string;
  expected: string;
  actual: string;
  stackOrResponse?: string;
}

function appendStabilityError(err: StabilityError) {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.appendFileSync(ERRORS_FILE, JSON.stringify(err) + "\n", "utf-8");
}

/** Next.js RSC 导航取消请求会产生 net::ERR_ABORTED，不计入稳定性失败 */
function shouldIgnoreRequestFailure(url: string, errorText?: string | null): boolean {
  if (url.includes("_rsc=")) return true;
  const t = errorText ?? "";
  if (t.includes("ERR_ABORTED") || t.includes("aborted")) return true;
  return false;
}

test.describe("全模块冒烟", () => {
  test("ADMIN 登录后逐模块访问并关键点击，收集错误", async ({ page }) => {
    const errors: StabilityError[] = [];
    const ts = () => new Date().toISOString();

    page.on("console", (msg) => {
      const type = msg.type();
      if (type === "error") {
        const text = msg.text();
        errors.push({
          timestamp: ts(),
          phase: "module",
          moduleOrStep: "console",
          action: "page load / click",
          expected: "无控制台 error",
          actual: text,
          stackOrResponse: undefined,
        });
      }
    });

    page.on("requestfailed", (req) => {
      const url = req.url();
      const failure = req.failure();
      if (shouldIgnoreRequestFailure(url, failure?.errorText)) return;
      errors.push({
        timestamp: ts(),
        phase: "module",
        moduleOrStep: url,
        action: "request",
        expected: "无 4xx/5xx 或网络失败",
        actual: failure?.errorText || "requestfailed",
        stackOrResponse: failure?.message,
      });
    });

    // 登录
    await page.goto(`${BASE_URL}/login`, { waitUntil: "domcontentloaded" });
    await page.getByPlaceholder(/用户名|Username/).fill("admin");
    await page.getByPlaceholder(/密码|Password/).fill("123456");
    await page.getByRole("button", { name: /登\s*录|Sign in/ }).click();
    await page.waitForURL(/\/(\?.*)?$/, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(2000);
    if (page.url().includes("/login")) {
      appendStabilityError({
        timestamp: ts(),
        phase: "module",
        moduleOrStep: "登录",
        action: "admin 登录",
        expected: "跳转首页",
        actual: "仍在 /login",
      });
      expect(false, "登录失败，无法继续全模块冒烟").toBe(true);
      return;
    }

    const modules: { path: string; name: string; click?: string }[] = [
      { path: "/", name: "仪表盘" },
      { path: "/daily-plan", name: "检查计划", click: "学期排期|周检查计划|单日计划" },
      { path: "/inspection", name: "检查项管理", click: "固定检查项|动态" },
      { path: "/scoring", name: "日常检查", click: "今日检查|选择班级|年级" },
      { path: "/weekly-review", name: "周评", click: "本周|上周|选择班级|周评" },
      { path: "/scores", name: "成绩报表", click: "本周|本月|成绩" },
      { path: "/classes", name: "班级管理", click: "新增|创建|添加|班级管理" },
      { path: "/users", name: "用户管理", click: "新增|创建|添加|用户管理|筛选" },
      { path: "/attendance", name: "考勤总览" },
      { path: "/attendance/records", name: "考勤-记录", click: "查询|考勤记录" },
      { path: "/attendance/students", name: "考勤-学生", click: "班级|学生" },
      { path: "/attendance/setup", name: "考勤-设置", click: "学期|时段|课表" },
      { path: "/attendance/overview", name: "考勤-概览", click: "日|周|月" },
      { path: "/ai-panel", name: "AI 面板", click: "已配置|未配置|模组|API" },
      { path: "/server-monitor", name: "服务器监控", click: "CPU|内存|日志|备份" },
      { path: "/logs", name: "系统日志", click: "筛选|刷新|级别" },
    ];

    for (const mod of modules) {
      await page.goto(`${BASE_URL}${mod.path}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(1500);
      const main = page.locator("main");
      const mainVisible = await main.isVisible().catch(() => false);
      if (!mainVisible) {
        errors.push({
          timestamp: ts(),
          phase: "module",
          moduleOrStep: mod.name,
          action: `访问 ${mod.path}`,
          expected: "main 可见、无白屏",
          actual: "main 不可见或超时",
        });
        continue;
      }
      if (mod.click) {
        const re = new RegExp(mod.click, "i");
        const btn = page.getByRole("button", { name: re }).or(page.getByText(re));
        if ((await btn.count()) > 0) {
          await btn.first().click().catch(() => {});
          await page.waitForTimeout(500);
        }
      }
    }

    // 登出
    const logoutBtn = page.locator("aside").getByText(/退出|登出|Log out/i).first();
    if (await logoutBtn.count() > 0) {
      await logoutBtn.click();
      await page.waitForTimeout(2000);
      if (!page.url().includes("/login")) {
        errors.push({
          timestamp: ts(),
          phase: "module",
          moduleOrStep: "登出",
          action: "点击退出登录",
          expected: "重定向到 /login",
          actual: page.url(),
        });
      }
    }

    if (errors.length > 0) {
      fs.mkdirSync(REPORT_DIR, { recursive: true });
      for (const e of errors) {
        fs.appendFileSync(ERRORS_FILE, JSON.stringify(e) + "\n", "utf-8");
      }
      const runDate = new Date().toISOString().slice(0, 10).replace(/-/g, "");
      const summaryPath = path.join(REPORT_DIR, `stability-run-${runDate}.md`);
      const summary = [
        `# 稳定性冒烟运行 ${runDate}`,
        "",
        `- 模块数: ${modules.length}`,
        `- 收集错误数: ${errors.length}`,
        "",
        "## 错误摘要",
        ...errors.slice(0, 30).map((e) => `- **${e.moduleOrStep}** ${e.action}: ${e.actual.slice(0, 80)}`),
        errors.length > 30 ? `- ... 共 ${errors.length} 条，详见 ${ERRORS_FILE}` : "",
      ].join("\n");
      fs.writeFileSync(summaryPath, summary, "utf-8");
      console.log("\n稳定性报错已写入:", ERRORS_FILE, "摘要:", summaryPath);
    }

    expect(errors.length, `全模块冒烟发现 ${errors.length} 个问题，见 test-results/stability-errors.ndjson`).toBe(0);
  });
});
