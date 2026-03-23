/**
 * 当前用户自行设置归属年级（仅当未设置时可用）
 * 适用：值日老师、年级负责人等需 managedGrade 的角色
 */

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getClientIP, logDataChange } from "@/lib/logger";
import { getLocale, createTranslator } from "@/lib/server-i18n";
import { syncUserToAttendance, mapUserForAttendance } from "@/lib/sync-attendance";

const ALLOWED_ROLES = ["DUTY_TEACHER", "GRADE_LEADER"];
const GRADE_MIN = 1;
const GRADE_MAX = 9;

export async function PATCH(request: Request) {
  const ip = getClientIP(request);
  const locale = await getLocale();
  const t = createTranslator(locale, "api.errors");

  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
  }

  const role = session.user.role;
  if (!ALLOWED_ROLES.includes(role)) {
    return NextResponse.json({ error: t("forbidden") }, { status: 403 });
  }

  let body: { managedGrade?: number };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: t("invalidInput") ?? "请求体无效" }, { status: 400 });
  }

  const { managedGrade } = body;
  if (
    typeof managedGrade !== "number" ||
    !Number.isInteger(managedGrade) ||
    managedGrade < GRADE_MIN ||
    managedGrade > GRADE_MAX
  ) {
    return NextResponse.json(
      { error: t("invalidInput") ?? "归属年级须为 1～9 的整数" },
      { status: 400 }
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, managedGrade: true, role: true, name: true, username: true, classId: true, class: { select: { id: true, name: true, grade: true, section: true } } },
  });

  if (!user) {
    return NextResponse.json({ error: t("userNotFound") }, { status: 404 });
  }

  if (user.managedGrade != null) {
    return NextResponse.json(
      { error: "您已设置过归属年级，如需修改请联系管理员" },
      { status: 400 }
    );
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { managedGrade },
    include: {
      class: { select: { id: true, name: true, grade: true, section: true } },
    },
  });

  logDataChange("UPDATE", session.user as Parameters<typeof logDataChange>[1], "User", { id: user.id, managedGrade }, ip);
  syncUserToAttendance(mapUserForAttendance(updated));

  return NextResponse.json({ success: true, managedGrade: updated.managedGrade });
}
