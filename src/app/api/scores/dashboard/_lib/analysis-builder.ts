import { prisma } from "@/lib/prisma";
import { subDays, format } from "date-fns";

type TranslatorFn = (key: string, params?: Record<string, string | number>) => string;

/**
 * [固定规则] ADMIN 全局分析
 *
 * 规则版本: v2.0
 *
 * 输入: 近30天所有日评记录 + 本周/上周/4周前达标率
 * 输出: trendData, riskAlerts(含建议), gradeComparisonData, focusClasses(含不达标原因)
 */
export async function buildAdminAnalysis(
  scopedClassIds: string[],
  _today: string,
  weekPassRate: number,
  prevWeekRate: number,
  fourWeeksAgoRate: number,
  ta: TranslatorFn,
) {
  const thirtyDaysAgo = format(subDays(new Date(), 30), "yyyy-MM-dd");
  const recentRecords = await prisma.checkRecord.findMany({
    where: {
      date: { gte: thirtyDaysAgo },
      checkItem: { module: "DAILY" },
      ...(scopedClassIds.length > 0 ? { classId: { in: scopedClassIds } } : {}),
    },
    include: { checkItem: true, class: true },
  });

  const itemFailMap: Record<string, { title: string; total: number; failed: number }> = {};
  for (const r of recentRecords) {
    const key = r.checkItem.code || r.checkItemId;
    if (!itemFailMap[key]) {
      itemFailMap[key] = { title: r.checkItem.title, total: 0, failed: 0 };
    }
    itemFailMap[key].total++;
    if (r.passed === false) itemFailMap[key].failed++;
  }

  const classFailMap: Record<string, { name: string; grade: number; total: number; passed: number }> = {};
  for (const r of recentRecords) {
    if (!classFailMap[r.classId]) {
      classFailMap[r.classId] = { name: r.class.name, grade: r.class.grade, total: 0, passed: 0 };
    }
    classFailMap[r.classId].total++;
    if (r.passed === true) classFailMap[r.classId].passed++;
  }

  const classItemFailMap: Record<string, Record<string, { title: string; total: number; failed: number }>> = {};
  for (const r of recentRecords) {
    if (!classItemFailMap[r.classId]) classItemFailMap[r.classId] = {};
    const key = r.checkItem.code || r.checkItemId;
    if (!classItemFailMap[r.classId][key]) {
      classItemFailMap[r.classId][key] = { title: r.checkItem.title, total: 0, failed: 0 };
    }
    classItemFailMap[r.classId][key].total++;
    if (r.passed === false) classItemFailMap[r.classId][key].failed++;
  }

  const gradeStatsMap: Record<number, { total: number; passed: number }> = {};
  for (const r of recentRecords) {
    const g = r.class.grade;
    if (!gradeStatsMap[g]) gradeStatsMap[g] = { total: 0, passed: 0 };
    gradeStatsMap[g].total++;
    if (r.passed === true) gradeStatsMap[g].passed++;
  }

  const weekDiff = weekPassRate - prevWeekRate;
  const monthDiff = weekPassRate - fourWeeksAgoRate;
  let summary: string;
  if (weekDiff > 2) {
    summary = ta("trendUp", { rate: weekPassRate, diff: weekDiff });
  } else if (weekDiff < -2) {
    summary = ta("trendDown", { rate: weekPassRate, diff: Math.abs(weekDiff) });
  } else {
    summary = ta("trendStable", { rate: weekPassRate });
  }
  const trendData = {
    weekRate: weekPassRate,
    prevWeekRate,
    fourWeeksAgoRate,
    weekDiff,
    monthDiff,
    summary,
  };

  const allAlerts: Array<{ title: string; detail: string; level: "high" | "medium"; suggestion: string }> = [];
  for (const [, stats] of Object.entries(itemFailMap)) {
    const failRate = stats.total > 0 ? Math.round((stats.failed / stats.total) * 100) : 0;
    if (failRate > 30) {
      allAlerts.push({
        title: stats.title,
        detail: ta("riskHighDetail", { rate: failRate }),
        level: "high",
        suggestion: ta("riskHighSuggestion", { title: stats.title }),
      });
    } else if (failRate > 15) {
      allAlerts.push({
        title: stats.title,
        detail: ta("riskMediumDetail", { rate: failRate }),
        level: "medium",
        suggestion: ta("riskMediumSuggestion", { title: stats.title }),
      });
    }
  }
  allAlerts.sort((a, b) => (a.level === "high" ? -1 : 1) - (b.level === "high" ? -1 : 1));
  const riskAlerts = allAlerts.slice(0, 5);

  const gradeRates = Object.entries(gradeStatsMap)
    .map(([g, s]) => ({ grade: Number(g), rate: s.total > 0 ? Math.round((s.passed / s.total) * 100) : 0 }))
    .sort((a, b) => a.grade - b.grade);
  const totalPassed = recentRecords.filter((r) => r.passed === true).length;
  const average = recentRecords.length > 0 ? Math.round((totalPassed / recentRecords.length) * 100) : 0;
  const gradeComparisonData = {
    period: ta("period30Days"),
    average,
    grades: gradeRates,
  };

  const focusClasses = Object.entries(classFailMap)
    .map(([classId, c]) => {
      const rate = c.total > 0 ? Math.round((c.passed / c.total) * 100) : 100;
      const classItems = classItemFailMap[classId] || {};
      const failedItems = Object.values(classItems)
        .map((item) => ({
          title: item.title,
          failRate: item.total > 0 ? Math.round((item.failed / item.total) * 100) : 0,
        }))
        .filter((item) => item.failRate > 15)
        .sort((a, b) => b.failRate - a.failRate)
        .slice(0, 3);
      return { name: c.name, rate, failedItems };
    })
    .sort((a, b) => a.rate - b.rate)
    .slice(0, 5);

  const riskAreas = Object.values(itemFailMap)
    .map((d) => ({
      title: d.title,
      failRate: d.total > 0 ? Math.round((d.failed / d.total) * 100) : 0,
      total: d.total,
      failed: d.failed,
    }))
    .filter((d) => d.failRate > 15)
    .sort((a, b) => b.failRate - a.failRate)
    .slice(0, 5);

  return {
    source: "rule" as const,
    trendData,
    riskAlerts,
    gradeComparisonData,
    focusClasses,
    riskAreas,
    recommendations: riskAlerts.map((a) => ({ title: a.title, reason: a.detail, priority: a.level })),
  };
}

