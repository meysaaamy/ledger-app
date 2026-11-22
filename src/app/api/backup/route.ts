import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@/db";
import {
  createBackupSnapshot,
  getAllProjectAggregates,
  getProjectAggregate,
  insertProjectAggregateTx,
  listBackupSnapshots,
  listProjects,
  replaceWholeStateWithSafetyCopy,
  setAppPref,
  sha256Hex,
} from "@/lib/repo";
import { normalizeAndValidateBackupPayload } from "@/domain/engine";

const APP_VERSION_NAME = "2.0.0";
const APP_VERSION_CODE = 2;
const SCHEMA_VERSION = 2;

function encryptAes256Gcm(plaintext: string, password: string) {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.pbkdf2Sync(password, salt, 100000, 32, "sha256");
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return {
    saltHex: salt.toString("hex"),
    ivHex: iv.toString("hex"),
    tagHex: tag.toString("hex"),
    ciphertextBase64: encrypted.toString("base64"),
  };
}

function decryptAes256Gcm(
  encObj: {
    saltHex: string;
    ivHex: string;
    tagHex: string;
    ciphertextBase64: string;
  },
  password: string
): string {
  const salt = Buffer.from(encObj.saltHex, "hex");
  const iv = Buffer.from(encObj.ivHex, "hex");
  const tag = Buffer.from(encObj.tagHex, "hex");
  const ciphertext = Buffer.from(encObj.ciphertextBase64, "base64");
  const key = crypto.pbkdf2Sync(password, salt, 100000, 32, "sha256");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  const out = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return out.toString("utf8");
}

export async function GET(req: NextRequest) {
  try {
    const mode = req.nextUrl.searchParams.get("mode") || "zip";
    const projectId = req.nextUrl.searchParams.get("projectId");
    const password = req.nextUrl.searchParams.get("password") || "";

    const projects = projectId
      ? [await getProjectAggregate(projectId)].filter(Boolean)
      : await getAllProjectAggregates();

    if (projects.length === 0) {
      return NextResponse.json(
        { error: "هیچ پروژه‌ای برای پشتیبان‌گیری یافت نشد" },
        { status: 404 }
      );
    }

    const now = Date.now();
    await setAppPref("lastExport", now);

    const dataPayload = JSON.stringify(
      {
        format: 2,
        schemaVersion: SCHEMA_VERSION,
        createdAt: now,
        projects,
      },
      null,
      2
    );

    if (mode === "json") {
      return new NextResponse(dataPayload, {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="stayar-backup-${
            projectId || "full"
          }.json"`,
        },
      });
    }

    // Build Format v2 .zip archive
    const zip = new JSZip();
    const manifestFiles: { path: string; sha256: string }[] = [];

    if (password) {
      const enc = encryptAes256Gcm(dataPayload, password);
      const encText = JSON.stringify(enc, null, 2);
      zip.file("data.json.enc", encText);
      manifestFiles.push({
        path: "data.json.enc",
        sha256: sha256Hex(encText),
      });
    } else {
      zip.file("data.json", dataPayload);
      manifestFiles.push({
        path: "data.json",
        sha256: sha256Hex(dataPayload),
      });
    }

    // Attach compressed receipt photos stored on disk (never DB BLOBs)
    for (const agg of projects) {
      if (!agg) continue;
      for (const att of agg.attachments) {
        const diskPath = path.join(process.cwd(), "data", att.relativePath);
        try {
          const buf = await fs.readFile(diskPath);
          const zipRel = `attachments/${att.relativePath.replace(
            /^attachments\//,
            ""
          )}`;
          zip.file(zipRel, buf);
          manifestFiles.push({
            path: zipRel,
            sha256: sha256Hex(buf),
          });
        } catch {
          // Skip missing file gracefully
        }
      }
    }

    const manifest = {
      format: 2,
      schemaVersion: SCHEMA_VERSION,
      appVersionName: APP_VERSION_NAME,
      appVersionCode: APP_VERSION_CODE,
      createdAt: now,
      encrypted: Boolean(password),
      kdf: password ? "PBKDF2-HMAC-SHA256-100000" : null,
      cipher: password ? "AES-256-GCM" : null,
      projectIds: projects.map((p) => p!.project.id),
      files: manifestFiles,
    };

    zip.file("manifest.json", JSON.stringify(manifest, null, 2));
    const zipBuffer = await zip.generateAsync({
      type: "nodebuffer",
      compression: "DEFLATE",
    });

    return new NextResponse(new Uint8Array(zipBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="stayar-v2-${
          projectId || "full"
        }.zip"`,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطا در ساخت فایل پشتیبان" },
      { status: 500 }
    );
  }
}

