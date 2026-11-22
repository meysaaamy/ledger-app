import crypto from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import {
  DEFAULT_CATEGORIES,
  DomainAdjustment,
  DomainAttachment,
  DomainAttendance,
  DomainAuditEntry,
  DomainCategory,
  DomainExpense,
  DomainPayout,
  DomainProject,
  DomainReceipt,
  DomainTransfer,
  DomainUser,
  DomainWage,
  MAX_PROJECTS,
  PERIOD_LOCK_MSG,
  ProjectAggregate,
  makeId,
} from "@/domain/models";
import {
  buildEmptyProjectAggregate,
  buildSampleProjectAggregate,
} from "@/domain/engine";
import { B0, MAX_MONEY } from "@/domain/math";

export function sha256Hex(data: string | Buffer): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function insertProjectAggregateTx(
  tx: DbTx,
  agg: ProjectAggregate
): Promise<void> {
  await tx.insert(schema.projects).values({
    id: agg.project.id,
    name: agg.project.name,
    createdAt: agg.project.createdAt,
    isSandbox: agg.project.isSandbox,
    rangeFrom: agg.project.rangeFrom,
    rangeTo: agg.project.rangeTo,
    theme: agg.project.theme,
    overtimeFactor: agg.project.overtimeFactor,
    absentPenalty: agg.project.absentPenalty,
    profitBasis: agg.project.profitBasis,
    locked: agg.project.locked,
    enableAttachments: agg.project.enableAttachments,
  });

  if (agg.users.length > 0) {
    await tx.insert(schema.users).values(
      agg.users.map((u) => ({
        projectId: agg.project.id,
        id: u.id,
        name: u.name,
        role: u.role,
        type: u.type,
        workFactor: u.workFactor,
        active: u.active,
        main: u.main,
        createdAt: u.createdAt,
        deletedAt: u.deletedAt,
      }))
    );
  }

  if (agg.categories.length > 0) {
    await tx.insert(schema.categories).values(
      agg.categories.map((c) => ({
        projectId: agg.project.id,
        id: c.id,
        name: c.name,
      }))
    );
  }

  if (agg.wages.length > 0) {
    await tx.insert(schema.wages).values(
      agg.wages.map((w) => ({
        projectId: agg.project.id,
        id: w.id,
        userId: w.userId,
        rate: BigInt(w.rate || "0"),
        effectiveDate: w.effectiveDate,
      }))
    );
  }

  if (agg.attendance.length > 0) {
    await tx.insert(schema.attendance).values(
      agg.attendance.map((a) => ({
        projectId: agg.project.id,
        date: a.date,
        userId: a.userId,
        kind: a.kind,
        halfHours: a.halfHours,
      }))
    );
  }

  if (agg.expenses.length > 0) {
    await tx.insert(schema.expenses).values(
      agg.expenses.map((e) => ({
        projectId: agg.project.id,
        id: e.id,
        date: e.date,
        description: e.description,
        categoryId: e.categoryId,
        payerId: e.payerId,
        amount: BigInt(e.amount || "0"),
        active: e.active,
        createdAt: e.createdAt,
        updatedAt: e.updatedAt,
        voidedAt: e.voidedAt,
      }))
    );
  }

  if (agg.receipts.length > 0) {
    await tx.insert(schema.receipts).values(
      agg.receipts.map((r) => ({
        projectId: agg.project.id,
        id: r.id,
        dateFrom: r.dateFrom,
        dateTo: r.dateTo,
        amount: BigInt(r.amount || "0"),
        description: r.description,
        active: r.active,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        voidedAt: r.voidedAt,
      }))
    );
  }

  if (agg.payouts.length > 0) {
    await tx.insert(schema.payouts).values(
      agg.payouts.map((p) => ({
        projectId: agg.project.id,
        id: p.id,
        date: p.date,
        userId: p.userId,
        amount: BigInt(p.amount || "0"),
        description: p.description,
        active: p.active,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
        voidedAt: p.voidedAt,
      }))
    );
  }

  if (agg.transfers.length > 0) {
    await tx.insert(schema.transfers).values(
      agg.transfers.map((t) => ({
        projectId: agg.project.id,
        id: t.id,
        date: t.date,
        fromId: t.fromId,
        toId: t.toId,
        amount: BigInt(t.amount || "0"),
        description: t.description,
        kind: t.kind,
        active: t.active,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
        voidedAt: t.voidedAt,
      }))
    );
  }

  if (agg.adjustments.length > 0) {
    await tx.insert(schema.adjustments).values(
      agg.adjustments.map((adj) => ({
        projectId: agg.project.id,
        id: adj.id,
        date: adj.date,
        userId: adj.userId,
        kind: adj.kind,
        amount: BigInt(adj.amount || "0"),
        description: adj.description,
        active: adj.active,
        createdAt: adj.createdAt,
        updatedAt: adj.updatedAt,
        voidedAt: adj.voidedAt,
      }))
    );
  }

  if (agg.auditLog.length > 0) {
    await tx.insert(schema.auditLog).values(
      agg.auditLog.map((al) => ({
        id: al.id,
        projectId: agg.project.id,
        entity: al.entity,
        entityId: al.entityId,
        action: al.action,
        beforeJson: al.beforeJson,
        afterJson: al.afterJson,
        at: al.at,
      }))
    );
  }
}

export async function ensureBootstrapped(): Promise<void> {
  const existing = await db
    .select({ id: schema.projects.id })
    .from(schema.projects)
    .limit(1);

  if (existing.length > 0) return;

  const sample = buildSampleProjectAggregate({ projectId: "prj_sample" });
  await db.transaction(async (tx) => {
    const recheck = await tx
      .select({ id: schema.projects.id })
      .from(schema.projects)
      .limit(1);
    if (recheck.length > 0) return;
    await insertProjectAggregateTx(tx, sample);
    await tx
      .insert(schema.appSettings)
      .values({
        key: "activeProjectId",
        valueJson: JSON.stringify(sample.project.id),
        updatedAt: Date.now(),
      })
      .onConflictDoNothing();
  });
}

export async function getAppPrefs(): Promise<Record<string, unknown>> {
  const rows = await db.select().from(schema.appSettings);
  const prefs: Record<string, unknown> = {
    theme: "system",
    sound: true,
    vibrate: true,
    onboardingSeen: false,
    questChapter: 0,
    autoBackupIntervalMin: 15,
    lastExport: null,
    nagUntil: null,
    pinSha256: null,
  };
  for (const r of rows) {
    try {
      prefs[r.key] = JSON.parse(r.valueJson);
    } catch {
      prefs[r.key] = r.valueJson;
    }
  }
  return prefs;
}

export async function setAppPref(key: string, value: unknown): Promise<void> {
  const now = Date.now();
  const valueJson = JSON.stringify(value);
  await db
    .insert(schema.appSettings)
    .values({ key, valueJson, updatedAt: now })
    .onConflictDoUpdate({
      target: schema.appSettings.key,
      set: { valueJson, updatedAt: now },
    });
}

export async function listProjects(): Promise<DomainProject[]> {
  await ensureBootstrapped();
  const rows = await db
    .select()
    .from(schema.projects)
    .orderBy(desc(schema.projects.createdAt));

  return rows.map((p) => ({
    id: p.id,
    name: p.name,
    createdAt: p.createdAt,
    isSandbox: p.isSandbox,
    rangeFrom: p.rangeFrom,
    rangeTo: p.rangeTo,
    theme: p.theme as DomainProject["theme"],
    overtimeFactor: p.overtimeFactor,
    absentPenalty: p.absentPenalty,
    profitBasis: p.profitBasis as DomainProject["profitBasis"],
    locked: p.locked,
    enableAttachments: p.enableAttachments,
  }));
}

