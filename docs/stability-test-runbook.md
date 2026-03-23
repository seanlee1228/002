# 稳定性测试执行说明

## 一键编排

```bash
cd /path/to/class-routine-score-system
# 终端 1：开发服务（必须）
npm run dev

# 终端 2：全链路（会 seed + Playwright，约数分钟）
npm run test:stability:full
```

`test:stability:full` 顺序：`lint` → `build` → `test:contract-sync` → `test:api-stability` → `test:e2e`。

- **api-stability** 与 **e2e** 依赖本机 **3001** 可访问；未启动 `dev` 时会失败。
- **audit:config** 未纳入全链路：本地 `NEXTAUTH_URL` 常为 `localhost`，与生产域名检查冲突；发布前在目标环境单独执行。

## 分项命令

| 命令 | 说明 |
|------|------|
| `npm run test:api-stability` | `/api/health`、未登录 `/api/scores/dashboard` 与 `/api/users` 应 401 |
| `npm run audit:baseline:after-seed` | 先 `db:seed` 再基线审计，表计数与种子一致 |
| `npm run test:e2e` | seed + 全部 Playwright |

## CI

- PR/push：`.github/workflows/ci.yml` 执行 `lint`、`build`、`test:contract-sync`（无浏览器、无 3001）。
- E2E 建议本地或夜间任务执行 `npm run test:e2e`。

## P0 测试约定（班主任）

- **teacher1**：各年级 **1 班** 班主任，`canScore=true`（双角色）。
- **teacher2**：**102** 班等，`canScore=false`（纯班主任）。
- 纯班主任用例**不**对直链 `/scoring` 做权限断言（侧边栏已验证无入口；当前 GET 行为见代码注释）。
