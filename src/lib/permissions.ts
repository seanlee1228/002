/**
 * 权限检查辅助函数
 * 角色层级: ADMIN > GRADE_LEADER > DUTY_TEACHER / CLASS_TEACHER
 * 预留扩展: PRINCIPAL(校长) / DIRECTOR(主任) 等更高层级
 */

/**
 * 评分权限等级（数字越大，权限越高）
 * 低权限人员不可覆盖高权限人员的评分结果
 */
export const SCORING_AUTHORITY: Record<string, number> = {
  CLASS_TEACHER: 0,
  SUBJECT_TEACHER: 5,
  DUTY_TEACHER: 10,
  GRADE_LEADER: 20,
  ADMIN: 30,
  // 预留上层角色
  // DIRECTOR: 40,
  // PRINCIPAL: 50,
};

/** 获取角色的评分权限等级 */
export function getScoringAuthority(role: string): number {
  return SCORING_AUTHORITY[role] ?? 0;
}

/**
 * 是否具备打分权限（支持“班主任+检查人员”双重身份）
 * - ADMIN / GRADE_LEADER / DUTY_TEACHER 永远可以打分
 * - 其他角色需要 canScore=true
 */
export function canUserScore(user: { role: string; canScore?: boolean }): boolean {
  if (["ADMIN", "GRADE_LEADER", "DUTY_TEACHER"].includes(user.role)) return true;
  return !!user.canScore;
}

/**
 * 带 canScore 的评分权限等级
 * - canScore=true 的 CLASS_TEACHER 视为 DUTY_TEACHER 等级（10），用于冲突判定
 */
export function getUserScoringAuthority(user: { role: string; canScore?: boolean }): number {
  if (user.role === "CLASS_TEACHER" && user.canScore) {
    return SCORING_AUTHORITY["DUTY_TEACHER"];
  }
  return getScoringAuthority(user.role);
}

/** 是否为管理级别角色（ADMIN 或 GRADE_LEADER） */
export function isManagerRole(role: string): boolean {
  return role === "ADMIN" || role === "GRADE_LEADER";
}

/** ADMIN 或 GRADE_LEADER 对应年级有权限 */
export function canManageGrade(
  role: string,
  managedGrade: number | null,
  targetGrade: number
): boolean {
  if (role === "ADMIN") return true;
  if (role === "GRADE_LEADER" && managedGrade === targetGrade) return true;
  return false;
}

/**
 * 判断年级主管是否可以「管理范围内」看到 / 操作目标用户
 *
 * 规则：
 * - 仅在 leaderManagedGrade 有值时生效
 * - 本年级班主任：
 *   - role === CLASS_TEACHER && class.grade === leaderManagedGrade
 * - 本年级值日老师：
 *   - role === DUTY_TEACHER && managedGrade === leaderManagedGrade
 * - 无年级归属（需要重点补充的场景）：
 *   - DUTY_TEACHER 或 GRADE_LEADER，且 managedGrade === null
 *   - CLASS_TEACHER，且 classId === null（未关联班级）
 */
export function isTargetInGradeLeaderScope(
  leaderManagedGrade: number | null | undefined,
  target: {
    role: string;
    managedGrade: number | null;
    classId: string | null;
    class?: { grade: number } | null;
  }
): boolean {
  if (leaderManagedGrade == null) return false;

  // 班主任：本年级班主任 或 未关联班级
  if (target.role === "CLASS_TEACHER") {
    if (target.class && target.class.grade === leaderManagedGrade) return true;
    if (!target.classId) return true;
    return false;
  }

  // 值日老师：本年级值日 或 未选年级
  if (target.role === "DUTY_TEACHER") {
    if (target.managedGrade === leaderManagedGrade) return true;
    if (target.managedGrade == null) return true;
    return false;
  }

  // 年级负责人：仅限未选年级（无归属）
  if (target.role === "GRADE_LEADER") {
    if (target.managedGrade == null) return true;
    return false;
  }

  return false;
}

/**
 * 判断操作者是否可以修改目标用户
 * 规则:
 *  - ADMIN 可以修改任何人
 *  - GRADE_LEADER 不可修改自身角色
 *  - GRADE_LEADER 不可修改 ADMIN 用户
 *  - GRADE_LEADER 不可修改其他 GRADE_LEADER 用户
 */
export function canEditUser(
  operatorRole: string,
  operatorId: string,
  targetRole: string,
  targetId: string
): boolean {
  if (operatorRole === "ADMIN") return true;
  if (operatorRole === "GRADE_LEADER") {
    // 不可修改自身
    if (operatorId === targetId) return false;
    // 不可修改 ADMIN 或其他 GRADE_LEADER
    if (targetRole === "ADMIN" || targetRole === "GRADE_LEADER") return false;
    return true;
  }
  return false;
}

/**
 * GRADE_LEADER 可以分配的角色列表（不包含 ADMIN 和 GRADE_LEADER）
 */
export function getAllowedRolesForGradeLeader(): string[] {
  return ["DUTY_TEACHER", "SUBJECT_TEACHER", "CLASS_TEACHER"];
}

/** 是否为任课教师角色 */
export function isSubjectTeacher(role: string): boolean {
  return role === "SUBJECT_TEACHER";
}

/** 是否有考勤录入权限 */
export function canRecordAttendance(role: string): boolean {
  return ["ADMIN", "GRADE_LEADER", "SUBJECT_TEACHER"].includes(role);
}

/** 是否有考勤管理权限（设置、学生管理等） */
export function canManageAttendance(role: string): boolean {
  return ["ADMIN", "GRADE_LEADER"].includes(role);
}
