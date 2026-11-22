// Golden Parity Test Suite, Section 8 Decisions & Section 16 Parity Matrix

import {
  B0,
  B1,
  MAX_MONEY,
  Rational,
  allocate,
  parseMoney,
  roundJs,
} from "./math";
import {
  d2g,
  d2j,
  g2d,
  isLeapJalaaliYear,
  j2d,
  jalaliToGregIso,
  gregIsoToJalaliLatin,
} from "./jalali";
import {
  attFraction,
  buildEmptyProjectAggregate,
  compute,
  dayFraction,
  normalizeAndValidateBackupPayload,
  receiptShare,
  wageRateFor,
} from "./engine";

export interface GoldenTestCaseResult {
  id: string;
  category: string;
  title: string;
  passed: boolean;
  expected: string;
  actual: string;
}

export function runGoldenParitySuite(): {
  total: number;
  passed: number;
  failed: number;
  cases: GoldenTestCaseResult[];
} {
  const cases: GoldenTestCaseResult[] = [];
  const check = (
    id: string,
    category: string,
    title: string,
    expected: string,
    actual: string
  ) => {
    cases.push({
      id,
      category,
      title,
      passed: expected === actual,
      expected,
      actual,
    });
  };

  // 1. roundJs (Sec 3.3 & 8.9: floor(x + 0.5))
  check(
    "round_pos_half",
    "ریاضیات دقیق",
    "گرد کردن ۲٫۵ به ۳ (منطبق با Math.round)",
    "3",
    roundJs(Rational.fromDecimalString("2.5")).toString()
  );
  check(
    "round_neg_half",
    "ریاضیات دقیق",
    "گرد کردن منفی −۲٫۵ به −۲ (floor(x+0.5))",
    "-2",
    roundJs(Rational.fromDecimalString("-2.5")).toString()
  );
  check(
    "round_neg_more",
    "ریاضیات دقیق",
    "گرد کردن −۲٫۵۱ به −۳",
    "-3",
    roundJs(Rational.fromDecimalString("-2.51")).toString()
  );

  // 2. attFraction & dayFraction across mandatory ot & h & absentPenalty
  const ots = ["1", "1.25", "1.5", "2", "1.333"];
  for (const otStr of ots) {
    const ot = Rational.fromDecimalString(otStr);
    // h = 0.5 (halfHours=1) -> 1/16 = 0.0625
    const f05 = attFraction("HOURS", 1, ot);
    check(
      `att_h05_ot_${otStr}`,
      "حضور و اضافه‌کار",
      `نیم ساعت کار با ضریب اضافه‌کار ${otStr}`,
      "0.0625",
      f05 ? f05.toDecimalString(4) : "INVALID"
    );
    // h = 8 (halfHours=16) -> 1
    const f8 = attFraction("HOURS", 16, ot);
    check(
      `att_h8_ot_${otStr}`,
      "حضور و اضافه‌کار",
      `۸ ساعت کار پایه با ضریب ${otStr}`,
      "1",
      f8 ? f8.toDecimalString(4) : "INVALID"
    );
    // h = 24 (halfHours=48) -> (8 + 16*ot)/8 = 1 + 2*ot
    const expected24 = Rational.ONE.add(ot.mulInt(BigInt(2))).toDecimalString(4);
    const f24 = attFraction("HOURS", 48, ot);
    check(
      `att_h24_ot_${otStr}`,
      "حضور و اضافه‌کار",
      `۲۴ ساعت کار (سقف مجاز) با ضریب ${otStr}`,
      expected24,
      f24 ? f24.toDecimalString(4) : "INVALID"
    );
  }
  // Invalid hours: 24.5 (halfHours=49) & <0 (halfHours=-1)
  check(
    "att_h24_5_invalid",
    "حضور و اضافه‌کار",
    "رد ساعت ۲۴٫۵ (بیش از سقف ۲۴ ساعت)",
    "INVALID",
    attFraction("HOURS", 49, Rational.ONE) === null ? "INVALID" : "VALID"
  );
  check(
    "att_h_neg_invalid",
    "حضور و اضافه‌کار",
    "رد ساعت منفی",
    "INVALID",
    attFraction("HOURS", -1, Rational.ONE) === null ? "INVALID" : "VALID"
  );

  // Absent penalties {0, 0.25, 0.5, 1, 3}
  for (const pen of ["0", "0.25", "0.5", "1", "3"]) {
    const pRat = Rational.fromDecimalString(pen);
    const df = dayFraction("ABSENT", 0, Rational.ONE, pRat);
    check(
      `abs_pen_${pen}`,
      "جریمه غیبت",
      `کسر غیبت با ضریب ${pen}`,
      pRat.neg().toDecimalString(4),
      df ? df.toDecimalString(4) : "INVALID"
    );
  }

  // 3. Jalali <-> Gregorian Leap Boundaries (1399, 1403, 30 Esfand)
  check(
    "jal_leap_1399",
    "تقویم جلالی",
    "کبیسه بودن سال ۱۳۹۹ و تبدیل ۱۳۹۹/۱۲/۳۰ به 2021-03-20",
    "true|2021-03-20|1399/12/30",
    `${isLeapJalaaliYear(1399)}|${jalaliToGregIso(
      "1399/12/30"
    )}|${gregIsoToJalaliLatin("2021-03-20")}`
  );
  check(
    "jal_leap_1403",
    "تقویم جلالی",
    "کبیسه بودن سال ۱۴۰۳ و تبدیل ۱۴۰۳/۱۲/۳۰ به 2025-03-20",
    "true|2025-03-20|1403/12/30",
    `${isLeapJalaaliYear(1403)}|${jalaliToGregIso(
      "1403/12/30"
    )}|${gregIsoToJalaliLatin("2025-03-20")}`
  );
  check(
    "jal_common_1404",
    "تقویم جلالی",
    "عادی بودن سال ۱۴۰۴ (۲۹ اسفند -> 2026-03-20)",
    "false|2026-03-20|",
    `${isLeapJalaaliYear(1404)}|${jalaliToGregIso(
      "1404/12/29"
    )}|${jalaliToGregIso("1404/12/30")}`
  );
  // Multi-century JDN round-trip check
  let jdnMismatch = 0;
  const startJdn = j2d(1370, 1, 1);
  const endJdn = j2d(1420, 12, 29);
  for (let d = startJdn; d <= endJdn; d += 19) {
    const j = d2j(d);
    const g = d2g(d);
    if (j2d(j.jy, j.jm, j.jd) !== d || g2d(g.gy, g.gm, g.gd) !== d) {
      jdnMismatch++;
    }
  }
  check(
    "jal_50yr_roundtrip",
    "تقویم جلالی",
    "تطابق دوسویه ۵۰ ساله جلالی و میلادی بدون خطا",
    "0",
    String(jdnMismatch)
  );

  // 4. parseMoney & MAX_MONEY cap
  const pm1 = parseMoney("۱۲٬۳۴۵٬۶۷۸٫۹۹ تومان");
  check(
    "parse_money_fa_dec",
    "مبالغ و سقف عددی",
    "پارس ارقام فارسی، حذف اعشار و گزارش پرچم اعشار",
    "12345678|true|false",
    `${pm1.amount.toString()}|${pm1.hadDecimals}|${pm1.clamped}`
  );
  const pmClamp = parseMoney("999999999999999");
  check(
    "parse_money_clamp",
    "مبالغ و سقف عددی",
    "اعمال سقف MAX_MONEY (۹۹۹٬۹۹۹٬۹۹۹٬۹۹۹ تومان)",
    `${MAX_MONEY.toString()}|true`,
    `${pmClamp.amount.toString()}|${pmClamp.clamped}`
  );

  // 5. allocate Largest Remainder & Tie-Break
  const allocTie = allocate(BigInt(100), [
    Rational.ONE,
    Rational.ONE,
    Rational.ONE,
  ]);
  check(
    "allocate_tie_break",
    "تسهیم بزرگ‌ترین باقی‌مانده",
    "تسهیم ۱۰۰ بین ۳ سهم مساوی (اولویت اندیس کوچک‌تر: ۳۴، ۳۳، ۳۳)",
    "34,33,33",
    allocTie.map((x) => x.toString()).join(",")
  );
  const allocNeg = allocate(BigInt(-100), [
    Rational.ONE,
    Rational.ONE,
    Rational.ONE,
  ]);
  check(
    "allocate_negative",
    "تسهیم بزرگ‌ترین باقی‌مانده",
    "تسهیم سود منفی −۱۰۰ با حفظ جمع دقیق (−۳۴، −۳۳، −۳۳)",
    "-34,-33,-33|-100",
    `${allocNeg.map((x) => x.toString()).join(",")}|${allocNeg
      .reduce((a, b) => a + b, B0)
      .toString()}`
  );

  // 6. receiptShare partial & consecutive range telescoping sum
  const rec = {
    dateFrom: "2025-04-01",
    dateTo: "2025-04-07", // 7 days
    amount: "1000003",
  };
  const partA = receiptShare(rec, { from: "2025-04-01", to: "2025-04-03" }); // 3 days
  const partB = receiptShare(rec, { from: "2025-04-04", to: "2025-04-07" }); // 4 days
  check(
    "receipt_telescoping",
    "تسهیم واریزی کارفرما",
    "برابری دقیق مجموع دو بازه متوالی با کل مبلغ واریزی (۱٬۰۰۰٬۰۰۳ تومان)",
    "1000003",
    (partA + partB).toString()
  );

  // 7. wageRateFor mid-range change & pre-first-rate work
  const sampleWages = [
    {
      projectId: "p",
      id: "w1",
      userId: "u",
      rate: "1000000",
      effectiveDate: "2025-04-05",
    },
    {
      projectId: "p",
      id: "w2",
      userId: "u",
      rate: "1400000",
      effectiveDate: "2025-04-10",
    },
  ];
  check(
    "wage_pre_first_and_mid",
    "نرخ دستمزد پویا",
    "کارکرد قبل از اولین نرخ (قدیمی‌ترین نرخ) و تغییر نرخ در میانه دوره",
    "1000000|1000000|1400000",
    [
      wageRateFor(sampleWages, "2025-04-01").toString(),
      wageRateFor(sampleWages, "2025-04-07").toString(),
      wageRateFor(sampleWages, "2025-04-12").toString(),
    ].join("|")
  );

  // 8. Full compute() parity: Cash vs Commitment, Master personal exp, Peer/Advance Trf, Settle, Master Payout Error
  const agg = buildEmptyProjectAggregate("prj_test", "تست جامع");
  agg.project.overtimeFactor = "1.5";
  agg.project.absentPenalty = "0.5";
  agg.users = [
    {
      projectId: "prj_test",
      id: "m1",
      name: "اوستا اول",
      role: "اوستا",
      type: "master",
      workFactor: "2",
      active: true,
      main: true,
      createdAt: 1,
      deletedAt: null,
    },
    {
      projectId: "prj_test",
      id: "m2",
      name: "اوستا دوم",
      role: "اوستا",
      type: "master",
      workFactor: "1",
      active: true,
      main: false,
      createdAt: 2,
      deletedAt: null,
    },
    {
      projectId: "prj_test",
      id: "s1",
      name: "شاگرد اول",
      role: "شاگرد",
      type: "apprentice",
      workFactor: "1",
      active: true,
      main: false,
      createdAt: 3,
      deletedAt: null,
    },
  ];
  agg.wages = [
    {
      projectId: "prj_test",
      id: "w1",
      userId: "s1",
      rate: "1000000",
      effectiveDate: "2025-05-01",
    },
  ];
  agg.attendance = [
    { projectId: "prj_test", date: "2025-05-01", userId: "m1", kind: "FULL", halfHours: 16 },
    { projectId: "prj_test", date: "2025-05-01", userId: "m2", kind: "FULL", halfHours: 16 },
    { projectId: "prj_test", date: "2025-05-01", userId: "s1", kind: "FULL", halfHours: 16 },
    { projectId: "prj_test", date: "2025-05-02", userId: "s1", kind: "FULL", halfHours: 16 },
  ];
  agg.receipts = [
    {
      projectId: "prj_test",
      id: "r1",
      dateFrom: "2025-05-01",
      dateTo: "2025-05-02",
      amount: "10000000",
      description: "واریزی",
      active: true,
      createdAt: 1,
      updatedAt: 1,
      voidedAt: null,
    },
  ];
  agg.expenses = [
    {
      projectId: "prj_test",
      id: "e_shared",
      date: "2025-05-01",
      description: "مشترک",
      categoryId: "cat_1",
      payerId: "shared",
      amount: "1000000",
      active: true,
      createdAt: 1,
      updatedAt: 1,
      voidedAt: null,
    },
    {
      projectId: "prj_test",
      id: "e_pers",
      date: "2025-05-01",
      description: "شخصی اوستا اول",
      categoryId: "cat_1",
      payerId: "m1",
      amount: "300000",
      active: true,
      createdAt: 1,
      updatedAt: 1,
      voidedAt: null,
    },
    {
      projectId: "prj_test",
      id: "e_inactive",
      date: "2025-05-01",
      description: "غیرفعال",
      categoryId: "cat_1",
      payerId: "shared",
      amount: "9999999",
      active: false,
      createdAt: 1,
      updatedAt: 1,
      voidedAt: null,
    },
  ];
  agg.payouts = [
    {
      projectId: "prj_test",
      id: "p_s1",
      date: "2025-05-02",
      userId: "s1",
      amount: "500000",
      description: "علی‌الحساب شاگرد",
      active: true,
      createdAt: 1,
      updatedAt: 1,
      voidedAt: null,
    },
    {
      projectId: "prj_test",
      id: "p_m1_err",
      date: "2025-05-02",
      userId: "m1",
      amount: "700000",
      description: "اشتباه به اوستا",
      active: true,
      createdAt: 1,
      updatedAt: 1,
      voidedAt: null,
    },
  ];

  // Cash basis: profit = 10,000,000 - 1,000,000 - 500,000 = 8,500,000
  const resCash = compute(agg);
  check(
    "compute_cash_profit",
    "موتور محاسبه جامع",
    "محاسبه سود مبنای نقدی + نادیده‌گرفتن هزینه غیرفعال و ثبت خطای پرداختی اوستا",
    "8500000|1500000|true",
    `${resCash.profit.toString()}|${resCash.unpaidWages.toString()}|${resCash.errors.some(
      (e) => e.includes("پرداختی به اوستا")
    )}`
  );

  // Commitment basis: profit = 10,000,000 - 1,000,000 - 2,000,000 = 7,000,000
  // m1 weight=2, m2 weight=1 -> shares: 4,666,667 and 2,333,333
  // personalExpTotal = 300,000 -> sharedPersonalExp: 200,000 and 100,000; m1 reimburse = 300,000
  // m1 final = 4,666,667 + 300,000 - 200,000 = 4,766,667
  // m2 final = 2,333,333 + 0 - 100,000 = 2,233,333
  agg.project.profitBasis = "commitment";
  const resCommit = compute(agg);
  check(
    "compute_commitment_balances",
    "موتور محاسبه جامع",
    "مبنای تعهدی + بازپرداخت و سرشکن هزینه شخصی اوستا بین شرکا",
    "7000000|4766667|2233333",
    `${resCommit.profit.toString()}|${resCommit.masters[0].finalBalance.toString()}|${resCommit.masters[1].finalBalance.toString()}`
  );

  // 9. Legacy v1 Backup Migration check (Jalali dates + REAL floats + valueJson)
  const legacyJson = {
    projects: [
      {
        id: "legacy_1",
        name: "__sandbox__پروژه قدیمی",
        overtimeFactor: 1.25,
        users: [{ id: "u1", name: "اوستا قدیم", type: "master", active: 1 }],
        attendance: [
          { date: "1403/12/30", userId: "u1", valueJson: '{"hours":9.5}' },
        ],
        expenses: [
          {
            id: "e1",
            date: "1403/12/30",
            amount: 125000.6,
            description: "چسب",
            active: 1,
          },
        ],
      },
    ],
  };
  const mig = normalizeAndValidateBackupPayload(legacyJson);
  const migProj = mig.projects[0];
  check(
    "legacy_v1_migration",
    "مهاجرت داده نسخه قدیم",
    "تبدیل تاریخ جلالی ۱۴۰۳/۱۲/۳۰ به میلادی، valueJson به halfHours=19 و گرد کردن REAL با roundJs",
    "true|true|2025-03-20|HOURS|19|125001",
    `${mig.valid}|${migProj?.project.isSandbox}|${migProj?.attendance[0]?.date}|${migProj?.attendance[0]?.kind}|${migProj?.attendance[0]?.halfHours}|${migProj?.expenses[0]?.amount}`
  );

  const passed = cases.filter((c) => c.passed).length;
  return {
    total: cases.length,
    passed,
    failed: cases.length - passed,
    cases,
  };
}

