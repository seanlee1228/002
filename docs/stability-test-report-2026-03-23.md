# 全面稳定性测试报告

**执行时间**: 2026-03-23（本地）  
**仓库**: class-routine-score-system  
**范围**: ESLint、生产构建、考勤同步契约、配置审计、基线审计、Playwright E2E（含 `db:seed`）、健康检查

---

## 1. 总览

| 维度 | 结果 | 说明 |
|------|------|------|
| ESLint | **通过（0 error）** | 45 条 **warning**（未使用变量、hooks 依赖等） |
| 生产构建 `npm run build` | **通过** | Prisma + Next 编译与页面生成成功 |
| 考勤同步契约 `test:contract-sync` | **通过** | 4/4 用例 |
| 配置一致性 `audit:config` | **未通过（预期）** | 本地 `NEXTAUTH_URL=http://localhost:3001` 与脚本预期生产域名不一致 |
| 基线审计 `audit:baseline` | **已生成** | 见 `docs/baseline-report-2026-03-23.md`（执行于 seed 前，表计数与 seed 后不一致属正常） |
| `GET /api/health` | **通过** | 返回 `status: ok`、`db: connected` |
| Playwright `npm run test:e2e` | **部分失败** | **6 通过 / 2 失败** |

---

## 2. Playwright 明细

| 用例 | 结果 | 耗时（约） |
|------|------|------------|
| ADMIN 仪表盘 | 通过 | 7s |
| ADMIN 各功能页面 | 通过 | 26s |
| 全模块冒烟（ADMIN） | **失败** | 39s |
| CLASS_TEACHER 第一部分 | **失败** | 17s |
| SUBJECT_TEACHER 第二部分 | 通过 | 16s |
| 跨角色通用（登录/主题/语言等） | 通过 | 30s |
| DUTY_TEACHER 值日老师 | 通过 | 22s |
| GRADE_LEADER 年级负责人 | 通过 | 27s |

---

## 3. 失败项分析

### 3.1 全模块冒烟 `tests/all-modules-smoke.spec.ts`

- **现象**: 收集到 3 条 `requestfailed`，均为 `net::ERR_ABORTED`。
- **URL 特征**: `*_rsc=*`（Next.js RSC 飞行请求）、`/classes`、`/login`。
- **根因（推断）**: 快速连续跳转页面时，**前一次 RSC 请求被浏览器取消**，Playwright 的 `requestfailed` 仍会记录，**不等于应用错误**。
- **结论**: 更偏 **测试策略过严**，而非功能缺陷。

### 3.2 CLASS_TEACHER 第一部分 `tests/class-teacher-and-subject-teacher.spec.ts`

- **断言**: 侧边栏应 **无**「日常检查」「班级管理」。
- **现状**: Seed 中 **一年级 1 班班主任 `teacher1` 已设 `canScore`**（双角色），侧边栏会展示 **日常检查** 等入口，与用例假设冲突。
- **结论**: **测试与当前产品/种子数据不一致**，属 **用例过期**。

---

## 4. 静态与契约测试摘要

- **契约测试**: 同步重试、退避、失败不抛错等行为符合预期。
- **audit:config**: 本地开发失败为 **预期**；生产/CI 可对 `EXPECTED_DOMAIN` / 使用生产 `.env` 重跑。
- **ESLint**: 无 error；warning 建议分批清理（见改进建议）。

---

## 5. 改进建议（按优先级）

### P0 — 尽快

1. **修正 CLASS_TEACHER 用例**：按 `canScore` 分支断言——双角色班主任应 **可见**「日常检查」等；纯班主任应 **不可见**「用户/班级管理」等。或改用无 `canScore` 的账号（如 `teacher2`）跑「纯班主任」场景。
2. **放宽全模块冒烟对 `ERR_ABORTED` 的判定**：对 `?_rsc=` 或 `net::ERR_ABORTED` **不计入失败**，或改为监听 **控制台 error** + **非中止类** 网络错误。

### P1 — 短期（已实现）

3. **减少 ESLint warning**：持续清理未使用 import/变量等（可用 `npm run lint` 查看）。
4. **一键编排**：`npm run test:stability:full` = `lint` → `build` → `test:contract-sync` → `test:api-stability` → `test:e2e`。**需另开终端** `npm run dev`（3001）否则 API 抽检与 Playwright 会失败。
5. **API 抽检**：`npm run test:api-stability`（`scripts/api-stability-smoke.ts`）检查 `/api/health`、未登录时 `/api/scores/dashboard` 与 `/api/users` 应 401。

### P2 — 中期（已实现 / 约定）

6. **基线审计时机**：`npm run audit:baseline:after-seed`（先 `db:seed` 再 `audit:baseline`，表计数与种子一致）。
7. **CI 策略**：`.github/workflows/ci.yml` 在 PR/push 上跑 `lint` + `build` + `test:contract-sync`；E2E 仍建议本地或夜间任务执行。

---

## 6. 附录：本次命令参考

在项目根目录执行：

```bash
cd "/Users/seanlee/Desktop/00-Cursor与AI工具/开发项目/school-suite/class-routine-score-system"
npm run lint
npm run test:contract-sync
npm run audit:config
npm run audit:baseline
npm run build
npm run test:e2e
curl -s http://127.0.0.1:3001/api/health
```

**前置**: Playwright 需本机 `3001` 可访问；`test:e2e` 内含 `db:seed`，会重置本地 SQLite 测试数据。

---

*本报告由本次全面测试执行结果整理；详细 Playwright 输出见终端与 `playwright-report/`、`test-results/`。*