export async function getProjectAggregate(
  projectId: string
): Promise<ProjectAggregate | null> {
  const pRows = await db
    .select()
    .from(schema.projects)
    .where(eq(schema.projects.id, projectId))
    .limit(1);

  if (pRows.length === 0) return null;
  const p = pRows[0];

  const [
    uRows,
    wRows,
    aRows,
    cRows,
    eRows,
    rRows,
    payRows,
    trfRows,
    adjRows,
    audRows,
    attRows,
  ] = await Promise.all([
    db.select().from(schema.users).where(eq(schema.users.projectId, projectId)),
    db.select().from(schema.wages).where(eq(schema.wages.projectId, projectId)),
    db
      .select()
      .from(schema.attendance)
      .where(eq(schema.attendance.projectId, projectId)),
    db
      .select()
      .from(schema.categories)
      .where(eq(schema.categories.projectId, projectId)),
    db
      .select()
      .from(schema.expenses)
      .where(eq(schema.expenses.projectId, projectId))
      .orderBy(desc(schema.expenses.date), desc(schema.expenses.createdAt)),
    db
      .select()
      .from(schema.receipts)
      .where(eq(schema.receipts.projectId, projectId))
      .orderBy(desc(schema.receipts.dateFrom), desc(schema.receipts.createdAt)),
    db
      .select()
      .from(schema.payouts)
      .where(eq(schema.payouts.projectId, projectId))
      .orderBy(desc(schema.payouts.date), desc(schema.payouts.createdAt)),
    db
      .select()
      .from(schema.transfers)
      .where(eq(schema.transfers.projectId, projectId))
      .orderBy(desc(schema.transfers.date), desc(schema.transfers.createdAt)),
    db
      .select()
      .from(schema.adjustments)
      .where(eq(schema.adjustments.projectId, projectId))
      .orderBy(
        desc(schema.adjustments.date),
        desc(schema.adjustments.createdAt)
      ),
    db
      .select()
      .from(schema.auditLog)
      .where(eq(schema.auditLog.projectId, projectId))
      .orderBy(desc(schema.auditLog.at))
      .limit(250),
    db
      .select()
      .from(schema.attachments)
      .where(eq(schema.attachments.projectId, projectId)),
  ]);

  const project: DomainProject = {
    id: p.id,
    name: p.name,
    createdAt: p.createdAt,
    isSandbox: p.isSandbox,
    rangeFrom: p.rangeFrom,
    rangeTo: p.rangeTo,
    theme: p.theme as DomainProject["theme"],
    overtimeFactor: p.overtimeFactor,
    absentPenalty: p.absentPenalty,
    profitBasis: p.profitBasis as DomainProject["profitBasis"],
    locked: p.locked,
    enableAttachments: p.enableAttachments,
  };

  const users: DomainUser[] = uRows.map((u) => ({
    projectId: u.projectId,
    id: u.id,
    name: u.name,
    role: u.role,
    type: u.type as DomainUser["type"],
    workFactor: u.workFactor,
    active: u.active,
    main: u.main,
    createdAt: u.createdAt,
    deletedAt: u.deletedAt,
  }));

  const wages: DomainWage[] = wRows.map((w) => ({
    projectId: w.projectId,
    id: w.id,
    userId: w.userId,
    rate: w.rate.toString(),
    effectiveDate: w.effectiveDate,
  }));

  const attendance: DomainAttendance[] = aRows.map((a) => ({
    projectId: a.projectId,
    date: a.date,
    userId: a.userId,
    kind: a.kind as DomainAttendance["kind"],
    halfHours: a.halfHours,
  }));

  const categories: DomainCategory[] = cRows.map((c) => ({
    projectId: c.projectId,
    id: c.id,
    name: c.name,
  }));

  const expenses: DomainExpense[] = eRows.map((e) => ({
    projectId: e.projectId,
    id: e.id,
    date: e.date,
    description: e.description,
    categoryId: e.categoryId,
    payerId: e.payerId,
    amount: e.amount.toString(),
    active: e.active,
    createdAt: e.createdAt,
    updatedAt: e.updatedAt,
    voidedAt: e.voidedAt,
  }));

  const receipts: DomainReceipt[] = rRows.map((r) => ({
    projectId: r.projectId,
    id: r.id,
    dateFrom: r.dateFrom,
    dateTo: r.dateTo,
    amount: r.amount.toString(),
    description: r.description,
    active: r.active,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    voidedAt: r.voidedAt,
  }));

  const payouts: DomainPayout[] = payRows.map((pay) => ({
    projectId: pay.projectId,
    id: pay.id,
    date: pay.date,
    userId: pay.userId,
    amount: pay.amount.toString(),
    description: pay.description,
    active: pay.active,
    createdAt: pay.createdAt,
    updatedAt: pay.updatedAt,
    voidedAt: pay.voidedAt,
  }));

  const transfers: DomainTransfer[] = trfRows.map((t) => ({
    projectId: t.projectId,
    id: t.id,
    date: t.date,
    fromId: t.fromId,
    toId: t.toId,
    amount: t.amount.toString(),
    description: t.description,
    kind: t.kind as DomainTransfer["kind"],
    active: t.active,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
    voidedAt: t.voidedAt,
  }));

  const adjustments: DomainAdjustment[] = adjRows.map((adj) => ({
    projectId: adj.projectId,
    id: adj.id,
    date: adj.date,
    userId: adj.userId,
    kind: adj.kind as DomainAdjustment["kind"],
    amount: adj.amount.toString(),
    description: adj.description,
    active: adj.active,
    createdAt: adj.createdAt,
    updatedAt: adj.updatedAt,
    voidedAt: adj.voidedAt,
  }));

  const auditLog: DomainAuditEntry[] = audRows.map((al) => ({
    id: al.id,
    projectId: al.projectId,
    entity: al.entity,
    entityId: al.entityId,
    action: al.action as DomainAuditEntry["action"],
    beforeJson: al.beforeJson,
    afterJson: al.afterJson,
    at: al.at,
  }));

  const attachments: DomainAttachment[] = attRows.map((at) => ({
    id: at.id,
    projectId: at.projectId,
    ownerType: at.ownerType as DomainAttachment["ownerType"],
    ownerId: at.ownerId,
    relativePath: at.relativePath,
    sha256: at.sha256,
    mime: at.mime,
    size: at.size,
    createdAt: at.createdAt,
  }));

  return {
    project,
    users,
    wages,
    attendance,
    categories,
    expenses,
    receipts,
    payouts,
    transfers,
    adjustments,
    auditLog,
    attachments,
  };
}

export async function getAllProjectAggregates(): Promise<ProjectAggregate[]> {
  const projs = await listProjects();
  const out: ProjectAggregate[] = [];
  for (const p of projs) {
    const agg = await getProjectAggregate(p.id);
    if (agg) out.push(agg);
  }
  return out;
}

async function assertUnlockedTx(tx: DbTx, projectId: string): Promise<void> {
  const rows = await tx
    .select({ locked: schema.projects.locked })
    .from(schema.projects)
    .where(eq(schema.projects.id, projectId))
    .limit(1);
  if (rows.length === 0) {
    throw new Error("پروژه مورد نظر یافت نشد.");
  }
  if (rows[0].locked) {
    throw new Error(PERIOD_LOCK_MSG);
  }
}

