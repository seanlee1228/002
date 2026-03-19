/**
 * 兜底恢复：当基础数据导出文件中无 checkItems 时，可运行此脚本恢复 14 个固定检查项。
 * 正常应使用 npm run data:export / data:import 同步基础数据（含检查项）。
 * 用法：在项目根执行 npx tsx scripts/seed-check-items.ts
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const DAILY_ITEMS = [
  { code: "D-1", title: "教室卫生与整理", description: "地面无可见垃圾/污渍，黑板擦净；桌椅偏离不超过1/3，清洁工具和体育器材定点归位", sortOrder: 1, planCategory: "resident" as const },
  { code: "D-2", title: "包干区卫生", description: "教室外包干区域（走廊、楼梯等）地面无垃圾，墙面无明显人为污损", sortOrder: 2, planCategory: "resident" as const },
  { code: "D-3", title: "课前准备", description: "铃响后1分钟内全班就座安静，走动或聊天人数不超过2人", sortOrder: 3, planCategory: "rotating" as const },
  { code: "D-4", title: "课堂纪律", description: "趴桌、转身聊天、随意插话等违纪行为人数不超过2人", sortOrder: 4, planCategory: "rotating" as const },
  { code: "D-5", title: "课间安全", description: "走廊、楼梯、教室内无奔跑追逐、推搡、攀爬栏杆等危险行为（操场正常活动不计）", sortOrder: 5, planCategory: "rotating" as const },
  { code: "D-6", title: "眼保健操", description: "音乐响后全班安静，睁眼或讲话人数不超过2人", sortOrder: 6, planCategory: "rotating" as const },
  { code: "D-7", title: "课间操", description: "铃响后3分钟内集合完毕，队列安静整齐，动作明显不到位人数不超过全班1/5", sortOrder: 7, planCategory: "rotating" as const },
  { code: "D-8", title: "文明礼仪", description: "着装整洁，按要求穿校服（校服日）；见师长能主动问好；同学间无骂人、起外号等不文明言行", sortOrder: 8, planCategory: "rotating" as const },
  { code: "D-9", title: "放学及路队秩序", description: "路队整齐安静，无学生无故逗留；教室已断电、关窗、关门", sortOrder: 9, planCategory: "rotating" as const },
];

const WEEKLY_ITEMS = [
  { code: "W-1", title: "室外课出勤", description: "统计室外课未提前请假且无事后补假的缺勤人次：0人次 / 1人次 / ≥2人次", sortOrder: 1 },
  { code: "W-2", title: "当周安全事故记录", description: "记录需送医务室及以上处理的安全事故起数及处理情况", sortOrder: 2 },
  { code: "W-3", title: "当周学生冲突记录", description: "记录需教师介入处理或已上报的学生冲突事件", sortOrder: 3 },
  { code: "W-4", title: "当周家长有效反馈/投诉", description: "记录家长通过正式渠道提出的需学校回应或处理的诉求", sortOrder: 4 },
  { code: "W-5", title: "本周班级整体运行等级", description: "A(卓越)：达标率≥90%且无严重/一般不达标，W-1~W-4均为0；B(良好)：达标率70%~89%，单项≤1起；C(预警)：达标率<70%或有严重不达标或任一≥2起", sortOrder: 5 },
];

async function main() {
  console.log("恢复固定检查项（D-1~D-9, W-1~W-5）...");
  let created = 0;
  let updated = 0;

  for (const item of DAILY_ITEMS) {
    const existing = await prisma.checkItem.findUnique({ where: { code: item.code } });
    if (existing) {
      await prisma.checkItem.update({
        where: { code: item.code },
        data: {
          title: item.title,
          description: item.description,
          sortOrder: item.sortOrder,
          planCategory: item.planCategory,
        },
      });
      updated++;
    } else {
      await prisma.checkItem.create({
        data: {
          code: item.code,
          module: "DAILY",
          title: item.title,
          description: item.description,
          sortOrder: item.sortOrder,
          isDynamic: false,
          planCategory: item.planCategory,
        },
      });
      created++;
    }
  }

  for (const item of WEEKLY_ITEMS) {
    const existing = await prisma.checkItem.findUnique({ where: { code: item.code } });
    if (existing) {
      await prisma.checkItem.update({
        where: { code: item.code },
        data: { title: item.title, description: item.description, sortOrder: item.sortOrder },
      });
      updated++;
    } else {
      await prisma.checkItem.create({
        data: {
          code: item.code,
          module: "WEEKLY",
          title: item.title,
          description: item.description,
          sortOrder: item.sortOrder,
          isDynamic: false,
        },
      });
      created++;
    }
  }

  console.log(`✅ 完成：新增 ${created} 项，更新 ${updated} 项。`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