async function parseUploadedBackup(
  fileBase64: string,
  fileName: string,
  password: string
) {
  const buf = Buffer.from(fileBase64, "base64");
  const isZip =
    fileName.toLowerCase().endsWith(".zip") ||
    (buf.length > 4 && buf[0] === 0x50 && buf[1] === 0x4b);

  if (!isZip) {
    const rawText = buf.toString("utf8");
    const json = JSON.parse(rawText);
    const schemaVer = Number(json.schemaVersion ?? 1);
    if (schemaVer > SCHEMA_VERSION) {
      throw new Error(
        `نسخه ساختار فایل پشتیبان (${schemaVer}) جدیدتر از نسخه برنامه فعلی (${SCHEMA_VERSION}) است؛ ابتدا برنامه را به‌روزرسانی کنید.`
      );
    }
    const validation = normalizeAndValidateBackupPayload(json);
    return {
      format: json.format ?? 1,
      schemaVersion: schemaVer,
      sha256Verified: true,
      encrypted: false,
      validation,
    };
  }

  const zip = await JSZip.loadAsync(buf);
  const manifestFile = zip.file("manifest.json");
  if (!manifestFile) {
    throw new Error("فایل manifest.json در آرشیو پشتیبان یافت نشد.");
  }
  const manifest = JSON.parse(await manifestFile.async("string")) as {
    format?: number;
    schemaVersion?: number;
    encrypted?: boolean;
    files?: { path: string; sha256: string }[];
  };

  const schemaVer = Number(manifest.schemaVersion ?? 2);
  if (schemaVer > SCHEMA_VERSION) {
    throw new Error(
      `نسخه ساختار فایل پشتیبان (${schemaVer}) جدیدتر از نسخه برنامه فعلی (${SCHEMA_VERSION}) است؛ بازیابی مجاز نیست.`
    );
  }

  // Verify SHA-256 of every listed file
  for (const entry of manifest.files ?? []) {
    const f = zip.file(entry.path);
    if (!f) {
      throw new Error(`فایل «${entry.path}» در آرشیو مفقود است.`);
    }
    const contentBuf = await f.async("nodebuffer");
    const actualSha = sha256Hex(contentBuf);
    if (actualSha !== entry.sha256) {
      throw new Error(
        `خطای یکپارچگی SHA-256 در فایل «${entry.path}»؛ فایل پشتیبان دستکاری یا ناقص شده است.`
      );
    }
  }

  let dataJsonText = "";
  if (manifest.encrypted) {
    if (!password) {
      throw new Error(
        "این فایل پشتیبان با رمز AES-256 محافظت شده است؛ لطفاً رمز عبور را وارد کنید."
      );
    }
    const encFile = zip.file("data.json.enc");
    if (!encFile) {
      throw new Error("فایل رمزنگاری‌شده data.json.enc یافت نشد.");
    }
    try {
      const encObj = JSON.parse(await encFile.async("string"));
      dataJsonText = decryptAes256Gcm(encObj, password);
    } catch {
      throw new Error("رمز عبور پشتیبان نادرست است یا رمزگشایی ناموفق بود.");
    }
  } else {
    const dataFile = zip.file("data.json");
    if (!dataFile) {
      throw new Error("فایل data.json در آرشیو یافت نشد.");
    }
    dataJsonText = await dataFile.async("string");
  }

  const parsedData = JSON.parse(dataJsonText);
  const validation = normalizeAndValidateBackupPayload(parsedData);
  return {
    format: manifest.format ?? 2,
    schemaVersion: schemaVer,
    sha256Verified: true,
    encrypted: Boolean(manifest.encrypted),
    validation,
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action ?? "");

    if (action === "auto_snap") {
      const snap = await createBackupSnapshot(
        "auto",
        "پشتیبان خودکار دوره‌ای"
      );
      const snapshots = await listBackupSnapshots();
      return NextResponse.json({ snap, snapshots });
    }

    if (action === "restore_snap") {
      const snapId = String(body.snapshotId ?? "");
      const rows = await db
        .select()
        .from(schema.backupSnapshots)
        .where(eq(schema.backupSnapshots.id, snapId))
        .limit(1);
      if (!rows[0]) {
        return NextResponse.json(
          { error: "نسخه پشتیبان مورد نظر یافت نشد" },
          { status: 404 }
        );
      }
      const parsed = JSON.parse(rows[0].stateJson);
      const val = normalizeAndValidateBackupPayload(parsed);
      if (!val.valid) {
        return NextResponse.json(
          { error: val.errors.join(" | ") },
          { status: 400 }
        );
      }
      const res = await replaceWholeStateWithSafetyCopy(val.projects);
      const projects = await listProjects();
      const activeProject = await getProjectAggregate(res.activeProjectId);
      const snapshots = await listBackupSnapshots();
      return NextResponse.json({ projects, activeProject, snapshots });
    }

    if (action === "dry_run") {
      const fileBase64 = String(body.fileBase64 ?? "");
      const fileName = String(body.fileName ?? "backup.zip");
      const password = String(body.password ?? "");
      const parsed = await parseUploadedBackup(fileBase64, fileName, password);

      const summary = parsed.validation.projects.map((p) => ({
        id: p.project.id,
        name: p.project.name,
        usersCount: p.users.length,
        attendanceCount: p.attendance.length,
        txCount:
          p.expenses.length +
          p.receipts.length +
          p.payouts.length +
          p.transfers.length +
          p.adjustments.length,
      }));

      return NextResponse.json({
        valid: parsed.validation.valid,
        format: parsed.format,
        schemaVersion: parsed.schemaVersion,
        sha256Verified: parsed.sha256Verified,
        encrypted: parsed.encrypted,
        errors: parsed.validation.errors,
        summary,
      });
    }

    if (action === "apply_restore") {
      const fileBase64 = String(body.fileBase64 ?? "");
      const fileName = String(body.fileName ?? "backup.zip");
      const password = String(body.password ?? "");
      const restoreMode =
        body.restoreMode === "merge_project" ? "merge_project" : "replace_all";

      const parsed = await parseUploadedBackup(fileBase64, fileName, password);
      if (!parsed.validation.valid) {
        return NextResponse.json(
          { error: parsed.validation.errors.join(" ، ") },
          { status: 400 }
        );
      }

      if (restoreMode === "merge_project") {
        const first = parsed.validation.projects[0];
        const newId = `${first.project.id}_${Date.now().toString(36)}`.slice(
          0,
          64
        );
        const remapped = {
          ...first,
          project: {
            ...first.project,
            id: newId,
            name: `${first.project.name} (بازیابی)`,
          },
          users: first.users.map((u) => ({ ...u, projectId: newId })),
          categories: first.categories.map((c) => ({ ...c, projectId: newId })),
          wages: first.wages.map((w) => ({ ...w, projectId: newId })),
          attendance: first.attendance.map((a) => ({ ...a, projectId: newId })),
          expenses: first.expenses.map((e) => ({ ...e, projectId: newId })),
          receipts: first.receipts.map((r) => ({ ...r, projectId: newId })),
          payouts: first.payouts.map((p) => ({ ...p, projectId: newId })),
          transfers: first.transfers.map((t) => ({ ...t, projectId: newId })),
          adjustments: first.adjustments.map((adj) => ({
            ...adj,
            projectId: newId,
          })),
          auditLog: [],
          attachments: [],
        };
        await db.transaction(async (tx) => {
          await insertProjectAggregateTx(tx, remapped);
        });
        await setAppPref("activeProjectId", newId);
        const projects = await listProjects();
        const activeProject = await getProjectAggregate(newId);
        const snapshots = await listBackupSnapshots();
        return NextResponse.json({ projects, activeProject, snapshots });
      }

      const res = await replaceWholeStateWithSafetyCopy(
        parsed.validation.projects
      );
      const projects = await listProjects();
      const activeProject = await getProjectAggregate(res.activeProjectId);
      const snapshots = await listBackupSnapshots();
      return NextResponse.json({ projects, activeProject, snapshots });
    }

    return NextResponse.json({ error: "عملیات نامعتبر" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطا در عملیات پشتیبان" },
      { status: 400 }
    );
  }
}