async function writeAuditTx(
  tx: DbTx,
  projectId: string,
  entity: string,
  entityId: string,
  action: "CREATE" | "UPDATE" | "VOID" | "RESTORE",
  beforeObj: unknown,
  afterObj: unknown
): Promise<string> {
  const id = makeId("aud");
  await tx.insert(schema.auditLog).values({
    id,
    projectId,
    entity,
    entityId,
    action,
    beforeJson: beforeObj != null ? JSON.stringify(beforeObj) : null,
    afterJson: afterObj != null ? JSON.stringify(afterObj) : null,
    at: Date.now(),
  });
  return id;
}

function parsePositiveBigInt(val: string | number | bigint): bigint {
  const b = BigInt(String(val || "0"));
  if (b <= B0) {
    throw new Error("مبلغ باید بزرگ‌تر از صفر باشد");
  }
  return b > MAX_MONEY ? MAX_MONEY : b;
}

export async function createNewProject(options: {
  mode: "empty" | "sample" | "sandbox";
  name?: string;
}): Promise<DomainProject> {
  const all = await listProjects();
  if (all.length >= MAX_PROJECTS) {
    throw new Error("حداکثر تعداد مجاز پروژه (۱۰۰ پروژه) تکمیل شده است.");
  }
  const pid = makeId("prj");
  const agg =
    options.mode === "sample"
      ? buildSampleProjectAggregate({
          projectId: pid,
          name: options.name || "پروژه نمونه — بازسازی کارگاه",
          isSandbox: false,
        })
      : options.mode === "sandbox"
      ? buildSampleProjectAggregate({
          projectId: pid,
          name: options.name || "کارگاه آموزشی (محیط تمرینی)",
          isSandbox: true,
        })
      : buildEmptyProjectAggregate(pid, options.name || "پروژه جدید", false);

  await db.transaction(async (tx) => {
    await insertProjectAggregateTx(tx, agg);
    await tx
      .insert(schema.appSettings)
      .values({
        key: "activeProjectId",
        valueJson: JSON.stringify(pid),
        updatedAt: Date.now(),
      })
      .onConflictDoUpdate({
        target: schema.appSettings.key,
        set: { valueJson: JSON.stringify(pid), updatedAt: Date.now() },
      });
  });

  return agg.project;
}

export async function cloneProjectStructure(
  sourceProjectId: string,
  newName: string
): Promise<DomainProject> {
  const src = await getProjectAggregate(sourceProjectId);
  if (!src) throw new Error("پروژه مبدأ یافت نشد.");
  const all = await listProjects();
  if (all.length >= MAX_PROJECTS) {
    throw new Error("حداکثر تعداد مجاز پروژه (۱۰۰ پروژه) تکمیل شده است.");
  }

  const pid = makeId("prj");
  const now = Date.now();

  const clonedUsers = src.users
    .filter((u) => u.deletedAt == null)
    .map((u) => ({
      ...u,
      projectId: pid,
      createdAt: now,
      deletedAt: null,
    }));

  const clonedCats =
    src.categories.length > 0
      ? src.categories.map((c) => ({ ...c, projectId: pid }))
      : DEFAULT_CATEGORIES.map((cName, idx) => ({
          projectId: pid,
          id: `cat_${idx + 1}`,
          name: cName,
        }));

  // Copy latest wage per staff user
  const latestWageByUser = new Map<string, DomainWage>();
  for (const w of src.wages) {
    const prev = latestWageByUser.get(w.userId);
    if (!prev || w.effectiveDate >= prev.effectiveDate) {
      latestWageByUser.set(w.userId, w);
    }
  }
  const clonedWages: DomainWage[] = Array.from(latestWageByUser.values()).map(
    (w, idx) => ({
      projectId: pid,
      id: `wg_clone_${idx + 1}`,
      userId: w.userId,
      rate: w.rate,
      effectiveDate: w.effectiveDate,
    })
  );

  const agg: ProjectAggregate = {
    project: {
      id: pid,
      name: newName.trim() || `${src.project.name} (کپی ساختار)`,
      createdAt: now,
      isSandbox: false,
      rangeFrom: "",
      rangeTo: "",
      theme: src.project.theme,
      overtimeFactor: src.project.overtimeFactor,
      absentPenalty: src.project.absentPenalty,
      profitBasis: src.project.profitBasis,
      locked: false,
      enableAttachments: src.project.enableAttachments,
    },
    users: clonedUsers,
    categories: clonedCats,
    wages: clonedWages,
    attendance: [],
    expenses: [],
    receipts: [],
    payouts: [],
    transfers: [],
    adjustments: [],
    auditLog: [
      {
        id: makeId("aud"),
        projectId: pid,
        entity: "project",
        entityId: pid,
        action: "CREATE",
        beforeJson: null,
        afterJson: JSON.stringify({ clonedFrom: sourceProjectId }),
        at: now,
      },
    ],
    attachments: [],
  };

  await db.transaction(async (tx) => {
    await insertProjectAggregateTx(tx, agg);
  });

  return agg.project;
}

export async function updateProjectConfig(
  projectId: string,
  patch: Partial<
    Pick<
      DomainProject,
      | "name"
      | "isSandbox"
      | "rangeFrom"
      | "rangeTo"
      | "theme"
      | "overtimeFactor"
      | "absentPenalty"
      | "profitBasis"
      | "locked"
      | "enableAttachments"
    >
  >
): Promise<void> {
  await db
    .update(schema.projects)
    .set(patch)
    .where(eq(schema.projects.id, projectId));
}

export async function deleteProjectById(projectId: string): Promise<string> {
  const projs = await listProjects();
  if (projs.length <= 1) {
    throw new Error("حداقل یک پروژه باید در برنامه باقی بماند.");
  }
  await db.delete(schema.projects).where(eq(schema.projects.id, projectId));
  const remaining = await listProjects();
  const nextId = remaining[0].id;
  await setAppPref("activeProjectId", nextId);
  return nextId;
}

// Attendance CRUD
export async function setAttendanceEntry(params: {
  projectId: string;
  date: string;
  userId: string;
  kind: "FULL" | "HALF" | "ABSENT" | "HOURS" | "CLEAR";
  halfHours?: number;
}): Promise<{ auditId: string }> {
  return db.transaction(async (tx) => {
    await assertUnlockedTx(tx, params.projectId);
    const existing = await tx
      .select()
      .from(schema.attendance)
      .where(
        and(
          eq(schema.attendance.projectId, params.projectId),
          eq(schema.attendance.date, params.date),
          eq(schema.attendance.userId, params.userId)
        )
      )
      .limit(1);

    const before = existing[0] ?? null;
    const entityKey = `${params.date}|${params.userId}`;

    if (params.kind === "CLEAR") {
      if (before) {
        await tx
          .delete(schema.attendance)
          .where(
            and(
              eq(schema.attendance.projectId, params.projectId),
              eq(schema.attendance.date, params.date),
              eq(schema.attendance.userId, params.userId)
            )
          );
      }
      const auditId = await writeAuditTx(
        tx,
        params.projectId,
        "attendance",
        entityKey,
        "VOID",
        before,
        null
      );
      return { auditId };
    }

    const hh =
      params.kind === "FULL"
        ? 16
        : params.kind === "HALF"
        ? 8
        : params.kind === "ABSENT"
        ? 0
        : Math.max(1, Math.min(48, Math.trunc(params.halfHours ?? 16)));

    const after = {
      projectId: params.projectId,
      date: params.date,
      userId: params.userId,
      kind: params.kind,
      halfHours: hh,
    };

    await tx
      .insert(schema.attendance)
      .values(after)
      .onConflictDoUpdate({
        target: [
          schema.attendance.projectId,
          schema.attendance.date,
          schema.attendance.userId,
        ],
        set: { kind: params.kind, halfHours: hh },
      });

    const auditId = await writeAuditTx(
      tx,
      params.projectId,
      "attendance",
      entityKey,
      before ? "UPDATE" : "CREATE",
      before,
      after
    );
    return { auditId };
  });
}

