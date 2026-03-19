# 备份恢复演练与验收机制

## 目标

- 每周自动备份校验，确保备份文件存在且可读。
- 每月一次恢复演练，验证备份可恢复为可用库（不替换生产库）。

## 备份策略（当前）

- 部署脚本每次部署前在服务器执行：复制 `prisma/prod.db` → `prisma/backups/prod.db.{YYYYMMDD_HHMMSS}`。
- 保留最近 10 份备份，更早的自动删除。
- 路径：`/www/wwwroot/scoring-system/prisma/backups/`（生产）。

## 每周备份校验（建议 cron）

在服务器上可配置 cron，每周执行一次校验脚本（见下），失败时告警：

```bash
# 示例：每周一 2:00 校验
0 2 * * 1 cd /www/wwwroot/scoring-system && ./scripts/backup-verify.sh
```

`scripts/backup-verify.sh` 会：

1. 检查 `prisma/backups/` 下是否存在至少一份备份。
2. 对最新一份执行 SQLite 完整性检查（`PRAGMA integrity_check`）。
3. 任一失败则 exit 1，便于监控/告警。

## 每月恢复演练（手动或半自动）

**频率**：每月一次，建议固定日期（如每月第一个非工作日）。

**步骤**（在服务器上执行）：

1. **选一份备份**  
   `LATEST=$(ls -t prisma/backups/prod.db.* 2>/dev/null | head -1)`  
   若无则说明无备份，终止演练并排查备份流程。

2. **复制到临时库**  
   `cp "$LATEST" prisma/prod.db.drill`  
   使用独立文件名，避免影响当前生产库。

3. **用临时库启动一次健康检查**  
   - 临时修改 `.env` 中 `DATABASE_URL` 指向 `file:./prisma/prod.db.drill`，或  
   - 使用 `sqlite3 prisma/prod.db.drill "PRAGMA integrity_check"` 得到 `ok` 即表示文件可读且结构完整。  
   若需完整应用级验证，可在测试环境用该库启动应用并调用 `GET /api/health`。

4. **清理**  
   `rm -f prisma/prod.db.drill`  
   恢复 `.env`（若曾修改）。

5. **记录**  
   在运维日志或工单中记录：演练日期、所用备份文件、结果（通过/失败）。

## 验收标准

- **每周校验**：最新备份存在且 `PRAGMA integrity_check` 返回 `ok`。
- **每月演练**：使用该备份能完成上述步骤 2–4，且完整性检查（及可选应用健康检查）通过。

## 恢复生产（真实故障时）

仅在确认需要回滚数据时执行：

1. 停止应用：`pm2 stop scoring-system`。
2. 备份当前生产库：`cp prisma/prod.db prisma/prod.db.pre-restore.{date}`。
3. 用选定的备份覆盖：`cp prisma/backups/prod.db.{chosen} prisma/prod.db`。
4. 启动应用：`pm2 start scoring-system`。
5. 执行冒烟：`curl -s http://127.0.0.1:3001/api/health` 应返回 `"status":"ok"`。
6. 若有监控/告警，确认恢复后关闭告警并记录事件。
