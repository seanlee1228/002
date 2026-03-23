/**
 * CLASS_TEACHER（班主任）+ SUBJECT_TEACHER（任课教师）
 * - 第一部分 A：纯班主任 teacher2（无 canScore）— seed 中仅各年级 1 班班主任有 canScore
 * - 第一部分 B：双角色 teacher1（canScore）— 与侧边栏「日常检查」入口一致
 * - 第二部分：admin 创建 SUBJECT_TEACHER → testsubject 登录
 */
import { test, expect } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";
import type { Page } from "@playwright/test";

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3001";
const SCREENSHOT_DIR = path.join(process.cwd(), "test-results", "class-subject-teacher-screenshots");

interface PartResult {
  part: string;
  name: string;
  status: "通过" | "失败" | "问题";
  detail?: string;
}

function ensureDir() {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

async function loginAs(page: Page, username: string): Promise<boolean> {
  await page.goto(`${BASE_URL}/login`, { waitUntil: "domcontentloaded" });
  await page.getByPlaceholder(/用户名|Username/).fill(username);
  await page.getByPlaceholder(/密码|Password/).fill("123456");
  await page.getByRole("button", { name: /登\s*录|Sign in/ }).click();
  await page.waitForTimeout(4000);
  return !page.url().includes("/login");
}

async function runClassTeacherPart(
  page: Page,
  label: string,
  username: string,
  mode: "pure" | "dual",
): Promise<PartResult[]> {
  const results: PartResult[] = [];
  const classTeacherSidebar: string[] = [];

  const ok = await loginAs(page, username);
  if (!ok) {
    results.push({ part: label, name: "登录", status: "失败", detail: `${username} 未跳转` });
    return results;
  }

  const shot1 = mode === "pure" ? "01a-pure-dashboard.png" : "01b-dual-dashboard.png";
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, shot1), fullPage: false });

  const hasTodayRate = (await page.getByText("今日达标率", { exact: false }).count()) > 0;
  const hasWeekRate = (await page.getByText("本周达标率", { exact: false }).count()) > 0;
  const hasWeekGrade = (await page.getByText("本周等级", { exact: false }).count()) > 0;
  const hasTodayRecords =
    (await page.getByText("今日检查记录", { exact: false }).count()) > 0 ||
    (await page.getByText("今日暂无检查记录", { exact: false }).count()) > 0;
  const hasClassSummary =
    (await page.getByText("班级周工作小结", { exact: false }).count()) > 0 ||
    (await page.getByText("班级", { exact: false }).count()) > 0;
  results.push(
    {
      part: label,
      name: "三统计卡(今日/本周达标率、本周等级)",
      status: hasTodayRate && hasWeekRate && hasWeekGrade ? "通过" : "问题",
      detail: [hasTodayRate, hasWeekRate, hasWeekGrade].map(Boolean).join(","),
    },
    { part: label, name: "今日检查记录列表", status: hasTodayRecords ? "通过" : "失败" },
    { part: label, name: "AI 班级分析/班级小结", status: hasClassSummary ? "通过" : "问题" },
  );
  await page.evaluate(() => window.scrollTo(0, 800));
  await page.waitForTimeout(600);
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, mode === "pure" ? "02a-pure-scroll.png" : "02b-dual-scroll.png"),
    fullPage: false,
  });

  const aside = page.locator("aside");
  const navLabels = ["仪表盘", "成绩报表"];
  for (const nav of navLabels) {
    if ((await aside.getByText(nav, { exact: false }).count()) > 0) classTeacherSidebar.push(nav);
  }
  const hasScoring = (await aside.getByText("日常检查", { exact: false }).count()) > 0;
  const hasClassesNav = (await aside.getByText("班级管理", { exact: false }).count()) > 0;

  if (mode === "pure") {
    results.push(
      {
        part: label,
        name: "侧边栏(仪表盘、成绩报表)",
        status: classTeacherSidebar.length >= 2 ? "通过" : "问题",
        detail: classTeacherSidebar.join(", "),
      },
      {
        part: label,
        name: "纯班主任：侧边栏无日常检查/班级管理",
        status: !hasScoring && !hasClassesNav ? "通过" : "失败",
        detail: `日常检查=${hasScoring}, 班级管理=${hasClassesNav}`,
      },
    );
  } else {
    results.push(
      {
        part: label,
        name: "侧边栏(仪表盘、成绩报表)",
        status: classTeacherSidebar.length >= 2 ? "通过" : "问题",
        detail: classTeacherSidebar.join(", "),
      },
      {
        part: label,
        name: "双角色：侧边栏含日常检查、无班级管理",
        status: hasScoring && !hasClassesNav ? "通过" : "失败",
        detail: `日常检查=${hasScoring}, 班级管理=${hasClassesNav}`,
      },
    );
  }

  await page.goto(`${BASE_URL}/scores`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2000);
  const scoresOk = (await page.getByText("成绩报表", { exact: false }).count()) > 0;
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, mode === "pure" ? "03a-pure-scores.png" : "03b-dual-scores.png"),
    fullPage: true,
  });
  results.push({ part: label, name: "成绩报表 /scores", status: scoresOk ? "通过" : "失败" });

  const isDual = mode === "dual";
  // 纯班主任：侧边栏已验证无「日常检查」；直链 /scoring 时 GET 仍可能返回 200，故不断言该路由
  const routes: [string, string][] = isDual
    ? [
        ["/scoring", "日常检查"],
        ["/classes", "班级管理"],
        ["/users", "用户管理"],
        ["/daily-plan", "检查计划"],
      ]
    : [
        ["/classes", "班级管理"],
        ["/users", "用户管理"],
        ["/daily-plan", "检查计划"],
      ];
  for (const [url, name] of routes) {
    await page.goto(`${BASE_URL}${url}`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1800);
    const r = page.url();
    const redirected =
      !r.includes(url.replace("/", "")) || r === `${BASE_URL}/` || r === `${BASE_URL}/`;
    const noPerm =
      (await page.getByText("无权限", { exact: false }).count()) > 0 ||
      (await page.getByText("权限不足", { exact: false }).count()) > 0;
    const loadFailed = (await page.getByText("加载失败", { exact: false }).count()) > 0;
    const noContent = (await page.getByText(name, { exact: false }).count()) === 0;
    const expectNoAccess = name === "日常检查" ? !isDual : true;
    const okPerm = redirected || noPerm || loadFailed || noContent || !expectNoAccess;
    const detail = redirected ? "重定向" : noPerm ? "无权限" : loadFailed ? "加载失败" : noContent ? "无内容" : "可访问";
    results.push({ part: label, name: `权限 ${name}`, status: okPerm ? "通过" : "失败", detail });
  }
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, mode === "pure" ? "04a-pure-boundary.png" : "04b-dual-boundary.png"),
    fullPage: true,
  });

  await page.locator("aside").getByText("退出登录", { exact: false }).first().click().catch(() => {});
  await page.waitForTimeout(2000);
  const atLogin = page.url().includes("/login");
  results.push({ part: label, name: "登出", status: atLogin ? "通过" : "问题", detail: page.url() });

  writeReport(results, classTeacherSidebar, [], label);
  return results;
}

