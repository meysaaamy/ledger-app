import {
  pgTable,
  text,
  bigint,
  boolean,
  integer,
  primaryKey,
  index,
} from "drizzle-orm/pg-core";

// 1. projects
export const projects = pgTable("projects", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
  isSandbox: boolean("is_sandbox").notNull().default(false),
  rangeFrom: text("range_from").notNull().default(""),
  rangeTo: text("range_to").notNull().default(""),
  theme: text("theme").notNull().default("system"), // system | light | dark
  overtimeFactor: text("overtime_factor").notNull().default("1"), // exact decimal string
  absentPenalty: text("absent_penalty").notNull().default("0.5"), // exact decimal string
  profitBasis: text("profit_basis").notNull().default("cash"), // cash | commitment
  locked: boolean("locked").notNull().default(false),
  enableAttachments: boolean("enable_attachments").notNull().default(true),
});

// 2. users
export const users = pgTable(
  "users",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    id: text("id").notNull(),
    name: text("name").notNull(),
    role: text("role").notNull().default(""),
    type: text("type").notNull().default("apprentice"), // master | apprentice | custom
    workFactor: text("work_factor").notNull().default("1"), // exact decimal string
    active: boolean("active").notNull().default(true),
    main: boolean("main").notNull().default(false),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    deletedAt: bigint("deleted_at", { mode: "number" }),
  },
  (t) => [
    primaryKey({ columns: [t.projectId, t.id] }),
    index("idx_users_project").on(t.projectId),
  ]
);

// 3. wages
export const wages = pgTable(
  "wages",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    id: text("id").notNull(),
    userId: text("user_id").notNull(),
    rate: bigint("rate", { mode: "bigint" }).notNull(), // Exact Long in Toman
    effectiveDate: text("effective_date").notNull(), // Greg ISO YYYY-MM-DD
  },
  (t) => [
    primaryKey({ columns: [t.projectId, t.id] }),
    index("idx_wages_project_user_date").on(
      t.projectId,
      t.userId,
      t.effectiveDate
    ),
  ]
);

// 4. attendance
export const attendance = pgTable(
  "attendance",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    date: text("date").notNull(), // Greg ISO YYYY-MM-DD
    userId: text("user_id").notNull(),
    kind: text("kind").notNull(), // FULL | HALF | ABSENT | HOURS
    halfHours: integer("half_hours").notNull().default(0), // hours * 2 (int, 0.5h = 1)
  },
  (t) => [
    primaryKey({ columns: [t.projectId, t.date, t.userId] }),
    index("idx_attendance_project_date").on(t.projectId, t.date),
    index("idx_attendance_project_user_date").on(
      t.projectId,
      t.userId,
      t.date
    ),
  ]
);

// 5. categories
export const categories = pgTable(
  "categories",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    id: text("id").notNull(),
    name: text("name").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.projectId, t.id] }),
    index("idx_categories_project").on(t.projectId),
  ]
);

// 6. expenses
export const expenses = pgTable(
  "expenses",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    id: text("id").notNull(),
    date: text("date").notNull(), // Greg ISO YYYY-MM-DD
    description: text("description").notNull().default(""),
    categoryId: text("category_id"),
    payerId: text("payer_id").notNull().default("shared"), // "shared" or master userId
    amount: bigint("amount", { mode: "bigint" }).notNull(), // Exact Long in Toman
    active: boolean("active").notNull().default(true),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
    voidedAt: bigint("voided_at", { mode: "number" }),
  },
  (t) => [
    primaryKey({ columns: [t.projectId, t.id] }),
    index("idx_expenses_project_date").on(t.projectId, t.date),
  ]
);

// 7. receipts (employer deposits)
export const receipts = pgTable(
  "receipts",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    id: text("id").notNull(),
    dateFrom: text("date_from").notNull(), // Greg ISO YYYY-MM-DD
    dateTo: text("date_to").notNull(), // Greg ISO YYYY-MM-DD
    amount: bigint("amount", { mode: "bigint" }).notNull(),
    description: text("description").notNull().default(""),
    active: boolean("active").notNull().default(true),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
    voidedAt: bigint("voided_at", { mode: "number" }),
  },
  (t) => [
    primaryKey({ columns: [t.projectId, t.id] }),
    index("idx_receipts_project_date").on(t.projectId, t.dateFrom),
  ]
);

