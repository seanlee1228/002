# 慢查询清单与优化指引

## 目标

按 p95 耗时排序治理关键接口，通过 Prisma `select`/`include` 精简字段、减少深层 include，必要时为统计型接口增加短 TTL 缓存。

## 关键接口清单（按优先级）

| 接口 | 说明 | 当前优化建议 | 目标 p95 |
|------|------|----------------|----------|
| GET /api/scoring | 日评页数据（计划、班级、记录、画像） | 已用 include 限定；inspectorProfile 可考虑按需加载或缓存 | < 500ms |
| GET /api/scores/dashboard | 仪表盘（统计、AI 分析） | 多轮查询可合并或缓存 30–60s；AI 分析异步或缓存 | < 500ms |
| GET /api/users | 用户列表 | 使用 select 排除 password，仅 include 所需 class 字段 | < 300ms |
| GET /api/weekly-review | 周评数据 | 已按班级/周范围限定；W-5 建议计算可缓存 | < 400ms |
| GET /api/scores/detail | 评分详情 | 按日期/班级限定；避免 N+1 | < 400ms |

## 优化原则

1. **select 优先**：只查前端需要的字段，不 `select: true` 或全 include。
2. **排除敏感字段**：用户列表等接口在 Prisma 层即排除 `password`，不在应用层再删。
3. **控制 include 深度**：避免多层嵌套 include，必要时拆成多次查询或只取 ID 再按需查。
4. **统计型接口**：可增加 30–120s 内存或响应缓存，降低重复计算（需考虑数据新鲜度）。
5. **慢查询发现**：结合 server-monitor 黄金信号（byPath 的 p95/p99）与日志，定期复核本清单。

## 已做优化示例

- **GET /api/users**：`include: { class: { select: { id, name, grade, section } } }`，且用户查询使用 `select` 排除 `password`（见代码）。
- **GET /api/scoring**：计划与记录按日期、年级限定；inspectorProfile 失败不阻塞主流程。

## 验收

- 关键接口 p95 延迟 < 500ms（内网）。
- 新增或改造接口时，在本清单中补充一行并注明优化措施。