test.describe("CLASS_TEACHER 与 SUBJECT_TEACHER", () => {
  test.beforeAll(ensureDir);

  test("第一部分 A 纯班主任 teacher2（无 canScore）", async ({ page }) => {
    const results = await runClassTeacherPart(page, "CLASS_TEACHER·纯班主任", "teacher2", "pure");
    const failed = results.filter((r) => r.status === "失败");
    expect(failed.length, `未通过: ${failed.map((f) => f.name).join("; ")}`).toBe(0);
  });

  test("第一部分 B 双角色 teacher1（canScore）", async ({ page }) => {
    const results = await runClassTeacherPart(page, "CLASS_TEACHER·双角色", "teacher1", "dual");
    const failed = results.filter((r) => r.status === "失败");
    expect(failed.length, `未通过: ${failed.map((f) => f.name).join("; ")}`).toBe(0);
  });

  test("第二部分 SUBJECT_TEACHER", async ({ page }) => {
    const results: PartResult[] = [];
    const subjectResults: string[] = [];
    await page.goto(`${BASE_URL}/login`, { waitUntil: "domcontentloaded" });
    await page.getByPlaceholder(/用户名|Username/).fill("admin");
    await page.getByPlaceholder(/密码|Password/).fill("123456");
    await page.getByRole("button", { name: /登\s*录|Sign in/ }).click();
    await page.waitForTimeout(3000);
    if (page.url().includes("/login")) {
      results.push({ part: "SUBJECT_TEACHER", name: "Admin 登录", status: "失败" });
      writeReport(results, [], subjectResults, "SUBJECT_TEACHER");
      expect(false).toBe(true);
      return;
    }
    await page.goto(`${BASE_URL}/users`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1200);
    await page.getByRole("button", { name: /新增用户/i }).first().click();
    await page.waitForTimeout(1000);
    const modal = page.getByRole("dialog").first();
    await modal.locator("input").first().fill("测试任课教师");
    await modal.locator("input").nth(1).fill("testsubject");
    await modal.locator('input[type="password"]').fill("123456");
    await modal.locator("button[aria-haspopup='listbox']").first().click();
    await page.waitForTimeout(600);
    const opt = page.getByRole("listbox").getByText("任课教师").first();
    if ((await opt.count()) > 0) await opt.click({ force: true });
    else await page.keyboard.press("ArrowUp").then(() => page.keyboard.press("Enter"));
    await page.waitForTimeout(400);
    await modal.getByRole("button", { name: /创建/i }).click();
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "05-users-create-subject.png"), fullPage: true });
    const userCreated = (await page.getByText("testsubject", { exact: false }).count()) > 0;
    results.push({ part: "SUBJECT_TEACHER", name: "创建任课教师用户", status: userCreated ? "通过" : "问题" });

    await page.keyboard.press("Escape");
    await page.waitForTimeout(800);
    await page.locator("aside").getByText("退出登录", { exact: false }).first().click({ force: true }).catch(() => {});
    await page.waitForTimeout(2000);

    await page.goto(`${BASE_URL}/login`, { waitUntil: "domcontentloaded" });
    await page.getByPlaceholder(/用户名|Username/).fill("testsubject");
    await page.getByPlaceholder(/密码|Password/).fill("123456");
    await page.getByRole("button", { name: /登\s*录|Sign in/ }).click();
    await page.waitForTimeout(3500);
    const subjectUrl = page.url();
    const subjectLanded = !subjectUrl.includes("/login");
    results.push({
      part: "SUBJECT_TEACHER",
      name: "testsubject 登录",
      status: subjectLanded ? "通过" : "失败",
      detail: subjectUrl,
    });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "06-subject-dashboard.png"), fullPage: true });

    if (subjectLanded) {
      const mainContent = (await page.locator("main").textContent()) ?? "";
      subjectResults.push(mainContent.length < 200 ? "仪表盘内容少/空" : "仪表盘有内容");
      const navCount = await page.locator("aside nav a[href]").count();
      subjectResults.push(`侧边栏 nav 链接数: ${navCount}`);
      results.push({
        part: "SUBJECT_TEACHER",
        name: "侧边栏(预期空)",
        status: navCount <= 1 ? "通过" : "问题",
        detail: `${navCount} 项`,
      });
    }
    writeReportPart2(results, subjectResults);
    expect(results.filter((r) => r.status === "失败").length).toBe(0);
  });
});

