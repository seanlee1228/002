import { DefaultSession } from "next-auth";

export type UserRole = "ADMIN" | "GRADE_LEADER" | "DUTY_TEACHER" | "SUBJECT_TEACHER" | "CLASS_TEACHER";

declare module "next-auth" {
  interface User {
    id: string;
    role: UserRole;
    username: string;
    classId: string | null;
    className: string | null;
    managedGrade: number | null;
     canScore: boolean;
  }

  interface Session {
    user: {
      id: string;
      role: UserRole;
      username: string;
      classId: string | null;
      className: string | null;
      managedGrade: number | null;
      canScore: boolean;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    role: UserRole;
    username: string;
    classId: string | null;
    className: string | null;
    managedGrade: number | null;
    canScore: boolean;
  }
}
