import { stockOf } from "../data/data";
import type { Plant } from "../types/plants";

const list = (a?: string[]) => (a ?? []).join(", ");

/**
 * Builds an .xlsx file from the plants and downloads it.
 * ExcelJS is loaded only when the button is clicked, so it doesn't add to the app's first load.
 */
export async function exportPlantsXlsx(plants: Plant[]) {
  const mod = await import("exceljs");
  const ExcelJS = (mod as unknown as { default?: typeof mod }).default ?? mod;

  const wb = new ExcelJS.Workbook();
  wb.creator = "Plantify";
  wb.created = new Date();

  // Header row stays visible while scrolling
  const ws = wb.addWorksheet("Plants", { views: [{ state: "frozen", ySplit: 1 }] });

  ws.columns = [
    { header: "Name", key: "name", width: 24 },
    { header: "Urdu name", key: "urduName", width: 20 },
    { header: "Scientific name", key: "scientificName", width: 28 },
    { header: "Family", key: "family", width: 18 },
    { header: "Category", key: "category", width: 14 },
    { header: "Price (Rs.)", key: "price", width: 14 },
    { header: "Stock status", key: "stock", width: 14 },
    { header: "For sale", key: "sellable", width: 10 },
    { header: "Active", key: "active", width: 10 },
    { header: "Difficulty", key: "difficulty", width: 12 },
    { header: "Placement", key: "placement", width: 12 },
    { header: "Sunlight", key: "sunlight", width: 12 },
    { header: "Water every (days)", key: "water", width: 18 },
    { header: "Temperature (°C)", key: "temp", width: 16 },
    { header: "Humidity", key: "humidity", width: 12 },
    { header: "Toxic to pets", key: "toxic", width: 14 },
    { header: "Best season", key: "season", width: 22 },
    { header: "Tags", key: "tags", width: 28 },
    { header: "Local names", key: "localNames", width: 28 },
    { header: "Description", key: "description", width: 50 },
    { header: "Added", key: "added", width: 13 },
  ];

  ws.addRows(
    plants.map((p) => {
      const w = p.care?.water?.intervalDays;
      const t = p.care?.temperature;
      const toxic = p.care?.toxicToPets;
      return {
        name: p.name,
        urduName: p.urduName ?? "",
        scientificName: p.scientificName ?? "",
        family: p.family ?? "",
        category: p.category,
        price: p.isSellable ? p.price : "",
        stock: stockOf(p).label,
        sellable: p.isSellable ? "Yes" : "No",
        active: p.isActive ? "Yes" : "No",
        difficulty: p.care?.difficulty ?? "",
        placement: p.care?.placement ?? "",
        sunlight: p.care?.sunlight?.level ?? "",
        water: w && (w.min || w.max) ? `${w.min}–${w.max}` : "",
        temp: t && (t.minC || t.maxC) ? `${t.minC}–${t.maxC}` : "",
        humidity: p.care?.humidity ?? "",
        toxic: toxic === undefined || toxic === null ? "" : toxic ? "Yes" : "No",
        season: list(p.care?.bestSeason),
        tags: list(p.tags),
        localNames: list(p.localNames),
        description: p.description ?? "",
        added: p.createdAt ? new Date(p.createdAt) : "",
      };
    }),
  );

  // Look: green header, number and date formats, filter buttons
  const head = ws.getRow(1);
  head.height = 22;
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.alignment = { vertical: "middle" };
  head.eachCell((c) => {
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E9A56" } };
  });
  ws.getColumn("price").numFmt = "#,##0";
  ws.getColumn("added").numFmt = "yyyy-mm-dd";
  ws.getColumn("description").alignment = { wrapText: true, vertical: "top" };
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columns.length } };

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `plantify-plants-${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}