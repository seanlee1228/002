import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";

export default async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  if (pathname === "/login") {
    return NextResponse.next();
  }

  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
    cookieName: "score_next_auth.session-token",
  });

  if (!token) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("callbackUrl", request.nextUrl.pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (token.role === "DUTY_TEACHER" && request.nextUrl.pathname === "/") {
    return NextResponse.redirect(new URL("/scoring", request.url));
  }

  // 值日老师、年级负责人未设置归属年级时，首次登录强制选择年级
  const needGrade =
    (token.role === "DUTY_TEACHER" || token.role === "GRADE_LEADER") &&
    (token.managedGrade === undefined || token.managedGrade === null);
  if (needGrade && pathname !== "/select-grade" && !pathname.startsWith("/api/")) {
    return NextResponse.redirect(new URL("/select-grade", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!login|api/auth|api/health|_next/static|_next/image|favicon.ico).*)",
  ],
};