/**
 * [固定规则] GRADE_LEADER 年级分析
 *
 * 规则版本: v2.0
 *
 * 输入: 指定年级班级的近30天日评记录 + 本周/上周/4周前达标率
 * 输出: trendData, classRanking, weakAreas(含建议)
 */
export async function buildGradeLeaderAnalysis(
  grade: number,
  scopedClassIds: string[],
  _today: string,
  weekPassRate: number,
  prevWeekRate: number,
  fourWeeksAgoRate: number,
  ta: TranslatorFn,
) {
  const thirtyDaysAgo = format(subDays(new Date(), 30), "yyyy-MM-dd");
  const recentRecords = await prisma.checkRecord.findMany({
    where: {
      date: { gte: thirtyDaysAgo },
      checkItem: { module: "DAILY" },
      classId: { in: scopedClassIds },
    },
    include: { checkItem: true, class: true },
  });

  const classStats: Record<string, { name: string; total: number; passed: number }> = {};
  for (const r of recentRecords) {
    if (!classStats[r.classId]) {
      classStats[r.classId] = { name: r.class.name, total: 0, passed: 0 };
    }
    classStats[r.classId].total++;
    if (r.passed === true) classStats[r.classId].passed++;
  }

  const itemFailMap: Record<string, { title: string; total: number; failed: number }> = {};
  for (const r of recentRecords) {
    const key = r.checkItem.code || r.checkItemId;
    if (!itemFailMap[key]) {
      itemFailMap[key] = { title: r.checkItem.title, total: 0, failed: 0 };
    }
    itemFailMap[key].total++;
    if (r.passed === false) itemFailMap[key].failed++;
  }

  const weekDiff = weekPassRate - prevWeekRate;
  const monthDiff = weekPassRate - fourWeeksAgoRate;
  let summary: string;
  if (weekDiff > 2) {
    summary = ta("gradeTrendUp", { grade, rate: weekPassRate, diff: weekDiff });
  } else if (weekDiff < -2) {
    summary = ta("gradeTrendDown", { grade, rate: weekPassRate, diff: Math.abs(weekDiff) });
  } else {
    summary = ta("gradeTrendStable", { grade, rate: weekPassRate });
  }
  const trendData = {
    weekRate: weekPassRate,
    prevWeekRate,
    fourWeeksAgoRate,
    weekDiff,
    monthDiff,
    summary,
  };

  const classRanking = Object.values(classStats)
    .map((c) => ({ name: c.name, rate: c.total > 0 ? Math.round((c.passed / c.total) * 100) : 0 }))
    .sort((a, b) => b.rate - a.rate);

  const allWeakAreas = Object.values(itemFailMap)
    .map((d) => ({
      title: d.title,
      failRate: d.total > 0 ? Math.round((d.failed / d.total) * 100) : 0,
    }))
    .filter((d) => d.failRate > 15)
    .sort((a, b) => b.failRate - a.failRate);

  const weakAreas = allWeakAreas.slice(0, 5).map((area) => ({
    ...area,
    suggestion: area.failRate > 30
      ? ta("weakHighSuggestion", { title: area.title })
      : ta("weakMediumSuggestion", { title: area.title }),
  }));

  const riskAreas = weakAreas.map((d) => ({
    title: d.title,
    failRate: d.failRate,
    total: 0,
    failed: 0,
  }));

  return {
    source: "rule" as const,
    trendData,
    classRanking,
    weakAreas,
    riskAreas,
    recommendations: weakAreas.map((a) => ({
      title: a.title,
      reason: a.failRate > 30 ? ta("fallbackRiskHigh", { rate: a.failRate }) : ta("fallbackRiskMedium", { rate: a.failRate }),
      priority: (a.failRate > 30 ? "high" : "medium") as "high" | "medium",
    })),
  };
}

