import { NextRequest, NextResponse } from "next/server";
import {
  cloneProjectStructure,
  createNewProject,
  deleteProjectById,
  ensureBootstrapped,
  getAppPrefs,
  getProjectAggregate,
  listBackupSnapshots,
  listProjects,
  setAppPref,
  sha256Hex,
  updateProjectConfig,
} from "@/lib/repo";

export async function GET(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const projects = await listProjects();
    const prefs = await getAppPrefs();
    const requestedId = req.nextUrl.searchParams.get("projectId");

    let activeId =
      requestedId ||
      (typeof prefs.activeProjectId === "string" ? prefs.activeProjectId : "") ||
      projects[0]?.id;

    if (!projects.some((p) => p.id === activeId) && projects.length > 0) {
      activeId = projects[0].id;
    }

    if (requestedId && projects.some((p) => p.id === requestedId)) {
      await setAppPref("activeProjectId", requestedId);
    }

    const activeProject = activeId
      ? await getProjectAggregate(activeId)
      : null;
    const snapshots = await listBackupSnapshots();

    return NextResponse.json({
      projects,
      activeProject,
      appPrefs: {
        ...prefs,
        hasPin: Boolean(prefs.pinSha256),
        pinSha256: undefined,
      },
      snapshots,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطا در بارگذاری داده‌ها" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action ?? "");

    if (action === "switch_project") {
      const projectId = String(body.projectId ?? "");
      await setAppPref("activeProjectId", projectId);
      const activeProject = await getProjectAggregate(projectId);
      const projects = await listProjects();
      return NextResponse.json({ projects, activeProject });
    }

    if (action === "create_project") {
      const mode = ["empty", "sample", "sandbox"].includes(String(body.mode))
        ? (String(body.mode) as "empty" | "sample" | "sandbox")
        : "empty";
      const created = await createNewProject({
        mode,
        name: body.name ? String(body.name) : undefined,
      });
      await setAppPref("onboardingSeen", true);
      const projects = await listProjects();
      const activeProject = await getProjectAggregate(created.id);
      return NextResponse.json({ projects, activeProject });
    }

    if (action === "clone_project") {
      const sourceId = String(body.sourceProjectId ?? "");
      const name = String(body.name ?? "");
      const cloned = await cloneProjectStructure(sourceId, name);
      await setAppPref("activeProjectId", cloned.id);
      const projects = await listProjects();
      const activeProject = await getProjectAggregate(cloned.id);
      return NextResponse.json({ projects, activeProject });
    }

    if (action === "update_project") {
      const projectId = String(body.projectId ?? "");
      const patch = (body.patch ?? {}) as Record<string, unknown>;
      await updateProjectConfig(projectId, patch);
      const projects = await listProjects();
      const activeProject = await getProjectAggregate(projectId);
      return NextResponse.json({ projects, activeProject });
    }

    if (action === "graduate_sandbox") {
      const projectId = String(body.projectId ?? "");
      const newName = String(body.name ?? "").trim();
      await updateProjectConfig(projectId, {
        isSandbox: false,
        ...(newName ? { name: newName } : {}),
      });
      const projects = await listProjects();
      const activeProject = await getProjectAggregate(projectId);
      return NextResponse.json({ projects, activeProject });
    }

    if (action === "delete_project") {
      const projectId = String(body.projectId ?? "");
      const nextId = await deleteProjectById(projectId);
      const projects = await listProjects();
      const activeProject = await getProjectAggregate(nextId);
      return NextResponse.json({ projects, activeProject });
    }

    if (action === "set_pref") {
      const key = String(body.key ?? "");
      if (key && key !== "pinSha256") {
        await setAppPref(key, body.value);
      }
      const prefs = await getAppPrefs();
      return NextResponse.json({
        appPrefs: {
          ...prefs,
          hasPin: Boolean(prefs.pinSha256),
          pinSha256: undefined,
        },
      });
    }

    if (action === "set_pin") {
      const pin = String(body.pin ?? "").trim();
      if (!pin) {
        await setAppPref("pinSha256", null);
      } else {
        await setAppPref("pinSha256", sha256Hex(`stayar_pin:${pin}`));
      }
      return NextResponse.json({ hasPin: Boolean(pin) });
    }

    if (action === "verify_pin") {
      const pin = String(body.pin ?? "").trim();
      const prefs = await getAppPrefs();
      const expected = prefs.pinSha256;
      if (!expected) return NextResponse.json({ ok: true });
      const ok = sha256Hex(`stayar_pin:${pin}`) === expected;
      return NextResponse.json({ ok });
    }

    return NextResponse.json({ error: "عملیات نامعتبر" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای سرور" },
      { status: 400 }
    );
  }
}
