// Pure Domain Models, Constants, Exact Persian Strings & Validation Rules for Stayar (استایار)

export type UserType = "master" | "apprentice" | "custom";
export type AttendanceKind = "FULL" | "HALF" | "ABSENT" | "HOURS";
export type ProfitBasis = "cash" | "commitment";
export type ThemeMode = "system" | "light" | "dark";
export type TransferKind = "peer" | "advance";
export type AdjustmentKind = "bonus" | "penalty" | "assistance" | "settle";
export type AuditAction = "CREATE" | "UPDATE" | "VOID" | "RESTORE";

export const ID_REGEX = /^[A-Za-z0-9_.-]{1,64}$/;
export const MAX_PROJECTS = 100;

export const DEFAULT_CATEGORIES = [
  "مصالح ساختمانی",
  "حمل‌ونقل",
  "ابزار و تجهیزات",
  "غذا و پذیرایی",
  "متفرقه",
] as const;

export const PERIOD_LOCK_MSG =
  "دوره مالی قفل است؛ برای ویرایش، قفل را از تنظیمات باز کنید";

export const BASIS_WARN =
  "هشدار مهم مبنای نقدی: در این حالت، دستمزد شاگردان فقط زمانی از سود قابل تقسیم کم می‌شود که واقعاً به آن‌ها پول پرداخت یا مساعده داده باشید. اگر شاگردان کار کرده‌اند اما هنوز تسویه نکرده‌اید، دستمزد پرداخت‌نشده آن‌ها هنوز داخل «مانده قابل تقسیم بین اوستاها» باقی مانده است؛ پیش از برداشت کامل سود، بخش «کل دستمزد استحقاقی» یا حالت «تعهدی — تسویه نهایی» را بررسی کنید.";

export const BASIS_INFO =
  "دستمزد از همان روز کار از سود کم می‌شود، حتی اگر هنوز پرداخت نشده. برای تسویه نهایی مناسب است.";

export const CASH_BASIS_DESC =
  "دستمزد شاگردان وقتی به آن‌ها پرداخت شود از سود کم می‌شود. برای کار روزمره مناسب است.";

export const TYPE_ORDER: Record<UserType, number> = {
  master: 0,
  apprentice: 1,
  custom: 2,
};

export interface DomainProject {
  id: string;
  name: string;
  createdAt: number;
  isSandbox: boolean;
  rangeFrom: string; // Greg ISO YYYY-MM-DD or ""
  rangeTo: string; // Greg ISO YYYY-MM-DD or ""
  theme: ThemeMode;
  overtimeFactor: string; // exact decimal string >= "1"
  absentPenalty: string; // exact decimal string "0".."3"
  profitBasis: ProfitBasis;
  locked: boolean;
  enableAttachments: boolean;
}

export interface DomainUser {
  projectId: string;
  id: string;
  name: string;
  role: string;
  type: UserType;
  workFactor: string; // exact decimal string "0".."100"
  active: boolean;
  main: boolean;
  createdAt: number;
  deletedAt: number | null;
}

export interface DomainWage {
  projectId: string;
  id: string;
  userId: string;
  rate: string; // serialized exact integer Toman (converted to bigint in engine)
  effectiveDate: string; // Greg ISO YYYY-MM-DD
}

export interface DomainAttendance {
  projectId: string;
  date: string; // Greg ISO YYYY-MM-DD
  userId: string;
  kind: AttendanceKind;
  halfHours: number; // hours * 2 (0.5h = 1 .. 24h = 48)
}

export interface DomainCategory {
  projectId: string;
  id: string;
  name: string;
}

export interface DomainExpense {
  projectId: string;
  id: string;
  date: string; // Greg ISO YYYY-MM-DD
  description: string;
  categoryId: string | null;
  payerId: string; // "shared" or master userId
  amount: string; // serialized exact integer Toman
  active: boolean;
  createdAt: number;
  updatedAt: number;
  voidedAt: number | null;
}

export interface DomainReceipt {
  projectId: string;
  id: string;
  dateFrom: string; // Greg ISO YYYY-MM-DD
  dateTo: string; // Greg ISO YYYY-MM-DD
  amount: string; // serialized exact integer Toman
  description: string;
  active: boolean;
  createdAt: number;
  updatedAt: number;
  voidedAt: number | null;
}

export interface DomainPayout {
  projectId: string;
  id: string;
  date: string;
  userId: string;
  amount: string;
  description: string;
  active: boolean;
  createdAt: number;
  updatedAt: number;
  voidedAt: number | null;
}

export interface DomainTransfer {
  projectId: string;
  id: string;
  date: string;
  fromId: string | null;
  toId: string | null;
  amount: string;
  description: string;
  kind: TransferKind;
  active: boolean;
  createdAt: number;
  updatedAt: number;
  voidedAt: number | null;
}

