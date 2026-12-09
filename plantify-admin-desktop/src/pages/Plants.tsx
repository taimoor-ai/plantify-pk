import { useEffect, useMemo, useState, type ReactNode } from "react";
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
import { PageHeader, cx } from "../ui";
import { stockOf } from "../data/data";
import { plants as seed } from "../data/plants";
import { Plant } from "../types/plants";
import AnimatedSelect from "../components/AnimatedSelect";
import PlantCard from "../components/PlantCard";
import PlantTable from "../components/PlantsTable";

const cats = ["All Categories", "Indoor", "Outdoor", "Succulent", "Flowering"];
const stockFilters = ["All", "In stock", "Low stock", "Out of stock"];

type View = "grid" | "table";

/* ---------- Neumorphic tokens (base surface #e4ebe6) ---------- */
const raised = "shadow-[9px_9px_20px_#b8c4bc,-9px_-9px_20px_#ffffff]";
const raisedSm = "shadow-[5px_5px_11px_#b8c4bc,-5px_-5px_11px_#ffffff]";
const inset = "shadow-[inset_6px_6px_12px_#b8c4bc,inset_-6px_-6px_12px_#ffffff]";
const insetSm = "shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]";

const field = cx(
  "mt-2 h-11 w-full appearance-none rounded-2xl bg-[#e4ebe6] px-4 text-sm font-medium text-f900 outline-none transition-shadow placeholder:text-mute",
  insetSm,
  "focus:shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff,0_0_0_2px_rgba(30,154,86,.45)]",
);

function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx("rounded-[28px] bg-[#e4ebe6] p-6", raised, className)}>{children}</section>;
}

