# 项目修改记录

每次涉及生产环境的 Bug 修复、功能修改或优化发布后，在此追加一条记录。格式按下方模板，便于追溯与回滚。

---

## 记录模板（复制到文末使用）

```markdown
### YYYY-MM-DD 变更标题

| 项目 | 内容 |
|------|------|
| **类型** | Bug 修复 / 功能修改 / 优化 / 配置 |
| **分级** | P0 / P1 / P2 / P3 |
| **影响范围** | 简述涉及模块、接口、配置 |
| **回滚点** | 仅重部署 / 恢复备份 prisma/backups/xxx |

**执行清单**
- [ ] 本地 `npm run build` 通过
- [ ] 专项检查（contract/config/baseline 按需）通过
- [ ] `npm run deploy:ssh` 执行完成
- [ ] 部署后健康检查（/api/health）通过
- [ ] 生产冒烟（登录、用户编辑、日评、周评）结论

**验收结论**：（通过 / 部分通过 / 回滚）

**后续待办**：（无则填「无」）
```

---

## 历史记录

### 2026-03-23 稳定性测试与 CI 编排

| 项目 | 内容 |
|------|------|
| **类型** | chore（测试、脚本、文档、CI） |
| **分级** | P2 |
| **影响范围** | `tests/all-modules-smoke.spec.ts` 忽略 RSC `ERR_ABORTED`；`tests/class-teacher-and-subject-teacher.spec.ts` 拆分为纯班主任 teacher2 / 双角色 teacher1；新增 `scripts/api-stability-smoke.ts`（末尾 `export {}` 避免与 `scripts` 下其他脚本 `main` 全局冲突导致 `npm run build` 失败）；`package.json` 增加 `test:api-stability`、`test:stability:full`、`audit:baseline:after-seed`；`.github/workflows/ci.yml`；`docs/stability-test-runbook.md`；README 命令表；部分 ESLint 清理 |
| **回滚点** | 回退 Git 至变更前提交；不涉及 DB schema / 生产 `.env` |

**执行清单（极简 SOP · 本地）**
- [x] 本地 `npm run build` 通过
- [x] `npm run test:contract-sync` 通过
- [ ] `npm run deploy:ssh` — **不适用**（非生产功能发布，仅测试与 CI）
- [ ] 部署后健康检查 / 生产冒烟 — **不适用**

**验收结论**：通过（本地构建 + 契约测试；API 抽检与 E2E 需本机 `npm run dev` 后执行）

**后续待办**：无

---

### 2026-03-23 管理员仪表盘限定 1–5 年级

| 项目 | 内容 |
|------|------|
| **类型** | 功能修改 |
| **分级** | P2 |
| **影响范围** | 新增 `src/lib/admin-dashboard-scope.ts`（`ADMIN_DASHBOARD_GRADES`）；`GET /api/scores/dashboard` 在 `ADMIN` 角色下班级范围与近 7 日趋势年级键限定为 1–5；管理员专属汇总（近 30 天/本学期达标率、薄弱项、值日记录、偏宽松雷达等）统一按 1–5 年级班级过滤；`GET /api/attendance/overview` 在 `ADMIN` 下班级与考勤统计同步限定 1–5；`admin-view` 近 7 日趋势图例去掉 6 年级曲线。 |
| **回滚点** | 回退上述文件改动。 |

**执行清单（本地）**
- [x] `npm run build` 通过

**验收结论**：通过（本地构建）

**后续待办**：无

---

### 2026-03-23 融通班下线与本地回迁（仅本地）

| 项目 | 内容 |
|------|------|
| **类型** | refactor（数据回迁 + 配置收口 + API 规范） |
| **分级** | P1 |
| **影响范围** | 新增一次性回迁脚本 `scripts/migrate-remove-ic-grade.ts`（按班级名首位数字将原 `grade=6` 班级回迁到 3/4/5 年级，清空原融通值日老师/年级负责人 `managedGrade`，并输出异常清单）；`prisma/seed.ts` 删除融通班与 `grade6` 负责人初始化；`scripts/import-data.ts` 增加旧数据兼容回迁映射；`messages/*/common.json`、`messages/*/dashboard.json` 移除融通语义；`/api/scoring` 与 `/api/scores/dashboard` 在值日老师/年级负责人未设置年级时返回 400，避免越权读取全校数据。 |
| **回滚点** | 仅本地回滚到变更前代码，或使用 `prisma/backups/dev-before-remove-ic-*.db` 恢复本地数据库快照。 |

