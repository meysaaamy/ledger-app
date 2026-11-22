import fs from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@/db";
import { makeId } from "@/domain/models";
import { getProjectAggregate, sha256Hex } from "@/lib/repo";

export async function GET(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id") || "";
    if (!id) {
      return NextResponse.json({ error: "شناسه پیوست الزامی است" }, { status: 400 });
    }
    const rows = await db
      .select()
      .from(schema.attachments)
      .where(eq(schema.attachments.id, id))
      .limit(1);
    if (!rows[0]) {
      return NextResponse.json({ error: "پیوست یافت نشد" }, { status: 404 });
    }
    const att = rows[0];
    const fullPath = path.join(process.cwd(), "data", att.relativePath);
    const buf = await fs.readFile(fullPath);
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": att.mime || "image/jpeg",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json({ error: "فایل پیوست در دسترس نیست" }, { status: 404 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      projectId: string;
      ownerType: "expense" | "receipt" | "payout";
      ownerId: string;
      mime: string;
      dataBase64: string;
    };
    const projectId = String(body.projectId ?? "").trim();
    const ownerType = body.ownerType;
    const ownerId = String(body.ownerId ?? "").trim();
    const mime = String(body.mime || "image/jpeg");
    const buf = Buffer.from(String(body.dataBase64 ?? ""), "base64");

    if (!projectId || !ownerId || buf.length === 0) {
      return NextResponse.json({ error: "اطلاعات تصویر ناقص است" }, { status: 400 });
    }
    if (buf.length > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: "حجم تصویر رسید باید کمتر از ۵ مگابایت باشد" },
        { status: 400 }
      );
    }

    const id = makeId("att");
    const ext = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg";
    const relDir = path.join("attachments", projectId);
    const relPath = path.join(relDir, `${id}.${ext}`).replace(/\\/g, "/");
    const absDir = path.join(process.cwd(), "data", relDir);
    await fs.mkdir(absDir, { recursive: true });
    await fs.writeFile(path.join(process.cwd(), "data", relPath), buf);

    const sha = sha256Hex(buf);
    await db.insert(schema.attachments).values({
      id,
      projectId,
      ownerType,
      ownerId,
      relativePath: relPath,
      sha256: sha,
      mime,
      size: buf.length,
      createdAt: Date.now(),
    });

    const activeProject = await getProjectAggregate(projectId);
    return NextResponse.json({ id, activeProject });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطا در ذخیره عکس رسید" },
      { status: 400 }
    );
  }
}
