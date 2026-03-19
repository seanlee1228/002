"use client";

import { useEffect, useState, useMemo, useReducer, useCallback, memo } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import {
  Card as HCard,
  CardBody as HCardBody,
  Button as HButton,
  Input as HInput,
  Chip,
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Select as HSelect,
  SelectItem as HSelectItem,
} from "@heroui/react";
import { Plus, Pencil, Trash2, Loader2, Users, Filter } from "lucide-react";
import { useTranslations } from "next-intl";
import { getApiUrl } from "@/lib/api-url";
import { ListPageSkeleton } from "@/components/skeletons";

type UserRole = "ADMIN" | "GRADE_LEADER" | "DUTY_TEACHER" | "SUBJECT_TEACHER" | "CLASS_TEACHER";

interface UserItem {
  id: string;
  name: string;
  username: string;
  role: UserRole;
  managedGrade?: number | null;
  canScore?: boolean;
  class?: { id: string; name: string; grade: number; section: number } | null;
}

interface ClassItem {
  id: string;
  name: string;
  grade: number;
  section: number;
}

const roleChipColors: Record<UserRole, { base: string; content: string }> = {
  ADMIN: { base: "bg-purple-100 dark:bg-purple-500/20", content: "text-v-text1 text-xs" },
  GRADE_LEADER: { base: "bg-orange-100 dark:bg-orange-500/20", content: "text-v-text1 text-xs" },
  DUTY_TEACHER: { base: "bg-blue-100 dark:bg-blue-500/20", content: "text-v-text1 text-xs" },
  SUBJECT_TEACHER: { base: "bg-cyan-100 dark:bg-cyan-500/20", content: "text-v-text1 text-xs" },
  CLASS_TEACHER: { base: "bg-emerald-100 dark:bg-emerald-500/20", content: "text-v-text1 text-xs" },
};

// ─── 表单状态：useReducer 合并（INP 优化：8 次 setState → 1 次 dispatch） ───

interface FormState {
  name: string;
  username: string;
  password: string;
  role: UserRole;
  classId: string;
  managedGrade: string;
  canScore: boolean;
}

const INITIAL_FORM: FormState = {
  name: "",
  username: "",
  password: "",
  role: "CLASS_TEACHER",
  classId: "none",
  managedGrade: "none",
  canScore: false,
};

type FormAction =
  | { type: "RESET" }
  | { type: "LOAD"; payload: FormState }
  | { type: "SET_FIELD"; field: keyof FormState; value: string | boolean };

function formReducer(state: FormState, action: FormAction): FormState {
  switch (action.type) {
    case "RESET":
      return INITIAL_FORM;
    case "LOAD":
      return action.payload;
    case "SET_FIELD":
      return { ...state, [action.field]: action.value };
  }
}

// ─── 骨架卡片（CLS 优化：与真实 UserCard 结构/高度一致） ───

function UserCardSkeleton() {
  return (
    <div className="bg-v-card border border-v-border rounded-xl px-4 py-3">
      <div className="flex items-center gap-2">
        <div className="h-4 w-20 bg-v-hover rounded animate-pulse" />
        <div className="h-5 w-16 bg-v-hover rounded-full animate-pulse" />
      </div>
      <div className="flex items-center gap-2 mt-2">
        <div className="h-3 w-10 bg-v-hover rounded animate-pulse" />
        <div className="h-3 w-16 bg-v-hover rounded animate-pulse" />
      </div>
    </div>
  );
}

// ─── 用户卡片（INP 优化：memo 隔离，Modal 开关不会触发列表重渲染） ───