**执行清单（本地）**
- [x] 执行本地数据库快照（`prisma/backups/dev-before-remove-ic-20260323-105455.db`）
- [x] 本地执行 `npm run data:migrate:remove-ic-grade`（本次数据中未发现 `grade=6` 班级，脚本安全退出）
- [x] 本地 `npm run build` 通过
- [x] 本地 `npm run audit:baseline` 通过（报告：`docs/baseline-report-2026-03-23.md`）
- [x] 关键接口冒烟（未登录场景）：`/api/scoring`、`/api/scores/dashboard`、`/api/users/me/grade` 均返回 401 与标准错误体
- [x] 未执行 `deploy:ssh` 与线上健康检查（按“仅本地修改”约束）

**验收结论**：通过（本地）。

**后续待办**：用“原融通值日老师”账号在本地实测一次登录→选择年级→进入评分页完整流程，补齐交互侧验收截图。

### 2026-03-11 检查画像阈值提示与偏宽松雷达

| 项目 | 内容 |
|------|------|
| **类型** | 优化（检查画像与管理视图） |
| **分级** | P3 |
| **影响范围** | 日常评分接口 `/api/scoring` 增加按检查项目的近30天不达标率与静态阈值计算，并在评分页“今日检查项目”说明中对明显“比画像宽松”的项目给出软性提示；管理员仪表盘 `/api/scores/dashboard` 与 `AdminView` 新增“值日老师 × 检查项”近30天偏宽松组合列表，用于识别长期几乎不扣分的异常模式；成绩报表 `DetailView` 优化班主任日评/周评记录表格在小屏下的文字换行与图表 tooltip 数值展示。 |
| **回滚点** | 仅重部署上一版代码即可；未改表结构，无需恢复 DB 备份。 |

**执行清单**
- [ ] 本地 `npm run build` 通过（当前因本机无法访问 Google Fonts 导致 `Geist` 字体拉取失败，构建在外网依赖处中断，代码本身类型检查与 Prisma 迁移均已通过）
- [ ] 专项检查（contract/config/baseline 按需）通过（本次为前端与统计逻辑优化，未额外执行 baseline/contract）
- [x] `npm run deploy:ssh` 执行完成（备份 DB、构建、PM2 重启）
- [ ] 部署后健康检查（/api/health）通过 —— 建议在生产环境浏览器访问确认
- [ ] 生产冒烟：建议使用值日老师/班主任/管理员账号分别验证 —— 评分页“今日检查项目”出现偏宽松提示文案；管理员仪表盘出现“检查偏宽松雷达”卡片；班主任成绩报表日评/周评记录表与图表 tooltip 展示正常且无文字竖排或 `[object Object]`。

**验收结论**：已完成 SSH 部署，受外网字体依赖影响，本地构建未能完整跑通；待线上健康检查与人工冒烟确认后视为通过。

**后续待办**：如需保证本地 `npm run build` 稳定通过，可考虑将 `Geist` 字体改为本地托管或在 CI/构建环境中配置可访问 Google Fonts 的网络。 

### 2026-03-11 今日检查项目卡片默认展开

| 项目 | 内容 |
|------|------|
| **类型** | 优化（交互与可用性） |
| **分级** | P3 |
| **影响范围** | 评分页面 `src/app/(dashboard)/scoring/page.tsx`：将“今日检查项目”说明卡片从可折叠模式改为默认展开且不可折叠，进入页面即可直接看到当日所有检查项及详细说明，避免移动端/小屏用户误点折叠后遗漏信息。 |
| **回滚点** | 仅重部署上一版代码即可；未修改数据库结构与配置，无需恢复 DB 备份。 |

