# 稳定性测试执行报告 20260301

## 执行摘要

| 阶段 | 步骤 | 结果 | 说明 |
|------|------|------|------|
| 一 | lint | ❌ 失败 | 既有 23 error、45 warning（含 _archive、prisma、多处 react-hooks/set-state-in-effect 等） |
| 一 | build | ✅ 通过 | prisma generate + migrate deploy + next build 成功 |
| 二 | GET /score | ✅ 200 | 根路径可访问 |
| 二 | GET /score/api/health | ✅ 200 | 健康检查正常 |
| 三 | E2E 全量 | ❌ 7 失败 / 1 通过 | 见下表 |

## E2E 失败明细

| Spec | 失败原因 |
|------|----------|
| admin-dashboard | 登录后 URL 断言失败：`endsWith("/")` 在 basePath 下首页为 `/score` 时不成立 |
| admin-pages | 访问 /daily-plan 时 `waitUntil: "networkidle"` 超时 60s |
| all-modules-smoke | 收集到 60 条错误：多为请求发往 `http://localhost:3000/api/...` 导致 404（见下） |
| class-teacher-and-subject-teacher | CLASS_TEACHER 账号 teacher1 登录未跳转（可能未 seed） |
| cross-role-common | 移动端 goto "/" 时 networkidle 超时 |
| duty-teacher | 登录失败：zhanglaoshi/123456 可能不存在 |
| grade-leader | 登录失败：年级负责人账号可能未 seed |

## 根因分析

### 1. API 请求未带 basePath（主要）

稳定性报告 `stability-errors.ndjson` 中大量请求为：

- `http://localhost:3000/api/attendance/overview` → 404
- `http://localhost:3000/api/daily-plan/schedule-overview` → 404
- `http://localhost:3000/api/scores/weekly-summary` → 404  
- 等

应用部署在 basePath `/score` 下，正确地址应为 `http://localhost:3000/score/api/...`。  
当前仅 `src/app/(dashboard)/users/page.tsx` 使用 `getApiUrl()`，其余页面均为裸 `fetch("/api/...")`，相对当前 origin 会请求到 `/api`，导致 404。

**建议**：全项目 fetch 统一使用 `getApiUrl("/api/...")`，或封装全局 fetch 自动加上 `NEXT_PUBLIC_BASE_PATH`。

### 2. 登录后 URL 断言过严

`admin-dashboard.spec.ts` 中：

```ts
const loginOk = afterLoginUrl.replace(/\?.*$/, "").endsWith("/") && !afterLoginUrl.includes("/login");
```

basePath 下登录成功可能跳转到 `http://localhost:3000/score`（无尾部 `/`），导致 `endsWith("/")` 为 false。  

**建议**：改为「不含 /login 且（以 /score 结尾或以 /score/ 结尾）」例如：

```ts
const loginOk = !afterLoginUrl.includes("/login") && (afterLoginUrl.replace(/\?.*$/, "").endsWith("/score") || afterLoginUrl.replace(/\?.*$/, "").endsWith("/score/"));
```

### 3. 测试账号与 seed

- duty-teacher 使用 `zhanglaoshi/123456`
- grade-leader、class-teacher 使用 seed 中定义账号

若未执行 `npm run db:seed` 或 seed 中无上述用户，对应 E2E 会登录失败。执行前请确认本地已 seed 且包含这些账号。

### 4. networkidle 超时

部分页面（如 daily-plan、dashboard）可能存在长轮询或持续请求，`waitUntil: "networkidle"` 难以满足。可改为 `domcontentloaded` 或 `load`，并适当增加关键元素 `waitForSelector`。

## 报告与产物

- 稳定性报错明细：`test-results/stability-errors.ndjson`
- 冒烟摘要：`test-results/stability-run-20260301.md`
- 各 spec 截图与 error-context：`test-results/<spec-name>-*/`

## 下一步建议

1. **优先**：全站 API 请求改为 `getApiUrl("/api/...")`（或等价 basePath 处理），消除 404。
2. 修正 admin-dashboard（及同类）登录成功断言，兼容 basePath。
3. 确认测试前执行 `npm run db:seed`，保证 teacher1、zhanglaoshi、年级负责人等账号存在。
4. 将 E2E 中易超时页面的 `waitUntil` 改为 `domcontentloaded` 并辅以关键元素等待。