const UserCard = memo(function UserCard({
  user,
  canEdit,
  assoc,
  roleLabel,
  extraTag,
  editLabel,
  deleteLabel,
  onEdit,
  onDelete,
}: {
  user: UserItem;
  canEdit: boolean;
  assoc: string | null;
  roleLabel: string;
  extraTag?: string | null;
  editLabel: string;
  deleteLabel: string;
  onEdit: (user: UserItem) => void;
  onDelete: (user: UserItem) => void;
}) {
  const handleEdit = useCallback(() => onEdit(user), [onEdit, user]);
  const handleDelete = useCallback(() => onDelete(user), [onDelete, user]);

  return (
    <div className="group bg-v-card border border-v-border rounded-xl px-4 py-3 hover:bg-v-hover transition-colors relative">
      <div className="flex items-center gap-2">
        <p className="text-base font-bold text-v-text1 truncate">{user.name}</p>
        <Chip variant="flat" size="sm" classNames={roleChipColors[user.role]}>
          {roleLabel}
        </Chip>
      </div>
      <div className="flex items-center gap-2 mt-1">
        <span className="text-sm text-v-text2 truncate">{assoc || "—"}</span>
        {extraTag && (
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/10 text-amber-500 shrink-0">
            {extraTag}
          </span>
        )}
        <span className="text-xs text-v-text4 font-mono ml-auto">{user.username}</span>
      </div>
      {canEdit && (
        <div className="absolute top-2.5 right-2.5 flex gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
          <HButton
            isIconOnly
            variant="light"
            size="sm"
            className="text-v-text3 hover:text-v-text1 min-w-7 w-7 h-7"
            onPress={handleEdit}
            aria-label={editLabel}
          >
            <Pencil className="h-3.5 w-3.5" />
          </HButton>
          <HButton
            isIconOnly
            variant="light"
            size="sm"
            className="text-red-400 hover:text-red-300 min-w-7 w-7 h-7"
            onPress={handleDelete}
            aria-label={deleteLabel}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </HButton>
        </div>
      )}
    </div>
  );
});

// ─── 主页面 ───

