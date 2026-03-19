# 季度化架构与安全审计流程

## 目标

每季度执行一次架构、规范与安全基线审计，确保与《服务器端持续优化路线图》对齐，并形成可追溯记录。

## 频率与负责人

- **频率**：每季度末（或下一季度首周）完成当季审计。
- **负责人**：技术负责人或指定运维/开发。

## 审计清单

### 1. 架构与配置

- [ ] 运行 `npm run audit:config`，确认 NEXTAUTH_URL、端口、NEXT_PUBLIC_BASE_PATH 与生产一致。
- [ ] 运行 `npm run audit:baseline`，审阅《现网基线报告》中的配置与风险项。
- [ ] 确认 Nginx vhost 生效路径（如 `/etc/nginx/conf.d/`）与域名→端口映射无误。
- [ ] 确认跨系统（考勤）契约文档 `docs/contract-attendance-sync.md` 与实现一致。

### 2. 稳定性与可观测

- [ ] 检查 server-monitor 黄金信号（关键接口 p95/p99、错误率）是否在验收范围内。
- [ ] 确认部署脚本包含部署后冒烟（健康检查），失败时退出并提示。
- [ ] 运行 `npm run test:contract-sync`，确认跨系统契约与失败注入测试通过。

### 3. 数据与备份

- [ ] 确认备份目录存在且最近一次部署/备份时间合理。
- [ ] 运行 `npm run audit:backup-verify`（或在服务器执行 `scripts/backup-verify.sh`），确认最新备份完整性。
- [ ] 当季至少执行一次《备份恢复演练》（见 `docs/backup-restore-drill.md`）并记录结果。

### 4. 安全（ASVS L2 相关）

- [ ] 确认登录失败速率限制已启用（15 分钟内同一 IP 超过 5 次失败则拒绝）。
- [ ] 确认敏感数据：导出不含密码，导入脚本强制改密策略。
- [ ] 审阅 API 鉴权顺序与错误返回（401/403/500）是否统一、敏感信息是否脱敏。

### 5. 代码规范

- [ ] 关键 API 无裸 `console.error`，均使用 `logError`。
- [ ] 新增/变更环境变量已同步到 `src/lib/env.ts` 校验与文档。

## 产出与留存

- 当季《现网基线报告》留存（如 `docs/baseline-report-YYYY-MM-DD.md`）。
- 审计结果摘要：通过项 / 未通过项 / 改进计划，可记录在工单、Notion 或 `docs/` 下的季度审计记录文件中。
- 未通过项需在当季或下一季迭代中纳入改进并闭环。

## 参考

- 路线图：`.cursor/plans/` 下《服务器端持续优化路线图》
- 部署与备份：`docs/deploy-steps.md`、`docs/backup-restore-drill.md`
- 契约与测试：`docs/contract-attendance-sync.md`、`npm run test:contract-sync`
