# 评分系统 → 考勤系统 同步契约

## 概述

评分系统在班级/用户增删改时，向考勤系统推送数据，供考勤系统保持用户与班级一致。本契约约定请求格式、重试与失败语义。

## 端点

- **URL**: `{ATTENDANCE_SYNC_URL}/api/external/sync-users`
- **方法**: `POST`
- **认证**: Header `X-API-Key: {ATTENDANCE_API_KEY}`

## 请求体（JSON）

```json
{
  "requestId": "string（唯一标识一次同步请求）",
  "classes": ["可选，班级数组"],
  "users": ["可选，用户数组"],
  "deleteClasses": ["可选，要删除的班级 ID"],
  "deleteUsers": ["可选，要删除的用户 ID"]
}
```

- `requestId`: 格式 `{prefix}-{timestamp}-{random}`，用于日志与排错。
- 班级项: `{ id, name, grade, section }`
- 用户项: `{ id, name, username, role?, classId?, managedGrade? }`

## 超时与重试

- **超时**: 依赖运行环境 `fetch` 默认超时（未单独设置）。
- **重试**: 失败（网络异常或 HTTP 非 2xx）时最多重试 **3 次**。
- **退避**: 指数退避，首次延迟 500ms，其后 500 * 2^(attempt-1) ms。

## 失败语义

- 同步为 **尽力而为**：失败时仅打日志，不阻塞评分系统主流程。
- 考勤端返回 4xx/5xx 或网络异常时，按上述重试；3 次均失败后放弃，不抛错。
- 考勤端返回 200 但 body 中 `failed` 数组非空时，视为部分失败，打 warning 日志后视为成功结束。

## 环境变量

- `ATTENDANCE_SYNC_URL`: 考勤系统根 URL（如 `https://attend.teach.ltd`）。
- `ATTENDANCE_API_KEY`: 考勤系统提供的 API 密钥。  
二者需同时配置，否则同步逻辑不发起请求。

## 契约测试与失败注入

- 契约测试见 `scripts/contract-test-sync.ts`，使用 mock fetch 验证重试次数与退避。
- 失败注入：mock 连续返回 500，验证第 3 次请求后不再重试；mock 第 1 次 500、第 2 次 200，验证第 2 次成功即返回。