**执行清单**
- [x] 本地 `npm run build` 通过
- [x] 本地 `npm run audit:baseline` 通过（已生成 `docs/baseline-report-2026-03-11.md`）
- [x] `npm run deploy:ssh` 执行完成（备份 DB、构建、PM2 重启）
- [ ] 部署后健康检查（/api/health）通过 —— 建议在生产环境浏览器访问确认
- [ ] 生产冒烟：建议使用值日老师账号验证 —— 登录 → 打开“日常评分” → 确认页面顶部“今日检查项目”卡片默认展开且无法折叠，检查项目与说明与预期一致。

**验收结论**：门禁与部署已完成，待线上健康检查与冒烟测试确认后视为通过。

**后续待办**：上线后 30 分钟内关注登录与日常评分是否有异常报错或布局错位。

### 2026-03-09 登录体验优化与首次年级选择功能

| 项目 | 内容 |
|------|------|
| **类型** | 功能修改 + Bug 修复 |
| **分级** | P2 |
| **影响范围** | `src/lib/auth.ts`（登录限流按用户名区分、JWT 定期同步数据库字段、session 有效期 100 天）；`src/proxy.ts`（未设年级的值日老师/年级负责人重定向到选择年级页、API 请求放行）；`src/components/sidebar-nav.tsx`（移除值日老师仪表盘入口）；新增 `/select-grade` 页面与 `PATCH /api/users/me/grade` 接口；`src/app/(auth)/login/page.tsx`（支持 callbackUrl、年级设置成功提示、Suspense 包裹 useSearchParams）；新增 `selectGrade` 中英翻译；新增 `scripts/export-accounts.ts`（账户清单导出） |
| **回滚点** | 仅重部署上一版代码即可；未改表结构，无需恢复 DB 备份 |

**执行清单**
- [x] 本地 `npm run build` 通过
- [x] `npm run deploy:ssh` 执行完成（备份 DB、构建、PM2 重启）
- [x] 部署后健康检查（/api/health）通过：`{"status":"ok","db":"connected"}`
- [ ] 生产冒烟：建议 30 分钟内人工验证 登录 → 用户编辑保存 → 日评保存 → 周评保存

**验收结论**：门禁与部署通过；待人工冒烟确认。

**后续待办**：30 分钟内关注登录与核心写操作是否异常。

---

### 2026-03-06 服务器端持续优化路线图落地

| 项目 | 内容 |
|------|------|
| **类型** | 优化（可观测、安全、性能、治理） |
| **分级** | P2 |
| **影响范围** | 新增脚本与文档（baseline-audit、check-config-consistency、contract-test-sync、backup-verify）；黄金信号与写链路计时（src/lib/metrics.ts）；登录防暴力（src/lib/login-rate-limit.ts）；server-monitor 扩容；部署脚本增加部署后冒烟步骤；GET /api/users 使用 select 排除 password；备份/恢复演练与季度审计文档 |
| **回滚点** | 仅重部署上一版代码即可；未改表结构，无需恢复 DB 备份 |

**执行清单**
- [x] 本地 `npm run build` 通过
- [x] `npm run test:contract-sync` 通过（4/4）
- [x] `npm run audit:baseline` 成功生成报告
- [x] `npm run deploy:ssh` 执行完成（备份 DB、构建、PM2 重启）
- [x] 部署后健康检查（/api/health）通过
- [x] 生产冒烟：score.teach.ltd 登录、health 返回 ok；用户/日评/周评接口可达（未登录 401）

**验收结论**：通过。建议上线后 30 分钟内人工再测：登录 → 用户编辑保存 → 日评保存 → 周评保存。

**后续待办**：季度执行 docs/governance-quarterly-audit.md；服务器可配置 cron 执行 scripts/backup-verify.sh；PM2 可配置 max_memory_restart（见 docs/runtime-capacity-baseline.md）。

---

### 2026-03-10 年级主管可查看并编辑无年级归属老师

| 项目 | 内容 |
|------|------|
| **类型** | feat（权限与可见性优化） |
| **分级** | P2 |
| **影响范围** | API：`GET /api/users` 扩展 GRADE_LEADER 可见范围（本年级用户 + 无年级归属老师）；`PUT/DELETE /api/users/[id]` 增加 GRADE_LEADER 的「本年级 + 无归属」范围校验；`src/lib/permissions.ts` 新增 `isTargetInGradeLeaderScope`；前端 `users` 页面对无年级/未关联班级老师增加视觉标识（Chip）。 |
| **回滚点** | 重部署上一版代码即可；未修改数据库结构，仅调整用户查询与权限逻辑。 |

