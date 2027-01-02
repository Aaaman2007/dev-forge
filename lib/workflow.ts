import type { ProjectResult } from "./project";
export function blockers(project:ProjectResult) {
  return (project.issues??[]).filter(i=>i.priority==="fix" ||
    ["startMissing","devStart","entryMissing","buildMissing","configMissing","publicSecret","localOnly"].includes(i.code));
}

export function nodeTarget(project:ProjectResult) {
  const major=/^v?(20|22|24|26)(?:\.\d+){0,2}$/.exec(project.runtime?.node.value??"");
  return major ? major[1]+".x" : undefined;
}

export function needsStorage(project:ProjectResult){
  return !!(project.python?.sqlite||project.databases?.some(item=>item.value==="SQLite")||project.profile?.databases.includes("SQLite"));
}
