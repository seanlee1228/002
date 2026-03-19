import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { logDataChange, logError, getClientIP } from "@/lib/logger";
import { isManagerRole } from "@/lib/permissions";
import { getLocale, createTranslator } from "@/lib/server-i18n";
import { mapUserForAttendance, syncUserToAttendance } from "@/lib/sync-attendance";

export async function GET(request: Request) {
  const locale = await getLocale();
  const t = createTranslator(locale, "api.errors");
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
  }
  if (!isManagerRole(session.user.role)) {
    return NextResponse.json({ error: t("forbidden") }, { status: 403 });
  }

  const ip = getClientIP(request);

  try {
    const isGradeLeader = session.user.role === "GRADE_LEADER";
    const managedGrade = session.user.managedGrade;

    let users;
    if (isGradeLeader && managedGrade != null) {
      // GRADE_LEADER: 返回本年级关联用户 + 无年级归属的老师
      users = await prisma.user.findMany({
        where: {
          OR: [
            // 本年级班主任
            { role: "CLASS_TEACHER", class: { grade: managedGrade } },
            // 本年级值日老师
            { role: "DUTY_TEACHER", managedGrade },
            // 无年级归属的值日老师 / 年级负责人
            { role: "DUTY_TEACHER", managedGrade: null },
            { role: "GRADE_LEADER", managedGrade: null },
            // 未关联班级的班主任
            { role: "CLASS_TEACHER", classId: null },
          ],
        },
        orderBy: [{ role: "asc" }, { name: "asc" }],
        select: {
          id: true,
          name: true,
          username: true,
          role: true,
          classId: true,
          managedGrade: true,
          canScore: true,
          createdAt: true,
          updatedAt: true,
          class: {
            select: { id: true, name: true, grade: true, section: true },
          },
        },
      });
    } else {
      // ADMIN: 返回所有用户（select 排除 password）
      users = await prisma.user.findMany({
        orderBy: [{ role: "asc" }, { name: "asc" }],
        select: {
          id: true,
          name: true,
          username: true,
          role: true,
          classId: true,
          managedGrade: true,
          canScore: true,
          createdAt: true,
          updatedAt: true,
          class: {
            select: { id: true, name: true, grade: true, section: true },
          },
        },
      });
    }

    const result = users.map((u) => u);

    return NextResponse.json(result);
  } catch (error) {
    logError("获取用户列表", session.user, error, ip);
    return NextResponse.json(
      { error: t("userLoadFailed") },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const locale = await getLocale();
  const t = createTranslator(locale, "api.errors");
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
  }
  if (!isManagerRole(session.user.role)) {
    return NextResponse.json({ error: t("forbidden") }, { status: 403 });
  }

  const ip = getClientIP(request);

  try {
    const body = await request.json();
    const { name, username, password, role, classId, managedGrade, canScore } = body;

    // 输入校验：类型 + 长度
    if (!name || typeof name !== "string" || name.trim().length < 1 || name.length > 50) {
      return NextResponse.json(
        { error: t("invalidNameFormat") },
        { status: 400 }
      );
    }
    if (!username || typeof username !== "string" || username.trim().length < 2 || username.length > 30) {
      return NextResponse.json(
        { error: t("invalidUsernameFormat") },
        { status: 400 }
      );
    }
    if (!password || typeof password !== "string" || password.length < 4 || password.length > 100) {
      return NextResponse.json(
        { error: t("invalidPasswordFormat") },
        { status: 400 }
      );
    }

    // GRADE_LEADER 不可创建 ADMIN 或 GRADE_LEADER
    if (session.user.role === "GRADE_LEADER") {
      if (role === "ADMIN" || role === "GRADE_LEADER") {
        return NextResponse.json(
          { error: t("gradeLeaderCannotCreateAdmin") },
          { status: 403 }
        );
      }
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        name,
        username,
        password: hashedPassword,
        role: role ?? "CLASS_TEACHER",
        class: classId ? { connect: { id: classId } } : undefined,
        managedGrade: (role === "GRADE_LEADER" || role === "DUTY_TEACHER") ? (managedGrade ?? null) : null,
        canScore: role === "CLASS_TEACHER" ? !!canScore : false,
      },
      include: {
        class: {
          select: { id: true, name: true, grade: true, section: true },
        },
      },
    });

    logDataChange("CREATE", session.user, "User", { id: user.id, name, username, role: role ?? "CLASS_TEACHER", classId }, ip);

    const { password: _, ...userWithoutPassword } = user;
    syncUserToAttendance(mapUserForAttendance(user));
    return NextResponse.json(userWithoutPassword);
  } catch (error) {
    logError("创建用户", session.user, error, ip);
    return NextResponse.json(
      { error: t("userCreateFailed") },
      { status: 500 }
    );
  }
}