export default function UsersPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [users, setUsers] = useState<UserItem[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserItem | null>(null);
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const [filterRole, setFilterRole] = useState<string>("ALL");
  const [filterClass, setFilterClass] = useState<string>("ALL");
  const [searchKeyword, setSearchKeyword] = useState<string>("");

  const [form, dispatch] = useReducer(formReducer, INITIAL_FORM);

  const isAdmin = session?.user?.role === "ADMIN";
  const isGradeLeader = session?.user?.role === "GRADE_LEADER";
  const hasAccess = isAdmin || isGradeLeader;

  const t = useTranslations("users");
  const tc = useTranslations("common");
  const tRoles = useTranslations("nav.roles");

  useEffect(() => {
    if (status === "unauthenticated") return;
    if (!hasAccess) return;
    const fetchUsers = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(getApiUrl("/api/users"));
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || tc("loadFailed"));
        }
        const data = await res.json();
        setUsers(Array.isArray(data) ? data : []);
      } catch (err) {
        setError(err instanceof Error ? err.message : tc("loadFailed"));
        setUsers([]);
      } finally {
        setLoading(false);
      }
    };
    fetchUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, hasAccess, tc]);

  useEffect(() => {
    if (status === "unauthenticated") return;
    if (!hasAccess) return;
    fetch(getApiUrl("/api/classes"))
      .then((res) => res.json())
      .then((data) => setClasses(data?.classes ? data.classes : Array.isArray(data) ? data : []))
      .catch(() => setClasses([]));
  }, [status, hasAccess, tc]);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/login");
    } else if (status === "authenticated" && !hasAccess) {
      router.push("/");
    }
  }, [status, hasAccess, router]);

  const canEditTargetUser = useCallback(
    (target: UserItem) => {
      if (isAdmin) return true;
      if (isGradeLeader) {
        if (target.id === session?.user?.id) return false;
        if (target.role === "ADMIN" || target.role === "GRADE_LEADER") return false;
        return true;
      }
      return false;
    },
    [isAdmin, isGradeLeader, session?.user?.id]
  );

  const availableRoles: { value: UserRole; label: string }[] = isAdmin
    ? [
        { value: "ADMIN", label: tRoles("ADMIN") },
        { value: "GRADE_LEADER", label: tRoles("GRADE_LEADER") },
        { value: "DUTY_TEACHER", label: tRoles("DUTY_TEACHER") },
        { value: "CLASS_TEACHER", label: tRoles("CLASS_TEACHER") },
      ]
    : [
        { value: "DUTY_TEACHER", label: tRoles("DUTY_TEACHER") },
        { value: "CLASS_TEACHER", label: tRoles("CLASS_TEACHER") },
      ];

  const filteredUsers = useMemo(() => {
    const keyword = searchKeyword.trim();
    const keywordLower = keyword.toLowerCase();
    return users.filter((u) => {
      if (filterRole !== "ALL" && u.role !== filterRole) return false;
      if (filterClass !== "ALL") {
        if (filterClass === "NONE") {
          if (u.class) return false;
        } else {
          if (u.class?.id !== filterClass) return false;
        }
      }
      if (keyword) {
        const nameMatch = u.name.includes(keyword);
        const usernameMatch = u.username.toLowerCase().includes(keywordLower);
        if (!nameMatch && !usernameMatch) return false;
      }
      return true;
    });
  }, [users, filterRole, filterClass, searchKeyword]);

  const classOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of users) {
      if (u.class) map.set(u.class.id, u.class.name);
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [users]);

  const gradeOptions = useMemo(() => {
    const set = new Set<number>();
    for (const cls of classes) {
      if (typeof cls.grade === "number") set.add(cls.grade);
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [classes]);

  // useCallback 保证引用稳定，配合 memo(UserCard) 避免列表重渲染
  const openCreate = useCallback(() => {
    setEditingId(null);
    dispatch({ type: "RESET" });
    setFormError(null);
    setDialogOpen(true);
  }, []);

  const openEdit = useCallback((user: UserItem) => {
    setEditingId(user.id);
    dispatch({
      type: "LOAD",
      payload: {
        name: user.name,
        username: user.username,
        password: "",
        role: user.role,
        classId: user.class?.id ?? "none",
        managedGrade: user.managedGrade != null ? String(user.managedGrade) : "none",
        canScore: !!user.canScore,
      },
    });
    setFormError(null);
    setDialogOpen(true);
  }, []);

  const openDelete = useCallback((user: UserItem) => {
    setDeleteTarget(user);
    setDeleteDialogOpen(true);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormLoading(true);
    setFormError(null);
    try {
      const url = editingId ? getApiUrl(`/api/users/${editingId}`) : getApiUrl("/api/users");
      const method = editingId ? "PUT" : "POST";
      const body: Record<string, unknown> = {
        name: form.name.trim(),
        username: form.username.trim(),
        role: form.role,
        classId: form.role === "CLASS_TEACHER" && form.classId !== "none" ? form.classId : null,
        managedGrade:
          (form.role === "GRADE_LEADER" || form.role === "DUTY_TEACHER") && form.managedGrade !== "none"
            ? parseInt(form.managedGrade)
            : null,
        canScore: form.role === "CLASS_TEACHER" ? form.canScore : false,
      };
      if (!editingId) {
        if (!form.password.trim()) throw new Error(t("passwordRequired"));
        body.password = form.password;
      } else if (form.password.trim()) {
        body.password = form.password;
      }
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || tc("operationFailed"));
      }
      const updated = await res.json();
      if (editingId) {
        setUsers((prev) => prev.map((u) => (u.id === editingId ? { ...u, ...updated } : u)));
      } else {
        setUsers((prev) => [...prev, updated]);
      }
      setDialogOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : tc("operationFailed"));
    } finally {
      setFormLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    setFormError(null);
    try {
      const res = await fetch(getApiUrl(`/api/users/${deleteTarget.id}`), { method: "DELETE" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || tc("deleteFailed"));
      }
      setUsers((prev) => prev.filter((u) => u.id !== deleteTarget.id));
      setDeleteDialogOpen(false);
      setDeleteTarget(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : tc("deleteFailed"));
    } finally {
      setDeleteLoading(false);
    }
  };

  if (status === "loading" || status === "unauthenticated") {
    return <ListPageSkeleton cols={4} />;
  }

  if (!hasAccess) return null;

  const showFilter = !loading && users.length > 0;

  return (
    <div className="space-y-6">
      {/* 标题行 */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold text-v-text1">
          {isGradeLeader ? t("titleWithGrade", { grade: session?.user?.managedGrade ?? "" }) : t("title")}
        </h1>
        <HButton
          className="bg-gradient-to-r from-blue-500 to-indigo-600 text-white"
          startContent={<Plus className="h-4 w-4" />}
          onPress={openCreate}
        >
          {t("addUser")}
        </HButton>
      </div>

      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-500/20 bg-red-500/10 p-4">
          <p className="text-red-400">{error}</p>
          <HButton
            variant="bordered"
            size="sm"
            className="border-v-border-input text-v-text3"
            onPress={() => window.location.reload()}
          >
            {tc("retry")}
          </HButton>
        </div>
      )}

      {/*
        筛选栏：CLS 优化
        - loading 时显示同高度骨架占位，防止筛选栏「突然出现」引发布局偏移
        - users 为空时不渲染（避免空状态下显示筛选栏）
      */}
      {loading ? (
        <div className="flex items-center gap-3 h-9">
          <div className="h-9 w-5 bg-v-hover rounded animate-pulse" />
          <div className="h-9 w-36 bg-v-hover rounded-xl animate-pulse" />
          <div className="h-9 w-40 bg-v-hover rounded-xl animate-pulse" />
          <div className="h-9 w-40 bg-v-hover rounded-xl animate-pulse" />
        </div>
      ) : showFilter ? (
        <div className="flex flex-wrap items-center gap-3">
          <Filter className="h-4 w-4 text-v-text3 shrink-0" />
          <HSelect
            aria-label={t("filterRole")}
            placeholder={t("filterRole")}
            selectedKeys={[filterRole]}
            onSelectionChange={(keys) => {
              const val = Array.from(keys)[0] as string;
              if (val) setFilterRole(val);
            }}
            variant="bordered"
            size="sm"
            className="w-36"
            classNames={{
              trigger: "border-v-border-input bg-v-input pe-8",
              value: "text-v-text2 truncate",
              selectorIcon: "text-v-text3 shrink-0 end-2 absolute",
              popoverContent: "bg-v-card border border-v-border shadow-xl rounded-xl",
              listbox: "text-v-text1",
            }}
          >
            <HSelectItem key="ALL">{t("allRoles")}</HSelectItem>
            <HSelectItem key="ADMIN">{tRoles("ADMIN")}</HSelectItem>
            <HSelectItem key="GRADE_LEADER">{tRoles("GRADE_LEADER")}</HSelectItem>
            <HSelectItem key="DUTY_TEACHER">{tRoles("DUTY_TEACHER")}</HSelectItem>
            <HSelectItem key="CLASS_TEACHER">{tRoles("CLASS_TEACHER")}</HSelectItem>
          </HSelect>
          {classOptions.length > 0 && (
            <HSelect
              aria-label={t("filterClass")}
              placeholder={t("filterClass")}
              selectedKeys={[filterClass]}
              onSelectionChange={(keys) => {
                const val = Array.from(keys)[0] as string;
                if (val) setFilterClass(val);
              }}
              variant="bordered"
              size="sm"
              className="w-40"
              classNames={{
                trigger: "border-v-border-input bg-v-input pe-8",
                value: "text-v-text2 truncate",
                selectorIcon: "text-v-text3 shrink-0 end-2 absolute",
                popoverContent: "bg-v-card border border-v-border shadow-xl rounded-xl",
                listbox: "text-v-text1",
              }}
              items={[
                { id: "ALL", name: t("allClasses") },
                { id: "NONE", name: t("noClass") },
                ...classOptions.map(([id, name]) => ({ id, name })),
              ]}
            >
              {(item) => <HSelectItem key={item.id}>{item.name}</HSelectItem>}
            </HSelect>
          )}
          <HInput
            aria-label={t("searchByName")}
            placeholder={t("searchPlaceholder")}
            size="sm"
            value={searchKeyword}
            onValueChange={setSearchKeyword}
            variant="bordered"
            className="w-40 sm:w-56"
            classNames={{
              inputWrapper: "border-v-border-input bg-v-input h-9",
              input: "text-v-text2 placeholder:text-v-text4 text-xs",
            }}
          />
          {(filterRole !== "ALL" || filterClass !== "ALL") && (
            <HButton
              variant="light"
              size="sm"
              className="text-v-text3 hover:text-v-text1"
              onPress={() => {
                setFilterRole("ALL");
                setFilterClass("ALL");
                setSearchKeyword("");
              }}
            >
              {t("clearFilter")}
            </HButton>
          )}
          <span className="text-xs text-v-text4 ml-auto">
            {t("filterCount", { shown: filteredUsers.length, total: users.length })}
          </span>
        </div>
      ) : null}

      {/*
        内容区：CLS 优化
        - loading → skeleton cards（与真实卡片同结构/高度，无高度跳变）
        - 空数据 → 空状态
        - 有数据 → 真实卡片
      */}
      {loading ? (
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 12 }).map((_, i) => (
            <UserCardSkeleton key={i} />
          ))}
        </div>
      ) : users.length === 0 ? (
        <HCard className="bg-v-card border border-v-border">
          <HCardBody className="flex flex-col items-center justify-center py-16">
            <Users className="h-12 w-12 text-v-text4 mb-4" />
            <p className="text-v-text3 mb-4">{t("emptyHint")}</p>
            <HButton
              className="bg-gradient-to-r from-blue-500 to-indigo-600 text-white"
              startContent={<Plus className="h-4 w-4" />}
              onPress={openCreate}
            >
              {t("addUser")}
            </HButton>
          </HCardBody>
        </HCard>
      ) : filteredUsers.length === 0 ? (
        <div className="py-12 text-center text-v-text4">{t("noFilterResult")}</div>
      ) : (
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredUsers.map((user) => {
            const assoc =
              (user.role === "GRADE_LEADER" || user.role === "DUTY_TEACHER") && user.managedGrade
                ? tc(`gradeNames.${user.managedGrade}`)
                : user.class?.name ?? null;

            let extraTag: string | null = null;
            if (
              (user.role === "GRADE_LEADER" || user.role === "DUTY_TEACHER") &&
              (user.managedGrade == null || user.managedGrade === 0)
            ) {
              extraTag = t("noManagedGrade");
            } else if (user.role === "CLASS_TEACHER" && !user.class) {
              extraTag = t("noClass");
            }

            return (
              <UserCard
                key={user.id}
                user={user}
                canEdit={canEditTargetUser(user)}
                assoc={assoc}
                roleLabel={tRoles(user.role)}
                extraTag={extraTag}
                editLabel={tc("edit")}
                deleteLabel={tc("delete")}
                onEdit={openEdit}
                onDelete={openDelete}
              />
            );
          })}
        </div>
      )}

      {/* 新建/编辑 Modal */}
      <Modal
        isOpen={dialogOpen}
        onOpenChange={setDialogOpen}
        size="md"
        placement="center"
        classNames={{
          base: "bg-v-card border border-v-border",
          header: "border-b border-v-border",
          footer: "border-t border-v-border",
        }}
      >
        <ModalContent>
          {(onClose) => (
            <form onSubmit={handleSubmit}>
              <ModalHeader className="text-v-text1">
                {editingId ? t("editTitle") : t("createTitle")}
              </ModalHeader>
              <ModalBody className="space-y-4">
                <p className="text-sm text-v-text3">
                  {editingId ? t("editSubtitle") : t("createSubtitle")}
                </p>
                {formError && <p className="text-sm text-red-400">{formError}</p>}
                <HInput
                  label={t("nameLabel")}
                  labelPlacement="outside"
                  placeholder={t("namePlaceholder")}
                  value={form.name}
                  onValueChange={(v) => dispatch({ type: "SET_FIELD", field: "name", value: v })}
                  isRequired
                  variant="bordered"
                  classNames={{
                    label: "text-v-text2 font-medium",
                    inputWrapper: "border-v-border-input bg-v-input",
                    input: "text-v-text1 placeholder:text-v-text4",
                  }}
                />
                <HInput
                  label={t("usernameLabel")}
                  labelPlacement="outside"
                  placeholder={t("usernamePlaceholder")}
                  value={form.username}
                  onValueChange={(v) => dispatch({ type: "SET_FIELD", field: "username", value: v })}
                  isRequired
                  variant="bordered"
                  classNames={{
                    label: "text-v-text2 font-medium",
                    inputWrapper: "border-v-border-input bg-v-input",
                    input: "text-v-text1 placeholder:text-v-text4",
                  }}
                />
                <HInput
                  label={t("passwordLabel")}
                  labelPlacement="outside"
                  placeholder={editingId ? t("passwordEditHint") : t("passwordPlaceholder")}
                  type="password"
                  value={form.password}
                  onValueChange={(v) => dispatch({ type: "SET_FIELD", field: "password", value: v })}
                  isRequired={!editingId}
                  variant="bordered"
                  classNames={{
                    label: "text-v-text2 font-medium",
                    inputWrapper: "border-v-border-input bg-v-input",
                    input: "text-v-text1 placeholder:text-v-text4",
                  }}
                />
                <HSelect
                  label={t("roleLabel")}
                  labelPlacement="outside"
                  selectedKeys={[form.role]}
                  onSelectionChange={(keys) => {
                    const val = Array.from(keys)[0] as UserRole;
                    if (!val) return;
                    dispatch({ type: "SET_FIELD", field: "role", value: val });
                  }}
                  variant="bordered"
                  classNames={{
                    label: "text-v-text2 font-medium",
                    trigger: "border-v-border-input bg-v-input pe-8",
                    value: "text-v-text2 truncate",
                    selectorIcon: "text-v-text3 shrink-0 end-2 absolute",
                    popoverContent: "bg-v-card border border-v-border shadow-xl rounded-xl",
                    listbox: "text-v-text1",
                  }}
                >
                  {availableRoles.map((r) => (
                    <HSelectItem key={r.value}>{r.label}</HSelectItem>
                  ))}
                </HSelect>
                {(form.role === "GRADE_LEADER" || form.role === "DUTY_TEACHER") && (
                  <HSelect
                    label={form.role === "GRADE_LEADER" ? t("managedGradeLabel") : t("belongGradeLabel")}
                    labelPlacement="outside"
                    selectedKeys={[form.managedGrade]}
                    onSelectionChange={(keys) => {
                      const val = Array.from(keys)[0] as string;
                      if (val) dispatch({ type: "SET_FIELD", field: "managedGrade", value: val });
                    }}
                    variant="bordered"
                    classNames={{
                      label: "text-v-text2 font-medium",
                      trigger: "border-v-border-input bg-v-input pe-8",
                      value: "text-v-text2 truncate",
                      selectorIcon: "text-v-text3 shrink-0 end-2 absolute",
                      popoverContent: "bg-v-card border border-v-border shadow-xl rounded-xl",
                      listbox: "text-v-text1",
                    }}
                    items={[
                      { id: "none", label: t("none") },
                      ...gradeOptions.map((g) => ({ id: String(g), label: tc(`gradeNames.${g}`) })),
                    ]}
                  >
                    {(item) => <HSelectItem key={item.id}>{item.label}</HSelectItem>}
                  </HSelect>
                )}
                {form.role === "CLASS_TEACHER" && (
                  <>
                    <HSelect
                      label={t("linkedClassLabel")}
                      labelPlacement="outside"
                      selectedKeys={[form.classId]}
                      onSelectionChange={(keys) => {
                        const val = Array.from(keys)[0] as string;
                        if (val) dispatch({ type: "SET_FIELD", field: "classId", value: val });
                      }}
                      variant="bordered"
                      classNames={{
                        label: "text-v-text2 font-medium",
                        trigger: "border-v-border-input bg-v-input pe-8",
                        value: "text-v-text2 truncate",
                        selectorIcon: "text-v-text3 shrink-0 end-2 absolute",
                        popoverContent: "bg-v-card border border-v-border shadow-xl rounded-xl",
                        listbox: "text-v-text1",
                      }}
                      items={[
                        { id: "none", name: t("none") },
                        ...classes.map((c) => ({ id: c.id, name: c.name })),
                      ]}
                    >
                      {(item) => <HSelectItem key={item.id}>{item.name}</HSelectItem>}
                    </HSelect>
                    <div className="flex items-center justify-between rounded-xl border border-v-border bg-v-input px-3 py-2">
                      <div className="flex flex-col">
                        <span className="text-xs font-medium text-v-text2">{t("canScoreLabel")}</span>
                        <span className="text-[11px] text-v-text4 mt-0.5">{t("canScoreDescription")}</span>
                      </div>
                      <HButton
                        size="sm"
                        variant={form.canScore ? "solid" : "bordered"}
                        className={
                          form.canScore
                            ? "bg-blue-500 text-white h-7 text-xs px-3"
                            : "border-v-border-input text-v-text3 h-7 text-xs px-3"
                        }
                        onPress={() =>
                          dispatch({ type: "SET_FIELD", field: "canScore", value: !form.canScore })
                        }
                      >
                        {form.canScore ? t("canScoreOn") : t("canScoreOff")}
                      </HButton>
                    </div>
                  </>
                )}
              </ModalBody>
              <ModalFooter>
                <HButton
                  variant="bordered"
                  className="border-v-border-input text-v-text3"
                  onPress={onClose}
                >
                  {tc("cancel")}
                </HButton>
                <HButton
                  type="submit"
                  isLoading={formLoading}
                  spinner={<Loader2 className="h-4 w-4 animate-spin" />}
                  className="bg-gradient-to-r from-blue-500 to-indigo-600 text-white"
                >
                  {editingId ? tc("save") : tc("create")}
                </HButton>
              </ModalFooter>
            </form>
          )}
        </ModalContent>
      </Modal>

      {/* 删除确认 Modal */}
      <Modal
        isOpen={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        placement="center"
        classNames={{
          base: "bg-v-card border border-v-border",
          header: "border-b border-v-border",
          footer: "border-t border-v-border",
        }}
      >
        <ModalContent>
          {(onClose) => (
            <>
              <ModalHeader className="text-v-text1">{tc("confirmDelete")}</ModalHeader>
              <ModalBody>
                <p className="text-v-text3 text-sm">
                  {t("deleteConfirm", { name: deleteTarget?.name ?? "" })}
                </p>
              </ModalBody>
              <ModalFooter>
                <HButton
                  variant="bordered"
                  className="border-v-border-input text-v-text3"
                  isDisabled={deleteLoading}
                  onPress={onClose}
                >
                  {tc("cancel")}
                </HButton>
                <HButton
                  color="danger"
                  isLoading={deleteLoading}
                  spinner={<Loader2 className="h-4 w-4 animate-spin" />}
                  onPress={handleDelete}
                >
                  {tc("delete")}
                </HButton>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </div>
  );
}
