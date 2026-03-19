# 现网基线审计报告

生成时间: 2026-03-06T03:20:34.326Z
（未设置 BASE_URL，未标注生产地址）

---

## 1. 配置清单

| 变量 | 已配置 | 说明 |
|------|--------|------|
| DATABASE_URL | 是 | - |
| NEXTAUTH_SECRET | 是 | - |
| NEXTAUTH_URL | 是 | 应与生产域名一致(如 https://score.teach.ltd) |
| DEEPSEEK_API_KEY | 是 | - |
| AI_CRON_SECRET | 是 | - |
| ATTENDANCE_SYNC_URL | 是 | - |
| ATTENDANCE_API_KEY | 是 | - |
| 应用端口(scripts.start) | 3001 | 应为 3001 |
| NEXT_PUBLIC_BASE_PATH | 未设置/空 | 应为空 |

---

## 2. 指标快照

### 数据库统计

| 表 | 数量 |
|----|------|
| users | 146 |
| classes | 39 |
| checkItems | 19 |
| checkRecords | 20 |
| dailyPlans | 5 |

### 日志

- 今日错误条数: 0
- 最近错误（最多 10 条）:
  - 2026-03-03T11:45:32.561Z 创建用户 
Invalid `__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$prisma$2
  - 2026-03-03T11:41:33.200Z 创建用户 
Invalid `__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$prisma$2
  - 2026-02-18T01:29:16.550Z 创建用户 
Invalid `__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$prisma$2
  - 2026-02-18T01:28:14.448Z 创建用户 
Invalid `__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$prisma$2
  - 2026-02-18T01:27:32.746Z 创建用户 
Invalid `__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$prisma$2
  - 2026-02-18T01:26:22.590Z 创建用户 
Invalid `__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$prisma$2
  - 2026-02-18T01:24:04.416Z 创建用户 
Invalid `__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$prisma$2
  - 2026-02-18T01:22:55.777Z 创建用户 
Invalid `__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$prisma$2
  - 2026-02-16T15:46:48.034Z 提交日评记录 
Invalid `operations.push(__TURBOPACK__imported__module__$5b$project$5d2f$src$2f
  - 2026-02-15T07:52:40.873Z 更新检查项 
Invalid `__TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$prisma$2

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