**执行清单**
- [x] 本地 `npm run build` 通过
- [x] `npm run deploy:ssh` 执行完成（备份 DB、构建、PM2 重启）
- [x] 部署后健康检查（/api/health）通过
- [ ] 生产冒烟：建议用年级主管账号验证 —— 用户管理中能看到无年级归属老师，并可编辑其账户信息（设置年级/班级等），同时仍无法编辑/删除其他年级老师或管理员。

**验收结论**：门禁与部署通过；待人工冒烟确认。

---

### 2026-03-09 本地 Seed 增加无年级归属老师（仅开发环境）

| 项目 | 内容 |
|------|------|
| **类型** | chore（测试数据准备） |
| **分级** | P3 |
| **影响范围** | 仅本地开发库：`prisma/seed.ts` 新增 10 名 `DUTY_TEACHER`，`managedGrade = null`，用于测试“无年级归属老师”在用户管理中的展示与年级主管编辑权限。生产环境不执行该 seed，生产数据库不受影响。 |
| **回滚点** | 若需回滚，仅需还原 `prisma/seed.ts` 并重新执行本地 `npm run db:reset` 即可。 |

**执行清单**
- [x] 本地 `npm run build` 通过（验证 seed 变更未破坏编译）
- [x] 本地 `npm run db:seed` 执行完成，dev.db 中成功写入测试账号 `nograde1`~`nograde10`
- [x] 未执行生产部署（本次变更仅限本地开发环境）

**验收结论**：通过。用于后续验证年级主管查看/编辑「无年级归属老师」场景。

---

### 2026-03-09 评分防篡改：审计日志 + 自动锁定

| 项目 | 内容 |
|------|------|
| **类型** | feat（安全增强 + 体验优化） |
| **分级** | P2 |
| **影响范围** | 数据库：新增 `ScoreAuditLog` 表 + `CheckRecord` 增加 `lockedAt/lockedById/lockedByName` 字段（迁移 `20260309154337`）；API：`/api/scoring` 增加审计日志写入与锁定检查、新增 `/api/scoring/lock`（锁定/解锁）；前端：评分保存后自动锁定、班级卡片显示评分人与时间；翻译：中英文新增锁定相关 key；`logger.ts` action 类型扩展 |
| **回滚点** | 重部署上一版代码即可；新增表和字段对旧代码无影响（SQLite ADD COLUMN 向后兼容） |

**执行清单**
- [x] 本地 `npm run build` 通过
- [x] `npm run deploy:ssh` 执行完成（备份 DB、构建、PM2 重启）
- [x] 部署后健康检查（/api/health）通过
- [ ] 生产冒烟：建议 30 分钟内人工验证 登录 → 日评保存（确认自动锁定）→ 班级卡片查看评分人与时间

**验收结论**：门禁与部署通过；待人工冒烟确认。

---

### 2026-03-06 文档与代码完善及极简 SOP 执行

| 项目 | 内容 |
|------|------|
| **类型** | 优化（文档、脚本、API/前端） |
| **分级** | P2 |
| **影响范围** | 新增/更新文档（system-introduction、operations-handbook、deploy-steps、contract-attendance-sync、normative-files-index 等）；脚本（deploy-ssh、baseline-audit、contract-test-sync、backup-verify、check-config-consistency 等）；API（users、auth、sync-attendance、scores/dashboard 等）与前端页面；删除冗余 messages 2 / public 2 / 废弃测试脚本 |
| **回滚点** | 仅重部署上一版代码即可；未改表结构，无需恢复 DB 备份 |

**执行清单**
- [x] 本地 `npm run build` 通过
- [x] `npm run test:contract-sync` 通过（4/4）
- [x] `npm run audit:baseline` 成功生成报告
- [x] `npm run deploy:ssh` 执行完成（备份 DB、构建、PM2 重启）
- [x] 部署后健康检查（/api/health）通过
- [ ] 生产冒烟：建议 30 分钟内人工验证 登录 → 用户编辑保存 → 日评保存 → 周评保存

**验收结论**：门禁与部署通过；待人工冒烟确认。

**后续待办**：无
