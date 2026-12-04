import { useEffect, useMemo, useState } from "react";
import {
  Download,
  LayoutGrid,
  List,
  Plus,
  Search,
  Tags,
  Upload,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { Btn, Card, PageHeader } from "../ui";
import { stockOf } from "../data/data";
import { plants as seed } from "../data/plants";
import { Plant } from "../types/plants";
import AnimatedSelect from "../components/AnimatedSelect";
import PlantCard from "../components/PlantCard";
import PlantTable from "../components/PlantsTable";

const cats = ["All Categories", "Indoor", "Outdoor", "Succulent", "Flowering"];
const stockFilters = ["All", "In stock", "Low stock", "Out of stock"];

type View = "grid" | "table";

function newId() {
  try {
    return crypto.randomUUID();
  } catch {
    return `local-${Date.now()}`;
  }
}

function buildPlant(input: {
  name: string;
  urduName: string;
  scientificName: string;
  category: string;
  price: number;
  stock: number;
}): Plant {
  const now = new Date().toISOString();
  return {
    _id: newId(),
    name: input.name,
    urduName: input.urduName,
    scientificName: input.scientificName,
    family: "",
    localNames: [],
    category: input.category,
    description: "",
    images: [
      "https://media.istockphoto.com/id/988625944/photo/bright-living-room-with-houseplant-on-the-floor-in-a-wicker-basket.jpg?s=1024x1024&w=is&k=20&c=sUQmuT5u-x1JmwYd20Ym112M_iPsIqKG1RHCArbgibY=",
    ],
    tags: [],
    isSellable: true,
    price: input.price,
    stock: input.stock,
    care: {
      difficulty: "easy",
      placement: "",
      sunlight: { level: "", note: "" },
      water: {
        intervalDays: { min: 0, max: 0 },
        overwateringRisk: "",
        note: "",
      },
      soil: "",
      temperature: { minC: 0, maxC: 0 },
      humidity: "",
      fertilizer: { intervalDays: 0, note: "" },
      toxicToPets: false,
      bestSeason: [],
    },
    careRoutine: [],
    commonConditions: [],
    mlClasses: [],
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };
}

export default function Plants() {
  const [list, setList] = useState<Plant[]>(seed);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState(cats[0]);
  const [stock, setStock] = useState("All");
  const [adding, setAdding] = useState(false);
  const [err, setErr] = useState("");
  const [view, setView] = useState<View>(() => {
    try {
      return localStorage.getItem("plants-view") === "table" ? "table" : "grid";
    } catch {
      return "grid";
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("plants-view", view);
    } catch {
      /* storage unavailable */
    }
  }, [view]);

  // Only active plants are part of the catalog
  const active = useMemo(() => list.filter((p) => p.isActive), [list]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return active.filter((p) => {
      const matchesSearch =
        !term ||
        p.name.toLowerCase().includes(term) ||
        p.urduName.toLowerCase().includes(term) ||
        p.scientificName.toLowerCase().includes(term) ||
        p.localNames.some((n) => n.toLowerCase().includes(term)) ||
        p.tags.some((t) => t.toLowerCase().includes(term));
      const matchesCat = cat === cats[0] || p.category === cat;
      const matchesStock = stock === "All" || stockOf(p.stock).label === stock;
      return matchesSearch && matchesCat && matchesStock;
    });
  }, [active, q, cat, stock]);

  const total = active.reduce((s, p) => s + p.stock, 0);
  const low = active
    .filter((p) => p.stock > 0 && p.stock < 10)
    .reduce((s, p) => s + p.stock, 0);
  const out = active.filter((p) => p.stock === 0).length;
  const inS = total - low;

  function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = String(f.get("name") ?? "").trim();
    const urduName = String(f.get("urduName") ?? "").trim();
    const scientificName = String(f.get("scientificName") ?? "").trim();
    const price = Number(f.get("price"));
    const n = Number(f.get("stock"));
    if (!name || !(price > 0) || !(n >= 0) || !Number.isFinite(n))
      return setErr("Enter a name, a price above 0 and a stock of 0 or more.");
    setList([
      buildPlant({
        name,
        urduName,
        scientificName,
        category: String(f.get("cat")),
        price,
        stock: n,
      }),
      ...list,
    ]);
    setErr("");
    setAdding(false);
  }

  const remove = (p: Plant) => setList((l) => l.filter((x) => x._id !== p._id));
  const edit = (p: Plant) => console.log("edit", p._id); // yahan modal ya route lagao
  const viewPlant = (p: Plant) => console.log("view", p._id);

  const C = 2 * Math.PI * 52;
  const seg = (v: number) => (total > 0 ? (v / total) * C : 0);

  return (
    <>
      <PageHeader
        crumb="Inventory / Plants"
        title="Plants & Inventory"
        sub="Manage your plant catalog and stock"
        action={
          <Btn onClick={() => setAdding(!adding)}>
            {adding ? <X size={16} /> : <Plus size={16} />}
            {adding ? "Cancel" : "Add Plant"}
          </Btn>
        }
      />

      {adding && (
        <Card className="mb-5 p-5">
          <form
            onSubmit={add}
            className="grid grid-cols-[2fr_1.5fr_2fr_1fr_1fr_1fr_auto] items-end gap-3"
          >
            {[
              ["name", "Plant name", "text"],
              ["urduName", "Urdu name", "text"],
              ["scientificName", "Scientific name", "text"],
              ["price", "Price (Rs.)", "number"],
              ["stock", "Stock", "number"],
            ].map(([n, l, t]) => (
              <label key={n} className="text-xs font-semibold text-mute">
                {l}
                <input
                  name={n}
                  type={t}
                  min={t === "number" ? 0 : undefined}
                  dir={n === "urduName" ? "rtl" : undefined}
                  className="mt-1 h-10 w-full rounded-xl border border-line px-3 text-sm font-normal text-ink"
                />
              </label>
            ))}
            <label className="text-xs font-semibold text-mute">
              Category
              <select
                name="cat"
                className="mt-1 h-10 w-full rounded-xl border border-line px-3 text-sm font-normal text-ink"
              >
                {cats.slice(1).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <Btn type="submit">Save</Btn>
            {err && (
              <p role="alert" className="col-span-7 text-sm text-red-700">
                {err}
              </p>
            )}
          </form>
        </Card>
      )}

      <div className="grid grid-cols-[1fr_300px] items-start gap-5">
        <div className="min-w-0">
          <div className="mb-4 flex gap-3">
            <label className="relative flex-1">
              <Search
                size={16}
                className="absolute top-1/2 left-3 -translate-y-1/2 text-mute"
              />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search by name, Urdu name, tag…"
                className="h-10 w-full rounded-xl border border-line bg-white pr-3 pl-9 text-sm"
              />
            </label>
            <AnimatedSelect
              options={cats}
              defaultValue={cats[0]}
              onChange={setCat}
            />
            <AnimatedSelect
              options={stockFilters}
              defaultValue="All"
              onChange={setStock}
            />

            {/* Grid / Table toggle */}
            <div
              role="group"
              aria-label="Change view"
              className="relative flex h-10 shrink-0 items-center rounded-xl border border-line bg-white p-1"
            >
              {(
                [
                  ["grid", "Grid view", LayoutGrid],
                  ["table", "Table view", List],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setView(id)}
                  aria-label={label}
                  aria-pressed={view === id}
                  title={label}
                  className={`relative grid h-8 w-9 cursor-pointer place-items-center rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500/40 ${
                    view === id ? "text-white" : "text-mute hover:text-f900"
                  }`}
                >
                  {view === id && (
                    <motion.span
                      layoutId="plants-view-pill"
                      transition={{ type: "spring", stiffness: 500, damping: 36 }}
                      className="absolute inset-0 rounded-lg bg-f900 shadow-sm"
                    />
                  )}
                  <Icon size={17} className="relative" />
                </button>
              ))}
            </div>
          </div>

          {shown.length === 0 ? (
            <Card className="p-10 text-center text-mute">
              No plants match these filters. Clear the search or pick another
              category.
            </Card>
          ) : view === "grid" ? (
            <div className="grid grid-cols-2 gap-6">
              <AnimatePresence mode="popLayout">
                {shown.map((p, i) => (
                  <PlantCard
                    key={p._id}
                    plant={p}
                    index={i}
                    onView={viewPlant}
                    onEdit={edit}
                    onDelete={remove}
                  />
                ))}
              </AnimatePresence>
            </div>
          ) : (
            <PlantTable
              plants={shown}
              onView={viewPlant}
              onEdit={edit}
              onDelete={remove}
            />
          )}
        </div>

        <div className="space-y-5">
          <Card className="p-5">
            <h2 className="mb-3 text-base font-bold">Stock Overview</h2>
            <div className="relative mx-auto grid h-40 w-40 place-items-center">
              <svg viewBox="0 0 120 120" className="-rotate-90" aria-hidden>
                <circle
                  cx="60"
                  cy="60"
                  r="52"
                  fill="none"
                  stroke="#fecaca"
                  strokeWidth="12"
                />
                <circle
                  cx="60"
                  cy="60"
                  r="52"
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="12"
                  strokeDasharray={`${seg(low + inS)} ${C}`}
                />
                <circle
                  cx="60"
                  cy="60"
                  r="52"
                  fill="none"
                  stroke="#1e9a56"
                  strokeWidth="12"
                  strokeDasharray={`${seg(inS)} ${C}`}
                />
              </svg>
              <p className="absolute text-center">
                <span className="num block text-3xl font-bold">
                  {total.toLocaleString()}
                </span>
                <span className="text-xs text-mute">Total plants</span>
              </p>
            </div>
            <ul className="mt-4 space-y-2 text-sm">
              {[
                ["bg-f600", "In stock", inS],
                ["bg-amber-500", "Low stock", low],
                ["bg-red-300", "Out of stock (SKUs)", out],
              ].map(([c, l, v]) => (
                <li key={String(l)} className="flex items-center gap-2">
                  <i className={`h-2.5 w-2.5 rounded-full ${c}`} />
                  {l}
                  <b className="num ml-auto">{Number(v).toLocaleString()}</b>
                </li>
              ))}
            </ul>
          </Card>
          <Card className="space-y-2 p-5">
            <h2 className="mb-1 text-base font-bold">Quick Actions</h2>
            <Btn variant="ghost" className="w-full">
              <Upload size={16} />
              Import CSV
            </Btn>
            <Btn variant="ghost" className="w-full">
              <Download size={16} />
              Export Data
            </Btn>
            <Btn variant="ghost" className="w-full">
              <Tags size={16} />
              Manage Categories
            </Btn>
          </Card>
        </div>
      </div>
    </>
  );
}