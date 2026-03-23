#!/usr/bin/env npx tsx
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const IC_GRADE = 6;
const ALLOWED_TARGET_GRADES = new Set([3, 4, 5]);

type MigrateCandidate = {
  id: string;
  name: string;
  grade: number;
  section: number;
  targetGrade: number | null;
};

function parseTargetGrade(className: string): number | null {
  const normalized = className.trim();
  if (!/^\d{3}$/.test(normalized)) return null;
  const target = Number(normalized[0]);
  return ALLOWED_TARGET_GRADES.has(target) ? target : null;
}

async function main() {
  const startedAt = Date.now();
  console.log("开始执行：融通班下线本地回迁脚本");

  const icClasses = await prisma.class.findMany({
    where: { grade: IC_GRADE },
    orderBy: [{ name: "asc" }],
    select: { id: true, name: true, grade: true, section: true },
  });

  if (icClasses.length === 0) {
    console.log("未发现 grade=6 班级，无需迁移。");
    return;
  }

  const candidates: MigrateCandidate[] = icClasses.map((c) => ({
    ...c,
    targetGrade: parseTargetGrade(c.name),
  }));
  const valid = candidates.filter((c) => c.targetGrade != null);
  const invalid = candidates.filter((c) => c.targetGrade == null);

  const classTeacherUsers = await prisma.user.findMany({
    where: { role: "CLASS_TEACHER", classId: { in: icClasses.map((c) => c.id) } },
    select: { id: true, name: true, username: true, classId: true, managedGrade: true },
  });
  const dutyTeachersGrade6 = await prisma.user.findMany({
    where: { role: "DUTY_TEACHER", managedGrade: IC_GRADE },
    select: { id: true, name: true, username: true, managedGrade: true },
  });
  const gradeLeadersGrade6 = await prisma.user.findMany({
    where: { role: "GRADE_LEADER", managedGrade: IC_GRADE },
    select: { id: true, name: true, username: true, managedGrade: true },
  });

  const beforeSummary = {
    icClassCount: icClasses.length,
    validClassCount: valid.length,
    invalidClassCount: invalid.length,
    classTeacherCount: classTeacherUsers.length,
    dutyTeacherGrade6Count: dutyTeachersGrade6.length,
    gradeLeaderGrade6Count: gradeLeadersGrade6.length,
  };

  const result = await prisma.$transaction(async (tx) => {
    let migratedClassCount = 0;
    for (const cls of valid) {
      await tx.class.update({
        where: { id: cls.id },
        data: { grade: cls.targetGrade! },
      });
      migratedClassCount++;
    }

    let syncedClassTeacherCount = 0;
    const classTeachersToSync = await tx.user.findMany({
      where: { role: "CLASS_TEACHER", classId: { in: valid.map((c) => c.id) } },
      select: { id: true, classId: true },
    });
    for (const u of classTeachersToSync) {
      if (!u.classId) continue;
      const cls = valid.find((c) => c.id === u.classId);
      if (!cls?.targetGrade) continue;
      await tx.user.update({
        where: { id: u.id },
        data: { managedGrade: cls.targetGrade },
      });
      syncedClassTeacherCount++;
    }

    const dutyResult = await tx.user.updateMany({
      where: { role: "DUTY_TEACHER", managedGrade: IC_GRADE },
      data: { managedGrade: null },
    });
    const gradeLeaderResult = await tx.user.updateMany({
      where: { role: "GRADE_LEADER", managedGrade: IC_GRADE },
      data: { managedGrade: null },
    });

    return {
      migratedClassCount,
      syncedClassTeacherCount,
      dutyTeacherResetCount: dutyResult.count,
      gradeLeaderResetCount: gradeLeaderResult.count,
    };
  });

  const afterIcClassCount = await prisma.class.count({ where: { grade: IC_GRADE } });
  const afterDutyTeacherGrade6Count = await prisma.user.count({
    where: { role: "DUTY_TEACHER", managedGrade: IC_GRADE },
  });
  const afterGradeLeaderGrade6Count = await prisma.user.count({
    where: { role: "GRADE_LEADER", managedGrade: IC_GRADE },
  });
  const afterClassTeacherMismatchCount = await prisma.user.count({
    where: {
      role: "CLASS_TEACHER",
      classId: { in: valid.map((c) => c.id) },
      OR: [
        { managedGrade: null },
        { managedGrade: IC_GRADE },
      ],
    },
  });

  const elapsed = ((Date.now() - startedAt) / 1000).toFixed(2);

  console.log("\n=== 回迁报告 ===");
  console.log("迁移前统计:", beforeSummary);
  console.log("迁移执行结果:", result);
  console.log("迁移后校验:", {
    icClassCount: afterIcClassCount,
    dutyTeacherGrade6Count: afterDutyTeacherGrade6Count,
    gradeLeaderGrade6Count: afterGradeLeaderGrade6Count,
    classTeacherMismatchCount: afterClassTeacherMismatchCount,
  });

  if (invalid.length > 0) {
    console.log("\n需要人工处理的班级（未自动迁移）:");
    for (const item of invalid) {
      console.log(`- ${item.name} (id=${item.id}, grade=${item.grade}, section=${item.section})`);
    }
  }

  console.log(`\n完成：耗时 ${elapsed}s`);
}

main()
  .catch((error) => {
    console.error("执行失败：", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
