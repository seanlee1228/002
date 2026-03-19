import NextAuth from "next-auth";
import { authOptions } from "@/lib/auth";

const authHandler = NextAuth(authOptions);

type RouteContext = { params: Promise<{ nextauth: string[] }> };

// 包装 handler，将 Next.js 16 的 async params 解包后传给 next-auth v4
async function wrappedGET(request: Request, context: RouteContext) {
  const { nextauth } = await context.params;
  return (authHandler as (req: Request, ctx: { params: { nextauth: string[] } }) => Promise<Response>)(request, { params: { nextauth } });
}

async function wrappedPOST(request: Request, context: RouteContext) {
  const { nextauth } = await context.params;
  return (authHandler as (req: Request, ctx: { params: { nextauth: string[] } }) => Promise<Response>)(request, { params: { nextauth } });
}

export { wrappedGET as GET, wrappedPOST as POST };
