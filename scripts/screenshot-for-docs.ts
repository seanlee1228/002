/**
 * 为《班级常规管理检查系统 —— 管理者使用介绍》截取 6 张关键界面图。
 * 按角色分别登录：值日老师、班主任、主管，确保每张截图为该角色视角。
 * 使用方式：先启动开发服务器（如 npm run dev -p 3100），再执行：
 *   PLAYWRIGHT_BASE_URL=http://localhost:3100 npx tsx scripts/screenshot-for-docs.ts
 */
import { chromium } from "playwright";
import * as fs from "fs";
import * as path from "path";

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3001";
const OUT_DIR = path.join(process.cwd(), "docs", "images");

type RoleCapture = {
  role: string;
  username: string;
  password: string;
  pages: { url: string; filename: string }[];
};

const ROLE_CAPTURES: RoleCapture[] = [
  {
    role: "值日老师",
    username: "zhanglaoshi",
    password: "123456",
    pages: [
      { url: "/scoring", filename: "scoring-page.png" },
      { url: "/duty-history", filename: "duty-history-profile.png" },
    ],
  },
  {
    role: "班主任",
    username: "teacher1",
    password: "123456",
    pages: [{ url: "/scores", filename: "scores-class-view.png" }],
  },
  {
    role: "主管（年级负责人）",
    username: "grade1",
    password: "123456",
    pages: [
      { url: "/", filename: "dashboard-overview.png" },
      { url: "/daily-plan", filename: "daily-plan.png" },
      { url: "/weekly-review", filename: "weekly-review.png" },
    ],
  },
];

async function loginAndCapture(
  browser: import("playwright").Browser,
  { role, username, password, pages }: RoleCapture
) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();

  try {
    await page.goto(`${BASE_URL}/login`, { waitUntil: "domcontentloaded", timeout: 30000 });
    const usernameInput = page.getByRole("textbox").first();
    await usernameInput.waitFor({ state: "visible", timeout: 45000 });
    await usernameInput.fill(username);
    const passwordInput = page.getByRole("textbox").nth(1);
    await passwordInput.fill(password);
    await page.getByRole("button", { name: /登\s*录|Sign in/ }).click();
    await page.waitForURL(/\/(\?.*)?$/, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(2000);
    if (page.url().includes("/login")) {
      throw new Error(`登录失败（${role} ${username}），请确认开发服务器已启动且该账号可用`);
    }

    for (const { url, filename } of pages) {
      await page.goto(`${BASE_URL}${url}`, { waitUntil: "domcontentloaded", timeout: 15000 });
      await page.waitForTimeout(1500);
      const outPath = path.join(OUT_DIR, filename);
      await page.screenshot({ path: outPath, fullPage: false });
      console.log(`  [${role}] 已保存: ${filename}`);
    }
  } finally {
    await context.close();
  }
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({ headless: true });

  try {
    for (const cap of ROLE_CAPTURES) {
      console.log(`\n📷 ${cap.role} (${cap.username})`);
      await loginAndCapture(browser, cap);
    }
    console.log("\n✅ 全部截图已保存至 docs/images/");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