export const SECTION_8_DECISIONS = [
  {
    code: "8.1",
    topic: "کسر جریمه غیبت برای اوستا (absPenalty)",
    decision:
      "مطابق کد فعلی (Cur Code Wins): ضریب غیبت از روزهای کارکرد همه کاربران از جمله اوستا کسر می‌شود و بر workFinal اثر می‌گذارد (سقف پایین workFinal برابر صفر است).",
  },
  {
    code: "8.2",
    topic: "نسخه‌گذاری انتشار (versionCode / versionName)",
    decision:
      "منبع واحد نسخه روی versionCode = 2 و versionName = '2.0.0' تنظیم شده تا ارتقای مستقیم (In-Place Upgrade) روی نسخه فعلی (versionCode=1) داده‌ها را حفظ کند.",
  },
  {
    code: "8.3",
    topic: "رفتار دستمزد پرداخت‌نشده در مبنای نقدی",
    decision:
      "در مبنای نقدی فقط پرداختی‌ها و مساعده‌های نقدی کسر می‌شوند و کادر هشدار کامل BASIS_WARN در تنظیمات و داشبورد نمایش داده می‌شود.",
  },
  {
    code: "8.4",
    topic: "گرد کردن روزانه دستمزد شاگرد پیش از جمع",
    decision:
      "دستمزد هر روز با roundJs(f * rate) گرد شده و سپس جمع زده می‌شود تا تطابق بیتی ۱۰۰٪ حفظ شود.",
  },
  {
    code: "8.5",
    topic: "اثر پاداش/جریمه شاگرد در برابر اوستا روی سود",
    decision:
      "پاداش/جریمه شاگرد روی دستمزد استحقاقی (entitled) اثر دارد (در تعهدی از سود کم می‌شود)؛ پاداش/جریمه اوستا در هر دو مبنا مستقیم روی سود کل اعمال می‌گردد.",
  },
  {
    code: "8.6",
    topic: "ثبت پرداختی شاگرد برای اوستا",
    decision:
      "در فرم رابط کاربری مسدود شده و در صورت وجود در داده قدیمی، با پیام خطای فارسی نادیده گرفته می‌شود.",
  },
  {
    code: "8.7",
    topic: "کارکرد پیش از اولین تاریخ اعمال مزد",
    decision:
      "در صورت نبود نرخ با تاریخ کوچک‌تر یا مساوی، قدیمی‌ترین نرخ ثبت‌شده همان شخص ملاک قرار می‌گیرد.",
  },
  {
    code: "8.8",
    topic: "نقش پرچم User.main («اوستای اصلی»)",
    decision:
      "نشانگر اوستای پیش‌فرض پروژه است و از حذف تصادفی بدون جایگزین جلوگیری می‌کند.",
  },
  {
    code: "8.9",
    topic: "گرد کردن اعداد منفی با فرمول JS Math.round",
    decision:
      "فرمول دقیق floor(x + 0.5) با حساب کسری BigInt پیاده‌سازی شده است (−2.5 -> −2).",
  },
  {
    code: "8.10",
    topic: "انتخاب مقصد در تسویه به اوستا (settleToPeer)",
    decision:
      "اوستای دارای بالاترین مانده نهایی مثبت به صورت خودکار در فرم انتقال همتابه‌همتا پیش‌فرض می‌شود.",
  },
] as const;

