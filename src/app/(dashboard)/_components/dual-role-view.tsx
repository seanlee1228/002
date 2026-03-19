"use client";

// 班主任 + 检查人员双重身份视图：融合班主任概览与值日教师今日巡查

import type { DashboardViewProps } from "../_lib/types";
import { ClassTeacherView } from "./class-teacher-view";
import { DutyTeacherView } from "./duty-teacher-view";

export function DualRoleView(props: DashboardViewProps) {
  return (
    <div className="space-y-6">
      {/* 上半部分：班级概况（完全复用班主任视图） */}
      <section className="space-y-4">
        <ClassTeacherView {...props} />
      </section>

      {/* 下半部分：今日巡查任务入口（复用值日教师视图） */}
      <section className="space-y-4">
        <DutyTeacherView {...props} />
      </section>
    </div>
  );
}