export async function markAllPresentForDate(
  projectId: string,
  date: string
): Promise<{ count: number }> {
  return db.transaction(async (tx) => {
    await assertUnlockedTx(tx, projectId);
    const activeUsers = await tx
      .select()
      .from(schema.users)
      .where(eq(schema.users.projectId, projectId));

    const targets = activeUsers.filter((u) => u.active && u.deletedAt == null);
    for (const u of targets) {
      await tx
        .insert(schema.attendance)
        .values({
          projectId,
          date,
          userId: u.id,
          kind: "FULL",
          halfHours: 16,
        })
        .onConflictDoUpdate({
          target: [
            schema.attendance.projectId,
            schema.attendance.date,
            schema.attendance.userId,
          ],
          set: { kind: "FULL", halfHours: 16 },
        });
    }
    await writeAuditTx(
      tx,
      projectId,
      "attendance_bulk",
      date,
      "UPDATE",
      null,
      { date, count: targets.length }
    );
    return { count: targets.length };
  });
}

// Generic Ledger Entity Upsert + Audit
export async function upsertLedgerEntity(
  projectId: string,
  entity:
    | "expense"
    | "receipt"
    | "payout"
    | "transfer"
    | "adjustment"
    | "wage"
    | "user"
    | "category",
  payload: Record<string, unknown>
): Promise<{ id: string; auditId: string }> {
  return db.transaction(async (tx) => {
    await assertUnlockedTx(tx, projectId);
    const now = Date.now();
    const id = String(payload.id || makeId(entity.slice(0, 3))).trim();

    if (entity === "category") {
      const name = String(payload.name ?? "").trim();
      if (!name) throw new Error("نام دسته‌بندی الزامی است");
      const prev = await tx
        .select()
        .from(schema.categories)
        .where(
          and(
            eq(schema.categories.projectId, projectId),
            eq(schema.categories.id, id)
          )
        )
        .limit(1);
      const after = { projectId, id, name: name.slice(0, 60) };
      await tx
        .insert(schema.categories)
        .values(after)
        .onConflictDoUpdate({
          target: [schema.categories.projectId, schema.categories.id],
          set: { name: after.name },
        });
      const auditId = await writeAuditTx(
        tx,
        projectId,
        "category",
        id,
        prev[0] ? "UPDATE" : "CREATE",
        prev[0] ?? null,
        after
      );
      return { id, auditId };
    }

    if (entity === "user") {
      const name = String(payload.name ?? "").trim();
      if (!name) throw new Error("نام کاربر الزامی است");
      const type = ["master", "apprentice", "custom"].includes(
        String(payload.type)
      )
        ? String(payload.type)
        : "apprentice";
      const prev = await tx
        .select()
        .from(schema.users)
        .where(
          and(eq(schema.users.projectId, projectId), eq(schema.users.id, id))
        )
        .limit(1);
      const after = {
        projectId,
        id,
        name: name.slice(0, 60),
        role: String(payload.role ?? "").slice(0, 40),
        type,
        workFactor:
          type === "master" ? String(payload.workFactor ?? "1") : "1",
        active: payload.active !== false,
        main: prev[0]?.main ?? Boolean(payload.main ?? false),
        createdAt: prev[0]?.createdAt ?? now,
        deletedAt: null,
      };
      await tx
        .insert(schema.users)
        .values(after)
        .onConflictDoUpdate({
          target: [schema.users.projectId, schema.users.id],
          set: {
            name: after.name,
            role: after.role,
            type: after.type,
            workFactor: after.workFactor,
            active: after.active,
            deletedAt: null,
          },
        });
      const auditId = await writeAuditTx(
        tx,
        projectId,
        "user",
        id,
        prev[0] ? "UPDATE" : "CREATE",
        prev[0] ?? null,
        after
      );
      return { id, auditId };
    }

    if (entity === "wage") {
      const userId = String(payload.userId ?? "").trim();
      const effectiveDate = String(payload.effectiveDate ?? "").trim();
      if (!userId || !effectiveDate) {
        throw new Error("انتخاب پرسنل و تاریخ اعمال الزامی است");
      }
      const rate = parsePositiveBigInt(String(payload.rate ?? "0"));
      const prev = await tx
        .select()
        .from(schema.wages)
        .where(
          and(eq(schema.wages.projectId, projectId), eq(schema.wages.id, id))
        )
        .limit(1);
      const prevSer = prev[0]
        ? { ...prev[0], rate: prev[0].rate.toString() }
        : null;
      const afterSer = {
        projectId,
        id,
        userId,
        rate: rate.toString(),
        effectiveDate,
      };
      await tx
        .insert(schema.wages)
        .values({ projectId, id, userId, rate, effectiveDate })
        .onConflictDoUpdate({
          target: [schema.wages.projectId, schema.wages.id],
          set: { userId, rate, effectiveDate },
        });
      const auditId = await writeAuditTx(
        tx,
        projectId,
        "wage",
        id,
        prevSer ? "UPDATE" : "CREATE",
        prevSer,
        afterSer
      );
      return { id, auditId };
    }

    if (entity === "expense") {
      const date = String(payload.date ?? "").trim();
      const description = String(payload.description ?? "").trim();
      if (!date || !description) {
        throw new Error("تاریخ و شرح هزینه الزامی است");
      }
      const amount = parsePositiveBigInt(String(payload.amount ?? "0"));
      const prev = await tx
        .select()
        .from(schema.expenses)
        .where(
          and(
            eq(schema.expenses.projectId, projectId),
            eq(schema.expenses.id, id)
          )
        )
        .limit(1);
      const prevSer = prev[0]
        ? { ...prev[0], amount: prev[0].amount.toString() }
        : null;
      const row = {
        projectId,
        id,
        date,
        description: description.slice(0, 200),
        categoryId: payload.categoryId ? String(payload.categoryId) : null,
        payerId: String(payload.payerId || "shared"),
        amount,
        active: payload.active !== false,
        createdAt: prev[0]?.createdAt ?? now,
        updatedAt: now,
        voidedAt: null,
      };
      await tx
        .insert(schema.expenses)
        .values(row)
        .onConflictDoUpdate({
          target: [schema.expenses.projectId, schema.expenses.id],
          set: {
            date: row.date,
            description: row.description,
            categoryId: row.categoryId,
            payerId: row.payerId,
            amount: row.amount,
            active: row.active,
            updatedAt: now,
            voidedAt: null,
          },
        });
      const auditId = await writeAuditTx(
        tx,
        projectId,
        "expense",
        id,
        prevSer ? "UPDATE" : "CREATE",
        prevSer,
        { ...row, amount: amount.toString() }
      );
      return { id, auditId };
    }

    if (entity === "receipt") {
      const dateFrom = String(payload.dateFrom ?? "").trim();
      const dateTo = String(payload.dateTo ?? "").trim();
      if (!dateFrom || !dateTo) {
        throw new Error("تاریخ شروع و پایان الزامی است");
      }
      if (dateFrom > dateTo) {
        throw new Error("تاریخ شروع نباید بعد از تاریخ پایان باشد");
      }
      const amount = parsePositiveBigInt(String(payload.amount ?? "0"));
      const prev = await tx
        .select()
        .from(schema.receipts)
        .where(
          and(
            eq(schema.receipts.projectId, projectId),
            eq(schema.receipts.id, id)
          )
        )
        .limit(1);
      const prevSer = prev[0]
        ? { ...prev[0], amount: prev[0].amount.toString() }
        : null;
      const row = {
        projectId,
        id,
        dateFrom,
        dateTo,
        amount,
        description: String(payload.description ?? "").slice(0, 200),
        active: payload.active !== false,
        createdAt: prev[0]?.createdAt ?? now,
        updatedAt: now,
        voidedAt: null,
      };
      await tx
        .insert(schema.receipts)
        .values(row)
        .onConflictDoUpdate({
          target: [schema.receipts.projectId, schema.receipts.id],
          set: {
            dateFrom: row.dateFrom,
            dateTo: row.dateTo,
            amount: row.amount,
            description: row.description,
            active: row.active,
            updatedAt: now,
            voidedAt: null,
          },
        });
      const auditId = await writeAuditTx(
        tx,
        projectId,
        "receipt",
        id,
        prevSer ? "UPDATE" : "CREATE",
        prevSer,
        { ...row, amount: amount.toString() }
      );
      return { id, auditId };
    }

    if (entity === "payout") {
      const date = String(payload.date ?? "").trim();
      const userId = String(payload.userId ?? "").trim();
      if (!date || !userId) {
        throw new Error("دریافت‌کننده و تاریخ الزامی است");
      }
      // Block payout to master in form/repo per Sec 3.2 & 8.6
      const uRow = await tx
        .select()
        .from(schema.users)
        .where(
          and(eq(schema.users.projectId, projectId), eq(schema.users.id, userId))
        )
        .limit(1);
      if (uRow[0]?.type === "master") {
        throw new Error("ثبت پرداختی شاگرد برای اوستا مجاز نیست؛ از پیش‌برداشت یا انتقال استفاده کنید");
      }
      const amount = parsePositiveBigInt(String(payload.amount ?? "0"));
      const prev = await tx
        .select()
        .from(schema.payouts)
        .where(
          and(
            eq(schema.payouts.projectId, projectId),
            eq(schema.payouts.id, id)
          )
        )
        .limit(1);
      const prevSer = prev[0]
        ? { ...prev[0], amount: prev[0].amount.toString() }
        : null;
      const row = {
        projectId,
        id,
        date,
        userId,
        amount,
        description: String(payload.description ?? "").slice(0, 200),
        active: payload.active !== false,
        createdAt: prev[0]?.createdAt ?? now,
        updatedAt: now,
        voidedAt: null,
      };
      await tx
        .insert(schema.payouts)
        .values(row)
        .onConflictDoUpdate({
          target: [schema.payouts.projectId, schema.payouts.id],
          set: {
            date: row.date,
            userId: row.userId,
            amount: row.amount,
            description: row.description,
            active: row.active,
            updatedAt: now,
            voidedAt: null,
          },
        });
      const auditId = await writeAuditTx(
        tx,
        projectId,
        "payout",
        id,
        prevSer ? "UPDATE" : "CREATE",
        prevSer,
        { ...row, amount: amount.toString() }
      );
      return { id, auditId };
    }

    if (entity === "transfer") {
      const date = String(payload.date ?? "").trim();
      const kind = payload.kind === "advance" ? "advance" : "peer";
      const toId = payload.toId ? String(payload.toId).trim() : "";
      const fromId =
        kind === "peer" && payload.fromId ? String(payload.fromId).trim() : null;
      if (!toId) {
        throw new Error("دریافت‌کننده را انتخاب کنید");
      }
      if (kind === "peer") {
        if (!fromId || fromId === toId) {
          throw new Error("پرداخت‌کننده و دریافت‌کننده باید دو اوستای متفاوت باشند");
        }
      }
      const amount = parsePositiveBigInt(String(payload.amount ?? "0"));
      const prev = await tx
        .select()
        .from(schema.transfers)
        .where(
          and(
            eq(schema.transfers.projectId, projectId),
            eq(schema.transfers.id, id)
          )
        )
        .limit(1);
      const prevSer = prev[0]
        ? { ...prev[0], amount: prev[0].amount.toString() }
        : null;
      const row = {
        projectId,
        id,
        date,
        fromId,
        toId,
        amount,
        description: String(payload.description ?? "").slice(0, 200),
        kind,
        active: payload.active !== false,
        createdAt: prev[0]?.createdAt ?? now,
        updatedAt: now,
        voidedAt: null,
      };
      await tx
        .insert(schema.transfers)
        .values(row)
        .onConflictDoUpdate({
          target: [schema.transfers.projectId, schema.transfers.id],
          set: {
            date: row.date,
            fromId: row.fromId,
            toId: row.toId,
            amount: row.amount,
            description: row.description,
            kind: row.kind,
            active: row.active,
            updatedAt: now,
            voidedAt: null,
          },
        });
      const auditId = await writeAuditTx(
        tx,
        projectId,
        "transfer",
        id,
        prevSer ? "UPDATE" : "CREATE",
        prevSer,
        { ...row, amount: amount.toString() }
      );
      return { id, auditId };
    }

    // adjustment
    const date = String(payload.date ?? "").trim();
    const userId = String(payload.userId ?? "").trim();
    if (!userId) {
      throw new Error("شخص را انتخاب کنید");
    }
    const kindStr = String(payload.kind ?? "bonus");
    const kind = ["bonus", "penalty", "assistance", "settle"].includes(kindStr)
      ? kindStr
      : "bonus";
    if (kind === "settle") {
      const uRow = await tx
        .select()
        .from(schema.users)
        .where(
          and(eq(schema.users.projectId, projectId), eq(schema.users.id, userId))
        )
        .limit(1);
      if (uRow[0]?.type !== "master") {
        throw new Error("تسویه نقدی فقط برای اوستا ثبت می‌شود");
      }
    }
    const amount = parsePositiveBigInt(String(payload.amount ?? "0"));
    const prev = await tx
      .select()
      .from(schema.adjustments)
      .where(
        and(
          eq(schema.adjustments.projectId, projectId),
          eq(schema.adjustments.id, id)
        )
      )
      .limit(1);
    const prevSer = prev[0]
      ? { ...prev[0], amount: prev[0].amount.toString() }
      : null;
    const row = {
      projectId,
      id,
      date,
      userId,
      kind,
      amount,
      description: String(payload.description ?? "").slice(0, 200),
      active: payload.active !== false,
      createdAt: prev[0]?.createdAt ?? now,
      updatedAt: now,
      voidedAt: null,
    };
    await tx
      .insert(schema.adjustments)
      .values(row)
      .onConflictDoUpdate({
        target: [schema.adjustments.projectId, schema.adjustments.id],
        set: {
          date: row.date,
          userId: row.userId,
          kind: row.kind,
          amount: row.amount,
          description: row.description,
          active: row.active,
          updatedAt: now,
          voidedAt: null,
        },
      });
    const auditId = await writeAuditTx(
      tx,
      projectId,
      "adjustment",
      id,
      prevSer ? "UPDATE" : "CREATE",
      prevSer,
      { ...row, amount: amount.toString() }
    );
    return { id, auditId };
  });
}

