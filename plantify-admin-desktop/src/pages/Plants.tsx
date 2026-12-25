import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Download,
  LayoutGrid,
  List,
  Plus,
  Search,
  Tags,
  Upload,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader, cx } from "../ui";
import { useCan } from "../hooks/useCan";
import { stockOf } from "../data/data";
import { Plant } from "../types/plants";
import { createPlant, deletePlant, getPlants } from "../types/Api";
import { exportPlantsXlsx } from "../utils/exportPlants";
import AnimatedSelect from "../components/AnimatedSelect";
import PlantCard from "../components/PlantCard";
import PlantTable from "../components/PlantsTable";
import AddPlantForm, { type NewPlant } from "../components/AddPlantForm";
import ImportPlantsModal from "../components/ImportPlantsModal";
import { animate, useMotionValue, useTransform } from "framer-motion";

const snappy = {
  type: "spring",
  stiffness: 420,
  damping: 32,
  mass: 0.8,
} as const;

function Count({ value }: { value: number }) {
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => Math.round(v).toLocaleString());
  useEffect(() => {
    const controls = animate(mv, value, snappy);
    return () => controls.stop();
  }, [value, mv]);
  return <motion.span>{text}</motion.span>;
}
const cats = [
  "All Categories",
  "Indoor",
  "Outdoor",
  "Flowering",
  "Succulent",
  "Palm",
  "Herb",
  "Fruit",
  "Seasonal",
  "Other",
];
const stockFilters = ["All", "In stock", "Low stock", "Out of stock"];

type View = "grid" | "table";

/* ---------- Neumorphic tokens (base surface #e4ebe6) ---------- */
const raised = "shadow-[9px_9px_20px_#b8c4bc,-9px_-9px_20px_#ffffff]";
const raisedSm = "shadow-[5px_5px_11px_#b8c4bc,-5px_-5px_11px_#ffffff]";
const inset =
  "shadow-[inset_6px_6px_12px_#b8c4bc,inset_-6px_-6px_12px_#ffffff]";
const insetSm =
  "shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]";

const field = cx(
  "mt-2 h-11 w-full appearance-none rounded-2xl bg-[#e4ebe6] px-4 text-sm font-medium text-f900 outline-none transition-shadow placeholder:text-mute",
  insetSm,
  "focus:shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff,0_0_0_2px_rgba(30,154,86,.45)]",
);

function Panel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cx("rounded-[28px] bg-[#e4ebe6] p-6", raised, className)}
    >
      {children}
    </section>
  );
}

function NeuButton({
  children,
  onClick,
  type = "button",
  disabled,
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={cx(
        "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#e4ebe6] px-5 text-sm font-semibold text-f800 transition-all duration-150",
        raisedSm,
        "hover:text-f600 active:scale-[.98] active:shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]",
        "disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100",
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
        className,
      )}
    >
      {children}
    </button>
  );
}