export interface DomainAdjustment {
  projectId: string;
  id: string;
  date: string;
  userId: string;
  kind: AdjustmentKind;
  amount: string;
  description: string;
  active: boolean;
  createdAt: number;
  updatedAt: number;
  voidedAt: number | null;
}

export interface DomainAuditEntry {
  id: string;
  projectId: string;
  entity: string;
  entityId: string;
  action: AuditAction;
  beforeJson: string | null;
  afterJson: string | null;
  at: number;
}

export interface DomainAttachment {
  id: string;
  projectId: string;
  ownerType: "expense" | "receipt" | "payout";
  ownerId: string;
  relativePath: string;
  sha256: string;
  mime: string;
  size: number;
  createdAt: number;
}

export interface ProjectAggregate {
  project: DomainProject;
  users: DomainUser[];
  wages: DomainWage[];
  attendance: DomainAttendance[];
  categories: DomainCategory[];
  expenses: DomainExpense[];
  receipts: DomainReceipt[];
  payouts: DomainPayout[];
  transfers: DomainTransfer[];
  adjustments: DomainAdjustment[];
  auditLog: DomainAuditEntry[];
  attachments: DomainAttachment[];
}

export interface DateRangeFilter {
  from: string; // Greg ISO YYYY-MM-DD or ""
  to: string; // Greg ISO YYYY-MM-DD or ""
}

// 12-Step Onboarding Guide (OB_STEPS)
export const OB_STEPS = [
  {
    step: 1,
    id: "projects",
    title: "پروژه‌ها",
    targetNav: "projects",
    summary:
      "هر کارگاه یا ساختمان را به عنوان یک پروژه مستقل ثبت کنید تا حساب‌ها کاملاً جدا بماند.",
    tip: "با گزینه «تکثیر ساختار» می‌توانید اوستاها و شاگردهای قبلی را بدون تراکنش‌ها به پروژه جدید ببرید.",
  },
  {
    step: 2,
    id: "dashboard",
    title: "راهنما و داشبورد",
    targetNav: "dashboard",
    summary:
      "نمای کلی سود قابل تقسیم، واریزی کارفرما، هزینه‌های مشترک و وضعیت شاگردان را در یک نگاه ببینید.",
    tip: "روی هر کارت شاخص بزنید تا ریز محاسبات و فرمول دقیق آن نمایش داده شود.",
  },
  {
    step: 3,
    id: "users",
    title: "کاربران",
    targetNav: "users",
    summary:
      "اوستاها (شریک در سود با ضریب کارکرد)، شاگردها و پرسنل سایر را در این بخش معرفی کنید.",
    tip: "غیرفعال کردن فرد، نام او را از ثبت حضور امروز پنهان می‌کند اما سوابق قبلی او در محاسبات حفظ می‌شود.",
  },
  {
    step: 4,
    id: "wages",
    title: "دستمزدها",
    targetNav: "wages",
    summary:
      "نرخ روزانه شاگردها را با «تاریخ اعمال» ثبت کنید تا افزایش مزد در میانه پروژه دقیق محاسبه شود.",
    tip: "اگر کاری پیش از اولین تاریخ مزد ثبت شود، قدیمی‌ترین نرخ ثبت‌شده مبنا قرار می‌گیرد.",
  },
  {
    step: 5,
    id: "attendance",
    title: "حضور و غیاب",
    targetNav: "attendance",
    summary:
      "کارکرد روزانه را با یک لمس (کامل، نصفه، غایب یا ساعتی ۰٫۵ تا ۲۴ ساعت) در نمای کارت یا ماتریس ثبت کنید.",
    tip: "ضریب اضافه‌کار (بالای ۸ ساعت) و جریمه غیبت از بخش تنظیمات قابل تغییر است.",
  },
  {
    step: 6,
    id: "receipts",
    title: "واریزی‌ها",
    targetNav: "receipts",
    summary:
      "دریافتی‌های کارفرما را با بازه زمانی «از تاریخ تا تاریخ» ثبت کنید تا سهم هر بازه گزارش دقیق تسهیم شود.",
    tip: "اگر بازه گزارش فقط بخشی از دوره واریزی را بپوشاند، سهم روزشمار دقیق محاسبه می‌شود.",
  },
  {
    step: 7,
    id: "expenses",
    title: "هزینه‌ها و دسته‌ها",
    targetNav: "expenses",
    summary:
      "خرج‌های کارگاه را از «صندوق مشترک» یا از «جیب شخصی اوستا» با دسته‌بندی مشخص ثبت کنید.",
    tip: "هزینه شخصی اوستا ابتدا کامل به خودش بازپرداخت شده و سپس به نسبت کارکرد بین اوستاها سرشکن می‌شود.",
  },
  {
    step: 8,
    id: "payouts",
    title: "پرداختی شاگردها",
    targetNav: "payouts",
    summary:
      "مبالغ نقدی یا کارت‌به‌کارت پرداخت‌شده بابت دستمزد شاگردها و پرسنل سایر را ثبت کنید.",
    tip: "تفاوت دستمزد استحقاقی و پرداختی‌ها، مانده طلب یا اضافه‌پرداخت هر شاگرد را نشان می‌دهد.",
  },
  {
    step: 9,
    id: "transfers",
    title: "انتقال بین اوستاها",
    targetNav: "transfers",
    summary:
      "پول جابه‌جاشده بین دو اوستا یا پیش‌برداشت مستقیم اوستا از صندوق کارگاه را ثبت کنید.",
    tip: "پیش‌برداشت اوستا از سهم نهایی او کسر می‌شود بدون آنکه سود کل کارگاه را تغییر دهد.",
  },
  {
    step: 10,
    id: "adjustments",
    title: "پاداش، جریمه و مساعده",
    targetNav: "adjustments",
    summary:
      "تشویق، کسر جریمه، مساعده فوری یا تسویه نقدی مانده منفی اوستا را شفاف ثبت کنید.",
    tip: "تسویه نقدی مخصوص اوستایی است که مانده نهایی منفی خود را به صندوق برمی‌گرداند.",
  },
  {
    step: 11,
    id: "reports_settlement",
    title: "گزارش‌ها و تسویه مرحله‌ای",
    targetNav: "settlement",
    summary:
      "با جادوگر ۴ مرحله‌ای «تسویه»، سلامت داده را بسنجید، صورت‌حساب A4 و CSV بگیرید و دوره را قفل کنید.",
    tip: "خروجی PDF برداری با فونت وزیرمتن برای چاپ و اشتراک‌گذاری با کارفرما یا شرکا آماده است.",
  },
  {
    step: 12,
    id: "health_backup",
    title: "سنجش سلامت و پشتیبان امن",
    targetNav: "settings",
    summary:
      "خطاهای احتمالی را در «سنجش سلامت داده» بیابید و فایل پشتیبان ZIP (با رمزنگاری اختیاری AES-256) ذخیره کنید.",
    tip: "همیشه یک نسخه از فایل پشتیبان را خارج از دستگاه (فلش یا فضای امن شخصی) نگهداری کنید.",
  },
] as const;

