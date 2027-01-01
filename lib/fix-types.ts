export const fixIds = ["container","pythonDeps","pythonStart","dependencies","manifest","start", "build", "version", "port", "host", "example"] as const;
export type FixId = (typeof fixIds)[number];
export type Fix = { id: FixId; file: string; before: string; after: string };
export function validIds(ids: unknown): ids is FixId[] {
  return Array.isArray(ids) && ids.length > 0 && ids.length <= fixIds.length &&
    new Set(ids).size === ids.length && ids.every(id => fixIds.includes(id));
}
