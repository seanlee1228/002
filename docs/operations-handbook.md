# 单人项目运维操作指引手册

> 本手册为项目运行维护与代码修改的**唯一标准程序**。所有修改必须严格参照执行，避免生产数据丢失或项目大范围损坏。

---

## 一、核心原则

1. **生产数据不可覆盖**  
   服务器上的 `prisma/prod.db`、`.env` 不得用本机文件替换。仅允许：更新代码、在服务器上执行 `prisma migrate deploy` 做表结构扩展。

2. **部署方式仅两种**  
   - **方式 A（推荐）**：本机项目根执行 `npm run deploy:ssh`（可带 `DEPLOY_SSH_KEY=...`）。  
   - **方式 B**：本机 push 后，在服务器执行 `cd /www/wwwroot/scoring-system && ./scripts/server-deploy.sh`。  
   禁止用复制 `.db` 或 `.env` 的方式「更新」生产环境。

3. **禁止在服务器执行**  
   - `npx prisma migrate reset`、`npm run db:reset`（会清空数据库）。  
   - 未备份情况下删除或重命名 `prisma/prod.db`。

4. **路径与端口**  
   - 应用不使用 basePath，所有路径为根路径（`/`、`/login`、`/api/...`）。  
   - 本仓库在生产环境固定监听 **3001**；对外入口为 `http://score.teach.ltd`（由 Nginx vhost 代理到 3001）；`http://www.teach.ltd` 由 personal-site 使用。

---

## 二、日常修改与上线标准流程

### 1. 修改前

- 确认修改范围（Bug 修复 / 小功能 / 表结构变更）。  
- 若动表结构：只新增 migration（`npx prisma migrate dev --name 描述`），不修改已有 migration，不 reset。

### 2. 本机开发

- 在项目根目录进行代码修改。  
- 遵守 `.cursor/rules/code-standards.mdc`（命名、Import、Git 提交格式、安全、错误处理）。  
- 不引入 basePath（遵守 `.cursor/rules/no-basepath.mdc`）。

### 3. 本机自检（通过后再部署）

- 项目根执行：`npm run lint`、`npm run build`。  
- 若有相关 E2E：运行对应用例。  
- 本地 `npm run dev` 下自测关键流程。

### 4. 部署上线

- 在项目根执行（路径按实际替换）：  
  ```bash
  cd /Users/seanlee/Desktop/00-Cursor与AI工具/开发项目/class-routine-score-system
  DEPLOY_SSH_KEY="/path/to/8.145.51.48_id_ed25519" npm run deploy:ssh
  ```  
  或使用方式 B：本机 push 后，服务器执行 `cd /www/wwwroot/scoring-system && ./scripts/server-deploy.sh`。  
- 部署脚本会：打包代码（排除 node_modules、.next、.env、*.db）→ 上传 → 服务器备份 DB → 解压、npm install、build、pm2 restart。  
- 不会覆盖服务器 `prod.db` 与 `.env`。

### 5. 上线后验证

- 访问 http://score.teach.ltd，登录并验证本次修改涉及的功能。  
- 若有异常：查 `pm2 logs scoring-system`，在本机修复后重复步骤 3～4。

---

## 三、数据与配置

- **同步班级/用户/检查项**：本机 `npm run data:export` → 将 `data/classes-users.json` 上传到服务器 `data/` → 服务器执行 `npm run data:import`。禁止用复制整个数据库文件的方式。  
- **服务器 .env**：由服务器独立维护，不随部署覆盖。必要变量见 [docs/deploy-steps.md](deploy-steps.md) 第六节。  
- **数据库备份**：部署脚本会在构建前备份；另可配置定时备份（见 [docs/technical-manual.md](technical-manual.md) 3.3 节）。

---

## 四、规范文件索引（修改时需参照）

规范性文件按用途归类，**总索引**（含归类表与唯一事实来源）见 [docs/normative-files-index.md](normative-files-index.md)。

| 类别 | 文件 |
|------|------|
| **A. 数据与部署安全** | `.cursor/rules/deploy-production-data-safety.mdc` |
| **B. 路径与端口** | `.cursor/rules/no-basepath.mdc` |
| **C. 部署流程** | `.cursor/rules/deploy-redirect.mdc`、[docs/deploy-steps.md](deploy-steps.md)、[docs/ssh-deploy-troubleshoot.md](ssh-deploy-troubleshoot.md)、[docs/deploy-first-time-with-local-data.md](deploy-first-time-with-local-data.md) |
| **D. 运维标准程序** | 本手册 [docs/operations-handbook.md](operations-handbook.md) |
| **E. 代码与开发规范** | `.cursor/rules/code-standards.mdc`、`.cursor/rules/ui-component-standards.mdc`、`.cursor/rules/api-route-standards.mdc`、`.cursor/rules/i18n-bilingual-sync.mdc` |
| **F. 交互与输出约定** | `.cursor/rules/efficient-interaction.mdc`、`.cursor/rules/chinese-output.mdc`、`.cursor/rules/local-commands-cd.mdc`、`.cursor/rules/deploy-sync-reminder.mdc` |
| **G. 技术参考与清单** | [docs/technical-manual.md](technical-manual.md)、[docs/pre-launch-checklist.md](pre-launch-checklist.md) |

---

## 五、服务器信息速查

完整服务器信息见 [docs/deploy-steps.md](deploy-steps.md) 第七节。下表为精简速查：

| 项目     | 值 |
|----------|-----|
| 地址     | 8.145.51.48（域名：score.teach.ltd） |
| 项目路径 | /www/wwwroot/scoring-system/ |
| PM2 进程 | scoring-system |
| 应用端口 | 3001 |
| 访问地址 | http://score.teach.ltd |
| 宝塔面板 | http://8.145.51.48:8888 |

---

## 六、与现有文档的关系

- **本手册**：运行维护与代码修改的**标准程序**，今后所有修改均应严格参照。  
- **deploy-steps.md**：部署的详细步骤、多应用路径、Webhook 等。  
- **technical-manual.md**：技术细节、API、数据库、日志等。  
- **.cursor/rules/**：AI 与开发时自动应用的规则，与本手册一致。
