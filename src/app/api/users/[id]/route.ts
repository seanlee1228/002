import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { isManagerRole, canEditUser, isTargetInGradeLeaderScope } from "@/lib/permissions";
import { logDataChange, logError, getClientIP } from "@/lib/logger";
import { getLocale, createTranslator } from "@/lib/server-i18n";
import {
  mapUserForAttendance,
  syncUserDeleteToAttendance,
  syncUserToAttendance,
} from "@/lib/sync-attendance";
import { recordRequest } from "@/lib/metrics";

type RouteContext = { params: Promise<{ id: string }> };

export async function PUT(request: Request, context: RouteContext) {
  const start = Date.now();
  const ip = getClientIP(request);
  const locale = await getLocale();
  const t = createTranslator(locale, "api.errors");
  let session;
  try {
    session = await getServerSession(authOptions);
  } catch (error) {
    logError("获取用户会话失败", null, error, ip);
    recordRequest("api.users.put", Date.now() - start, 401);
    return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
  }
  if (!session?.user) {
    recordRequest("api.users.put", Date.now() - start, 401);
    return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
  }
  if (!isManagerRole(session.user.role)) {
    recordRequest("api.users.put", Date.now() - start, 403);
    return NextResponse.json({ error: t("forbidden") }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const body = await request.json();
    const { name, username, password, role, classId, managedGrade, canScore } = body;

    // 参数验证
    const VALID_ROLES = ["ADMIN", "GRADE_LEADER", "DUTY_TEACHER", "CLASS_TEACHER"];
    if (name !== undefined && (typeof name !== "string" || name.trim().length === 0)) {
      recordRequest("api.users.put", Date.now() - start, 400);
      return NextResponse.json({ error: t("invalidName") || "名称不能为空" }, { status: 400 });
    }
    if (username !== undefined && (typeof username !== "string" || username.trim().length < 2)) {
      recordRequest("api.users.put", Date.now() - start, 400);
      return NextResponse.json({ error: t("invalidUsername") || "用户名至少 2 个字符" }, { status: 400 });
    }
    if (password !== undefined && (typeof password !== "string" || password.length < 4)) {
      recordRequest("api.users.put", Date.now() - start, 400);
      return NextResponse.json({ error: t("passwordTooShort") || "密码至少 4 个字符" }, { status: 400 });
    }
    if (role !== undefined && !VALID_ROLES.includes(role)) {
      recordRequest("api.users.put", Date.now() - start, 400);
      return NextResponse.json({ error: t("invalidRole") || "无效的角色" }, { status: 400 });
    }
    if (managedGrade !== undefined && managedGrade !== null && (typeof managedGrade !== "number" || managedGrade < 1 || managedGrade > 9)) {
      recordRequest("api.users.put", Date.now() - start, 400);
      return NextResponse.json({ error: "管理年级必须是 1-9 的数字" }, { status: 400 });
    }

    // 查找目标用户（包含班级年级信息，便于年级范围校验）
    const targetUser = await prisma.user.findUnique({
      where: { id },
      include: {
        class: {
          select: { grade: true },
        },
      },
    });
    if (!targetUser) {
      recordRequest("api.users.put", Date.now() - start, 404);
      return NextResponse.json({ error: t("userNotFound") }, { status: 404 });
    }

    // 基础角色层级检查（ADMIN / GRADE_LEADER）
    if (!canEditUser(session.user.role, session.user.id, targetUser.role, targetUser.id)) {
      recordRequest("api.users.put", Date.now() - start, 403);
      return NextResponse.json(
        { error: t("gradeLeaderCannotEditTarget") },
        { status: 403 }
      );
    }

    // GRADE_LEADER 仅能编辑「本年级 + 无年级归属」范围内的用户
    if (session.user.role === "GRADE_LEADER" && session.user.managedGrade != null) {
      const inScope = isTargetInGradeLeaderScope(session.user.managedGrade, {
        role: targetUser.role,
        managedGrade: targetUser.managedGrade,
        classId: targetUser.classId ?? null,
        class: targetUser.class,
      });
      if (!inScope) {
        recordRequest("api.users.put", Date.now() - start, 403);
        return NextResponse.json(
          { error: t("gradeLeaderCannotEditTarget") },
          { status: 403 }
        );
      }
    }

    // GRADE_LEADER 不可将角色提升为 ADMIN 或 GRADE_LEADER
    if (session.user.role === "GRADE_LEADER" && role !== undefined) {
      if (role === "ADMIN" || role === "GRADE_LEADER") {
        recordRequest("api.users.put", Date.now() - start, 403);
        return NextResponse.json(
          { error: t("gradeLeaderCannotSetAdminRole") },
          { status: 403 }
        );
      }
    }

    const updateData: Record<string, unknown> = {};
    if (name !== undefined) updateData.name = name;
    if (username !== undefined) updateData.username = username;
    if (role !== undefined) updateData.role = role;
    if (classId !== undefined) {
      updateData.class =
        classId && typeof classId === "string"
          ? { connect: { id: classId } }
          : { disconnect: true };
    }
    if (managedGrade !== undefined) updateData.managedGrade = managedGrade;

    // 非 GRADE_LEADER/DUTY_TEACHER 角色清除 managedGrade
    if (role !== undefined && role !== "GRADE_LEADER" && role !== "DUTY_TEACHER") {
      updateData.managedGrade = null;
    }
    // 非班主任角色清除班级关联
    if (role !== undefined && role !== "CLASS_TEACHER") {
      updateData.class = { disconnect: true };
    }

    if (canScore !== undefined) {
      updateData.canScore = role === "CLASS_TEACHER" ? !!canScore : false;
    } else if (role !== undefined && role !== "CLASS_TEACHER") {
      updateData.canScore = false;
    }

    if (password) {
      updateData.password = await bcrypt.hash(password, 10);
    }

    const user = await prisma.user.update({
      where: { id },
      data: updateData,
      include: {
        class: {
          select: { id: true, name: true, grade: true, section: true },
        },
      },
    });

    logDataChange("UPDATE", session.user as Parameters<typeof logDataChange>[1], "User", { id, ...updateData }, ip);

    const { password: _, ...userWithoutPassword } = user;
    syncUserToAttendance(mapUserForAttendance(user));
    recordRequest("api.users.put", Date.now() - start, 200);
    return NextResponse.json(userWithoutPassword);
  } catch (error) {
    logError("更新用户", session.user as Parameters<typeof logError>[1], error, ip);
    recordRequest("api.users.put", Date.now() - start, 500);
    return NextResponse.json(
      { error: t("userUpdateFailed") },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const ip = getClientIP(request);
  const locale = await getLocale();
  const t = createTranslator(locale, "api.errors");
  let session;
  try {
    session = await getServerSession(authOptions);
  } catch (error) {
    logError("获取用户会话失败", null, error, ip);
    return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
  }
  if (!session?.user) {
    return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
  }
  if (!isManagerRole(session.user.role)) {
    return NextResponse.json({ error: t("forbidden") }, { status: 403 });
  }

  try {
    const { id } = await context.params;

    // 查找目标用户（包含班级年级信息，便于年级范围校验）
    const targetUser = await prisma.user.findUnique({
      where: { id },
      include: {
        class: {
          select: { grade: true },
        },
      },
    });
    if (!targetUser) {
      return NextResponse.json({ error: t("userNotFound") }, { status: 404 });
    }

    // 基础角色层级检查
    if (!canEditUser(session.user.role, session.user.id, targetUser.role, targetUser.id)) {
      return NextResponse.json(
        { error: t("gradeLeaderCannotDeleteTarget") },
        { status: 403 }
      );
    }

    // GRADE_LEADER 仅能删除「本年级 + 无年级归属」范围内的用户
    if (session.user.role === "GRADE_LEADER" && session.user.managedGrade != null) {
      const inScope = isTargetInGradeLeaderScope(session.user.managedGrade, {
        role: targetUser.role,
        managedGrade: targetUser.managedGrade,
        classId: targetUser.classId ?? null,
        class: targetUser.class,
      });
      if (!inScope) {
        return NextResponse.json(
          { error: t("gradeLeaderCannotDeleteTarget") },
          { status: 403 }
        );
      }
    }

    await prisma.user.delete({ where: { id } });

    logDataChange("DELETE", session.user as Parameters<typeof logDataChange>[1], "User", { id, name: targetUser.name, username: targetUser.username }, ip);
    syncUserDeleteToAttendance(id);

    return NextResponse.json({ success: true });
  } catch (error) {
    logError("删除用户", session.user as Parameters<typeof logError>[1], error, ip);
    return NextResponse.json(
      { error: t("userDeleteFailed") },
      { status: 500 }
    );
  }
}