// Soft-Void (Append-Only Financial Delete) & User Soft/Hard Delete
export async function softVoidEntity(
  projectId: string,
  entity:
    | "expense"
    | "receipt"
    | "payout"
    | "transfer"
    | "adjustment"
    | "wage"
    | "user"
    | "category",
  id: string
): Promise<{ auditId: string }> {
  return db.transaction(async (tx) => {
    await assertUnlockedTx(tx, projectId);
    const now = Date.now();

    if (entity === "expense") {
      const prev = await tx
        .select()
        .from(schema.expenses)
        .where(
          and(
            eq(schema.expenses.projectId, projectId),
            eq(schema.expenses.id, id)
          )
        )
        .limit(1);
      if (!prev[0]) throw new Error("رکورد یافت نشد");
      await tx
        .update(schema.expenses)
        .set({ voidedAt: now, updatedAt: now })
        .where(
          and(
            eq(schema.expenses.projectId, projectId),
            eq(schema.expenses.id, id)
          )
        );
      const auditId = await writeAuditTx(
        tx,
        projectId,
        "expense",
        id,
        "VOID",
        { ...prev[0], amount: prev[0].amount.toString() },
        { voidedAt: now }
      );
      return { auditId };
    }

    if (entity === "receipt") {
      const prev = await tx
        .select()
        .from(schema.receipts)
        .where(
          and(
            eq(schema.receipts.projectId, projectId),
            eq(schema.receipts.id, id)
          )
        )
        .limit(1);
      if (!prev[0]) throw new Error("رکورد یافت نشد");
      await tx
        .update(schema.receipts)
        .set({ voidedAt: now, updatedAt: now })
        .where(
          and(
            eq(schema.receipts.projectId, projectId),
            eq(schema.receipts.id, id)
          )
        );
      const auditId = await writeAuditTx(
        tx,
        projectId,
        "receipt",
        id,
        "VOID",
        { ...prev[0], amount: prev[0].amount.toString() },
        { voidedAt: now }
      );
      return { auditId };
    }

    if (entity === "payout") {
      const prev = await tx
        .select()
        .from(schema.payouts)
        .where(
          and(eq(schema.payouts.projectId, projectId), eq(schema.payouts.id, id))
        )
        .limit(1);
      if (!prev[0]) throw new Error("رکورد یافت نشد");
      await tx
        .update(schema.payouts)
        .set({ voidedAt: now, updatedAt: now })
        .where(
          and(eq(schema.payouts.projectId, projectId), eq(schema.payouts.id, id))
        );
      const auditId = await writeAuditTx(
        tx,
        projectId,
        "payout",
        id,
        "VOID",
        { ...prev[0], amount: prev[0].amount.toString() },
        { voidedAt: now }
      );
      return { auditId };
    }

    if (entity === "transfer") {
      const prev = await tx
        .select()
        .from(schema.transfers)
        .where(
          and(
            eq(schema.transfers.projectId, projectId),
            eq(schema.transfers.id, id)
          )
        )
        .limit(1);
      if (!prev[0]) throw new Error("رکورد یافت نشد");
      await tx
        .update(schema.transfers)
        .set({ voidedAt: now, updatedAt: now })
        .where(
          and(
            eq(schema.transfers.projectId, projectId),
            eq(schema.transfers.id, id)
          )
        );
      const auditId = await writeAuditTx(
        tx,
        projectId,
        "transfer",
        id,
        "VOID",
        { ...prev[0], amount: prev[0].amount.toString() },
        { voidedAt: now }
      );
      return { auditId };
    }

    if (entity === "adjustment") {
      const prev = await tx
        .select()
        .from(schema.adjustments)
        .where(
          and(
            eq(schema.adjustments.projectId, projectId),
            eq(schema.adjustments.id, id)
          )
        )
        .limit(1);
      if (!prev[0]) throw new Error("رکورد یافت نشد");
      await tx
        .update(schema.adjustments)
        .set({ voidedAt: now, updatedAt: now })
        .where(
          and(
            eq(schema.adjustments.projectId, projectId),
            eq(schema.adjustments.id, id)
          )
        );
      const auditId = await writeAuditTx(
        tx,
        projectId,
        "adjustment",
        id,
        "VOID",
        { ...prev[0], amount: prev[0].amount.toString() },
        { voidedAt: now }
      );
      return { auditId };
    }

    if (entity === "wage") {
      const prev = await tx
        .select()
        .from(schema.wages)
        .where(
          and(eq(schema.wages.projectId, projectId), eq(schema.wages.id, id))
        )
        .limit(1);
      if (!prev[0]) throw new Error("رکورد یافت نشد");
      await tx
        .delete(schema.wages)
        .where(
          and(eq(schema.wages.projectId, projectId), eq(schema.wages.id, id))
        );
      const auditId = await writeAuditTx(
        tx,
        projectId,
        "wage",
        id,
        "VOID",
        { ...prev[0], rate: prev[0].rate.toString() },
        null
      );
      return { auditId };
    }

    if (entity === "category") {
      const prev = await tx
        .select()
        .from(schema.categories)
        .where(
          and(
            eq(schema.categories.projectId, projectId),
            eq(schema.categories.id, id)
          )
        )
        .limit(1);
      await tx
        .delete(schema.categories)
        .where(
          and(
            eq(schema.categories.projectId, projectId),
            eq(schema.categories.id, id)
          )
        );
      await tx
        .update(schema.expenses)
        .set({ categoryId: null })
        .where(
          and(
            eq(schema.expenses.projectId, projectId),
            eq(schema.expenses.categoryId, id)
          )
        );
      const auditId = await writeAuditTx(
        tx,
        projectId,
        "category",
        id,
        "VOID",
        prev[0] ?? null,
        null
      );
      return { auditId };
    }

    // Soft-delete user
    const prev = await tx
      .select()
      .from(schema.users)
      .where(and(eq(schema.users.projectId, projectId), eq(schema.users.id, id)))
      .limit(1);
    if (!prev[0]) throw new Error("کاربر یافت نشد");
    if (prev[0].main) {
      throw new Error("اوستای اصلی پروژه قابل حذف نیست؛ می‌توانید نام او را ویرایش کنید");
    }
    await tx
      .update(schema.users)
      .set({ deletedAt: now })
      .where(
        and(eq(schema.users.projectId, projectId), eq(schema.users.id, id))
      );
    const auditId = await writeAuditTx(
      tx,
      projectId,
      "user",
      id,
      "VOID",
      prev[0],
      { deletedAt: now }
    );
    return { auditId };
  });
}