/**
 * [固定规则] 通用降级分析（用于无数据或异常情况）
 */
export async function buildFallbackAnalysis(
  scopedClassIds: string[],
  _today: string,
  ta: TranslatorFn,
) {
  const thirtyDaysAgo = format(subDays(new Date(), 30), "yyyy-MM-dd");
  const recentRecords = await prisma.checkRecord.findMany({
    where: {
      date: { gte: thirtyDaysAgo },
      checkItem: { module: "DAILY" },
      ...(scopedClassIds.length > 0 ? { classId: { in: scopedClassIds } } : {}),
    },
    include: { checkItem: true },
  });

  const itemFailMap: Record<string, { title: string; total: number; failed: number }> = {};
  for (const r of recentRecords) {
    const key = r.checkItem.code || r.checkItemId;
    if (!itemFailMap[key]) {
      itemFailMap[key] = { title: r.checkItem.title, total: 0, failed: 0 };
    }
    itemFailMap[key].total++;
    if (r.passed === false) itemFailMap[key].failed++;
  }

  const riskAreas = Object.values(itemFailMap)
    .map((d) => ({
      title: d.title,
      failRate: d.total > 0 ? Math.round((d.failed / d.total) * 100) : 0,
      total: d.total,
      failed: d.failed,
    }))
    .filter((d) => d.failRate > 15)
    .sort((a, b) => b.failRate - a.failRate)
    .slice(0, 5);

  const recommendations: Array<{ title: string; reason: string; priority: "high" | "medium" }> = [];
  for (const area of riskAreas) {
    if (area.failRate > 30) {
      recommendations.push({
        title: area.title,
        reason: ta("fallbackFocusHigh", { rate: area.failRate }),
        priority: "high",
      });
    } else {
      recommendations.push({
        title: area.title,
        reason: ta("fallbackFocusMedium", { rate: area.failRate }),
        priority: "medium",
      });
    }
  }

  if (recommendations.length === 0) {
    recommendations.push({
      title: ta("keepCurrentPace"),
      reason: ta("keepCurrentPaceReason"),
      priority: "medium",
    });
  }

  return { source: "fallback" as const, riskAreas, recommendations };
}
