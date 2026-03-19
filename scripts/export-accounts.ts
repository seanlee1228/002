#!/usr/bin/env npx tsx
/**
 * 导出账户清单表（姓名、用户名、角色、班级/年级）
 * 密码为 bcrypt 加密存储，无法导出明文；表中含说明列供下发或存档。
 * 用法: npm run data:export-accounts
 * 输出: data/账户密码表.xlsx
 */

import { PrismaClient } from "@prisma/client";
import * as XLSX from "xlsx";
import * as fs from "fs";
import * as path from "path";

const prisma = new PrismaClient();

const ROLE_LABEL: Record<string, string> = {
  ADMIN: "管理员",
  GRADE_LEADER: "年级负责人",
  DUTY_TEACHER: "值日老师",
  SUBJECT_TEACHER: "任课教师",
  CLASS_TEACHER: "班主任",
};

async function main() {
  const users = await prisma.user.findMany({
    orderBy: [{ role: "asc" }, { username: "asc" }],
    select: {
      name: true,
      username: true,
      role: true,
      managedGrade: true,
      class: { select: { name: true, grade: true, section: true } },
    },
  });

  const rows: (string | number)[][] = [
    ["姓名", "用户名", "角色", "负责年级/所属班级", "密码说明"],
    ...users.map((u) => {
      const roleLabel = ROLE_LABEL[u.role] ?? u.role;
      const classOrGrade = u.class
        ? `${u.class.name}（${u.class.grade}年级${u.class.section}班）`
        : u.managedGrade != null
          ? `${u.managedGrade}年级`
          : "—";
      return [
        u.name,
        u.username,
        roleLabel,
        classOrGrade,
        "密码为系统加密存储，无法导出明文；如需重置或初始密码请联系管理员。",
      ];
    }),
  ];

  const ws = XLSX.utils.aoa_to_sheet(rows);
  const colWidths = [
    { wch: 12 },
    { wch: 18 },
    { wch: 12 },
    { wch: 28 },
    { wch: 52 },
  ];
  ws["!cols"] = colWidths;

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "账户清单");

  const dir = path.join(process.cwd(), "data");
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const outPath = path.join(dir, "账户密码表.xlsx");
  XLSX.writeFile(wb, outPath, { bookType: "xlsx", type: "file" });

  console.log(`✅ 账户表已导出: ${outPath}`);
  console.log(`   共 ${users.length} 个账户（密码为加密存储，表中仅含说明列）`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
