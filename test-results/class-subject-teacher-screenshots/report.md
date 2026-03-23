# CLASS_TEACHER 与 SUBJECT_TEACHER 测试结果

## CLASS_TEACHER·纯班主任
- ✅ 三统计卡(今日/本周达标率、本周等级) — true,true,true
- ✅ 今日检查记录列表
- ✅ AI 班级分析/班级小结
- ✅ 侧边栏(仪表盘、成绩报表) — 仪表盘, 成绩报表
- ✅ 纯班主任：侧边栏无日常检查/班级管理 — 日常检查=false, 班级管理=false
- ✅ 成绩报表 /scores
- ✅ 权限 班级管理 — 重定向
- ✅ 权限 用户管理 — 重定向
- ✅ 权限 检查计划 — 无权限
- ✅ 登出 — http://localhost:3001/login

### 侧边栏菜单项
- 仪表盘
- 成绩报表

## CLASS_TEACHER·双角色
- ✅ 三统计卡(今日/本周达标率、本周等级) — true,true,true
- ✅ 今日检查记录列表
- ✅ AI 班级分析/班级小结
- ✅ 侧边栏(仪表盘、成绩报表) — 仪表盘, 成绩报表
- ✅ 双角色：侧边栏含日常检查、无班级管理 — 日常检查=true, 班级管理=false
- ✅ 成绩报表 /scores
- ✅ 权限 日常检查 — 可访问
- ✅ 权限 班级管理 — 重定向
- ✅ 权限 用户管理 — 重定向
- ✅ 权限 检查计划 — 无权限
- ✅ 登出 — http://localhost:3001/login

### 侧边栏菜单项
- 仪表盘
- 成绩报表

## 第二部分 SUBJECT_TEACHER
- ✅ 创建任课教师用户
- ✅ testsubject 登录 — http://localhost:3001/select-grade
- ⚠️ 侧边栏(预期空) — 2 项

### SUBJECT_TEACHER 状态备注
- 仪表盘内容少/空
- 侧边栏 nav 链接数: 2

## 汇总（第二部分）
- 通过: 2
- 失败: 0