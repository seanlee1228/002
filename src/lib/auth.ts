import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { logAuth, getClientIP } from "@/lib/logger";
import { recordRequest } from "@/lib/metrics";
import { isRateLimited, recordFailure, clearFailures } from "@/lib/login-rate-limit";
import type { UserRole } from "@/types/next-auth";

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        username: { label: "用户名", type: "text" },
        password: { label: "密码", type: "password" },
      },
      async authorize(credentials, req) {
        const start = Date.now();
        const rawIp =
          (req as unknown as { request?: Request })?.request
            ? getClientIP((req as unknown as { request: Request }).request)
            : "unknown";
        // 本地/无代理时 rawIp 为 "unknown"，所有人共用一个 key 会误伤；改为按用户名限流
        const rateLimitKey =
          rawIp !== "unknown"
            ? rawIp
            : `anon:${(credentials?.username ?? "").toString().trim() || "unknown"}`;

        if (isRateLimited(rateLimitKey)) {
          logAuth("LOGIN_FAILED", credentials?.username ?? "unknown", {
            detail: "登录尝试过于频繁，请稍后再试",
            ip: rawIp,
          });
          recordRequest("auth.login", Date.now() - start, 429);
          return null;
        }

        if (!credentials?.username || !credentials?.password) {
          logAuth("LOGIN_FAILED", credentials?.username ?? "unknown", {
            detail: "缺少用户名或密码",
            ip: rawIp,
          });
          recordFailure(rateLimitKey);
          recordRequest("auth.login", Date.now() - start, 401);
          return null;
        }

        const username = credentials.username.trim();
        const password = credentials.password.trim();
        if (!username || !password) {
          logAuth("LOGIN_FAILED", username || "unknown", {
            detail: "缺少用户名或密码",
            ip: rawIp,
          });
          recordFailure(rateLimitKey);
          recordRequest("auth.login", Date.now() - start, 401);
          return null;
        }

        const user = await prisma.user.findUnique({
          where: { username },
          include: { class: true },
        });

        if (!user) {
          logAuth("LOGIN_FAILED", username, {
            detail: "用户不存在",
            ip: rawIp,
          });
          recordFailure(rateLimitKey);
          recordRequest("auth.login", Date.now() - start, 401);
          return null;
        }

        const isPasswordValid = await bcrypt.compare(password, user.password);

        if (!isPasswordValid) {
          logAuth("LOGIN_FAILED", username, {
            detail: "密码错误",
            ip: rawIp,
          });
          recordFailure(rateLimitKey);
          recordRequest("auth.login", Date.now() - start, 401);
          return null;
        }

        // 登录成功
        clearFailures(rateLimitKey);
        logAuth("LOGIN_SUCCESS", user.username, {
          role: user.role,
          ip: rawIp,
        });

        recordRequest("auth.login", Date.now() - start, 200);
        return {
          id: user.id,
          name: user.name,
          username: user.username,
          role: user.role as UserRole,
          classId: user.classId,
          className: user.class?.name || null,
          managedGrade: user.managedGrade ?? null,
          canScore: user.canScore ?? false,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.username = user.username;
        token.classId = user.classId;
        token.className = user.className;
        token.managedGrade = user.managedGrade;
        token.canScore = user.canScore;
      }
      // 验证用户是否仍存在于数据库并同步关键字段（节流：每 5 分钟最多查一次）
      if (token.id) {
        const now = Date.now();
        const lastVerified = (token as { lastVerified?: number }).lastVerified ?? 0;
        const throttleMs = 5 * 60 * 1000;
        if (now - lastVerified >= throttleMs) {
          const dbUser = await prisma.user.findUnique({
            where: { id: token.id },
            select: { id: true, role: true, managedGrade: true, classId: true, canScore: true, class: { select: { name: true } } },
          });
          if (!dbUser) {
            return {} as typeof token;
          }
          token.role = dbUser.role as UserRole;
          token.managedGrade = dbUser.managedGrade ?? null;
          token.classId = dbUser.classId ?? null;
          token.className = dbUser.class?.name ?? null;
          token.canScore = dbUser.canScore ?? false;
          (token as unknown as Record<string, unknown>).lastVerified = now;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id;
        session.user.role = token.role;
        session.user.username = token.username;
        session.user.classId = token.classId;
        session.user.className = token.className;
        session.user.managedGrade = token.managedGrade;
        session.user.canScore = token.canScore ?? false;
      }
      return session;
    },
  },
  cookies: {
    sessionToken: {
      name: "score_next_auth.session-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 100 * 24 * 60 * 60, // 100 天
        secure: process.env.NEXTAUTH_URL?.startsWith("https://") ?? false,
      },
    },
    callbackUrl: {
      name: "score_next_auth.callback-url",
      options: {
        sameSite: "lax",
        path: "/",
        secure: process.env.NEXTAUTH_URL?.startsWith("https://") ?? false,
      },
    },
    csrfToken: {
      name: "score_next_auth.csrf-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NEXTAUTH_URL?.startsWith("https://") ?? false,
      },
    },
  },
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: 100 * 24 * 60 * 60, // 100 天
  },
  secret: process.env.NEXTAUTH_SECRET,
};
