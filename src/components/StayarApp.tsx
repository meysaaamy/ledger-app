"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowLeftRight,
  Banknote,
  BookOpen,
  Briefcase,
  Calculator,
  CalendarCheck,
  ChevronDown,
  Coins,
  FileBarChart2,
  HandCoins,
  LayoutDashboard,
  Lock,
  Menu,
  Moon,
  Plus,
  Receipt,
  RotateCcw,
  Settings,
  Sparkles,
  Sun,
  SunMoon,
  Unlock,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { compute } from "@/domain/engine";
import { formatJalaliDisplay, todayGregIso } from "@/domain/jalali";
import { B0, toFaDigits } from "@/domain/math";
import {
  DomainProject,
  OB_STEPS,
  PERIOD_LOCK_MSG,
  ProjectAggregate,
  ThemeMode,
} from "@/domain/models";
import {
  playChime,
  playErrorTone,
  playTick,
  triggerVibrate,
} from "@/lib/sensory";
import { FinanceCharts } from "./FinanceCharts";
import {
  AttendanceScreen,
  ConfirmDialog,
  CrudEntityScreen,
  NavKey,
  TodayScreen,
} from "./LedgerScreens";
import { MoneyText } from "./MoneyInput";
import {
  GuideScreen,
  HealthScreen,
  ProjectsScreen,
  ReportsScreen,
  SettlementWizardScreen,
  SettingsBackupScreen,
} from "./SecondaryScreens";

const NAV_TITLES: Record<NavKey, string> = {
  today: "امروز — ثبت سریع کارگاه",
  dashboard: "داشبورد مالی",
  attendance: "حضور و غیاب",
  expenses: "هزینه‌ها",
  receipts: "واریزی‌های کارفرما",
  payouts: "پرداختی شاگردها",
  transfers: "انتقال بین اوستاها",
  adjustments: "پاداش، جریمه و مساعده",
  wages: "دستمزدها",
  users: "کاربران",
  reports: "گزارش‌ها و خروجی",
  settlement: "جادوگر تسویه دوره",
  health: "سنجش سلامت داده",
  projects: "پروژه‌ها",
  guide: "راهنما و آموزش",
  settings: "تنظیمات و پشتیبان",
};

// All 14 Legacy Destinations in exact Section 3.4 order (dividers before #2, #10, #12)
const LEGACY_14_ITEMS: {
  num: number;
  key: NavKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  dividerBefore?: boolean;
}[] = [
  { num: 1, key: "dashboard", label: "داشبورد", icon: LayoutDashboard },
  {
    num: 2,
    key: "attendance",
    label: "حضور و غیاب",
    icon: CalendarCheck,
    dividerBefore: true,
  },
  { num: 3, key: "expenses", label: "هزینه‌ها", icon: Receipt },
  { num: 4, key: "receipts", label: "واریزی‌های کارفرما", icon: Banknote },
  { num: 5, key: "payouts", label: "پرداختی شاگردها", icon: HandCoins },
  {
    num: 6,
    key: "transfers",
    label: "انتقال بین اوستاها",
    icon: ArrowLeftRight,
  },
  {
    num: 7,
    key: "adjustments",
    label: "پاداش، جریمه و مساعده",
    icon: Coins,
  },
  { num: 8, key: "wages", label: "دستمزدها", icon: Wallet },
  { num: 9, key: "users", label: "کاربران", icon: Users },
  {
    num: 10,
    key: "reports",
    label: "گزارش‌ها و خروجی",
    icon: FileBarChart2,
    dividerBefore: true,
  },
  { num: 11, key: "health", label: "سنجش سلامت داده", icon: Activity },
  {
    num: 12,
    key: "projects",
    label: "پروژه‌ها",
    icon: Briefcase,
    dividerBefore: true,
  },
  { num: 13, key: "guide", label: "راهنما و آموزش", icon: BookOpen },
  { num: 14, key: "settings", label: "تنظیمات و پشتیبان", icon: Settings },
];

export interface InitialWorkspacePayload {
  projects: DomainProject[];
  activeProject: ProjectAggregate | null;
  appPrefs: Record<string, unknown>;
  snapshots: {
    id: string;
    kind: string;
    label: string;
    sha256: string;
    createdAt: number;
  }[];
}

