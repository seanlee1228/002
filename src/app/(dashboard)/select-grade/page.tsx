"use client";

import { useEffect, useState } from "react";
import { useSession, signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import {
  Card as HCard,
  CardBody as HCardBody,
  CardHeader as HCardHeader,
  Button as HButton,
  Select as HSelect,
  SelectItem,
} from "@heroui/react";
import { Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { getApiUrl } from "@/lib/api-url";

const GRADE_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const ROLES_NEED_GRADE = ["DUTY_TEACHER", "GRADE_LEADER"];

export default function SelectGradePage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const t = useTranslations("selectGrade");
  const tCommon = useTranslations("common");
  const [grade, setGrade] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const role = session?.user?.role;
  const managedGrade = session?.user?.managedGrade ?? null;
  const needGrade = role && ROLES_NEED_GRADE.includes(role) && managedGrade == null;

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login");
      return;
    }
    if (status === "authenticated" && !needGrade) {
      router.replace(role === "DUTY_TEACHER" ? "/scoring" : "/");
      return;
    }
  }, [status, needGrade, role, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseInt(grade, 10);
    if (!Number.isInteger(num) || num < 1 || num > 9) {
      setError(t("failed"));
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await fetch(getApiUrl("/api/users/me/grade"), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ managedGrade: num }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || t("failed"));
        setLoading(false);
        return;
      }
      const callbackUrl = role === "DUTY_TEACHER" ? "/scoring" : "/";
      await signOut({ redirect: false });
      window.location.href = `/login?callbackUrl=${encodeURIComponent(callbackUrl)}&reason=grade_updated`;
    } catch {
      setError(t("failed"));
      setLoading(false);
    }
  };

  if (status !== "authenticated" || !needGrade) {
    return (
      <div className="flex items-center justify-center min-h-[200px]">
        <Loader2 className="h-8 w-8 animate-spin text-v-text3" />
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto pt-8">
      <HCard className="bg-v-card border border-v-border rounded-2xl shadow-sm">
        <HCardHeader className="border-b border-v-border">
          <h1 className="text-lg font-semibold text-v-text1">{t("title")}</h1>
        </HCardHeader>
        <HCardBody className="gap-4 pt-6">
          <p className="text-sm text-v-text3">{t("subtitle")}</p>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="space-y-2">
              <p className="text-sm font-medium text-v-text2">{t("label")}</p>
              <HSelect
                aria-label={t("label")}
                placeholder={t("label")}
              selectedKeys={grade ? [grade] : []}
              onSelectionChange={(keys) => {
                const v = Array.from(keys)[0];
                setGrade(typeof v === "string" ? v : "");
              }}
              isRequired
              variant="bordered"
              classNames={{
                trigger:
                  "min-h-[56px] border-v-border-input hover:border-v-border-hover bg-v-input",
                value: "text-v-text1",
              }}
              >
                {GRADE_OPTIONS.map((g) => (
                  <SelectItem key={String(g)} textValue={tCommon(`gradeNames.${g}`)}>
                    {tCommon(`gradeNames.${g}`)}
                  </SelectItem>
                ))}
              </HSelect>
            </div>
            {error && (
              <p className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 px-3 py-2 rounded-xl">
                {error}
              </p>
            )}
            <HButton
              type="submit"
              color="primary"
              isDisabled={!grade}
              isLoading={loading}
              spinner={<Loader2 className="h-4 w-4 animate-spin" />}
              className="rounded-xl font-medium min-h-[44px]"
            >
              {loading ? t("submitting") : t("submit")}
            </HButton>
          </form>
        </HCardBody>
      </HCard>
    </div>
  );
}
