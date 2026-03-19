# 进程资源阈值与容量基线

## 目标

建立 Node/PM2 资源阈值与告警基线，便于在超限时告警或自动重启，避免单进程长时间占用过高内存或 CPU。

## 建议阈值（参考）

| 指标 | 建议告警阈值 | 说明 |
|------|--------------|------|
| 进程 RSS | > 512 MB | 可根据服务器内存调整；超限时考虑重启或排查泄漏 |
| Heap Used | > 256 MB | 持续增长需排查内存泄漏 |
| CPU 使用率 | > 80% 持续 1 分钟 | 短时尖峰可接受，持续高负载需关注 |
| Event loop lag | > 100 ms | 若可采集，超过则说明主线程阻塞 |

## PM2 配置建议

- **max_memory_restart**：建议设置（例如 `512M`），进程超过该内存时 PM2 自动重启，避免 OOM。
- 示例 `ecosystem.config.js` 或启动命令：
  ```bash
  pm2 start npm --name "scoring-system" -- run start --max-memory-restart 512M
  ```
  或在配置文件中：
  ```json
  { "name": "scoring-system", "script": "npm", "args": "run start", "max_memory_restart": "512M" }
  ```

## 监控与告警

- **server-monitor**：`GET /api/server-monitor` 已返回 `process.memory`（rss、heapUsed、heapTotal）、`cpu.usage`、`memory.usagePercent`。
- 建议：监控系统或定时任务定期请求该接口，当 `process.memory.rss > 阈值` 或 `memory.usagePercent > 85` 时告警。
- 容量基线：在低峰期记录一次 `process.memory` 与 `cpu.usage`，作为“正常基线”，便于对比高峰与异常。

## 耗时任务隔离

- 导出、AI 分析等耗时操作已在各自接口内执行，未单独拆进程；若未来出现明显阻塞，可考虑：
  - 将耗时任务迁至队列或独立 Worker 进程；
  - 或为长耗时接口设置更长超时并限制并发。

## 验收

- PM2 配置中已设置 `max_memory_restart`（或等效）。
- 监控/告警能基于 server-monitor 返回值在超阈值时触发告警或重启。
