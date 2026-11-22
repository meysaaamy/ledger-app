import { NextRequest, NextResponse } from "next/server";
import {
  cleanOrphansInProject,
  commitSettlementWizard,
  deleteUserCascade,
  getProjectAggregate,
  markAllPresentForDate,
  setAttendanceEntry,
  softVoidEntity,
  undoOrRestoreAudit,
  upsertLedgerEntity,
} from "@/lib/repo";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await context.params;
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action ?? "");
    let auditId: string | null = null;
    let meta: Record<string, unknown> = {};

    if (action === "set_attendance") {
      const res = await setAttendanceEntry({
        projectId,
        date: String(body.date ?? ""),
        userId: String(body.userId ?? ""),
        kind: String(body.kind ?? "FULL") as
          | "FULL"
          | "HALF"
          | "ABSENT"
          | "HOURS"
          | "CLEAR",
        halfHours:
          body.halfHours != null ? Number(body.halfHours) : undefined,
      });
      auditId = res.auditId;
    } else if (action === "mark_all_present") {
      const res = await markAllPresentForDate(
        projectId,
        String(body.date ?? "")
      );
      meta = { count: res.count };
    } else if (action === "upsert_entity") {
      const entity = String(body.entity ?? "") as
        | "expense"
        | "receipt"
        | "payout"
        | "transfer"
        | "adjustment"
        | "wage"
        | "user"
        | "category";
      const res = await upsertLedgerEntity(
        projectId,
        entity,
        (body.payload ?? {}) as Record<string, unknown>
      );
      auditId = res.auditId;
      meta = { entityId: res.id };
    } else if (action === "void_entity") {
      const entity = String(body.entity ?? "") as
        | "expense"
        | "receipt"
        | "payout"
        | "transfer"
        | "adjustment"
        | "wage"
        | "user"
        | "category";
      const res = await softVoidEntity(
        projectId,
        entity,
        String(body.entityId ?? "")
      );
      auditId = res.auditId;
    } else if (action === "undo_audit") {
      await undoOrRestoreAudit(projectId, String(body.auditId ?? ""));
    } else if (action === "delete_user_cascade") {
      await deleteUserCascade(projectId, String(body.userId ?? ""));
    } else if (action === "clean_orphans") {
      const res = await cleanOrphansInProject(projectId);
      meta = { cleaned: res.cleaned };
    } else if (action === "commit_settlement") {
      const res = await commitSettlementWizard({
        projectId,
        profitBasis:
          body.profitBasis === "commitment" ? "commitment" : "cash",
        rangeFrom: String(body.rangeFrom ?? ""),
        rangeTo: String(body.rangeTo ?? ""),
        settleAdjustments: Array.isArray(body.settleAdjustments)
          ? (body.settleAdjustments as {
              userId: string;
              amount: string;
              date: string;
            }[])
          : [],
        peerTransfers: Array.isArray(body.peerTransfers)
          ? (body.peerTransfers as {
              fromId: string;
              toId: string;
              amount: string;
              date: string;
            }[])
          : [],
        lockPeriod: Boolean(body.lockPeriod),
      });
      meta = { createdIds: res.createdIds };
    } else {
      return NextResponse.json({ error: "عملیات ناشناخته" }, { status: 400 });
    }

    const activeProject = await getProjectAggregate(projectId);
    return NextResponse.json({ activeProject, auditId, meta });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطا در ثبت اطلاعات" },
      { status: 400 }
    );
  }
}
