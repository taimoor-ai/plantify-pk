import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  AnimatePresence,
  MotionConfig,
  animate,
  motion,
  useMotionValue,
  useTransform,
} from "framer-motion";
import {
  Banknote,
  Check,
  CreditCard,
  FileText,
  Leaf,
  Minus,
  Plus,
  Printer,
  ReceiptText,
  RefreshCw,
  Search,
  ShoppingBag,
  Smartphone,
  Trash2,
  User,
  X,
} from "lucide-react";
import { cx } from "../ui";
import { plantsKey, usePlants, type PosPlant } from "../hooks/usePlants";

type Line = { id: string; qty: number };
type Mode = "sale" | "quotation";
type Pay = "Cash" | "Card" | "Online";

/* Category colours are picked from this palette by hashing the category name. */
const TONES = [
  "from-emerald-200 to-emerald-400",
  "from-lime-200 to-green-400",
  "from-teal-200 to-cyan-400",
  "from-rose-200 to-orange-300",
  "from-amber-200 to-yellow-400",
  "from-sky-200 to-indigo-300",
];
const tone = (cat: string) => {
  let h = 0;
  for (const c of cat) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TONES[h % TONES.length];
};

const raised = "shadow-[6px_6px_14px_#b8c4bc,-6px_-6px_14px_#ffffff]";
const raisedSm = "shadow-[4px_4px_9px_#b8c4bc,-4px_-4px_9px_#ffffff]";
const inset = "shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]";
const surface = "bg-[#e4ebe6]";

const rs = (n: number) => `Rs ${Math.round(n).toLocaleString()}`;
const spring = { type: "spring", stiffness: 420, damping: 28 } as const;

/* ---------------- Small pieces ---------------- */
function Money({ value, prefix = "Rs " }: { value: number; prefix?: string }) {
  const mv = useMotionValue(value);
  const text = useTransform(mv, (v) => `${prefix}${Math.round(v).toLocaleString()}`);
  useEffect(() => {
    const c = animate(mv, value, { type: "spring", stiffness: 140, damping: 20 });
    return () => c.stop();
  }, [value, mv]);
  return <motion.span>{text}</motion.span>;
}

function StockBadge({ stock }: { stock: number }) {
  if (stock <= 0)
    return <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-600">Out of stock</span>;
  if (stock <= 5)
    return <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-700">Only {stock} left</span>;
  return <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-700">{stock} in stock</span>;
}

/** Plant photo if it has one, otherwise a tinted tile with a leaf. */
function Thumb({ plant, className, iconSize = 28 }: { plant: PosPlant; className: string; iconSize?: number }) {
  return (
    <div className={cx("relative grid place-items-center overflow-hidden bg-gradient-to-br", tone(plant.category), className)}>
      {plant.image ? (
        <img src={plant.image} alt={plant.name} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <Leaf size={iconSize} className="text-white/90 drop-shadow-sm" />
      )}
    </div>
  );
}

const rowVariants = {
  hidden: { opacity: 0, x: -28 },
  show: (i: number) => ({
    opacity: 1,
    x: 0,
    transition: { type: "spring", stiffness: 320, damping: 26, delay: Math.min(i, 14) * 0.035 },
  }),
  exit: { opacity: 0, x: 28, transition: { duration: 0.15 } },
};

/* Shared column widths so the header lines up with every row. */
const COL = {
  category: "hidden w-28 shrink-0 sm:block",
  price: "w-24 shrink-0 text-right",
  stock: "hidden w-28 shrink-0 justify-end md:flex",
  action: "flex w-[112px] shrink-0 justify-end",
};