function NeuButton({
  children,
  onClick,
  type = "button",
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
  className?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      className={cx(
        "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#e4ebe6] px-5 text-sm font-semibold text-f800 transition-all duration-150",
        raisedSm,
        "hover:text-f600 active:scale-[.98] active:shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]",
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
        className,
      )}
    >
      {children}
    </button>
  );
}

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
    <div className="rounded-[36px] bg-[#e4ebe6] p-7">
      <PageHeader
        crumb="Inventory / Plants"
        title="Plants & Inventory"
        sub="Manage your plant catalog and stock"
        action={
          <NeuButton onClick={() => setAdding(!adding)}>
            {adding ? <X size={16} /> : <Plus size={16} className="text-f600" />}
            {adding ? "Cancel" : "Add Plant"}
          </NeuButton>
        }
      />

      {adding && (
        <Panel className="mb-7">
          <form
            onSubmit={add}
            className="grid grid-cols-[2fr_1.5fr_2fr_1fr_1fr_1fr_auto] items-end gap-4"
          >
            {[
              ["name", "Plant name", "text"],
              ["urduName", "Urdu name", "text"],
              ["scientificName", "Scientific name", "text"],
              ["price", "Price (Rs.)", "number"],
              ["stock", "Stock", "number"],
            ].map(([n, l, t]) => (
              <label key={n} className="text-xs font-semibold tracking-wide text-mute uppercase">
                {l}
                <input
                  name={n}
                  type={t}
                  min={t === "number" ? 0 : undefined}
                  dir={n === "urduName" ? "rtl" : undefined}
                  className={field}
                />
              </label>
            ))}
            <label className="text-xs font-semibold tracking-wide text-mute uppercase">
              Category
              <select name="cat" className={cx(field, "cursor-pointer")}>
                {cats.slice(1).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <NeuButton type="submit" className="text-f700">
              Save
            </NeuButton>
            {err && (
              <p role="alert" className="col-span-7 text-sm text-red-700">
                {err}
              </p>
            )}
          </form>
        </Panel>
      )}

      <div className="grid grid-cols-[1fr_300px] items-start gap-7">
        <div className="min-w-0">
          <div className="mb-6 flex gap-4">
            <label className="relative flex-1">
              <Search
                size={16}
                className="absolute top-1/2 left-4 -translate-y-1/2 text-mute"
              />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search by name, Urdu name, tag…"
                className={cx(field, "!mt-0 pr-4 pl-11")}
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

            {/* Grid / Table toggle: sunken track, raised pill */}
            <div
              role="group"
              aria-label="Change view"
              className={cx(
                "relative flex h-11 shrink-0 items-center gap-1 rounded-2xl bg-[#e4ebe6] p-1.5",
                insetSm,
              )}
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
                  className={cx(
                    "relative grid h-8 w-9 cursor-pointer place-items-center rounded-xl transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
                    view === id ? "text-f600" : "text-mute hover:text-f900",
                  )}
                >
                  {view === id && (
                    <motion.span
                      layoutId="plants-view-pill"
                      transition={{ type: "spring", stiffness: 500, damping: 36 }}
                      className="absolute inset-0 rounded-xl bg-[#e4ebe6] shadow-[3px_3px_6px_#b8c4bc,-3px_-3px_6px_#ffffff]"
                    />
                  )}
                  <Icon size={17} className="relative" />
                </button>
              ))}
            </div>
          </div>

          {shown.length === 0 ? (
            <div
              className={cx(
                "rounded-[28px] bg-[#e4ebe6] px-6 py-14 text-center text-mute",
                inset,
              )}
            >
              No plants match these filters. Clear the search or pick another
              category.
            </div>
          ) : view === "grid" ? (
            <div className="grid grid-cols-2 gap-7">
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

        <div className="space-y-7">
          <Panel>
            <h2 className="mb-4 text-base font-bold text-f900">Stock Overview</h2>

            {/* Dial: raised bezel, sunken inner face */}
            <div
              className={cx(
                "mx-auto grid h-44 w-44 place-items-center rounded-full bg-[#e4ebe6]",
                raisedSm,
              )}
            >
              <div
                className={cx(
                  "relative grid h-[148px] w-[148px] place-items-center rounded-full bg-[#e4ebe6]",
                  insetSm,
                )}
              >
                <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90 p-[10px]" aria-hidden>
                  <circle cx="60" cy="60" r="52" fill="none" stroke="#fecaca" strokeWidth="11" />
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="11"
                    strokeDasharray={`${seg(low + inS)} ${C}`}
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    stroke="#1e9a56"
                    strokeWidth="11"
                    strokeDasharray={`${seg(inS)} ${C}`}
                    style={{ filter: "drop-shadow(0 0 3px rgba(30,154,86,.55))" }}
                  />
                </svg>
                <p className="relative text-center">
                  <span className="num block text-2xl font-bold text-f900">
                    {total.toLocaleString()}
                  </span>
                  <span className="text-[11px] text-mute">Total plants</span>
                </p>
              </div>
            </div>

            <ul className="mt-6 space-y-3 text-sm">
              {[
                ["bg-f600 shadow-[0_0_6px_rgba(30,154,86,.55)]", "In stock", inS],
                ["bg-amber-500", "Low stock", low],
                ["bg-red-300", "Out of stock (SKUs)", out],
              ].map(([c, l, v]) => (
                <li
                  key={String(l)}
                  className={cx(
                    "flex items-center gap-2.5 rounded-xl bg-[#e4ebe6] px-3.5 py-2.5 text-f900",
                    insetSm,
                  )}
                >
                  <i className={`h-2.5 w-2.5 rounded-full ${c}`} />
                  {l}
                  <b className="num ml-auto">{Number(v).toLocaleString()}</b>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel className="space-y-4">
            <h2 className="text-base font-bold text-f900">Quick Actions</h2>
            <NeuButton className="w-full justify-start">
              <Upload size={16} className="text-f600" />
              Import CSV
            </NeuButton>
            <NeuButton className="w-full justify-start">
              <Download size={16} className="text-f600" />
              Export Data
            </NeuButton>
            <NeuButton className="w-full justify-start">
              <Tags size={16} className="text-f600" />
              Manage Categories
            </NeuButton>
          </Panel>
        </div>
      </div>
    </div>
  );
}