// 8. payouts (apprentice/custom staff payments)
export const payouts = pgTable(
  "payouts",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    id: text("id").notNull(),
    date: text("date").notNull(), // Greg ISO YYYY-MM-DD
    userId: text("user_id").notNull(),
    amount: bigint("amount", { mode: "bigint" }).notNull(),
    description: text("description").notNull().default(""),
    active: boolean("active").notNull().default(true),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
    voidedAt: bigint("voided_at", { mode: "number" }),
  },
  (t) => [
    primaryKey({ columns: [t.projectId, t.id] }),
    index("idx_payouts_project_date").on(t.projectId, t.date),
    index("idx_payouts_project_user_date").on(t.projectId, t.userId, t.date),
  ]
);

// 9. transfers (peer between masters or advance from fund)
export const transfers = pgTable(
  "transfers",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    id: text("id").notNull(),
    date: text("date").notNull(), // Greg ISO YYYY-MM-DD
    fromId: text("from_id"),
    toId: text("to_id"),
    amount: bigint("amount", { mode: "bigint" }).notNull(),
    description: text("description").notNull().default(""),
    kind: text("kind").notNull(), // peer | advance
    active: boolean("active").notNull().default(true),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
    voidedAt: bigint("voided_at", { mode: "number" }),
  },
  (t) => [
    primaryKey({ columns: [t.projectId, t.id] }),
    index("idx_transfers_project_date").on(t.projectId, t.date),
  ]
);

// 10. adjustments (bonus | penalty | assistance | settle)
export const adjustments = pgTable(
  "adjustments",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    id: text("id").notNull(),
    date: text("date").notNull(), // Greg ISO YYYY-MM-DD
    userId: text("user_id").notNull(),
    kind: text("kind").notNull(), // bonus | penalty | assistance | settle
    amount: bigint("amount", { mode: "bigint" }).notNull(),
    description: text("description").notNull().default(""),
    active: boolean("active").notNull().default(true),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
    voidedAt: bigint("voided_at", { mode: "number" }),
  },
  (t) => [
    primaryKey({ columns: [t.projectId, t.id] }),
    index("idx_adjustments_project_date").on(t.projectId, t.date),
    index("idx_adjustments_project_user_date").on(
      t.projectId,
      t.userId,
      t.date
    ),
  ]
);

// 11. audit_log (append-only financial audit trail)
export const auditLog = pgTable(
  "audit_log",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    entity: text("entity").notNull(), // expense | receipt | payout | transfer | adjustment | wage | attendance | user | settlement
    entityId: text("entity_id").notNull(),
    action: text("action").notNull(), // CREATE | UPDATE | VOID | RESTORE
    beforeJson: text("before_json"),
    afterJson: text("after_json"),
    at: bigint("at", { mode: "number" }).notNull(),
  },
  (t) => [index("idx_audit_project_at").on(t.projectId, t.at)]
);

// 12. attachments (metadata only; compressed files stored on disk, never BLOBs)
export const attachments = pgTable(
  "attachments",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    ownerType: text("owner_type").notNull(), // expense | receipt | payout
    ownerId: text("owner_id").notNull(),
    relativePath: text("relative_path").notNull(),
    sha256: text("sha256").notNull(),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (t) => [
    index("idx_attachments_owner").on(t.projectId, t.ownerType, t.ownerId),
  ]
);

// UI Preferences (DataStore equivalent: theme, sound, vibrate, onboarding, quest, backup nag, app lock)
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  valueJson: text("value_json").notNull(),
  updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
});

// Auto-backup snapshots (last 3 snaps) & emergency safety recovery copy
export const backupSnapshots = pgTable(
  "backup_snapshots",
  {
    id: text("id").primaryKey(),
    kind: text("kind").notNull(), // auto | recovery
    label: text("label").notNull(),
    stateJson: text("state_json").notNull(),
    sha256: text("sha256").notNull(),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (t) => [index("idx_snapshots_kind_created").on(t.kind, t.createdAt)]
);