function PlantRow({
  plant,
  index,
  inCart,
  onAdd,
  onChange,
}: {
  plant: PosPlant;
  index: number;
  inCart: number;
  onAdd: () => void;
  onChange: (d: number) => void;
}) {
  const out = plant.stock <= 0;
  const maxed = inCart >= plant.stock;
  return (
    <motion.div
      layout
      custom={index}
      variants={rowVariants}
      initial="hidden"
      animate="show"
      exit="exit"
      transition={spring}
      className={cx(
        "relative flex items-center gap-3 rounded-2xl p-2.5 pr-3 transition-colors hover:bg-[#e9f0eb]",
        surface,
        raisedSm,
        out && "opacity-60",
      )}
    >
      {/* Accent bar appears once the plant is in the cart */}
      <AnimatePresence>
        {inCart > 0 && (
          <motion.span
            initial={{ scaleY: 0, opacity: 0 }}
            animate={{ scaleY: 1, opacity: 1 }}
            exit={{ scaleY: 0, opacity: 0 }}
            transition={spring}
            className="absolute top-3 bottom-3 left-0 w-1 rounded-r-full bg-green-500"
          />
        )}
      </AnimatePresence>

      <Thumb plant={plant} className="h-12 w-12 shrink-0 rounded-xl" iconSize={20} />

      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold text-f900">{plant.name}</div>
        <div className="truncate text-xs text-mute sm:hidden">{plant.category}</div>
        <div className="mt-0.5 md:hidden">
          <StockBadge stock={plant.stock} />
        </div>
      </div>

      <div className={COL.category}>
        <span className="rounded-full bg-white/60 px-2.5 py-1 text-xs text-f900">{plant.category}</span>
      </div>

      <div className={cx(COL.price, "text-sm font-bold text-f900")}>{rs(plant.price)}</div>

      <div className={COL.stock}>
        <StockBadge stock={plant.stock} />
      </div>

      <div className={COL.action}>
        <AnimatePresence mode="wait" initial={false}>
          {out ? (
            <motion.span key="out" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-xs text-mute">
              Unavailable
            </motion.span>
          ) : inCart === 0 ? (
            <motion.button
              key="add"
              type="button"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.9 }}
              transition={spring}
              onClick={onAdd}
              aria-label={`Add ${plant.name} to cart`}
              className="flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-b from-green-500 to-green-600 px-4 text-sm font-medium text-white shadow-[0_4px_14px_rgba(34,197,94,.45)] focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50"
            >
              <Plus size={15} /> Add
            </motion.button>
          ) : (
            <motion.div
              key="step"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              transition={spring}
              className={cx("flex items-center gap-1 rounded-full px-1 py-1", surface, inset)}
            >
              <motion.button whileTap={{ scale: 0.8 }} onClick={() => onChange(-1)} aria-label={`Decrease ${plant.name}`} className="grid h-7 w-7 cursor-pointer place-items-center rounded-full text-f900 hover:bg-white/70">
                <Minus size={14} />
              </motion.button>
              <motion.span
                key={inCart}
                initial={{ scale: 1.5, color: "#16a34a" }}
                animate={{ scale: 1, color: "#0f2e1f" }}
                transition={{ type: "spring", stiffness: 500, damping: 18 }}
                className="w-6 text-center text-sm font-bold"
              >
                {inCart}
              </motion.span>
              <motion.button whileTap={{ scale: 0.8 }} onClick={() => onChange(1)} disabled={maxed} aria-label={`Increase ${plant.name}`} className="grid h-7 w-7 cursor-pointer place-items-center rounded-full text-f900 hover:bg-white/70 disabled:cursor-not-allowed disabled:opacity-30">
                <Plus size={14} />
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

function ListHeader() {
  return (
    <div className="hidden items-center gap-3 px-3 pr-4 text-xs font-medium text-mute sm:flex">
      <span className="w-12 shrink-0" />
      <span className="flex-1">Plant</span>
      <span className={COL.category}>Category</span>
      <span className={COL.price}>Price</span>
      <span className={cx(COL.stock, "md:flex")}>Stock</span>
      <span className={cx(COL.action, "invisible")}>.</span>
    </div>
  );
}

function SkeletonList() {
  return (
    <div className="space-y-2.5" aria-busy="true" aria-label="Loading plants">
      {Array.from({ length: 7 }).map((_, i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0 }}
          animate={{ opacity: [0.5, 1, 0.5] }}
          transition={{ repeat: Infinity, duration: 1.4, delay: i * 0.08 }}
          className={cx("flex h-[68px] items-center gap-3 rounded-2xl p-2.5", surface, raisedSm)}
        >
          <div className="h-12 w-12 rounded-xl bg-black/5" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-1/3 rounded-full bg-black/5" />
            <div className="h-2.5 w-1/5 rounded-full bg-black/5" />
          </div>
          <div className="h-8 w-20 rounded-full bg-black/5" />
        </motion.div>
      ))}
    </div>
  );
}