// Restore Voided Row or Undo Audit Action ("واگرد")
export async function undoOrRestoreAudit(
  projectId: string,
  auditId: string
): Promise<void> {
  await db.transaction(async (tx) => {
    await assertUnlockedTx(tx, projectId);
    const rows = await tx
      .select()
      .from(schema.auditLog)
      .where(
        and(
          eq(schema.auditLog.projectId, projectId),
          eq(schema.auditLog.id, auditId)
        )
      )
      .limit(1);
    if (!rows[0]) throw new Error("ردیف تاریخچه یافت نشد");
    const entry = rows[0];
    const before = entry.beforeJson ? JSON.parse(entry.beforeJson) : null;
    const after = entry.afterJson ? JSON.parse(entry.afterJson) : null;
    const now = Date.now();

    const tableMap = {
      expense: schema.expenses,
      receipt: schema.receipts,
      payout: schema.payouts,
      transfer: schema.transfers,
      adjustment: schema.adjustments,
    } as const;

    if (entry.entity in tableMap) {
      const tbl = tableMap[entry.entity as keyof typeof tableMap];
      if (entry.action === "CREATE") {
        // Undo CREATE -> soft-void
        await tx
          .update(tbl)
          .set({ voidedAt: now, updatedAt: now })
          .where(and(eq(tbl.projectId, projectId), eq(tbl.id, entry.entityId)));
        await writeAuditTx(
          tx,
          projectId,
          entry.entity,
          entry.entityId,
          "VOID",
          after,
          { voidedAt: now }
        );
      } else if (entry.action === "VOID" && before) {
        // Undo VOID -> restore voidedAt = null
        await tx
          .update(tbl)
          .set({ voidedAt: null, updatedAt: now })
          .where(and(eq(tbl.projectId, projectId), eq(tbl.id, entry.entityId)));
        await writeAuditTx(
          tx,
          projectId,
          entry.entity,
          entry.entityId,
          "RESTORE",
          { voidedAt: entry.at },
          before
        );
      } else if (entry.action === "UPDATE" && before) {
        // Restore previous fields via upsert
        await upsertLedgerEntity(
          projectId,
          entry.entity as "expense" | "receipt" | "payout" | "transfer" | "adjustment",
          before
        );
      }
      return;
    }

    if (entry.entity === "wage") {
      if (entry.action === "CREATE") {
        await tx
          .delete(schema.wages)
          .where(
            and(
              eq(schema.wages.projectId, projectId),
              eq(schema.wages.id, entry.entityId)
            )
          );
      } else if (before) {
        await tx
          .insert(schema.wages)
          .values({
            projectId,
            id: before.id,
            userId: before.userId,
            rate: BigInt(before.rate),
            effectiveDate: before.effectiveDate,
          })
          .onConflictDoUpdate({
            target: [schema.wages.projectId, schema.wages.id],
            set: {
              userId: before.userId,
              rate: BigInt(before.rate),
              effectiveDate: before.effectiveDate,
            },
          });
      }
      return;
    }

    if (entry.entity === "user" && entry.action === "VOID" && before) {
      await tx
        .update(schema.users)
        .set({ deletedAt: null })
        .where(
          and(
            eq(schema.users.projectId, projectId),
            eq(schema.users.id, entry.entityId)
          )
        );
      await writeAuditTx(
        tx,
        projectId,
        "user",
        entry.entityId,
        "RESTORE",
        null,
        before
      );
      return;
    }

    if (entry.entity === "attendance") {
      const [dt, uid] = entry.entityId.split("|");
      if (entry.action === "CREATE" || !before) {
        await tx
          .delete(schema.attendance)
          .where(
            and(
              eq(schema.attendance.projectId, projectId),
              eq(schema.attendance.date, dt),
              eq(schema.attendance.userId, uid)
            )
          );
      } else if (before) {
        await tx
          .insert(schema.attendance)
          .values({
            projectId,
            date: before.date,
            userId: before.userId,
            kind: before.kind,
            halfHours: before.halfHours,
          })
          .onConflictDoUpdate({
            target: [
              schema.attendance.projectId,
              schema.attendance.date,
              schema.attendance.userId,
            ],
            set: { kind: before.kind, halfHours: before.halfHours },
          });
      }
    }
  });
}

