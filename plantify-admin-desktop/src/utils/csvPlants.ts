import type { NewPlant } from "../components/AddPlantForm";
import { CATEGORIES, DIFFICULTY, LEVELS, PLACEMENT, SEASONS, SUNLIGHT_LEVELS, prune } from "./plantsSchema";

export const MAX_ROWS = 500;

/** CSV columns, in template order. Lists (localNames, tags, images, bestSeason) use ; between values. */
const COLUMNS = [
  "name", "urduName", "scientificName", "family", "localNames", "category", "description", "images", "tags",
  "isSellable", "price", "isActive", "difficulty", "placement", "sunlight", "sunlightNote",
  "waterMinDays", "waterMaxDays", "overwateringRisk", "waterNote", "soil", "minC", "maxC", "humidity",
  "fertilizerDays", "fertilizerNote", "toxicToPets", "bestSeason",
] as const;
type Col = (typeof COLUMNS)[number];

const norm = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, "");
const BY_HEADER = new Map<string, Col>(COLUMNS.map((c) => [norm(c), c]));

export const TEMPLATE_CSV =
  COLUMNS.join(",") + "\n" +
  [
    "Peace Lily", "پیس للی", "Spathiphyllum wallisii", "Araceae", "White Sails", "indoor",
    "Elegant indoor plant with white blooms", "", "indoor;low-light;air-purifying", "true", "1200", "true",
    "easy", "indoor", "indirect", "Bright indirect light", "5", "7", "high", "Water when top soil is dry",
    "Rich potting mix", "15", "30", "high", "60", "Half-strength feed", "yes", "spring;summer;monsoon",
  ].join(",") + "\n" +
  [
    "Aloe Vera", "", "Aloe vera", "", "Kunwar Gandal", "succulent", "", "", "succulent;medicinal", "true", "300", "true",
    "easy", "both", "full", "", "7", "14", "high", "", "", "10", "38", "low", "90", "", "yes", "",
  ].join(",") + "\n";

/** Small RFC 4180 parser: quoted cells, "" escapes, commas and newlines inside quotes, CRLF, BOM. */
export function parseCsv(text: string): string[][] {
  const s = text.replace(/^﻿/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(cell); cell = ""; rows.push(row); row = [];
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

export type ParsedRow = { line: number; name: string; category: string; price: string; plant?: NewPlant; error?: string };
export type Parsed = { rows: ParsedRow[]; ignored: string[]; fatal?: string };

const SAFE_URL = /^https:\/\/\S+$/i;

export function readPlants(table: string[][]): Parsed {
  if (table.length < 2) return { rows: [], ignored: [], fatal: "The file has no data rows." };
  if (table.length - 1 > MAX_ROWS) return { rows: [], ignored: [], fatal: `Too many rows (max ${MAX_ROWS} per file).` };

  const head = table[0].map((h) => BY_HEADER.get(norm(h)));
  const ignored = table[0].filter((_, i) => !head[i] && table[0][i].trim() !== "");
  if (!head.includes("name")) return { rows: [], ignored, fatal: 'Missing the required "name" column. Download the template to see the format.' };

  const seen = new Map<string, number>();
  const rows = table.slice(1).map((cells, i): ParsedRow => {
    const line = i + 2; // line number in the file, header is line 1
    const get: Partial<Record<Col, string>> = {};
    head.forEach((c, j) => { if (c) get[c] = (cells[j] ?? "").trim(); });
    const v = (c: Col) => get[c] ?? "";
    const errs: string[] = [];

    const list = (c: Col) => v(c).split(/[;|]/).map((x) => x.trim()).filter(Boolean);
    const bool = (c: Col, def: boolean) => {
      const x = v(c).toLowerCase();
      if (!x) return def;
      if (/^(true|yes|y|1)$/.test(x)) return true;
      if (/^(false|no|n|0)$/.test(x)) return false;
      errs.push(`${c} must be yes or no`);
      return def;
    };
    const num = (c: Col, min?: number) => {
      if (!v(c)) return undefined;
      const n = Number(v(c));
      if (!Number.isFinite(n) || (min !== undefined && n < min)) errs.push(`${c} must be a number${min !== undefined ? ` ≥ ${min}` : ""}`);
      return n;
    };
    const one = (c: Col, allowed: string[]) => {
      const x = v(c).toLowerCase();
      if (!x) return undefined;
      if (!allowed.includes(x)) errs.push(`${c} must be one of: ${allowed.join(", ")}`);
      return x;
    };

    const name = v("name");
    if (!name) errs.push("name is required");
    else {
      const key = name.toLowerCase();
      if (seen.has(key)) errs.push(`duplicate of line ${seen.get(key)}`);
      else seen.set(key, line);
    }
    const category = one("category", CATEGORIES);
    if (!v("category")) errs.push("category is required");
    const isSellable = bool("isSellable", true);
    const price = num("price", 0);
    if (isSellable && !(price && price > 0)) errs.push("price is required when isSellable is yes");

    const images = list("images");
    if (images.some((u) => !SAFE_URL.test(u))) errs.push("images must be https:// links");
    const seasons = list("bestSeason").map((x) => x.toLowerCase());
    if (seasons.some((x) => !SEASONS.includes(x))) errs.push(`bestSeason values must be from: ${SEASONS.join(", ")}`);

    const wMin = num("waterMinDays", 0), wMax = num("waterMaxDays", 0);
    if (wMin !== undefined && wMax !== undefined && wMin > wMax) errs.push("waterMaxDays must be ≥ waterMinDays");
    const tMin = num("minC"), tMax = num("maxC");
    if (tMin !== undefined && tMax !== undefined && tMin > tMax) errs.push("maxC must be ≥ minC");
    const fert = num("fertilizerDays", 1);
    const toxic = v("toxicToPets") ? bool("toxicToPets", false) : undefined;
    // read every enum before the error check below, so a bad value is reported instead of slipping through
    const difficulty = one("difficulty", DIFFICULTY), placement = one("placement", PLACEMENT);
    const sunlight = one("sunlight", SUNLIGHT_LEVELS), overwatering = one("overwateringRisk", LEVELS), humidity = one("humidity", LEVELS);

    const base = { line, name, category: v("category"), price: v("price") };
    if (errs.length) return { ...base, error: errs.join("; ") };

    const plant = prune({
      name, urduName: v("urduName"), scientificName: v("scientificName"), family: v("family"),
      localNames: list("localNames"), category, description: v("description"), images, tags: list("tags"),
      isSellable, isActive: bool("isActive", true), price,
      care: {
        difficulty, placement,
        sunlight: { level: sunlight, note: v("sunlightNote") },
        water: { intervalDays: { min: wMin, max: wMax }, overwateringRisk: overwatering, note: v("waterNote") },
        soil: v("soil"), temperature: { minC: tMin, maxC: tMax }, humidity,
        fertilizer: { intervalDays: fert, note: v("fertilizerNote") },
        toxicToPets: toxic, bestSeason: seasons,
      },
    }) as NewPlant;
    return { ...base, plant };
  });
  return { rows, ignored };
}