/* ---------------- Page ---------------- */
export default function POS() {
  const qc = useQueryClient();
  const { data: plants = [], isPending, isError, error, refetch, isFetching } = usePlants();

  const [cart, setCart] = useState<Line[]>([]);
  const [mode, setMode] = useState<Mode>("sale");
  const [category, setCategory] = useState("All");
  const [q, setQ] = useState("");
  const [customer, setCustomer] = useState("");
  const [discount, setDiscount] = useState(0);
  const [tax, setTax] = useState(0);
  const [pay, setPay] = useState<Pay>("Cash");
  const [counters, setCounters] = useState({ sale: 1, quotation: 1 });
  const [doc, setDoc] = useState<null | {
    no: string;
    mode: Mode;
    date: string;
    customer: string;
    pay: Pay;
    lines: { name: string; qty: number; price: number }[];
    subtotal: number;
    disc: number;
    taxAmt: number;
    total: number;
  }>(null);

  const byId = useMemo(() => Object.fromEntries(plants.map((p) => [p.id, p])), [plants]);
  const categories = useMemo(() => ["All", ...Array.from(new Set(plants.map((p) => p.category))).sort()], [plants]);

  // If the category vanished after a refetch, fall back to All.
  useEffect(() => {
    if (!categories.includes(category)) setCategory("All");
  }, [categories, category]);

  // Cart lines resolved against the latest server data (drops removed plants, clamps to stock).
  const lines = useMemo(
    () =>
      cart.flatMap((l) => {
        const plant = byId[l.id];
        if (!plant) return [];
        const qty = Math.min(l.qty, plant.stock);
        return qty > 0 ? [{ id: l.id, qty, plant }] : [];
      }),
    [cart, byId],
  );

  const qtyOf = (id: string) => lines.find((l) => l.id === id)?.qty ?? 0;

  const filtered = plants.filter(
    (p) =>
      (category === "All" || p.category === category) &&
      p.name.toLowerCase().includes(q.trim().toLowerCase()),
  );

  const add = (id: string) =>
    setCart((c) => {
      const stock = byId[id]?.stock ?? 0;
      const cur = c.find((l) => l.id === id);
      if (cur) return cur.qty >= stock ? c : c.map((l) => (l.id === id ? { ...l, qty: l.qty + 1 } : l));
      return stock > 0 ? [...c, { id, qty: 1 }] : c;
    });

  const change = (id: string, d: number) =>
    setCart((c) =>
      c
        .map((l) => (l.id === id ? { ...l, qty: Math.min(byId[id]?.stock ?? 0, l.qty + d) } : l))
        .filter((l) => l.qty > 0),
    );

  const remove = (id: string) => setCart((c) => c.filter((l) => l.id !== id));

  const totals = useMemo(() => {
    const subtotal = lines.reduce((s, l) => s + l.plant.price * l.qty, 0);
    const disc = (subtotal * Math.min(100, Math.max(0, discount))) / 100;
    const taxable = subtotal - disc;
    const taxAmt = (taxable * Math.min(100, Math.max(0, tax))) / 100;
    return { subtotal, disc, taxAmt, total: taxable + taxAmt };
  }, [lines, discount, tax]);

  const itemCount = lines.reduce((s, l) => s + l.qty, 0);

  const generate = () => {
    // TODO: POST the bill / quotation to your backend. For bills the server should reduce stock,
    // then call qc.invalidateQueries({ queryKey: plantsKey }) instead of the optimistic update below.
    const no = `${mode === "sale" ? "INV" : "QT"}-${String(counters[mode]).padStart(4, "0")}`;
    setDoc({
      no,
      mode,
      date: new Date().toLocaleString(),
      customer: customer.trim() || "Walk-in customer",
      pay,
      lines: lines.map((l) => ({ name: l.plant.name, qty: l.qty, price: l.plant.price })),
      ...totals,
    });
    setCounters((c) => ({ ...c, [mode]: c[mode] + 1 }));
    if (mode === "sale") {
      // Optimistic only: the next refetch restores real server stock until the bill is saved server-side.
      qc.setQueryData<any[]>(plantsKey, (old) =>
        old?.map((p) => {
          const l = lines.find((x) => x.id === String(p._id ?? p.id));
          if (!l) return p;
          const key = ["stock", "quantity", "qty", "available"].find((k) => k in p) ?? "quantity";
          return { ...p, [key]: Number(p[key] ?? 0) - l.qty };
        }),
      );
    }
  };

  const reset = () => {
    setDoc(null);
    setCart([]);
    setCustomer("");
    setDiscount(0);
    setTax(0);
    setPay("Cash");
  };

  return (
    <MotionConfig reducedMotion="user">
      <style>{`@media print{body *{visibility:hidden}#pos-print,#pos-print *{visibility:visible}#pos-print{position:fixed;inset:0;margin:0!important;max-width:none!important;box-shadow:none!important;border-radius:0!important}.no-print{display:none!important}}`}</style>

      <div className="grid items-start gap-5 p-3 lg:grid-cols-[minmax(0,1fr)_390px]">
        {/* ---------- Plant list ---------- */}
        <section className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <h1 className="text-xl font-bold text-f900">Point of sale</h1>
              <p className="text-xs text-mute">Tap a plant to add it to the bill</p>
            </div>
            <div className="ml-auto flex w-full items-center gap-3 sm:w-auto">
              <label className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
                <Search size={16} className="absolute top-1/2 left-4 -translate-y-1/2 text-mute" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search plants"
                  className={cx(
                    "h-11 w-full rounded-2xl pr-4 pl-11 text-sm text-f900 outline-none placeholder:text-mute focus:ring-2 focus:ring-f600/40",
                    surface,
                    inset,
                  )}
                />
              </label>
              <button
                onClick={() => refetch()}
                aria-label="Refresh plants"
                title="Refresh plants"
                className={cx("grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full text-f900 hover:text-f600 active:shadow-none", surface, raisedSm)}
              >
                <RefreshCw size={16} className={cx(isFetching && "animate-spin")} />
              </button>
            </div>
          </div>

          {/* Category pills with a sliding highlight */}
          {!isPending && !isError && (
            <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Plant category">
              {categories.map((c) => (
                <button
                  key={c}
                  role="tab"
                  aria-selected={category === c}
                  onClick={() => setCategory(c)}
                  className={cx(
                    "relative h-9 shrink-0 cursor-pointer rounded-full px-4 text-[13px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
                    category === c ? "text-white" : "text-f900 hover:text-f600",
                    category !== c && cx(surface, raisedSm),
                  )}
                >
                  {category === c && (
                    <motion.span
                      layoutId="pos-cat"
                      transition={spring}
                      className="absolute inset-0 rounded-full bg-gradient-to-b from-green-500 to-green-600 shadow-[0_4px_18px_rgba(34,197,94,.45)]"
                    />
                  )}
                  <span className="relative">{c}</span>
                </button>
              ))}
            </div>
          )}

          {isPending && <SkeletonList />}

          {isError && (
            <div className={cx("grid place-items-center gap-3 rounded-3xl p-10 text-center", surface, raisedSm)}>
              <p className="text-sm text-f900">{(error as Error)?.message ?? "Could not load plants."}</p>
              <button
                onClick={() => refetch()}
                className="h-10 cursor-pointer rounded-full bg-gradient-to-b from-green-500 to-green-600 px-5 text-sm font-semibold text-white"
              >
                Try again
              </button>
            </div>
          )}

          {!isPending && !isError && (
            <>
              <ListHeader />
              <motion.div layout className="space-y-2.5">
                <AnimatePresence>
                  {filtered.map((p, i) => (
                    <PlantRow
                      key={p.id}
                      plant={p}
                      index={i}
                      inCart={qtyOf(p.id)}
                      onAdd={() => add(p.id)}
                      onChange={(d) => change(p.id, d)}
                    />
                  ))}
                </AnimatePresence>
              </motion.div>

              {filtered.length === 0 && (
                <div className="grid place-items-center gap-2 py-16 text-center text-sm text-mute">
                  <Leaf size={28} />
                  {plants.length === 0
                    ? "No plants in inventory yet. Add some in Plants & Inventory."
                    : q
                      ? `No plants match “${q}”. Try another name or category.`
                      : "No plants in this category."}
                </div>
              )}
            </>
          )}
        </section>

        {/* ---------- Bill / quotation ---------- */}
        <aside className={cx("flex flex-col gap-4 rounded-[28px] p-4 lg:sticky lg:top-1", surface, raised)}>
          <div className={cx("relative flex rounded-full p-1", surface, inset)}>
            {(["sale", "quotation"] as Mode[]).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={cx(
                  "relative flex h-9 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full text-sm font-medium transition-colors",
                  mode === m ? "text-white" : "text-f900",
                )}
              >
                {mode === m && (
                  <motion.span
                    layoutId="pos-mode"
                    transition={spring}
                    className="absolute inset-0 rounded-full bg-gradient-to-b from-green-500 to-green-600 shadow-[0_4px_16px_rgba(34,197,94,.45)]"
                  />
                )}
                <span className="relative flex items-center gap-2">
                  {m === "sale" ? <ReceiptText size={15} /> : <FileText size={15} />}
                  {m === "sale" ? "Bill" : "Quotation"}
                </span>
              </button>
            ))}
          </div>

          <label className="relative">
            <User size={15} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-mute" />
            <input
              value={customer}
              onChange={(e) => setCustomer(e.target.value)}
              placeholder="Customer name or phone"
              className={cx("h-10 w-full rounded-xl pr-3 pl-9 text-sm outline-none placeholder:text-mute focus:ring-2 focus:ring-f600/40", surface, inset)}
            />
          </label>

          {/* Cart header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-f900">
              <ShoppingBag size={16} /> Cart
              <motion.span
                key={itemCount}
                animate={{ scale: [1, 1.35, 1] }}
                transition={{ duration: 0.3 }}
                className="grid h-5 min-w-5 place-items-center rounded-full bg-f900 px-1.5 text-[11px] text-white"
              >
                {itemCount}
              </motion.span>
            </div>
            {lines.length > 0 && (
              <button onClick={() => setCart([])} className="cursor-pointer text-xs text-mute hover:text-red-500">
                Clear all
              </button>
            )}
          </div>

          {/* Lines */}
          <div className="max-h-[34vh] min-h-28 space-y-2 overflow-y-auto pr-1">
            <AnimatePresence initial={false} mode="popLayout">
              {lines.length === 0 && (
                <motion.div
                  key="empty"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="grid place-items-center gap-2 py-8 text-center text-sm text-mute"
                >
                  <motion.span animate={{ y: [0, -5, 0] }} transition={{ repeat: Infinity, duration: 2.4, ease: "easeInOut" }}>
                    <Leaf size={26} />
                  </motion.span>
                  Pick a plant from the list to start.
                </motion.div>
              )}
              {lines.map(({ id, qty, plant: p }) => (
                <motion.div
                  key={id}
                  layout
                  initial={{ opacity: 0, x: 40, scale: 0.9 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: -40, scale: 0.9 }}
                  transition={spring}
                  className={cx("flex items-center gap-2.5 rounded-2xl p-2 text-sm", surface, raisedSm)}
                >
                  <Thumb plant={p} className="h-10 w-10 shrink-0 rounded-xl" iconSize={18} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-f900">{p.name}</div>
                    <div className="text-xs text-mute">{rs(p.price)} each</div>
                  </div>
                  <div className={cx("flex items-center gap-1 rounded-full px-1 py-0.5", surface, inset)}>
                    <motion.button whileTap={{ scale: 0.8 }} onClick={() => change(id, -1)} aria-label={`Decrease ${p.name}`} className="grid h-6 w-6 cursor-pointer place-items-center rounded-full text-f900 hover:bg-white/70">
                      <Minus size={13} />
                    </motion.button>
                    <motion.span key={qty} initial={{ y: -6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="w-5 text-center text-xs font-bold">
                      {qty}
                    </motion.span>
                    <motion.button whileTap={{ scale: 0.8 }} onClick={() => change(id, 1)} disabled={qty >= p.stock} aria-label={`Increase ${p.name}`} className="grid h-6 w-6 cursor-pointer place-items-center rounded-full text-f900 hover:bg-white/70 disabled:cursor-not-allowed disabled:opacity-30">
                      <Plus size={13} />
                    </motion.button>
                  </div>
                  <button onClick={() => remove(id)} aria-label={`Remove ${p.name}`} className="cursor-pointer p-1 text-mute hover:text-red-500">
                    <Trash2 size={14} />
                  </button>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>

          {/* Discount / tax */}
          <div className="grid grid-cols-2 gap-3 text-xs text-mute">
            <label>
              Discount (%)
              <input type="number" min={0} max={100} value={discount || ""} placeholder="0" onChange={(e) => setDiscount(+e.target.value)}
                className={cx("mt-1 h-9 w-full rounded-lg px-2.5 text-sm text-f900 outline-none focus:ring-2 focus:ring-f600/40", surface, inset)} />
            </label>
            <label>
              Tax (%)
              <input type="number" min={0} max={100} value={tax || ""} placeholder="0" onChange={(e) => setTax(+e.target.value)}
                className={cx("mt-1 h-9 w-full rounded-lg px-2.5 text-sm text-f900 outline-none focus:ring-2 focus:ring-f600/40", surface, inset)} />
            </label>
          </div>

          {/* Payment (bill only) */}
          <AnimatePresence initial={false}>
            {mode === "sale" && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
              >
                <div className="grid grid-cols-3 gap-2 p-1">
                  {([["Cash", Banknote], ["Card", CreditCard], ["Online", Smartphone]] as const).map(([name, Icon]) => (
                    <button
                      key={name}
                      onClick={() => setPay(name)}
                      className={cx(
                        "flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl text-xs font-medium transition-all",
                        surface,
                        pay === name ? cx(inset, "text-f600") : cx(raisedSm, "text-f900"),
                      )}
                    >
                      <Icon size={14} /> {name}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Totals */}
          <div className="space-y-1.5 border-t border-black/10 pt-3 text-sm">
            <div className="flex justify-between text-mute"><span>Subtotal</span><Money value={totals.subtotal} /></div>
            <div className="flex justify-between text-mute"><span>Discount</span><Money value={-totals.disc} prefix="− Rs " /></div>
            <div className="flex justify-between text-mute"><span>Tax</span><Money value={totals.taxAmt} /></div>
            <div className="flex justify-between pt-1 text-lg font-bold text-f900">
              <span>Total</span><Money value={totals.total} />
            </div>
          </div>

          <motion.button
            whileHover={lines.length ? { scale: 1.02 } : undefined}
            whileTap={lines.length ? { scale: 0.97 } : undefined}
            disabled={!lines.length}
            onClick={generate}
            className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-full bg-gradient-to-b from-green-500 to-green-600 font-semibold text-white shadow-[0_6px_24px_rgba(34,197,94,.5)] disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
          >
            {mode === "sale" ? <ReceiptText size={17} /> : <FileText size={17} />}
            {mode === "sale" ? "Generate bill" : "Generate quotation"}
          </motion.button>
        </aside>
      </div>

      {/* ---------- Generated document ---------- */}
      {createPortal(
        <AnimatePresence>
          {doc && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-black/40 p-4 backdrop-blur-sm"
              onClick={() => setDoc(null)}
            >
              <motion.div
                id="pos-print"
                initial={{ y: 40, scale: 0.94, opacity: 0 }}
                animate={{ y: 0, scale: 1, opacity: 1 }}
                exit={{ y: 20, scale: 0.96, opacity: 0 }}
                transition={spring}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md rounded-3xl bg-white p-6 text-f900 shadow-2xl"
              >
                <div className="no-print mb-4 flex items-center justify-between">
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ ...spring, delay: 0.15 }}
                    className="grid h-10 w-10 place-items-center rounded-full bg-green-500 text-white"
                  >
                    <Check size={20} />
                  </motion.span>
                  <button onClick={() => setDoc(null)} aria-label="Close" className="cursor-pointer text-mute hover:text-f900">
                    <X size={18} />
                  </button>
                </div>

                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-lg font-bold">Plantify</div>
                    <div className="text-xs text-mute">{doc.mode === "sale" ? "Bill" : "Quotation"}</div>
                  </div>
                  <div className="text-right text-xs text-mute">
                    <div className="text-sm font-semibold text-f900">{doc.no}</div>
                    <div>{doc.date}</div>
                  </div>
                </div>

                <div className="mt-4 text-sm">
                  <span className="text-mute">To: </span>{doc.customer}
                </div>

                <table className="mt-4 w-full text-sm">
                  <thead>
                    <tr className="border-b border-black/10 text-left text-xs text-mute">
                      <th className="py-1.5 font-medium">Plant</th>
                      <th className="py-1.5 text-center font-medium">Qty</th>
                      <th className="py-1.5 text-right font-medium">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {doc.lines.map((l, i) => (
                      <motion.tr
                        key={`${l.name}-${i}`}
                        initial={{ opacity: 0, x: -12 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.12 + i * 0.05 }}
                        className="border-b border-black/5"
                      >
                        <td className="py-1.5">{l.name}</td>
                        <td className="py-1.5 text-center">{l.qty}</td>
                        <td className="py-1.5 text-right">{rs(l.price * l.qty)}</td>
                      </motion.tr>
                    ))}
                  </tbody>
                </table>

                <div className="mt-3 space-y-1 text-sm">
                  <div className="flex justify-between text-mute"><span>Subtotal</span><span>{rs(doc.subtotal)}</span></div>
                  {doc.disc > 0 && <div className="flex justify-between text-mute"><span>Discount</span><span>− {rs(doc.disc)}</span></div>}
                  {doc.taxAmt > 0 && <div className="flex justify-between text-mute"><span>Tax</span><span>{rs(doc.taxAmt)}</span></div>}
                  <div className="flex justify-between pt-1 text-base font-bold"><span>Total</span><span>{rs(doc.total)}</span></div>
                  {doc.mode === "sale" && <div className="flex justify-between text-xs text-mute"><span>Paid by</span><span>{doc.pay}</span></div>}
                </div>

                <div className="no-print mt-6 grid grid-cols-2 gap-3">
                  <button onClick={() => window.print()} className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full border border-black/10 text-sm font-medium hover:bg-black/5">
                    <Printer size={15} /> Print
                  </button>
                  <button onClick={reset} className="h-11 cursor-pointer rounded-full bg-gradient-to-b from-green-500 to-green-600 text-sm font-semibold text-white">
                    New sale
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </MotionConfig>
  );
}