export async function deleteUserCascade(
  projectId: string,
  userId: string
): Promise<void> {
  await db.transaction(async (tx) => {
    await assertUnlockedTx(tx, projectId);
    const u = await tx
      .select()
      .from(schema.users)
      .where(
        and(eq(schema.users.projectId, projectId), eq(schema.users.id, userId))
      )
      .limit(1);
    if (u[0]?.main) {
      throw new Error("اوستای اصلی پروژه قابل حذف کامل نیست");
    }

    await tx
      .delete(schema.attendance)
      .where(
        and(
          eq(schema.attendance.projectId, projectId),
          eq(schema.attendance.userId, userId)
        )
      );
    await tx
      .delete(schema.wages)
      .where(
        and(
          eq(schema.wages.projectId, projectId),
          eq(schema.wages.userId, userId)
        )
      );
    await tx
      .delete(schema.payouts)
      .where(
        and(
          eq(schema.payouts.projectId, projectId),
          eq(schema.payouts.userId, userId)
        )
      );
    await tx
      .delete(schema.adjustments)
      .where(
        and(
          eq(schema.adjustments.projectId, projectId),
          eq(schema.adjustments.userId, userId)
        )
      );
    await tx
      .delete(schema.transfers)
      .where(
        and(
          eq(schema.transfers.projectId, projectId),
          eq(schema.transfers.fromId, userId)
        )
      );
    await tx
      .delete(schema.transfers)
      .where(
        and(
          eq(schema.transfers.projectId, projectId),
          eq(schema.transfers.toId, userId)
        )
      );
    await tx
      .update(schema.expenses)
      .set({ payerId: "shared" })
      .where(
        and(
          eq(schema.expenses.projectId, projectId),
          eq(schema.expenses.payerId, userId)
        )
      );
    await tx
      .delete(schema.users)
      .where(
        and(eq(schema.users.projectId, projectId), eq(schema.users.id, userId))
      );

    await writeAuditTx(
      tx,
      projectId,
      "user_cascade",
      userId,
      "VOID",
      u[0] ?? null,
      null
    );
  });
}

export async function cleanOrphansInProject(
  projectId: string
): Promise<{ cleaned: number }> {
  return db.transaction(async (tx) => {
    await assertUnlockedTx(tx, projectId);
    const uRows = await tx
      .select()
      .from(schema.users)
      .where(eq(schema.users.projectId, projectId));
    const validIds = new Set(
      uRows.filter((u) => u.deletedAt == null).map((u) => u.id)
    );
    let cleaned = 0;
    const now = Date.now();

    const attRows = await tx
      .select()
      .from(schema.attendance)
      .where(eq(schema.attendance.projectId, projectId));
    for (const a of attRows) {
      if (!validIds.has(a.userId)) {
        await tx
          .delete(schema.attendance)
          .where(
            and(
              eq(schema.attendance.projectId, projectId),
              eq(schema.attendance.date, a.date),
              eq(schema.attendance.userId, a.userId)
            )
          );
        cleaned++;
      }
    }

    const wRows = await tx
      .select()
      .from(schema.wages)
      .where(eq(schema.wages.projectId, projectId));
    for (const w of wRows) {
      if (!validIds.has(w.userId)) {
        await tx
          .delete(schema.wages)
          .where(
            and(eq(schema.wages.projectId, projectId), eq(schema.wages.id, w.id))
          );
        cleaned++;
      }
    }

    const pRows = await tx
      .select()
      .from(schema.payouts)
      .where(eq(schema.payouts.projectId, projectId));
    for (const p of pRows) {
      if (p.voidedAt == null && !validIds.has(p.userId)) {
        await tx
          .update(schema.payouts)
          .set({ voidedAt: now })
          .where(
            and(
              eq(schema.payouts.projectId, projectId),
              eq(schema.payouts.id, p.id)
            )
          );
        cleaned++;
      }
    }

    const adjRows = await tx
      .select()
      .from(schema.adjustments)
      .where(eq(schema.adjustments.projectId, projectId));
    for (const adj of adjRows) {
      if (adj.voidedAt == null && !validIds.has(adj.userId)) {
        await tx
          .update(schema.adjustments)
          .set({ voidedAt: now })
          .where(
            and(
              eq(schema.adjustments.projectId, projectId),
              eq(schema.adjustments.id, adj.id)
            )
          );
        cleaned++;
      }
    }

    const expRows = await tx
      .select()
      .from(schema.expenses)
      .where(eq(schema.expenses.projectId, projectId));
    for (const e of expRows) {
      if (e.voidedAt == null && e.payerId !== "shared" && !validIds.has(e.payerId)) {
        await tx
          .update(schema.expenses)
          .set({ payerId: "shared", updatedAt: now })
          .where(
            and(
              eq(schema.expenses.projectId, projectId),
              eq(schema.expenses.id, e.id)
            )
          );
        cleaned++;
      }
    }

    await writeAuditTx(tx, projectId, "health_clean_orphans", projectId, "UPDATE", null, {
      cleaned,
    });
    return { cleaned };
  });
}