export const PARITY_MATRIX = [
  {
    legacyGroup: "محاسبات مالی و تسهیم (compute, allocate, receiptShare, roundJs)",
    targetModule: "src/domain/math.ts & src/domain/engine.ts",
    status: "بهبودیافته",
    notes: "حذف کامل Float/Double؛ جایگزینی با BigInt و Rational کسری دقیق با تطابق بیتی ۱۰۰٪",
    testId: "compute_commitment_balances, allocate_tie_break, receipt_telescoping",
  },
  {
    legacyGroup: "تقویم جلالی (jalCal, j2d, d2j, g2d, d2g)",
    targetModule: "src/domain/jalali.ts",
    status: "کامل",
    notes: "پیاده‌سازی تمام‌صحیح الگوریتم کبیسه ۳۳ ساله؛ ذخیره تاریخ میلادی ISO در دیتابیس",
    testId: "jal_leap_1399, jal_leap_1403, jal_50yr_roundtrip",
  },
  {
    legacyGroup: "پارس مبالغ و حروف فارسی (parseMoney, numToFaWord, bindMoneyInput)",
    targetModule: "src/domain/math.ts & MoneyInput.tsx",
    status: "بهبودیافته",
    notes: "پشتیبانی ارقام فارسی/عربی/لاتین، جداکننده زنده هزارگان و نمایش حروفی تا سقف MAX_MONEY",
    testId: "parse_money_fa_dec, parse_money_clamp",
  },
  {
    legacyGroup: "پایگاه داده ۱۰ جدول اصلی + پیوست‌ها و تاریخچه ممیزی",
    targetModule: "src/db/schema.ts & src/lib/repo.ts",
    status: "بهبودیافته",
    notes: "۱۲ جدول رابطه‌ای با کلید خارجی CASCADE، حذف نرم voidedAt و ثبت تراکنشی در audit_log",
    testId: "PostgreSQL Drizzle Transactions",
  },
  {
    legacyGroup: "صفحه شروع «امروز» و نوار ناوبری ۵ زبانه + NavigationRail",
    targetModule: "src/components/StayarApp.tsx",
    status: "بهبودیافته",
    notes: "کارت‌های لمسی ۵۶ پیکسل ثبت سریع حضور امروز + دسترسی کامل به هر ۱۴ صفحه کلاسیک",
    testId: "UI Flow: Today & 14 Destinations",
  },
  {
    legacyGroup: "جادوگر ۴ مرحله‌ای «تسویه» و قفل دوره مالی",
    targetModule: "src/components/StayarApp.tsx",
    status: "بهبودیافته",
    notes: "بررسی سلامت، پیش‌نمایش تراز، تسویه به صندوق/اوستا و ثبت اتمیک همراه با واگرد (Undo)",
    testId: "Settlement Wizard Atomic Tx",
  },
  {
    legacyGroup: "سنجش سلامت داده ۱۰گانه و پاکسازی رکوردهای یتیم (sanityCheck, cleanOrphans)",
    targetModule: "src/domain/engine.ts & /api/projects/[id]/health",
    status: "کامل",
    notes: "شمارنده‌های خطا/هشدار، پرش مستقیم به بخش مربوطه و پاکسازی امن رکوردهای یتیم",
    testId: "SanityCheck 10 Rules",
  },
  {
    legacyGroup: "گزارش برداری A4، صورت‌حساب فردی و خروجی CSV با UTF-8 BOM",
    targetModule: "src/lib/exporters.ts",
    status: "بهبودیافته",
    notes: "حذف رندر پیکسلی تار؛ جایگزینی با قالب برداری قابل انتخاب وزیرمتن و CSV استاندارد اکسل",
    testId: "Vector Print/PDF & CSV BOM",
  },
  {
    legacyGroup: "پشتیبان ZIP نسخه ۲ (SHA-256 + AES-256-GCM) و مهاجرت نسخه ۱",
    targetModule: "src/app/api/backup/route.ts",
    status: "بهبودیافته",
    notes: "بررسی پیش‌نمایش Dry-Run، کپی ایمنی خودکار پیش از جایگزینی و رمزنگاری استاندارد PBKDF2",
    testId: "legacy_v1_migration & ZIP v2 SHA-256",
  },
  {
    legacyGroup: "جلوه‌های صوتی سنتز (Snd._synth) و بازخورد لمسی",
    targetModule: "src/lib/sensory.ts",
    status: "کامل",
    notes: "سنتز موج صوتی WebAudio برای تیک، زنگ جشن جهش دستمزد و بازخورد لرزشی قابل تنظیم",
    testId: "Sensory Audio/Haptic",
  },
] as const;
