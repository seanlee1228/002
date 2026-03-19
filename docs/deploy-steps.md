# 部署步骤（每次部署按此执行）

生产环境：**score.teach.ltd**（解析至阿里云 8.145.51.48），项目路径 `/www/wwwroot/scoring-system/`。

**约定：凡在本机执行的命令，均需先进入项目根目录。**  
**默认部署方式：SSH 一键部署（不经过 Git）。**

---

## 一、SSH 一键部署（推荐，每次部署执行）

本机打包 → 经 SSH/SCP 上传 → 服务器解压、安装依赖、构建、重启 PM2。**不使用 Git。**

**前置**：本机可免密 `ssh root@score.teach.ltd`（或 `ssh root@8.145.51.48`；已将本机公钥写入服务器 root 的 `~/.ssh/authorized_keys`）。若未配置，先手动 SSH 登录一次，在服务器执行：
```bash
mkdir -p ~/.ssh
echo '你的本机公钥一行' >> ~/.ssh/authorized_keys
chmod 700 ~/.ssh && chmod 600 ~/.ssh/authorized_keys
```

**每次部署（本机项目根目录）：**
```bash
cd /Users/seanlee/Desktop/00-Cursor与AI工具/开发项目/class-routine-score-system
npm run deploy:ssh
```

指定密钥（免输密码）：
```bash
DEPLOY_SSH_KEY="/Users/seanlee/Desktop/00-Cursor与AI工具/密钥与部署/8.145.51.48_id_ed25519" npm run deploy:ssh
```

在 Cursor 中说「部署」时，将执行上述 SSH 一键部署。

脚本会：打包（排除 node_modules/.next/.env 等）→ scp 上传 → 服务器备份 DB → 解压、npm install、build → pm2 restart。

**可选环境变量**：`DEPLOY_SERVER`（默认 score.teach.ltd）、`DEPLOY_USER`、`DEPLOY_REMOTE_DIR`、`DEPLOY_SSH_KEY`。

### 同步内容说明（SSH 一键部署）

| 类型 | 内容 | 说明 |
|------|------|------|
| **会同步** | 源码、配置、脚本、文档 | `src/`、`prisma/`（schema、migrations）、`scripts/`、`public/`、`messages/`、`package.json`、`next.config.ts`、`docs/` 等除下表外的项目文件 |
| **不同步** | `node_modules` | 服务器上执行 `npm install` 重新安装 |
| **不同步** | `.next` | 服务器上执行 `npm run build` 重新构建 |
| **不同步** | `.env`、`.env.*` | 服务器保留自己的生产环境变量，不覆盖 |
| **不同步** | `*.db`、`*.db-journal` | 数据库文件仅保留在服务器，不覆盖生产库 |
| **不同步** | `data/` | 班级/用户导出文件（含敏感信息）；若需同步班级/用户，请单独上传 `data/classes-users.json` 后执行 `./scripts/server-deploy.sh --with-data` |
| **不同步** | `.git`、`_archive`、`.DS_Store`、`system.log` | 与运行无关，不参与部署 |

---

## 二、自动部署（Git + Webhook，可选）

配置完成后：你在 Cursor 中说「部署」，或本地执行 `npm run deploy:push`，代码推送到 GitHub 后**服务器会自动部署**，无需再打开 Workbench 执行任何命令。

### 一次性配置（仅首次）

#### 1. 服务器安装 git 并确认脚本存在

在 **阿里云 Workbench** 终端执行：

```bash
sudo dnf install -y git
# 若 dnf 不可用，试: sudo yum install -y git

cd /www/wwwroot/scoring-system
git pull origin main
# 拉取后 scripts/server-deploy.sh 应存在
ls scripts/server-deploy.sh
```

若项目最初不是用 git clone 部署的，需先初始化并关联远程：

```bash
cd /www/wwwroot/scoring-system
git init
git remote add origin https://github.com/seanlee1228/002.git
git fetch origin main
git reset --hard origin/main
```

#### 2. 服务器 .env 添加 Webhook 相关变量

编辑 `/www/wwwroot/scoring-system/.env`，添加（密钥请自设随机字符串，如 `openssl rand -hex 32`）：

```
DEPLOY_WEBHOOK_SECRET=你生成的随机密钥
DEPLOY_PROJECT_PATH=/www/wwwroot/scoring-system
```

#### 3. 部署含 Webhook 的代码（首次手动触发一次）

本机：

```bash
cd /Users/seanlee/Desktop/00-Cursor与AI工具/开发项目/class-routine-score-system
npm run deploy:push
```

服务器 Workbench（**仅此一次**）：

```bash
cd /www/wwwroot/scoring-system
git pull origin main
npm run build
pm2 restart scoring-system
```