export const PRACTICE_ITEMS = [
  {
    id: "att_today",
    title: "ثبت حضور امروز",
    desc: "تمرین ثبت کارکرد کامل، نصفه و ساعتی برای اعضای کارگاه",
    targetNav: "today",
  },
  {
    id: "new_exp",
    title: "ثبت هزینه جدید",
    desc: "تمرین ثبت خرید مصالح از صندوق مشترک یا جیب شخصی اوستا",
    targetNav: "expenses",
  },
  {
    id: "new_rec",
    title: "واریزی کارفرما",
    desc: "تمرین ثبت علی‌الحساب کارفرما در یک بازه زمانی مشخص",
    targetNav: "receipts",
  },
  {
    id: "new_pay",
    title: "پرداخت به شاگرد",
    desc: "تمرین ثبت پرداخت دستمزد هفتگی شاگرد و مشاهده مانده حساب",
    targetNav: "payouts",
  },
] as const;

export const CRUD_INTROS: Record<string, string> = {
  expenses:
    "هزینه‌های جاری کارگاه را ثبت کنید. اگر اوستایی از جیب خود خرج کرده، پرداخت‌کننده را نام او قرار دهید تا در تسویه لحاظ شود.",
  receipts:
    "مبالغ دریافتی از کارفرما را همراه با بازه زمانی مربوطه وارد کنید تا سهم هر دوره مالی به دقت محاسبه گردد.",
  payouts:
    "پرداخت‌های انجام‌شده بابت دستمزد شاگردها و پرسنل سایر را ثبت کنید (برای اوستاها از بخش انتقال یا پیش‌برداشت استفاده کنید).",
  transfers:
    "جابه‌جایی وجه بین دو اوستا یا پیش‌برداشت مستقیم اوستا از صندوق کارگاه را در این بخش ثبت نمایید.",
  adjustments:
    "پاداش، جریمه، مساعده نقد فوری و تسویه نقدی مانده منفی اوستاها در این صفحه مدیریت می‌شود.",
  wages:
    "نرخ دستمزد روزانه (۸ ساعت کار پایه) شاگردها و پرسنل سایر را به همراه تاریخ اعمال ثبت کنید.",
  users:
    "فهرست اوستاها (شرکای سود)، شاگردها و پرسنل سایر کارگاه را مدیریت کنید.",
};

export function isValidEntityId(id: string | null | undefined): boolean {
  if (!id) return false;
  return ID_REGEX.test(id);
}

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.slice(0, 64);
}
