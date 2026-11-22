import React from "react";
import { StayarApp } from "@/components/StayarApp";
import {
  ensureBootstrapped,
  getAppPrefs,
  getProjectAggregate,
  listBackupSnapshots,
  listProjects,
} from "@/lib/repo";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  await ensureBootstrapped();
  const projects = await listProjects();
  const prefs = await getAppPrefs();

  let activeId =
    (typeof prefs.activeProjectId === "string" ? prefs.activeProjectId : "") ||
    projects[0]?.id ||
    "";

  if (!projects.some((p) => p.id === activeId) && projects.length > 0) {
    activeId = projects[0].id;
  }

  const activeProject = activeId ? await getProjectAggregate(activeId) : null;
  const snapshots = await listBackupSnapshots();

  return (
    <StayarApp
      initialData={{
        projects,
        activeProject,
        appPrefs: {
          ...prefs,
          hasPin: Boolean(prefs.pinSha256),
          pinSha256: undefined,
        },
        snapshots,
      }}
    />
  );
}
