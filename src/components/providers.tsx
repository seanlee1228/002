"use client";

import { SessionProvider } from "next-auth/react";
import { ThemeProvider } from "next-themes";
import { HeroUIProvider } from "@heroui/react";
import { LocaleProvider } from "@/components/locale-provider";

export function Providers({ children }: { children: React.ReactNode }) {
  // 项目规则：NEXT_PUBLIC_BASE_PATH 留空，仅根路径；SessionProvider basePath 为 undefined 表示 /api/auth
  const base = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(/\/+$/, "");
  const authBasePath = base ? `${base}/api/auth` : undefined;

  return (
    <SessionProvider basePath={authBasePath}>
      <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
        <HeroUIProvider>
          <LocaleProvider>{children}</LocaleProvider>
        </HeroUIProvider>
      </ThemeProvider>
    </SessionProvider>
  );
}
