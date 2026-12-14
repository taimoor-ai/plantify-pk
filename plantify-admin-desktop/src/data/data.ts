import type { Tone } from "../ui";

export type Kind = "fan" | "round" | "spike" | "tree" | "lily";
export type Plant = { id: number; name: string; price: number; stock: number; category: string; kind: Kind; hue: number };

export const plants: Plant[] = [
  { id: 1, name: "Areca Palm", price: 1200, stock: 48, category: "Indoor", kind: "fan", hue: 0 },
  { id: 2, name: "Money Plant", price: 800, stock: 0, category: "Indoor", kind: "round", hue: 10 },
  { id: 3, name: "Ficus Benjamina", price: 1500, stock: 6, category: "Outdoor", kind: "tree", hue: -5 },
  { id: 4, name: "Snake Plant", price: 1000, stock: 64, category: "Succulent", kind: "spike", hue: 5 },
  { id: 5, name: "Peace Lily", price: 1300, stock: 0, category: "Flowering", kind: "lily", hue: 0 },
  { id: 6, name: "Indoor Fern", price: 950, stock: 33, category: "Indoor", kind: "fan", hue: 12 },
  { id: 7, name: "Rubber Plant", price: 1400, stock: 9, category: "Indoor", kind: "round", hue: -8 },
  { id: 8, name: "Bamboo Palm", price: 1100, stock: 27, category: "Outdoor", kind: "fan", hue: -3 },
];
// The API sends stockStatus; a numeric stock is optional (older sample data only has that).
export type StockStatus = "in_stock" | "low_stock" | "out_of_stock";
export const stockOf = (p: { stock?: number; stockStatus?: StockStatus }): { label: string; tone: Tone; level: "in" | "low" | "out" } => {
  const st = p.stockStatus ?? (p.stock === 0 ? "out_of_stock" : (p.stock ?? 0) < 10 ? "low_stock" : "in_stock");
  return st === "out_of_stock" ? { label: "OutOfStock", tone: "red", level: "out" } : st === "low_stock" ? { label: "LowStock", tone: "amber", level: "low" } : { label: "Instock", tone: "green", level: "in" };
};

export type Status = "Confirmed" | "Pending" | "Dispatch" | "Delivered" | "Cancelled";
export const statusTone: Record<Status, Tone> = { Confirmed: "green", Pending: "amber", Dispatch: "violet", Delivered: "blue", Cancelled: "red" };
export const orders: { id: string; customer: string; amount: number; status: Status; date: string }[] = [
  { id: "#ORD-1047", customer: "Ayesha Khan", amount: 12500, status: "Confirmed", date: "30 Nov 2026" },
  { id: "#ORD-1046", customer: "Usman Ali", amount: 8750, status: "Pending", date: "30 Nov 2026" },
  { id: "#ORD-1045", customer: "Fatima Noor", amount: 15200, status: "Delivered", date: "29 Nov 2026" },
  { id: "#ORD-1044", customer: "Ahmed Raza", amount: 6800, status: "Dispatch", date: "29 Nov 2026" },
  { id: "#ORD-1043", customer: "Sara Malik", amount: 11300, status: "Confirmed", date: "28 Nov 2026" },
  { id: "#ORD-1042", customer: "Bilal Hussain", amount: 4200, status: "Cancelled", date: "28 Nov 2026" },
];

export const customers = [
  { name: "Ayesha Khan", city: "Rawalpindi", orders: 14, spent: 96400 },
  { name: "Usman Ali", city: "Islamabad", orders: 9, spent: 51200 },
  { name: "Fatima Noor", city: "Lahore", orders: 7, spent: 48750 },
  { name: "Ahmed Raza", city: "Rawalpindi", orders: 5, spent: 30100 },
  { name: "Sara Malik", city: "Islamabad", orders: 4, spent: 22900 },
];

export type Zone = { id: number; name: string; area: string; state: "Active" | "Idle" | "Offline"; kind: Kind };
export const zones: Zone[] = [
  { id: 1, name: "Zone 1", area: "Garden Area", state: "Active", kind: "tree" },
  { id: 2, name: "Zone 2", area: "Greenhouse", state: "Idle", kind: "round" },
  { id: 3, name: "Zone 3", area: "Nursery Beds", state: "Offline", kind: "fan" },
];

export const thisMonth = [40, 70, 95, 90, 120, 150, 140, 175, 160, 210, 245];
export const lastMonth = [30, 55, 70, 85, 90, 110, 120, 130, 150, 160, 175];

export const detectCatalog = [
  { name: "Money Plant", sci: "Epipremnum aureum", conf: 98.7, tips: ["Water 2–3 times a week", "Keep in indirect light", "Use well-drained soil"] },
  { name: "Snake Plant", sci: "Dracaena trifasciata", conf: 96.2, tips: ["Water every 2–3 weeks", "Tolerates low light", "Avoid soggy soil"] },
  { name: "Areca Palm", sci: "Dypsis lutescens", conf: 94.1, tips: ["Keep soil evenly moist", "Bright indirect light", "Mist leaves in summer"] },
];