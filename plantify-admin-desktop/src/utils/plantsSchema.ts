// Enums mirror models/Plant.js on the backend; keep them in sync. Shared by the add form and the CSV import.
export const CATEGORIES = ["indoor", "outdoor", "flowering", "succulent", "palm", "herb", "fruit", "seasonal", "other"];
export const DIFFICULTY = ["easy", "medium", "hard"];
export const PLACEMENT = ["indoor", "outdoor", "both"];
export const SUNLIGHT_LEVELS = ["low", "indirect", "partial", "full"];
export const LEVELS = ["low", "medium", "high"];
export const SEASONS = ["spring", "summer", "monsoon", "autumn", "winter"];

/** Drops "", NaN, empty arrays and empty objects, so blank fields are never sent as 0 or "". null and false stay. */
export function prune(v: unknown): unknown {
  if (Array.isArray(v)) {
    const a = v.map(prune).filter((x) => x !== undefined);
    return a.length ? a : undefined;
  }
  if (v && typeof v === "object") {
    const o = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, prune(x)]).filter(([, x]) => x !== undefined));
    return Object.keys(o).length ? o : undefined;
  }
  return v === "" || (typeof v === "number" && Number.isNaN(v)) ? undefined : v;
}