#### 4. 配置 GitHub Webhook

- 打开 https://github.com/seanlee1228/002/settings/hooks
- **Add webhook**
- Payload URL: `http://score.teach.ltd/api/deploy-webhook`
- Content type: `application/json`
- Secret: 与 `.env` 中 `DEPLOY_WEBHOOK_SECRET` **完全一致**
- 勾选 "Just the push event" 或保留默认
- Add webhook

### 日常部署（零手动操作）

在 Cursor 中说「部署」，或在本机项目根执行：

```bash
cd /Users/seanlee/Desktop/00-Cursor与AI工具/开发项目/class-routine-score-system
npm run deploy:push
```

推送后 GitHub 会触发 Webhook，约 30 秒内服务器自动完成 `git pull` → `npm install` → `npm run build` → `pm2 restart`。

**同步班级/用户数据**：仍需手动上传 `data/classes-users.json` 到服务器 `data/` 目录，并在服务器执行一次 `./scripts/server-deploy.sh --with-data`（或 SSH 登录后执行）。

---

## 三、手动部署（Git 方式，未配置 Webhook 时）

### 本机（先 cd 到项目根）

```bash
cd /Users/seanlee/Desktop/00-Cursor与AI工具/开发项目/class-routine-score-system
npm run deploy:push
```

### 服务器（Workbench 终端）

```bash
cd /www/wwwroot/scoring-system
git pull origin main
./scripts/server-deploy.sh
```

若需替换班级/用户：先上传 `data/classes-users.json` 到 `data/`，再执行 `./scripts/server-deploy.sh --with-data`。

---

## 四、多应用域名架构

服务器 Nginx 已配置为各应用使用独立子域名（不再使用路径前缀）：

| 域名 | 端口 | 应用 |
|------|------|------|
| `http://www.teach.ltd` | 3000 | personal-site（个人网页） |
| **http://score.teach.ltd** | 3001 | 评分系统（本仓库） |
| `http://attend.teach.ltd` | 3002 | 考勤系统 |
| `http://admin.teach.ltd` | 3003 | 管理面板 |

- **本仓库（评分系统）**：应用**固定监听 3001**（`next start -p 3001`），**不使用** Next.js basePath；Nginx 通过 `score.teach.ltd` vhost 代理到 3001。
- **考勤系统**：监听 **3002**，域名 `attend.teach.ltd`。
- **管理面板**：监听 **3003**，域名 `admin.teach.ltd`。
- **个人网页**：监听 **3000**，域名 `www.teach.ltd`。

服务器上请确认 PM2 或启动命令中，各应用端口与上表一致。  
评分系统 `.env`：`NEXTAUTH_URL=http://score.teach.ltd`，`NEXT_PUBLIC_BASE_PATH=` 留空。

Nginx 各域名 vhost 配置见 `scripts/nginx-multi-app.conf`。

**服务器端一步步操作**：见 [docs/server-multi-app-setup.md](server-multi-app-setup.md)。

---

## 五、常见报错

| 报错 | 原因 | 处理 |
|------|------|------|
| `ENOENT ... package.json` | 本机当前目录不是项目根 | 先 `cd` 到项目根再执行 |
| `git: command not found` | 服务器未安装 git | `sudo dnf install -y git` 或 `sudo yum install -y git` |
| `No such file or directory`（server-deploy.sh） | 服务器代码未拉取到最新 | `git pull origin main` 后重试 |
| `Permission denied` | 脚本或目录权限问题 | `sudo chown -R admin:admin /www/wwwroot/scoring-system` |

---

## 六、生产环境检查

| 检查项 | 说明 |
|--------|------|
| 环境变量 | `.env` 中 `DATABASE_URL`、`NEXTAUTH_URL`、`NEXTAUTH_SECRET` 已设置；启用 Webhook 时需加 `DEPLOY_WEBHOOK_SECRET`、`DEPLOY_PROJECT_PATH` |
| Git | 服务器已安装 `git`，项目目录为 git 仓库且已关联 `origin` |
| 进程 | `pm2 list` 中 `scoring-system` 为 online |
| 端口 | 应用监听 3001，Nginx 通过 `score.teach.ltd` vhost 反向代理到 3001 |

---

## 七、服务器信息速查

| 项目 | 值 |
|------|-----|
| 地址 | score.teach.ltd（8.145.51.48） |
| 项目路径 | `/www/wwwroot/scoring-system/` |
| PM2 进程名 | `scoring-system` |
| 应用端口 | **3001**（固定） |
| 访问地址 | **http://score.teach.ltd** |
| 宝塔面板 | http://8.145.51.48:8888 |