export default function Plants() {
  const qc = useQueryClient();
  const { can, isAdmin } = useCan();
  const canEdit = can("products.manage");
  // First visit fetches; later visits show the cached list instantly and refresh in the background.
  const {
    data: list = [],
    isPending,
    isError,
    error,
    refetch,
  } = useQuery({ queryKey: ["plants"], queryFn: getPlants });
  const [q, setQ] = useState("");
  const [cat, setCat] = useState(cats[0]);
  const [stock, setStock] = useState("All");
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportErr, setExportErr] = useState("");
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
    // data uses "indoor" / "LowStock", the dropdowns show "Indoor" / "Low stock": compare in one form
    const wantStock = stock.replace(/\s/g, "").toLowerCase();
    return active.filter((p) => {
      const matchesSearch =
        !term ||
        p.name.toLowerCase().includes(term) ||
        p.urduName.toLowerCase().includes(term) ||
        (p.scientificName ?? "").toLowerCase().includes(term) ||
        p.localNames.some((n) => n.toLowerCase().includes(term)) ||
        p.tags.some((t) => t.toLowerCase().includes(term));
      const matchesCat =
        cat === cats[0] || p.category.toLowerCase() === cat.toLowerCase();
      const matchesStock =
        stock === "All" || stockOf(p).label.toLowerCase() === wantStock;
      return matchesSearch && matchesCat && matchesStock;
    });
  }, [active, q, cat, stock]);

  // The API gives a stock status per plant, not a quantity, so the overview counts plants.
  const count = (lvl: "in" | "low" | "out") =>
    active.filter((p) => stockOf(p).level === lvl).length;
  const inS = count("in");
  const low = count("low");
  const out = count("out");
  const total = active.length;

  // Errors thrown here are shown inside the form, which stays open.
  async function addPlant(p: NewPlant) {
    await createPlant(p);
    await qc.invalidateQueries({ queryKey: ["plants"] }); // refetch so stock and ids come from the server
    setAdding(false);
  }

  const del = useMutation({
    mutationFn: (p: Plant) => deletePlant(p._id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["plants"] }),
  });
  const remove = (p: Plant) => {
    if (window.confirm(`Delete "${p.name}"?`)) del.mutate(p);
  };
  const edit = (p: Plant) => console.log("edit", p._id); // yahan modal ya route lagao
  const viewPlant = (p: Plant) => console.log("view", p._id);

  // Exports the whole catalog (also inactive plants, they have an "Active" column).
  // To export only what the filters show, pass `shown` instead of `list`.
  async function exportData() {
    if (exporting) return;
    setExporting(true);
    setExportErr("");
    try {
      await exportPlantsXlsx(list);
    } catch (e) {
      setExportErr(
        e instanceof Error ? e.message : "Could not create the Excel file.",
      );
    } finally {
      setExporting(false);
    }
  }

  const C = 2 * Math.PI * 52;
  const seg = (v: number) => (total > 0 ? (v / total) * C : 0);

  return (
    <div className="rounded-[36px] bg-[#e4ebe6] p-7">
      <PageHeader
        crumb="Inventory / Plants"
        title="Plants & Inventory"
        sub="Manage your plant catalog and stock"
        action={
          canEdit ? (
            <NeuButton onClick={() => setAdding(true)}>
              <Plus size={16} className="text-f600" />
              Add Plant
            </NeuButton>
          ) : undefined
        }
      />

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
                      transition={{
                        type: "spring",
                        stiffness: 500,
                        damping: 36,
                      }}
                      className="absolute inset-0 rounded-xl bg-[#e4ebe6] shadow-[3px_3px_6px_#b8c4bc,-3px_-3px_6px_#ffffff]"
                    />
                  )}
                  <Icon size={17} className="relative" />
                </button>
              ))}
            </div>
          </div>

          {isPending ? (
            <div
              className={cx(
                "rounded-[28px] bg-[#e4ebe6] px-6 py-14 text-center text-mute",
                inset,
              )}
              role="status"
            >
              Loading plants…
            </div>
          ) : isError ? (
            <div
              className={cx(
                "rounded-[28px] bg-[#e4ebe6] px-6 py-14 text-center",
                inset,
              )}
              role="alert"
            >
              <p className="mb-4 text-red-700">
                {error instanceof Error
                  ? error.message
                  : "Could not load plants."}
              </p>
              <NeuButton onClick={() => void refetch()}>Try again</NeuButton>
            </div>
          ) : shown.length === 0 ? (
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
                    onEdit={canEdit ? edit : undefined}
                    onDelete={isAdmin ? remove : undefined}
                  />
                ))}
              </AnimatePresence>
            </div>
          ) : (
            <PlantTable
              plants={shown}
              onView={viewPlant}
              onEdit={canEdit ? edit : undefined}
              onDelete={isAdmin ? remove : undefined}
            />
          )}
        </div>

        <div className="space-y-7">
          <Panel>
            <h2 className="mb-4 text-base font-bold text-f900">
              Stock Overview
            </h2>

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
                <svg
                  viewBox="0 0 120 120"
                  className="absolute inset-0 -rotate-90 p-[10px]"
                  aria-hidden
                >
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    stroke="#fecaca"
                    strokeWidth="11"
                  />
                  <motion.circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="11"
                    initial={{ strokeDasharray: `0 ${C}` }}
                    animate={{ strokeDasharray: `${seg(low + inS)} ${C}` }}
                    transition={{ ...snappy, delay: 0.05 }}
                  />
                  <motion.circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    stroke="#1e9a56"
                    strokeWidth="11"
                    initial={{ strokeDasharray: `0 ${C}` }}
                    animate={{ strokeDasharray: `${seg(inS)} ${C}` }}
                    transition={{ ...snappy, delay: 0.1 }}
                    style={{
                      filter: "drop-shadow(0 0 3px rgba(30,154,86,.55))",
                    }}
                  />
                </svg>
                <p className="relative text-center">
                  <span className="num block text-2xl font-bold text-f900">
                    <Count value={total} />
                  </span>
                  <span className="text-[11px] text-mute">Total plants</span>
                </p>
              </div>
            </div>

            <ul className="mt-6 space-y-3 text-sm">
              {[
                [
                  "bg-f600 shadow-[0_0_6px_rgba(30,154,86,.55)]",
                  "In stock",
                  inS,
                ],
                ["bg-amber-500", "Low stock", low],
                ["bg-red-300", "Out of stock", out],
              ].map(([c, l, v], i) => (
                <motion.li
                  key={String(l)}
                  initial={{ opacity: 0, x: -12, scale: 0.96 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  transition={{ ...snappy, delay: 0.08 + i * 0.06 }}
                  className={cx(
                    "flex items-center gap-2.5 rounded-xl bg-[#e4ebe6] px-3.5 py-2.5 text-f900",
                    insetSm,
                  )}
                >
                  <i className={`h-2.5 w-2.5 rounded-full ${c}`} />
                  {l}
                  <b className="num ml-auto">
                    <Count value={Number(v)} />
                  </b>
                </motion.li>
              ))}
            </ul>
          </Panel>

          <Panel className="space-y-4">
            <h2 className="text-base font-bold text-f900">Quick Actions</h2>
            {canEdit && (
            <NeuButton
              className="w-full justify-start"
              onClick={() => setImporting(true)}
            >
              <Upload size={16} className="text-f600" />
              Import CSV
            </NeuButton>
            )}
            <NeuButton
              className="w-full justify-start"
              onClick={() => void exportData()}
              disabled={exporting || isPending || list.length === 0}
            >
              <Download size={16} className="text-f600" />
              {exporting ? "Preparing Excel…" : "Export Data"}
            </NeuButton>
            {exportErr && (
              <p role="alert" className="text-xs font-medium text-red-700">
                {exportErr}
              </p>
            )}
            <NeuButton className="w-full justify-start">
              <Tags size={16} className="text-f600" />
              Manage Categories
            </NeuButton>
          </Panel>
        </div>
      </div>

      {del.isError && (
        <p role="alert" className="mt-4 text-sm font-medium text-red-700">
          {del.error instanceof Error
            ? del.error.message
            : "Could not delete the plant."}
        </p>
      )}
      <ImportPlantsModal
        open={importing}
        onClose={() => setImporting(false)}
        onDone={() => void qc.invalidateQueries({ queryKey: ["plants"] })}
      />
      <AddPlantForm
        open={adding}
        onClose={() => setAdding(false)}
        onSubmit={addPlant}
      />
    </div>
  );
}
