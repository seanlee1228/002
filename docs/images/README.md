# 系统介绍文档截图说明

本目录用于存放《班级常规管理检查系统 —— 管理者使用介绍》中引用的界面截图。请将以下 6 张截图保存为对应文件名，放入此目录后，文档中的图片即可正常显示。

## 截图清单

| 文件名 | 页面路径 | 说明 | 建议截取范围 |
|--------|----------|------|--------------|
| `dashboard-overview.png` | 仪表盘首页 `/` | 达标率汇总、预警班级、等级趋势等全景数据 | 主体内容区，可略去侧边栏 |
| `daily-plan.png` | 检查计划 `/daily-plan` | 常驻项、轮换项与排期视图 | 计划列表或排期表区域 |
| `scoring-page.png` | 日常评分 `/scoring` | 当日检查计划、逐班逐项评分界面 | 班级选择与检查项评分区域 |
| `duty-history-profile.png` | 值日历史 `/duty-history` | 个人评分风格、达标率与全校对比 | 统计卡片或画像区域 |
| `weekly-review.png` | 周评 `/weekly-review` | W-1～W-5 填写与系统建议等级 | 周评表单与建议等级区域 |
| `scores-class-view.png` | 成绩报表（班级视角）`/scores` 或班级详情 | 单班达标率、检查项分布、趋势图 | 班级达标率与图表区域 |

## 制作建议

- 以小范围局部截取为主，聚焦核心区域，避免全屏导致信息过载
- **角色视角**：由 `scripts/screenshot-for-docs.ts` 按角色登录自动截取：
  - **值日老师**（zhanglaoshi）：`scoring-page.png`、`duty-history-profile.png`
  - **班主任**（teacher1）：`scores-class-view.png`
  - **主管/年级负责人**（grade1）：`dashboard-overview.png`、`daily-plan.png`、`weekly-review.png`
- 重新生成截图：先启动开发服务（如 `npx next dev -p 3100`），再执行  
  `PLAYWRIGHT_BASE_URL=http://localhost:3100 npx tsx scripts/screenshot-for-docs.ts`
