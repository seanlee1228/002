#!/usr/bin/env npx tsx
/**
 * 从 JSON 导入基础数据：班级、用户、固定检查项（用于服务器同步本地修改）
 * 用法: npm run data:import
 * 需将 data/classes-users.json 放到项目根目录或 data/ 下
 */

import { PrismaClient } from "@prisma/client";
import * as fs from "fs";
import * as path from "path";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

/** 导入时若 JSON 中无密码，使用此默认密码（管理员需在导入后手动重置） */
const DEFAULT_IMPORT_PASSWORD = "ChangeMe123";

interface ExportedClass {
  id: string;
  name: string;
  grade: number;
  section: number;
}

interface ExportedUser {
  name: string;
  username: string;
  password?: string;
  role: string;
  classRef: { grade: number; section: number } | null;
  managedGrade: number | null;
}

interface ExportedCheckItem {
  code: string | null;
  module: string;
  title: string;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
  planCategory: string | null;
}

interface ExportedData {
  classes: ExportedClass[];
  users: ExportedUser[];
  checkItems?: ExportedCheckItem[];
}

async function main() {
  const candidates = [
    path.join(process.cwd(), "data", "classes-users.json"),
    path.join(process.cwd(), "classes-users.json"),
  ];

  let file: string | null = null;
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      file = p;
      break;
    }
  }

  if (!file) {
    console.error("❌ 未找到 data/classes-users.json，请先在本机执行 npm run data:export 并上传该文件");
    process.exit(1);
  }

  const raw = fs.readFileSync(file, "utf-8");
  let data: ExportedData;
  try {
    data = JSON.parse(raw) as ExportedData;
  } catch (parseErr) {
    console.error("❌ 无效的 JSON 格式:", parseErr);
    process.exit(1);
  }

  // 1. 导入班级（按 grade+section upsert）
  const gradeSectionToId = new Map<string, string>();

  for (const c of data.classes) {
    const existing = await prisma.class.findUnique({
      where: { grade_section: { grade: c.grade, section: c.section } },
    });

    if (existing) {
      await prisma.class.update({
        where: { id: existing.id },
        data: { name: c.name },
      });
      gradeSectionToId.set(`${c.grade}-${c.section}`, existing.id);
    } else {
      const created = await prisma.class.create({
        data: { name: c.name, grade: c.grade, section: c.section },
      });
      gradeSectionToId.set(`${c.grade}-${c.section}`, created.id);
    }
  }

  console.log(`✅ 班级: ${data.classes.length} 个`);

  // 2. 导入用户（按 username upsert）
  for (const u of data.users) {
    const classId = u.classRef
      ? gradeSectionToId.get(`${u.classRef.grade}-${u.classRef.section}`) ?? null
      : null;

    const passwordHash =
      u.password && u.password.length > 0
        ? await bcrypt.hash(u.password, 10)
        : await bcrypt.hash(DEFAULT_IMPORT_PASSWORD, 10);

    await prisma.user.upsert({
      where: { username: u.username },
      create: {
        name: u.name,
        username: u.username,
        password: passwordHash,
        role: u.role,
        classId,
        managedGrade: u.managedGrade,
      },
      update: {
        name: u.name,
        ...(u.password && u.password.length > 0
          ? { password: await bcrypt.hash(u.password, 10) }
          : {}),
        role: u.role,
        classId,
        managedGrade: u.managedGrade,
      },
    });
  }

  console.log(`✅ 用户: ${data.users.length} 个`);

  // 3. 导入固定检查项（按 code upsert，仅 isDynamic=false 的项）
  const items = data.checkItems ?? [];
  for (const item of items) {
    if (!item.code) continue;
    await prisma.checkItem.upsert({
      where: { code: item.code },
      create: {
        code: item.code,
        module: item.module,
        title: item.title,
        description: item.description ?? null,
        sortOrder: item.sortOrder,
        isActive: item.isActive,
        isDynamic: false,
        planCategory: item.planCategory ?? null,
      },
      update: {
        title: item.title,
        description: item.description ?? null,
        sortOrder: item.sortOrder,
        isActive: item.isActive,
        planCategory: item.planCategory ?? null,
      },
    });
  }
  if (items.length) console.log(`✅ 固定检查项: ${items.length} 个`);

  console.log("导入完成。");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