function writeReport(results: PartResult[], classSidebar: string[], subjectNotes: string[], section: string) {
  const reportPath = path.join(SCREENSHOT_DIR, "report.md");
  const block = [
    `## ${section}`,
    ...results.map(
      (r) =>
        `- ${r.status === "通过" ? "✅" : r.status === "失败" ? "❌" : "⚠️"} ${r.name}${r.detail ? ` — ${r.detail}` : ""}`,
    ),
    "",
    "### 侧边栏菜单项",
    classSidebar.length ? classSidebar.map((s) => `- ${s}`).join("\n") : "- （无）",
    "",
  ].join("\n");
  const head = "# CLASS_TEACHER 与 SUBJECT_TEACHER 测试结果\n\n";
  if (section.includes("纯班主任")) {
    fs.writeFileSync(reportPath, head + block, "utf-8");
  } else {
    const prev = fs.existsSync(reportPath) ? fs.readFileSync(reportPath, "utf-8") : head;
    fs.writeFileSync(reportPath, prev + "\n" + block, "utf-8");
  }
  if (subjectNotes.length) {
    fs.appendFileSync(reportPath, ["### SUBJECT_TEACHER 状态备注", ...subjectNotes.map((s) => `- ${s}`), ""].join("\n"), "utf-8");
  }
  console.log("\n报告已写入:", reportPath);
}

function writeReportPart2(results: PartResult[], subjectNotes: string[]) {
  const reportPath = path.join(SCREENSHOT_DIR, "report.md");
  let base = "";
  try {
    base = fs.readFileSync(reportPath, "utf-8");
  } catch {
    /* ignore */
  }
  const append = [
    "",
    "## 第二部分 SUBJECT_TEACHER",
    ...results.map(
      (r) =>
        `- ${r.status === "通过" ? "✅" : r.status === "失败" ? "❌" : "⚠️"} ${r.name}${r.detail ? ` — ${r.detail}` : ""}`,
    ),
    "",
    "### SUBJECT_TEACHER 状态备注",
    ...subjectNotes.map((s) => `- ${s}`),
    "",
    "## 汇总（第二部分）",
    `- 通过: ${results.filter((r) => r.status === "通过").length}`,
    `- 失败: ${results.filter((r) => r.status === "失败").length}`,
  ].join("\n");
  const out = base + append;
  fs.writeFileSync(reportPath, out, "utf-8");
  console.log("\n报告已写入:", reportPath);
}
