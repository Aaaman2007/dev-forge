import { validIds, type Fix } from "./fix-types";

export async function rankFixes(fixes:Fix[], signal?:AbortSignal) {
  const ids = fixes.map(f=>f.id);
  if (!validIds(ids)) throw new Error();
  const response = await fetch("/api/recommend", {method:"POST", signal,
    headers:{"x-launchpad-options":ids.join(",")}});
  if (!response.ok) throw new Error();
  const {recommended} = await response.json();
  if (Array.isArray(recommended) && recommended.length === 0) return [];
  if (!validIds(recommended) || recommended.some(id=>!ids.includes(id))) throw new Error();
  return recommended;
}
