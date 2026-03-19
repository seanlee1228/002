# 规范性文件总览

本索引为项目规范性文件的归类与关系说明，便于查找和避免重复维护。事实性内容（如服务器信息、部署命令、端口）以「主文档」为准，其余文件做简短引用或「详见 xxx」。

---

## 一、归类表

| 类别 | 文件 | 用途 | 主文档 |
|------|------|------|--------|
| **A. 数据与部署安全** | [.cursor/rules/deploy-production-data-safety.mdc](../.cursor/rules/deploy-production-data-safety.mdc) | 生产数据保护、允许/禁止的部署方式、班级/用户/检查项同步 | 是（数据同步流程以此为准） |
| **B. 路径与端口** | [.cursor/rules/no-basepath.mdc](../.cursor/rules/no-basepath.mdc) | 禁止 basePath、应用端口 3001、入口 URL | 是（路径与端口以此为准） |
| **C. 部署流程** | [.cursor/rules/deploy-redirect.mdc](../.cursor/rules/deploy-redirect.mdc) | 用户说「部署」时默认执行 SSH 一键部署 | 与 deploy-steps 共同为准 |
| | [docs/deploy-steps.md](deploy-steps.md) | 部署步骤、多应用路径、Webhook、服务器信息速查 | 是（部署方式与服务器信息以此为准） |
| | [docs/ssh-deploy-troubleshoot.md](ssh-deploy-troubleshoot.md) | SSH 部署故障排查 | — |
| | [docs/deploy-first-time-with-local-data.md](deploy-first-time-with-local-data.md) | 首次部署并导入本地班级/用户数据 | — |
| **D. 运维标准程序** | [docs/operations-handbook.md](operations-handbook.md) | 日常修改与上线唯一标准流程 | 是（运维流程以此为准） |
| **E. 代码与开发规范** | [.cursor/rules/code-standards.mdc](../.cursor/rules/code-standards.mdc) | 命名、Import、Git 提交、安全、错误处理 | — |
| | [.cursor/rules/ui-component-standards.mdc](../.cursor/rules/ui-component-standards.mdc) | UI 组件（HeroUI、语义化变量、Modal/Button/Card） | — |
| | [.cursor/rules/api-route-standards.mdc](../.cursor/rules/api-route-standards.mdc) | API 路由（认证、验证、日志） | — |
| | [.cursor/rules/i18n-bilingual-sync.mdc](../.cursor/rules/i18n-bilingual-sync.mdc) | 国际化双语同步（messages/zh、messages/en 按命名空间分文件） | — |
| **F. 交互与输出约定** | [.cursor/rules/efficient-interaction.mdc](../.cursor/rules/efficient-interaction.mdc) | AI 回复风格、代码输出、执行策略 | — |
| | [.cursor/rules/chinese-output.mdc](../.cursor/rules/chinese-output.mdc) | 对话与计划一律中文 | — |
| | [.cursor/rules/local-commands-cd.mdc](../.cursor/rules/local-commands-cd.mdc) | 本机命令需先写 cd 到项目根 | — |
| | [.cursor/rules/deploy-sync-reminder.mdc](../.cursor/rules/deploy-sync-reminder.mdc) | 用户结束会话时提醒同步到服务器 | — |
| **G. 技术参考与清单** | [docs/technical-manual.md](technical-manual.md) | 架构、API、业务逻辑、环境变量、数据库、日志 | — |
| | [docs/pre-launch-checklist.md](pre-launch-checklist.md) | 上线前本地测试与安全抽查清单 | — |
| **H. 总索引** | 本文档 | 规范性文件一览、归类、关系与唯一事实来源 | — |

---

## 二、唯一事实来源

以下内容以「主文档」为准，修改时只改主文档，其他文件通过引用或简短说明保持一致。

| 内容 | 主文档 | 说明 |
|------|--------|------|
| 服务器信息（IP、项目路径、PM2、端口、访问地址、宝塔） | [docs/deploy-steps.md](deploy-steps.md) 第七节 | 完整表见该节；operations-handbook 第五节为精简速查 |
| 部署方式（SSH 推荐、两种方式、禁止覆盖 .db/.env） | [docs/deploy-steps.md](deploy-steps.md) 第一至三节、[.cursor/rules/deploy-redirect.mdc](../.cursor/rules/deploy-redirect.mdc) | 本机一键部署命令：`npm run deploy:ssh`（可带 DEPLOY_SSH_KEY） |
| 数据同步（班级/用户/检查项） | [.cursor/rules/deploy-production-data-safety.mdc](../.cursor/rules/deploy-production-data-safety.mdc)「若需要把班级/用户/检查项…」 | 本机 data:export → 上传 classes-users.json → 服务器 data:import |
| 路径与端口（无 basePath、3001、score.teach.ltd） | [.cursor/rules/no-basepath.mdc](../.cursor/rules/no-basepath.mdc) | 应用监听 3001；域名 score.teach.ltd（Nginx vhost 代理）；NEXTAUTH_URL=http://score.teach.ltd；NEXT_PUBLIC_BASE_PATH 留空 |

---

## 三、.cursor/rules 说明

`.cursor/rules/` 下的 `.mdc` 文件供 Cursor 自动应用。同一主题在 `docs/` 中有更详说明时，规则内可只写结论并引用 docs，避免重复维护。规则与手册一致，不得冲突。

---

## 四、其他文档

以下文档为业务或功能说明，不纳入 A～G 规范类，仅列路径与用途供查阅：

| 文件 | 用途 |
|------|------|
| [docs/school-manual.md](school-manual.md) | 学校相关业务说明 |
| [docs/attendance-reintegration-guide.md](attendance-reintegration-guide.md) | 考勤模块 reintegration 说明 |
| [docs/batch-import-template.md](batch-import-template.md) | 批量导入模板说明 |
| [docs/stability-run-*.md](stability-run-20260301.md) | 稳定性/冒烟测试记录（示例） |
