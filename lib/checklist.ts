import type { ProjectResult } from "./project";
import { messages, type Language } from "./messages";

export type Step = { title: string; status: string; next: string; value?: string; detail?: string };

export function checklist(project: ProjectResult, lang: Language): Step[] {
  const t = (key: keyof typeof messages) => messages[key][lang];
  if (project.status !== "found" || !project.runtime) return [];
  const { start, node } = project.runtime;
  const rows: Step[] = [
    {title: t("folder"), status: t("Likely"), value: project.root === "." ? t("root") : project.root ?? t("hiddenFolder"),
      next: t(project.root ? "confirmFolder" : "reviewFolder")},
    {title: t("start"), status: t(start.status), value: start.value,
      next: t(start.status === "Detected" ? "startFound" : start.status === "Likely" ? "startLikely"
        : start.status === "Conflicting" ? "startConflict" : "startUnknown")},
    {title: t("node"), status: t(node.status), value: node.value, detail: node.details,
      next: t(node.status === "Conflicting" ? "nodeConflict" : node.value ? "nodeFound" : "nodeUnknown")},
  ];
  for (const db of project.databases ?? []) {
    rows.push({title: t("db"), value: db.value, status: t(db.status),
      next: t(db.incomplete ? "dbPartial" : !db.value ? "dbUnknown" : db.value === "SQLite"
        ? "sqlite" : db.status === "Detected" ? "dbFound" : "dbLikely")});
  }
  const env = project.environment;
  for (const item of env?.items ?? []) {
    rows.push({title: t("env"), value: item.name, status: t(item.status),
      next: t(item.publicHint ? "public" : item.status === "Likely required" ? "required"
        : item.status === "Likely optional" ? "optional" : "check")});
  }
  if (!env?.items.length || env.partial) rows.push({
    title: t("env"), status: t("Unknown"), next: t(env?.partial ? "partial" : "noEnv"),
  });
  return rows;
}
