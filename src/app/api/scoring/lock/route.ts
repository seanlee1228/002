/**
 * 评分锁定/解锁 API
 * POST: 锁定某班某天的所有评分记录（确认提交）
 * DELETE: 解锁（仅更高权限可操作）
 */

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getClientIP, logDataChange } from "@/lib/logger";
import { canUserScore, getScoringAuthority } from "@/lib/permissions";
import { getLocale, createTranslator } from "@/lib/server-i18n";
import { getChinaToday } from "@/lib/deadline";

export async function POST(request: Request) {
  const ip = getClientIP(request);
  const locale = await getLocale();
  const t = createTranslator(locale, "api.errors");

  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
  }
  if (!canUserScore(session.user)) {
    return NextResponse.json({ error: t("forbidden") }, { status: 403 });
  }

  let body: { classId: string; date?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体无效" }, { status: 400 });
  }

  const { classId } = body;
  const date = body.date || getChinaToday();
  if (!classId) {
    return NextResponse.json({ error: "缺少 classId" }, { status: 400 });
  }

  const records = await prisma.checkRecord.findMany({
    where: { classId, date, scoredById: session.user.id, lockedAt: null },
    select: { id: true, checkItemId: true, passed: true, severity: true, optionValue: true },
  });

  if (records.length === 0) {
    return NextResponse.json({ error: "没有可锁定的记录（可能已锁定或非本人评分）" }, { status: 400 });
  }

  const now = new Date();
  const ops = records.map((r) =>
    prisma.checkRecord.update({
      where: { id: r.id },
      data: { lockedAt: now, lockedById: session.user.id, lockedByName: session.user.name ?? "" },
    })
  );

  const auditOps = records.map((r) =>
    prisma.scoreAuditLog.create({
      data: {
        checkRecordId: r.id,
        classId,
        date,
        checkItemId: r.checkItemId,
        action: "LOCK",
        newPassed: r.passed,
        newSeverity: r.severity,
        newOptionValue: r.optionValue,
        operatorId: session.user.id,
        operatorName: session.user.name ?? "",
        operatorRole: session.user.role,
      },
    })
  );

  await prisma.$transaction([...ops, ...auditOps]);

  logDataChange("LOCK", session.user, "CheckRecord", { classId, date, count: records.length }, ip);

  return NextResponse.json({ success: true, locked: records.length });
}

export async function DELETE(request: Request) {
  const ip = getClientIP(request);
  const locale = await getLocale();
  const t = createTranslator(locale, "api.errors");

  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: t("unauthorized") }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const classId = searchParams.get("classId");
  const date = searchParams.get("date") || getChinaToday();

  if (!classId) {
    return NextResponse.json({ error: "缺少 classId" }, { status: 400 });
  }

  const records = await prisma.checkRecord.findMany({
    where: { classId, date, lockedAt: { not: null } },
    select: { id: true, checkItemId: true, scoredByRole: true, lockedById: true, passed: true, severity: true, optionValue: true },
  });

  if (records.length === 0) {
    return NextResponse.json({ error: "没有已锁定的记录" }, { status: 400 });
  }

  const myAuthority = getScoringAuthority(session.user.role);
  for (const r of records) {
    const lockedAuthority = getScoringAuthority(r.scoredByRole ?? "DUTY_TEACHER");
    if (myAuthority <= lockedAuthority && r.lockedById !== session.user.id) {
      return NextResponse.json(
        { error: "权限不足，只有更高权限才能解锁他人的评分" },
        { status: 403 }
      );
    }
  }

  const now = new Date();
  const ops = records.map((r) =>
    prisma.checkRecord.update({
      where: { id: r.id },
      data: { lockedAt: null, lockedById: null, lockedByName: null },
    })
  );

  const auditOps = records.map((r) =>
    prisma.scoreAuditLog.create({
      data: {
        checkRecordId: r.id,
        classId,
        date,
        checkItemId: r.checkItemId,
        action: "UNLOCK",
        newPassed: r.passed,
        newSeverity: r.severity,
        newOptionValue: r.optionValue,
        operatorId: session.user.id,
        operatorName: session.user.name ?? "",
        operatorRole: session.user.role,
      },
    })
  );

  await prisma.$transaction([...ops, ...auditOps]);

  logDataChange("UNLOCK", session.user, "CheckRecord", { classId, date, count: records.length }, ip);

  return NextResponse.json({ success: true, unlocked: records.length });
}