// Atomic 4-Step Settlement Wizard Commit
export async function commitSettlementWizard(params: {
  projectId: string;
  profitBasis: "cash" | "commitment";
  rangeFrom: string;
  rangeTo: string;
  settleAdjustments: { userId: string; amount: string; date: string }[];
  peerTransfers: { fromId: string; toId: string; amount: string; date: string }[];
  lockPeriod: boolean;
}): Promise<{ createdIds: string[] }> {
  return db.transaction(async (tx) => {
    await assertUnlockedTx(tx, params.projectId);
    const now = Date.now();
    const createdIds: string[] = [];

    await tx
      .update(schema.projects)
      .set({
        profitBasis: params.profitBasis,
        rangeFrom: params.rangeFrom,
        rangeTo: params.rangeTo,
      })
      .where(eq(schema.projects.id, params.projectId));

    for (const sa of params.settleAdjustments) {
      const amt = parsePositiveBigInt(sa.amount);
      const id = makeId("adj");
      await tx.insert(schema.adjustments).values({
        projectId: params.projectId,
        id,
        date: sa.date,
        userId: sa.userId,
        kind: "settle",
        amount: amt,
        description: "تسویه نقدی مانده منفی",
        active: true,
        createdAt: now,
        updatedAt: now,
        voidedAt: null,
      });
      createdIds.push(`adjustment:${id}`);
      await writeAuditTx(tx, params.projectId, "adjustment", id, "CREATE", null, {
        kind: "settle",
        userId: sa.userId,
        amount: amt.toString(),
      });
    }

    for (const pt of params.peerTransfers) {
      const amt = parsePositiveBigInt(pt.amount);
      const id = makeId("trf");
      await tx.insert(schema.transfers).values({
        projectId: params.projectId,
        id,
        date: pt.date,
        fromId: pt.fromId,
        toId: pt.toId,
        amount: amt,
        description: "تسویه مانده منفی",
        kind: "peer",
        active: true,
        createdAt: now,
        updatedAt: now,
        voidedAt: null,
      });
      createdIds.push(`transfer:${id}`);
      await writeAuditTx(tx, params.projectId, "transfer", id, "CREATE", null, {
        kind: "peer",
        fromId: pt.fromId,
        toId: pt.toId,
        amount: amt.toString(),
      });
    }

    if (params.lockPeriod) {
      await tx
        .update(schema.projects)
        .set({ locked: true })
        .where(eq(schema.projects.id, params.projectId));
    }

    return { createdIds };
  });
}

// Backup Snapshots & Full State Replacement (Sec 11)
export async function createBackupSnapshot(
  kind: "auto" | "recovery",
  label: string
): Promise<{ id: string; sha256: string }> {
  const allProjects = await getAllProjectAggregates();
  const stateJson = JSON.stringify({
    format: 2,
    schemaVersion: 2,
    createdAt: Date.now(),
    projects: allProjects,
  });
  const sha = sha256Hex(stateJson);

  if (kind === "auto") {
    const existingAuto = await db
      .select()
      .from(schema.backupSnapshots)
      .where(eq(schema.backupSnapshots.kind, "auto"))
      .orderBy(desc(schema.backupSnapshots.createdAt));

    if (existingAuto[0]?.sha256 === sha) {
      return { id: existingAuto[0].id, sha256: sha };
    }

    const id = makeId("snap");
    await db.insert(schema.backupSnapshots).values({
      id,
      kind: "auto",
      label,
      stateJson,
      sha256: sha,
      createdAt: Date.now(),
    });

    // Keep last 3 auto snapshots
    const refreshed = await db
      .select({ id: schema.backupSnapshots.id })
      .from(schema.backupSnapshots)
      .where(eq(schema.backupSnapshots.kind, "auto"))
      .orderBy(desc(schema.backupSnapshots.createdAt));

    for (let i = 3; i < refreshed.length; i++) {
      await db
        .delete(schema.backupSnapshots)
        .where(eq(schema.backupSnapshots.id, refreshed[i].id));
    }
    return { id, sha256: sha };
  }

  // Emergency safety copy (recovery)
  const id = makeId("recov");
  await db.insert(schema.backupSnapshots).values({
    id,
    kind: "recovery",
    label,
    stateJson,
    sha256: sha,
    createdAt: Date.now(),
  });
  return { id, sha256: sha };
}

export async function listBackupSnapshots() {
  const rows = await db
    .select({
      id: schema.backupSnapshots.id,
      kind: schema.backupSnapshots.kind,
      label: schema.backupSnapshots.label,
      sha256: schema.backupSnapshots.sha256,
      createdAt: schema.backupSnapshots.createdAt,
    })
    .from(schema.backupSnapshots)
    .orderBy(desc(schema.backupSnapshots.createdAt))
    .limit(10);
  return rows;
}

export async function replaceWholeStateWithSafetyCopy(
  projectsToImport: ProjectAggregate[]
): Promise<{ safetySnapshotId: string; activeProjectId: string }> {
  // 1. Ensure safety copy first (abort if safety copy fails!)
  const safety = await createBackupSnapshot(
    "recovery",
    "نسخه اضطراری پیش از بازیابی کامل"
  );
  if (!safety.id) {
    throw new Error("ساخت نسخه ایمنی اضطراری ناموفق بود؛ عملیات بازیابی متوقف شد.");
  }

  // 2. Replace whole state inside a single PostgreSQL transaction
  await db.transaction(async (tx) => {
    await tx.delete(schema.projects);
    for (const agg of projectsToImport) {
      await insertProjectAggregateTx(tx, agg);
    }
    const nextActive = projectsToImport[0].project.id;
    await tx
      .insert(schema.appSettings)
      .values({
        key: "activeProjectId",
        valueJson: JSON.stringify(nextActive),
        updatedAt: Date.now(),
      })
      .onConflictDoUpdate({
        target: schema.appSettings.key,
        set: { valueJson: JSON.stringify(nextActive), updatedAt: Date.now() },
      });
  });

  return {
    safetySnapshotId: safety.id,
    activeProjectId: projectsToImport[0].project.id,
  };
}
