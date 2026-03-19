# Nginx vhost 迁移说明

生产环境 Nginx 主配置仅加载 `/etc/nginx/conf.d/*.conf`。  
若 `attend.teach.ltd`、`admin.teach.ltd` 的配置只存在于宝塔目录 `/www/server/panel/vhost/nginx/`，则**不会生效**，需迁移到 `/etc/nginx/conf.d/`。

## 1. 检查当前加载的配置

在服务器执行：

```bash
nginx -T 2>&1 | grep '# configuration file'
```

确认列表中是否包含 `attend.teach.ltd`、`admin.teach.ltd` 的配置文件。

## 2. 若未加载，在 /etc/nginx/conf.d/ 下新增

### attend.teach.ltd（考勤系统，端口 3002）

创建 `/etc/nginx/conf.d/attend.teach.ltd.conf`（HTTPS 需证书时再补 listen 443 块）：

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name attend.teach.ltd;
    location / {
        proxy_pass http://127.0.0.1:3002;
        proxy_set_header Host $http_host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### admin.teach.ltd（管理面板，端口 3003）

创建 `/etc/nginx/conf.d/admin.teach.ltd.conf`：

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name admin.teach.ltd;
    location / {
        proxy_pass http://127.0.0.1:3003;
        proxy_set_header Host $http_host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

## 3. 测试并重载

```bash
nginx -t && systemctl reload nginx
```

## 4. 可选：清理宝塔目录中的残留

若已确认上述域名均由 `/etc/nginx/conf.d/` 提供，可将 `/www/server/panel/vhost/nginx/` 下同名 conf 重命名为 `.bak` 避免混淆（不要直接删除，以便回滚）。  
**注意**：修改宝塔管理的 vhost 可能被面板覆盖，以实际运维方式为准。