export function StayarApp({
  initialData,
}: {
  initialData: InitialWorkspacePayload;
}) {
  const [projects, setProjects] = useState<DomainProject[]>(
    initialData.projects
  );
  const [agg, setAgg] = useState<ProjectAggregate | null>(
    initialData.activeProject
  );
  const [appPrefs, setAppPrefs] = useState<Record<string, unknown>>(
    initialData.appPrefs
  );
  const [snapshots, setSnapshots] = useState(initialData.snapshots);

  // Start screen defaults to "امروز" per Sec 3.4 / Sec 13.2
  const [activeNav, setActiveNav] = useState<NavKey>("today");
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [prjSheetOpen, setPrjSheetOpen] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);
  const [confirmUnlockModal, setConfirmUnlockModal] = useState(false);

  // KPI detail modal (openKpiDetail)
  const [kpiModal, setKpiModal] = useState<{
    title: string;
    formula: string;
    amount: bigint;
    rows: { label: string; value: bigint }[];
  } | null>(null);

  // Toast & Undo ("واگرد") Snackbar
  const [toast, setToast] = useState<{
    msg: string;
    isErr: boolean;
    undoAuditId?: string | null;
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Wage jump celebration animation userId
  const [celebrateUserId, setCelebrateUserId] = useState<string | null>(null);

  // Coach-mark tour index
  const [coachIdx, setCoachIdx] = useState<number | null>(null);

  // App PIN Lock overlay
  const [unlockedSession, setUnlockedSession] = useState(
    !Boolean(initialData.appPrefs.hasPin)
  );
  const [pinEntry, setPinEntry] = useState("");
  const [pinErr, setPinErr] = useState("");

  const soundOn = appPrefs.sound !== false;
  const vibrateOn = appPrefs.vibrate !== false;

  const showToast = useCallback(
    (msg: string, isErr = false, undoAuditId?: string | null) => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setToast({ msg, isErr, undoAuditId });
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
      }, 5500);
    },
    []
  );

  // Apply Light / Dark / System theme to <html data-theme="...">
  const themeMode = (agg?.project.theme ||
    (appPrefs.theme as ThemeMode) ||
    "system") as ThemeMode;

  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      if (themeMode === "light" || themeMode === "dark") {
        root.setAttribute("data-theme", themeMode);
      } else {
        const prefersDark = window.matchMedia(
          "(prefers-color-scheme: dark)"
        ).matches;
        root.setAttribute("data-theme", prefersDark ? "dark" : "light");
      }
    };
    apply();
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [themeMode]);

  // Periodic 15-minute Auto-Backup Snapshot (Sec 3.4 / Sec 11)
  useEffect(() => {
    const intervalMs = 15 * 60 * 1000;
    const id = setInterval(() => {
      fetch("/api/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "auto_snap" }),
      }).catch(() => {});
    }, intervalMs);
    return () => clearInterval(id);
  }, []);

  // Close open sheets/modals on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMoreSheetOpen(false);
        setPrjSheetOpen(false);
        setFabOpen(false);
        setKpiModal(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const refreshState = useCallback(async () => {
    const res = await fetch("/api/state");
    if (!res.ok) return;
    const data = await res.json();
    setProjects(data.projects);
    setAgg(data.activeProject);
    setAppPrefs(data.appPrefs);
    setSnapshots(data.snapshots);
  }, []);

  const handleStateAction = useCallback(
    async (body: Record<string, unknown>, successMsg?: string) => {
      playTick(soundOn);
      triggerVibrate(8, vibrateOn);
      const res = await fetch("/api/state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        playErrorTone(soundOn);
        triggerVibrate(25, vibrateOn);
        showToast(data.error || "خطا در انجام عملیات", true);
        return;
      }
      if (data.projects) setProjects(data.projects);
      if (data.activeProject) setAgg(data.activeProject);
      if (data.appPrefs) setAppPrefs(data.appPrefs);
      if (data.hasPin !== undefined) {
        setAppPrefs((p) => ({ ...p, hasPin: data.hasPin }));
      }
      if (successMsg) showToast(successMsg, false);
    },
    [soundOn, vibrateOn, showToast]
  );

  // Cached pure compute() result
  const R = useMemo(() => (agg ? compute(agg) : null), [agg]);

  const handleMutate = useCallback(
    async (
      body: Record<string, unknown>,
      successMsg?: string,
      enableUndo = false
    ): Promise<{ auditId?: string | null; entityId?: string } | null> => {
      if (!agg) return null;
      if (agg.project.locked) {
        playErrorTone(soundOn);
        triggerVibrate(25, vibrateOn);
        showToast(PERIOD_LOCK_MSG, true);
        return null;
      }

      const prevEntitledByUser = new Map<string, bigint>();
      if (R) {
        for (const s of R.staff) {
          prevEntitledByUser.set(s.user.id, s.entitled);
        }
      }

      playTick(soundOn);
      triggerVibrate(12, vibrateOn);

      const res = await fetch(`/api/projects/${agg.project.id}/mutate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        playErrorTone(soundOn);
        triggerVibrate(25, vibrateOn);
        showToast(data.error || "خطا در ثبت تغییرات", true);
        return null;
      }

      const nextAgg = data.activeProject as ProjectAggregate;
      setAgg(nextAgg);

      // Check attCelebrateWageJump when staff entitled wage jumps upward
      if (body.action === "set_attendance" && typeof body.userId === "string") {
        const nextR = compute(nextAgg);
        const stAfter = nextR.staff.find((s) => s.user.id === body.userId);
        const prevEnt = prevEntitledByUser.get(body.userId) ?? B0;
        if (stAfter && stAfter.entitled > prevEnt) {
          playChime(soundOn);
          setCelebrateUserId(body.userId);
          setTimeout(() => setCelebrateUserId(null), 500);
        }
      } else if (body.action === "commit_settlement") {
        playChime(soundOn);
      }

      if (successMsg) {
        showToast(
          successMsg,
          false,
          enableUndo ? (data.auditId as string | null) : null
        );
      }

      return {
        auditId: data.auditId as string | null,
        entityId: data.meta?.entityId as string | undefined,
      };
    },
    [agg, R, soundOn, vibrateOn, showToast]
  );

  const handleUploadAttachment = useCallback(
    async (params: {
      ownerType: "expense" | "receipt" | "payout";
      ownerId: string;
      file: File;
    }) => {
      if (!agg) return;
      const ab = await params.file.arrayBuffer();
      let binary = "";
      const bytes = new Uint8Array(ab);
      for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const res = await fetch("/api/attachments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: agg.project.id,
          ownerType: params.ownerType,
          ownerId: params.ownerId,
          mime: params.file.type || "image/jpeg",
          dataBase64: btoa(binary),
        }),
      });
      const data = await res.json();
      if (res.ok && data.activeProject) {
        setAgg(data.activeProject);
      }
    },
    [agg]
  );

  const cycleTheme = () => {
    if (!agg) return;
    const next: ThemeMode =
      themeMode === "system"
        ? "light"
        : themeMode === "light"
        ? "dark"
        : "system";
    const label =
      next === "system" ? "سیستم" : next === "light" ? "روشن" : "تاریک";
    handleStateAction(
      {
        action: "update_project",
        projectId: agg.project.id,
        patch: { theme: next },
      },
      `پوسته ظاهری: ${label}`
    );
  };

  if (!agg || !R) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="st-card p-6 text-center">در حال آماده‌سازی استایار...</div>
      </div>
    );
  }

  // Optional App PIN Lock Screen
  if (!unlockedSession && appPrefs.hasPin) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="st-card w-full max-w-sm p-6 space-y-4 text-center">
          <Lock
            className="w-10 h-10 mx-auto"
            style={{ color: "var(--st-accent)" }}
          />
          <h1 className="font-extrabold text-lg">قفل امنیتی استایار</h1>
          <p className="text-xs" style={{ color: "var(--st-text-dim)" }}>
            برای مشاهده اطلاعات مالی کارگاه، رمز عبور را وارد کنید.
          </p>
          <input
            type="password"
            dir="ltr"
            value={pinEntry}
            onChange={(e) => {
              setPinEntry(e.target.value);
              setPinErr("");
            }}
            placeholder="رمز ورود..."
            className="st-input text-center num text-lg"
          />
          {pinErr && (
            <p className="text-xs font-bold" style={{ color: "var(--st-danger)" }}>
              {pinErr}
            </p>
          )}
          <button
            type="button"
            onClick={async () => {
              const res = await fetch("/api/state", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "verify_pin", pin: pinEntry }),
              });
              const d = await res.json();
              if (d.ok) {
                setUnlockedSession(true);
              } else {
                setPinErr("رمز واردشده صحیح نیست");
              }
            }}
            className="st-btn-primary w-full"
          >
            بازگشایی برنامه
          </button>
        </div>
      </div>
    );
  }

  const isProjectEmpty =
    agg.attendance.length === 0 &&
    agg.expenses.filter((e) => e.voidedAt == null).length === 0 &&
    agg.receipts.filter((r) => r.voidedAt == null).length === 0 &&
    agg.payouts.filter((p) => p.voidedAt == null).length === 0;

  const showBackupNag =
    !appPrefs.lastExport &&
    (!appPrefs.nagUntil || Number(appPrefs.nagUntil) < Date.now());

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* =====================================================================
          Desktop / Wide (> 600px) RTL NavigationRail / Sidebar
          ===================================================================== */}
      <aside
        className="hidden sm:flex flex-col w-64 shrink-0 border-l min-h-screen sticky top-0 h-screen overflow-y-auto p-3.5 space-y-3"
        style={{
          backgroundColor: "var(--st-bg-elev)",
          borderColor: "var(--st-border)",
        }}
      >
        {/* Brand Header */}
        <div className="px-2 pt-1 pb-2 border-b space-y-2" style={{ borderColor: "var(--st-border)" }}>
          <div className="flex items-center justify-between">
            <div>
              <div
                className="font-extrabold text-xl tracking-tight"
                style={{ color: "var(--st-accent)" }}
              >
                استایار
              </div>
              <div className="text-xs font-medium" style={{ color: "var(--st-text-dim)" }}>
                دفتر حساب کارگاه
              </div>
            </div>
            <span className="num text-[11px] font-bold px-2 py-0.5 rounded-md st-card-sub">
              v2.0
            </span>
          </div>

          {/* Active Project Chip */}
          <button
            type="button"
            onClick={() => setPrjSheetOpen(true)}
            className="w-full st-card-sub p-2.5 flex items-center justify-between gap-2 text-xs font-bold cursor-pointer hover:opacity-90"
          >
            <span className="truncate">{agg.project.name}</span>
            <ChevronDown className="w-4 h-4 shrink-0" />
          </button>
        </div>

        {/* Primary Quick Upgrades: "امروز" & "تسویه" */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setActiveNav("today")}
            className="py-2.5 px-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor:
                activeNav === "today"
                  ? "var(--st-accent)"
                  : "var(--st-bg-elev2)",
              color:
                activeNav === "today"
                  ? "var(--st-on-accent)"
                  : "var(--st-text)",
            }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            امروز
          </button>
          <button
            type="button"
            onClick={() => setActiveNav("settlement")}
            className="py-2.5 px-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor:
                activeNav === "settlement"
                  ? "var(--st-accent)"
                  : "var(--st-bg-elev2)",
              color:
                activeNav === "settlement"
                  ? "var(--st-on-accent)"
                  : "var(--st-text)",
            }}
          >
            <Calculator className="w-3.5 h-3.5" />
            تسویه
          </button>
        </div>

        {/* All 14 Legacy Destinations with Dividers before 2, 10, 12 */}
        <nav className="flex-1 space-y-1">
          {LEGACY_14_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.key;
            return (
              <React.Fragment key={item.key}>
                {item.dividerBefore && (
                  <hr
                    className="my-2 border-t"
                    style={{ borderColor: "var(--st-border)" }}
                  />
                )}
                <button
                  type="button"
                  onClick={() => setActiveNav(item.key)}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold text-right cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active
                      ? "var(--st-accent)"
                      : "transparent",
                    color: active ? "var(--st-on-accent)" : "var(--st-text)",
                  }}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              </React.Fragment>
            );
          })}
        </nav>
      </aside>

      {/* =====================================================================
          Main Content Column (TopBar + Active Screen + Bottom Padding)
          ===================================================================== */}
      <div className="flex-1 flex flex-col min-w-0 pb-24 sm:pb-10">
        {/* TopBar */}
        <header
          className="sticky top-0 z-30 border-b px-4 py-3 flex items-center justify-between gap-2"
          style={{
            backgroundColor: "var(--st-bg-elev)",
            borderColor: "var(--st-border)",
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <h1 className="font-extrabold text-base sm:text-lg truncate">
              {NAV_TITLES[activeNav]}
            </h1>
            {agg.project.isSandbox && (
              <span
                className="text-[11px] px-2 py-0.5 rounded-full font-bold shrink-0"
                style={{
                  backgroundColor: "var(--st-warn)",
                  color: "#ffffff",
                }}
              >
                آزمایشی
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Active Project Switcher Chip */}
            <button
              type="button"
              onClick={() => setPrjSheetOpen(true)}
              className="st-card-sub px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 max-w-[170px] cursor-pointer"
            >
              <span className="truncate">{agg.project.name}</span>
              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
            </button>

            {/* Period Lock Indicator */}
            {agg.project.locked && (
              <button
                type="button"
                onClick={() => setConfirmUnlockModal(true)}
                title="دوره مالی قفل است — برای بازگشایی بزنید"
                className="p-2 rounded-xl cursor-pointer"
                style={{
                  backgroundColor: "var(--st-danger)",
                  color: "#ffffff",
                }}
              >
                <Lock className="w-4 h-4" />
              </button>
            )}

            {/* Theme Cycle Button: system -> light -> dark */}
            <button
              type="button"
              onClick={cycleTheme}
              title="تغییر پوسته (سیستم / روشن / تاریک)"
              className="p-2 rounded-xl st-card-sub cursor-pointer"
            >
              {themeMode === "light" ? (
                <Sun className="w-4 h-4" />
              ) : themeMode === "dark" ? (
                <Moon className="w-4 h-4" />
              ) : (
                <SunMoon className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>

        {/* Coach-Mark Spotlight Banner (QuestBeacon) */}
        {coachIdx !== null && OB_STEPS[coachIdx] && (
          <div
            className="mx-4 mt-4 p-4 rounded-2xl flex flex-wrap items-center justify-between gap-3 shadow-lg"
            style={{
              backgroundColor: "var(--st-accent)",
              color: "var(--st-on-accent)",
            }}
          >
            <div className="space-y-1 max-w-2xl">
              <div className="text-xs font-bold opacity-85 num">
                تور آموزشی گام {toFaDigits(OB_STEPS[coachIdx].step)} از ۱۲:{" "}
                {OB_STEPS[coachIdx].title}
              </div>
              <div className="text-sm font-bold">
                {OB_STEPS[coachIdx].summary}
              </div>
            </div>
            <div className="flex items-center gap-2 mr-auto">
              <button
                type="button"
                onClick={() => {
                  const next = coachIdx + 1;
                  if (next >= OB_STEPS.length) {
                    setCoachIdx(null);
                  } else {
                    setCoachIdx(next);
                    setActiveNav(OB_STEPS[next].targetNav as NavKey);
                  }
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer"
                style={{
                  backgroundColor: "var(--st-bg-elev)",
                  color: "var(--st-text)",
                }}
              >
                {coachIdx + 1 >= OB_STEPS.length ? "پایان تور" : "گام بعدی ←"}
              </button>
              <button
                type="button"
                onClick={() => setCoachIdx(null)}
                className="p-1 opacity-80 hover:opacity-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* First-Launch Quick Chooser Banner ("شروع با پروژه نمونه" vs "پروژه خالی") */}
        {!appPrefs.onboardingSeen && (
          <div className="mx-4 mt-4 st-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="font-extrabold text-sm">
                به «استایار» خوش آمدید! نحوه شروع کارگاه خود را انتخاب کنید:
              </div>
              <p className="text-xs" style={{ color: "var(--st-text-dim)" }}>
                می‌توانید هم‌اکنون پروژه نمونه آماده را بررسی کنید یا یک پروژه خالی برای کارگاه واقعی خود بسازید.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 mr-auto">
              <button
                type="button"
                onClick={() =>
                  handleStateAction(
                    {
                      action: "set_pref",
                      key: "onboardingSeen",
                      value: true,
                    },
                    "پروژه نمونه آماده بررسی است"
                  )
                }
                className="st-btn-primary !min-h-[38px] text-xs"
              >
                شروع با پروژه نمونه
              </button>
              <button
                type="button"
                onClick={() =>
                  handleStateAction(
                    {
                      action: "create_project",
                      mode: "empty",
                      name: "کارگاه من",
                    },
                    "پروژه خالی ساخته شد"
                  )
                }
                className="st-btn-secondary !min-h-[38px] text-xs"
              >
                پروژه خالی
              </button>
            </div>
          </div>
        )}

        {/* Main Screen Container */}
        <main className="p-4 sm:p-6 max-w-6xl w-full mx-auto space-y-5">
          {activeNav === "today" && (
            <TodayScreen
              agg={agg}
              R={R}
              onNavigate={setActiveNav}
              onMutate={handleMutate}
              onUploadAttachment={handleUploadAttachment}
              celebrateUserId={celebrateUserId}
            />
          )}

          {activeNav === "dashboard" && (
            <div className="space-y-5">
              {/* Top Row: Range, Profit Basis, Health Button */}
              <div className="st-card p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setActiveNav("settings")}
                  className="st-card-sub px-3 py-2 cursor-pointer"
                >
                  بازه:{" "}
                  <span className="num">
                    {R.range.from || R.range.to
                      ? `${formatJalaliDisplay(
                          R.range.from
                        )} تا ${formatJalaliDisplay(R.range.to)}`
                      : "کل دوره (باز)"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveNav("settings")}
                  className="st-card-sub px-3 py-2 cursor-pointer"
                >
                  مبنای سود:{" "}
                  <span style={{ color: "var(--st-accent)" }}>
                    {R.profitBasis === "commitment"
                      ? "تعهدی (تسویه نهایی)"
                      : "نقدی"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveNav("health")}
                  className="st-btn-secondary !min-h-[36px] text-xs mr-auto"
                >
                  <Activity className="w-4 h-4" />
                  سنجش سلامت
                </button>
              </div>

              {/* Error Banner if R.errors non-empty */}
              {R.errors.length > 0 && (
                <div
                  className="p-4 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs font-bold"
                  style={{
                    backgroundColor: "var(--st-bg-elev)",
                    border: "2px solid var(--st-danger)",
                  }}
                >
                  <div className="flex items-center gap-2">
                    <AlertCircle
                      className="w-5 h-5 shrink-0"
                      style={{ color: "var(--st-danger)" }}
                    />
                    <span>
                      {R.errors[0]}
                      {R.errors.length > 1 &&
                        ` (و ${toFaDigits(R.errors.length - 1)} مورد دیگر)`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveNav("health")}
                    className="st-btn-primary !min-h-[36px] text-xs"
                    style={{
                      backgroundColor: "var(--st-danger)",
                      color: "#ffffff",
                    }}
                  >
                    بررسی
                  </button>
                </div>
              )}

              {/* Period Lock Banner */}
              {agg.project.locked && (
                <div
                  className="st-card p-3.5 flex items-center justify-between text-xs font-bold"
                  style={{ borderColor: "var(--st-warn)" }}
                >
                  <span>
                    دوره مالی این پروژه قفل شده است؛ ویرایش و حذف مسدود می‌باشد.
                  </span>
                  <button
                    type="button"
                    onClick={() => setConfirmUnlockModal(true)}
                    className="underline cursor-pointer"
                    style={{ color: "var(--st-accent)" }}
                  >
                    باز کردن قفل
                  </button>
                </div>
              )}

              {/* Backup Nag Banner */}
              {showBackupNag && (
                <div className="st-card-sub p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold">
                    یادآوری پشتیبان: هنوز فایل پشتیبان خارج از برنامه ذخیره نکرده‌اید.
                  </span>
                  <div className="flex items-center gap-2 mr-auto">
                    <button
                      type="button"
                      onClick={() => setActiveNav("settings")}
                      className="st-btn-primary !min-h-[34px] text-xs"
                    >
                      تهیه پشتیبان
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleStateAction({
                          action: "set_pref",
                          key: "nagUntil",
                          value: Date.now() + 24 * 3600 * 1000,
                        })
                      }
                      className="px-2 py-1 font-semibold cursor-pointer"
                    >
                      بعداً
                    </button>
                  </div>
                </div>
              )}

              {isProjectEmpty ? (
                /* Empty State per Sec 3.4 */
                <div className="st-card p-8 text-center space-y-4">
                  <h3 className="font-extrabold text-lg">
                    پروژه هنوز داده‌ای ندارد
                  </h3>
                  <p className="text-sm max-w-md mx-auto" style={{ color: "var(--st-text-dim)" }}>
                    برای شروع محاسبه سود کارگاه و دستمزد شاگردان، یکی از گزینه‌های زیر را انتخاب کنید:
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setActiveNav("attendance")}
                      className="st-btn-primary text-xs"
                    >
                      شروع حضور و غیاب
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleStateAction(
                          { action: "create_project", mode: "sample" },
                          "پروژه نمونه بارگذاری شد"
                        )
                      }
                      className="st-btn-secondary text-xs"
                    >
                      ساخت پروژه نمونه
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCoachIdx(0);
                        setActiveNav("guide");
                      }}
                      className="st-btn-secondary text-xs"
                    >
                      آموزش گام‌به‌گام
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* KPI Bento Grid (Tap opens openKpiDetail) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <button
                      type="button"
                      onClick={() =>
                        setKpiModal({
                          title: "مانده قابل تقسیم بین اوستاها",
                          formula:
                            R.profitBasis === "commitment"
                              ? "واریزی − هزینه مشترک − کل دستمزد استحقاقی − پاداش اوستا + جریمه اوستا"
                              : "واریزی − هزینه مشترک − پرداختی‌های نقدی − مساعده پرسنل − پاداش اوستا + جریمه اوستا",
                          amount: R.profit,
                          rows: [
                            { label: "مجموع واریزی کارفرما", value: R.totalReceipts },
                            { label: "هزینه‌های مشترک", value: -R.sharedExpenses },
                            {
                              label:
                                R.profitBasis === "commitment"
                                  ? "کل دستمزد استحقاقی شاگردان"
                                  : "پرداختی نقدی + مساعده شاگردان",
                              value:
                                R.profitBasis === "commitment"
                                  ? -R.totalWages
                                  : -(R.totalCashPayouts + R.staffAssistance),
                            },
                            {
                              label: "خالص جریمه منهای پاداش اوستا",
                              value: R.masterPenalty - R.masterBonus,
                            },
                          ],
                        })
                      }
                      className="st-card p-5 text-right sm:col-span-2 lg:col-span-1 cursor-pointer hover:opacity-95"
                      style={{ borderColor: "var(--st-accent)" }}
                    >
                      <div className="text-xs font-bold" style={{ color: "var(--st-text-dim)" }}>
                        مانده قابل تقسیم بین اوستاها
                      </div>
                      <div className="mt-2 text-2xl font-extrabold">
                        <MoneyText amount={R.profit} signed colored />
                      </div>
                      <div className="text-[11px] mt-1.5" style={{ color: "var(--st-text-mute)" }}>
                        {R.profitBasis === "commitment"
                          ? "واریزی − هزینه مشترک − کل دستمزد استحقاقی"
                          : "واریزی − هزینه مشترک − پرداختی‌های نقدی"}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveNav("receipts")}
                      className="st-card p-5 text-right cursor-pointer hover:opacity-95"
                    >
                      <div className="text-xs font-bold" style={{ color: "var(--st-text-dim)" }}>
                        مجموع واریزی کارفرما
                      </div>
                      <div className="mt-2 text-xl font-extrabold">
                        <MoneyText amount={R.totalReceipts} colored />
                      </div>
                      <div className="text-[11px] mt-1.5" style={{ color: "var(--st-text-mute)" }}>
                        دریافتی در بازه
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveNav("expenses")}
                      className="st-card p-5 text-right cursor-pointer hover:opacity-95"
                    >
                      <div className="text-xs font-bold" style={{ color: "var(--st-text-dim)" }}>
                        هزینه‌های مشترک
                      </div>
                      <div className="mt-2 text-xl font-extrabold">
                        <MoneyText amount={R.sharedExpenses} />
                      </div>
                      <div className="text-[11px] mt-1.5" style={{ color: "var(--st-text-mute)" }}>
                        پرداخت از صندوق
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveNav("wages")}
                      className="st-card p-5 text-right cursor-pointer hover:opacity-95"
                    >
                      <div className="text-xs font-bold" style={{ color: "var(--st-text-dim)" }}>
                        کل دستمزد استحقاقی
                      </div>
                      <div className="mt-2 text-xl font-extrabold">
                        <MoneyText amount={R.totalWages} />
                      </div>
                      <div className="text-[11px] mt-1.5 num" style={{ color: "var(--st-text-mute)" }}>
                        {toFaDigits(R.staff.length)} نفر شاگرد/سایر (مانده طلب:{" "}
                        <MoneyText amount={R.unpaidWages} withUnit={false} />)
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveNav("payouts")}
                      className="st-card p-5 text-right cursor-pointer hover:opacity-95"
                    >
                      <div className="text-xs font-bold" style={{ color: "var(--st-text-dim)" }}>
                        پرداختی‌های نقدی
                      </div>
                      <div className="mt-2 text-xl font-extrabold">
                        <MoneyText amount={R.totalCashPayouts + R.staffAssistance} />
                      </div>
                      <div className="text-[11px] mt-1.5" style={{ color: "var(--st-text-mute)" }}>
                        پرداختی + مساعده پرسنل
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveNav("expenses")}
                      className="st-card p-5 text-right cursor-pointer hover:opacity-95"
                    >
                      <div className="text-xs font-bold" style={{ color: "var(--st-text-dim)" }}>
                        هزینه‌های شخصی اوستاها
                      </div>
                      <div className="mt-2 text-xl font-extrabold">
                        <MoneyText amount={R.personalExpTotal} />
                      </div>
                      <div className="text-[11px] mt-1.5" style={{ color: "var(--st-text-mute)" }}>
                        بازپرداخت به پرداخت‌کننده و سرشکن بر اساس کارکرد
                      </div>
                    </button>
                  </div>

                  {/* Negative Masters Quick Settlement Alert (Sec 3.3G) */}
                  {R.negativeMasters.length > 0 && (
                    <div
                      className="st-card p-4 space-y-3"
                      style={{ borderColor: "var(--st-danger)" }}
                    >
                      <div className="font-extrabold text-sm" style={{ color: "var(--st-danger)" }}>
                        اوستاهای دارای مانده نهایی منفی (بدهکار به صندوق / شرکا)
                      </div>
                      {R.negativeMasters.map((nm) => (
                        <div
                          key={nm.user.id}
                          className="st-card-sub p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <span className="font-bold text-sm">{nm.user.name}</span>:{" "}
                            <MoneyText
                              amount={nm.finalBalance}
                              signed
                              colored
                              className="font-extrabold text-sm"
                            />
                          </div>
                          <div className="flex items-center gap-2 mr-auto">
                            <button
                              type="button"
                              onClick={() =>
                                handleMutate(
                                  {
                                    action: "upsert_entity",
                                    entity: "adjustment",
                                    payload: {
                                      date: todayGregIso(),
                                      userId: nm.user.id,
                                      kind: "settle",
                                      amount: (-nm.finalBalance).toString(),
                                      description: "تسویه نقدی مانده منفی",
                                      active: true,
                                    },
                                  },
                                  `تسویه نقدی به صندوق برای «${nm.user.name}» ثبت شد`,
                                  true
                                )
                              }
                              className="st-btn-primary !min-h-[36px] text-xs"
                            >
                              پرداخت به صندوق
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveNav("settlement")}
                              className="st-btn-secondary !min-h-[36px] text-xs"
                            >
                              انتقال در جادوگر تسویه
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Visual Charts */}
                  <FinanceCharts R={R} />
                </>
              )}
            </div>
          )}

          {activeNav === "attendance" && (
            <AttendanceScreen
              agg={agg}
              R={R}
              onNavigate={setActiveNav}
              onMutate={handleMutate}
              onUploadAttachment={handleUploadAttachment}
              celebrateUserId={celebrateUserId}
            />
          )}

          {(activeNav === "expenses" ||
            activeNav === "receipts" ||
            activeNav === "payouts" ||
            activeNav === "transfers" ||
            activeNav === "adjustments" ||
            activeNav === "wages" ||
            activeNav === "users") && (
            <CrudEntityScreen
              mode={activeNav}
              agg={agg}
              R={R}
              onNavigate={setActiveNav}
              onMutate={handleMutate}
              onUploadAttachment={handleUploadAttachment}
              celebrateUserId={celebrateUserId}
            />
          )}

          {activeNav === "settlement" && (
            <SettlementWizardScreen
              agg={agg}
              onNavigate={setActiveNav}
              onMutate={handleMutate}
              onNotify={(m, err) => showToast(m, Boolean(err))}
            />
          )}

          {activeNav === "reports" && (
            <ReportsScreen
              agg={agg}
              R={R}
              onNotify={(m, err) => showToast(m, Boolean(err))}
            />
          )}

          {activeNav === "health" && (
            <HealthScreen
              agg={agg}
              R={R}
              onNavigate={setActiveNav}
              onMutate={handleMutate}
            />
          )}

          {activeNav === "projects" && (
            <ProjectsScreen
              projects={projects}
              activeProjectId={agg.project.id}
              onStateAction={handleStateAction}
            />
          )}

          {activeNav === "guide" && (
            <GuideScreen
              onNavigate={setActiveNav}
              onStartCoachTour={() => {
                setCoachIdx(0);
                setActiveNav(OB_STEPS[0].targetNav as NavKey);
              }}
            />
          )}

          {activeNav === "settings" && (
            <SettingsBackupScreen
              agg={agg}
              appPrefs={appPrefs}
              snapshots={snapshots}
              onStateAction={handleStateAction}
              onRefreshState={refreshState}
              onNotify={(m, err) => showToast(m, Boolean(err))}
            />
          )}
        </main>
      </div>

      {/* =====================================================================
          Speed-Dial FAB (Quick Add)
          ===================================================================== */}
      <div className="fixed left-5 bottom-20 sm:bottom-6 z-40 flex flex-col items-end gap-2">
        {fabOpen && (
          <div className="flex flex-col gap-2 mb-1">
            {[
              { label: "ثبت هزینه جدید", nav: "expenses" as NavKey },
              { label: "ثبت واریزی کارفرما", nav: "receipts" as NavKey },
              { label: "پرداخت به شاگرد", nav: "payouts" as NavKey },
              { label: "ثبت حضور امروز", nav: "today" as NavKey },
            ].map((it) => (
              <button
                key={it.nav}
                type="button"
                onClick={() => {
                  setFabOpen(false);
                  setActiveNav(it.nav);
                }}
                className="st-card px-4 py-2.5 text-xs font-extrabold cursor-pointer shadow-lg"
              >
                {it.label}
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={() => setFabOpen((v) => !v)}
          aria-label="عملیات سریع"
          className="w-14 h-14 rounded-2xl shadow-xl flex items-center justify-center cursor-pointer transition-transform active:scale-95"
          style={{
            backgroundColor: "var(--st-accent)",
            color: "var(--st-on-accent)",
          }}
        >
          {fabOpen ? <X className="w-6 h-6" /> : <Plus className="w-6 h-6" />}
        </button>
      </div>

      {/* =====================================================================
          Compact Width (<= 640px) 5-Tab BottomBar (Sec 13.2, 64px height)
          ===================================================================== */}
      <nav
        className="sm:hidden fixed bottom-0 inset-x-0 z-30 h-16 border-t grid grid-cols-5"
        style={{
          backgroundColor: "var(--st-bg-elev)",
          borderColor: "var(--st-border)",
        }}
      >
        {[
          { key: "today" as NavKey, label: "امروز", icon: Sparkles },
          { key: "attendance" as NavKey, label: "حضور", icon: CalendarCheck },
          { key: "expenses" as NavKey, label: "هزینه‌ها", icon: Receipt },
          { key: "settlement" as NavKey, label: "تسویه", icon: Calculator },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeNav === tab.key && !moreSheetOpen;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setMoreSheetOpen(false);
                setActiveNav(tab.key);
              }}
              className="flex flex-col items-center justify-center gap-1 text-[11px] font-bold cursor-pointer"
              style={{
                color: active ? "var(--st-accent)" : "var(--st-text-dim)",
              }}
            >
              <Icon className="w-5 h-5" />
              <span>{tab.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setMoreSheetOpen((v) => !v)}
          className="flex flex-col items-center justify-center gap-1 text-[11px] font-bold cursor-pointer"
          style={{
            color: moreSheetOpen ? "var(--st-accent)" : "var(--st-text-dim)",
          }}
        >
          <Menu className="w-5 h-5" />
          <span>بیشتر</span>
        </button>
      </nav>

      {/* "بیشتر" Sheet with all 14 Legacy Destinations */}
      {moreSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
          style={{ backgroundColor: "rgba(0,0,0,0.55)" }}
          onClick={() => setMoreSheetOpen(false)}
        >
          <div
            className="st-card w-full max-w-lg rounded-b-none sm:rounded-b-2xl p-5 max-h-[82vh] overflow-y-auto space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: "var(--st-border)" }}>
              <h3 className="font-extrabold text-base">همه بخش‌های استایار (۱۴ بخش)</h3>
              <button type="button" onClick={() => setMoreSheetOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {LEGACY_14_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setMoreSheetOpen(false);
                      setActiveNav(item.key);
                    }}
                    className="st-card-sub p-3 flex items-center gap-2.5 text-xs font-bold text-right cursor-pointer"
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Project Switcher Sheet */}
      {prjSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(0,0,0,0.55)" }}
          onClick={() => setPrjSheetOpen(false)}
        >
          <div
            className="st-card w-full max-w-md p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: "var(--st-border)" }}>
              <h4 className="font-extrabold text-base">انتخاب سریع پروژه</h4>
              <button type="button" onClick={() => setPrjSheetOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {projects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={async () => {
                    setPrjSheetOpen(false);
                    await handleStateAction(
                      { action: "switch_project", projectId: p.id },
                      `پروژه «${p.name}» فعال شد`
                    );
                  }}
                  className="w-full st-card-sub p-3 flex items-center justify-between text-sm font-bold cursor-pointer"
                  style={{
                    borderColor:
                      p.id === agg.project.id
                        ? "var(--st-accent)"
                        : "var(--st-border)",
                  }}
                >
                  <span>{p.name}</span>
                  {p.id === agg.project.id && (
                    <span className="text-xs" style={{ color: "var(--st-accent)" }}>
                      فعال ✓
                    </span>
                  )}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setPrjSheetOpen(false);
                setActiveNav("projects");
              }}
              className="st-btn-secondary w-full text-xs"
            >
              مدیریت کامل پروژه‌ها
            </button>
          </div>
        </div>
      )}

      {/* KPI Formula Detail Modal (openKpiDetail) */}
      {kpiModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(0,0,0,0.55)" }}
          onClick={() => setKpiModal(null)}
        >
          <div
            className="st-card w-full max-w-md p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: "var(--st-border)" }}>
              <h4 className="font-extrabold text-base">{kpiModal.title}</h4>
              <button type="button" onClick={() => setKpiModal(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: "var(--st-text-dim)" }}>
              فرمول محاسبه: {kpiModal.formula}
            </p>
            <div className="space-y-2">
              {kpiModal.rows.map((r, idx) => (
                <div
                  key={idx}
                  className="st-card-sub p-2.5 flex items-center justify-between text-xs font-semibold"
                >
                  <span>{r.label}</span>
                  <MoneyText amount={r.value} signed colored />
                </div>
              ))}
            </div>
            <div className="pt-2 border-t flex items-center justify-between font-extrabold" style={{ borderColor: "var(--st-border)" }}>
              <span>نتیجه دقیق:</span>
              <MoneyText amount={kpiModal.amount} signed colored className="text-lg" />
            </div>
          </div>
        </div>
      )}

      {/* Period Unlock Confirm Dialog */}
      {confirmUnlockModal && (
        <ConfirmDialog
          title="باز کردن قفل دوره مالی"
          message="آیا می‌خواهید قفل دوره مالی باز شود تا امکان ثبت و ویرایش اطلاعات دوباره فعال گردد؟"
          confirmText="بله، قفل باز شود"
          onCancel={() => setConfirmUnlockModal(false)}
          onConfirm={async () => {
            setConfirmUnlockModal(false);
            await handleStateAction(
              {
                action: "update_project",
                projectId: agg.project.id,
                patch: { locked: false },
              },
              "قفل دوره مالی باز شد"
            );
          }}
        />
      )}

      {/* Toast & Undo ("واگرد") Snackbar */}
      {toast && (
        <div
          className="fixed bottom-20 sm:bottom-6 right-5 z-50 px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-3 text-xs sm:text-sm font-bold max-w-md"
          style={{
            backgroundColor: toast.isErr
              ? "var(--st-danger)"
              : "var(--st-text)",
            color: toast.isErr ? "#ffffff" : "var(--st-bg-elev)",
          }}
        >
          {toast.isErr && <Unlock className="w-4 h-4 shrink-0 hidden" />}
          <span>{toast.msg}</span>
          {toast.undoAuditId && (
            <button
              type="button"
              onClick={async () => {
                const aid = toast.undoAuditId;
                setToast(null);
                if (aid) {
                  await handleMutate(
                    { action: "undo_audit", auditId: aid },
                    "عملیات با موفقیت واگرد شد",
                    false
                  );
                }
              }}
              className="px-2.5 py-1 rounded-lg font-extrabold flex items-center gap-1 cursor-pointer shrink-0"
              style={{
                backgroundColor: "var(--st-accent)",
                color: "var(--st-on-accent)",
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              واگرد
            </button>
          )}
        </div>
      )}
    </div>
  );
}
