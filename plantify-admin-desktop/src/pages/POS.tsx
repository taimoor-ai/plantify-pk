import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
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
  Download,
  FileText,
  Leaf,
  MessageCircle,
  Minus,
  PackagePlus,
  Pencil,
  Plus,
  Printer,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  Smartphone,
  Trash2,
  User,
  X,
} from "lucide-react";
import { cx } from "../ui";
import { useScrollLock } from "../hooks/useScrollLock";
import BillsModal from "../components/BillModel";
import { inventoryKey, usePlants, type PosPlant } from "../hooks/usePlants";
import {
  BillStepError,
  billToDoc,
  cancelBill,
  confirmSale,
  saveBill,
  type BillInput,
  type PayMethod,
  type ResumePoint,
} from "../hooks/useBills";
import { cancelQuotation, confirmQuotation, convertQuotationToSale, saveQuotation } from "../hooks/useQuotations";
import {
  BILL_PRINT_CSS,
  BillBack,
  BillFront,
  downloadBillPdf,
  formatBillDate,
  STORE,
} from "../components/BillReceipt";
import {
  QUOTE_PRINT_CSS,
  QuotationPages,
  type Party,
  type QuoteDoc,
  downloadQuotationPdf,
  shareQuotationOnWhatsApp,
} from "../components/QuotationSheet";

/** A cart line. `price` overrides the inventory price for this bill; a line with `name` is a custom (non-inventory) item. */
type Line = { id: string; qty: number; price?: number; name?: string };
type CartView = {
  id: string;
  qty: number;
  plant: PosPlant;
  basePrice?: number;
  custom: boolean;
};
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
  const text = useTransform(
    mv,
    (v) => `${prefix}${Math.round(v).toLocaleString()}`,
  );
  useEffect(() => {
    const c = animate(mv, value, {
      type: "spring",
      stiffness: 140,
      damping: 20,
    });
    return () => c.stop();
  }, [value, mv]);
  return <motion.span>{text}</motion.span>;
}

function StockBadge({ stock }: { stock: number }) {
  if (stock <= 0)
    return (
      <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-600">
        Out of stock
      </span>
    );
  if (stock <= 5)
    return (
      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-700">
        Only {stock} left
      </span>
    );
  return (
    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-f700">
      {stock} in stock
    </span>
  );
}

/** Plant photo if it has one, otherwise a tinted tile with a leaf. */
function Thumb({
  plant,
  className,
  iconSize = 28,
}: {
  plant: PosPlant;
  className: string;
  iconSize?: number;
}) {
  return (
    <div
      className={cx(
        "relative grid place-items-center overflow-hidden bg-gradient-to-br",
        tone(plant.category),
        className,
      )}
    >
      {plant.image ? (
        <img
          src={plant.image}
          alt={plant.name}
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover"
        />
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
    transition: {
      type: "spring" as const,
      stiffness: 320,
      damping: 26,
      delay: Math.min(i, 14) * 0.035,
    },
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
        "relative flex items-center gap-3 rounded-xl p-2.5 pr-3 transition-colors hover:bg-[#e9f0eb]",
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
            className="absolute top-3 bottom-3 left-0 w-1 rounded-r-full bg-f700"
          />
        )}
      </AnimatePresence>

      <Thumb
        plant={plant}
        className="h-12 w-12 shrink-0 rounded-xl"
        iconSize={20}
      />

      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold text-f900">
          {plant.name}
        </div>
        <div className="truncate text-xs text-mute sm:hidden">
          {plant.category}
        </div>
        <div className="mt-0.5 md:hidden">
          <StockBadge stock={plant.stock} />
        </div>
      </div>

      <div className={COL.category}>
        <span className="rounded-full bg-white/60 px-2.5 py-1 text-xs text-f900">
          {plant.category}
        </span>
      </div>

      <div className={cx(COL.price, "text-sm font-bold text-f900")}>
        {rs(plant.price)}
      </div>

      <div className={COL.stock}>
        <StockBadge stock={plant.stock} />
      </div>

      <div className={COL.action}>
        <AnimatePresence mode="wait" initial={false}>
          {out ? (
            <motion.span
              key="out"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="text-xs text-mute"
            >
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
              className="flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-f700 px-4 text-sm font-medium text-white shadow-[0_4px_14px_rgba(34,197,94,.45)] focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50"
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
              className={cx(
                "flex items-center gap-1 rounded-full px-1 py-1",
                surface,
                inset,
              )}
            >
              <motion.button
                whileTap={{ scale: 0.8 }}
                onClick={() => onChange(-1)}
                aria-label={`Decrease ${plant.name}`}
                className="grid h-7 w-7 cursor-pointer place-items-center rounded-full text-f900 hover:bg-white/70"
              >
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
              <motion.button
                whileTap={{ scale: 0.8 }}
                onClick={() => onChange(1)}
                disabled={maxed}
                aria-label={`Increase ${plant.name}`}
                className="grid h-7 w-7 cursor-pointer place-items-center rounded-full text-f900 hover:bg-white/70 disabled:cursor-not-allowed disabled:opacity-30"
              >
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
          className={cx(
            "flex h-[68px] items-center gap-3 rounded-xl p-2.5",
            surface,
            raisedSm,
          )}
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

/** Click the price to edit it for this bill only. Enter saves, Esc cancels. */
function PriceEditor({
  price,
  base,
  onChange,
}: {
  price: number;
  base?: number; // inventory price; undefined for custom items
  onChange: (v: number | undefined) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState("");
  const skip = useRef(false);
  const edited = base !== undefined && price !== base;

  const commit = () => {
    setEditing(false);
    if (skip.current) return;
    const n = Number(val);
    if (val.trim() === "" || !Number.isFinite(n) || n < 0) return;
    onChange(base !== undefined && n === base ? undefined : n);
  };

  if (editing)
    return (
      <span className="flex items-center gap-1 text-xs">
        <span className="text-mute">Rs</span>
        <input
          autoFocus
          type="number"
          min={0}
          inputMode="decimal"
          value={val}
          aria-label="Unit price"
          onChange={(e) => setVal(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") {
              skip.current = true;
              setEditing(false);
            }
          }}
          className={cx(
            "h-6 w-20 rounded-md px-1.5 text-xs text-f900 outline-none focus:ring-2 focus:ring-f600/40",
            surface,
            inset,
          )}
        />
      </span>
    );

  return (
    <span className="flex items-center gap-1.5 text-xs">
      <button
        type="button"
        onClick={() => {
          skip.current = false;
          setVal(String(price));
          setEditing(true);
        }}
        aria-label="Edit price"
        title="Edit price for this bill"
        className={cx(
          "group flex cursor-pointer items-center gap-1 hover:text-f600",
          edited ? "text-amber-700" : "text-mute",
        )}
      >
        {edited && <span className="line-through opacity-60">{rs(base!)}</span>}
        <span className={cx(edited && "font-semibold")}>{rs(price)} each</span>
        <Pencil size={11} className="opacity-60 group-hover:opacity-100" />
      </button>
      {edited && (
        <button
          type="button"
          onClick={() => onChange(undefined)}
          aria-label="Reset price"
          title="Back to inventory price"
          className="cursor-pointer text-mute hover:text-f600"
        >
          <RotateCcw size={11} />
        </button>
      )}
    </span>
  );
}

/** Adds an item that is not in the inventory to this bill only. */
function CustomItemForm({
  onAdd,
  onClose,
}: {
  onAdd: (i: { name: string; price: number; qty: number }) => void;
  onClose?: () => void; // no close button when the form is the only way to add items
}) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [qty, setQty] = useState("1");
  const [err, setErr] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);
  const field = cx(
    "h-10 w-full rounded-xl px-3 text-sm text-f900 outline-none placeholder:text-mute focus:ring-2 focus:ring-f600/40",
    surface,
    inset,
  );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    const p = Number(price);
    const q = Math.floor(Number(qty));
    if (!n) return setErr("Enter an item name.");
    if (price.trim() === "" || !Number.isFinite(p) || p < 0)
      return setErr("Enter a valid price.");
    if (!Number.isFinite(q) || q < 1)
      return setErr("Quantity must be at least 1.");
    onAdd({ name: n, price: p, qty: q });
    setName("");
    setPrice("");
    setQty("1");
    setErr("");
    nameRef.current?.focus(); // stay open so several items can be added in a row
  };

  return (
    <motion.form
      onSubmit={submit}
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      className="-mx-2 -my-2 overflow-hidden px-2 py-2"
    >
      <div className={cx("rounded-xl p-4", surface, raisedSm)}>
        <div className="mb-1 flex items-center justify-between">
          <span className="flex items-center gap-2 text-sm font-semibold text-f900">
            <PackagePlus size={16} /> {onClose ? "Custom item" : "Add an item"}
          </span>
          {onClose && <button
            type="button"
            onClick={onClose}
            aria-label="Close custom item form"
            className="cursor-pointer text-mute hover:text-f900"
          >
            <X size={16} />
          </button>}
        </div>
        <p className="mb-3 text-xs text-mute">
          {onClose
            ? "For a plant or item that is not in the inventory. It is added to this bill only."
            : "Type the item, your own price and the quantity."}
        </p>
        <div className="grid gap-3 sm:grid-cols-[1fr_130px_90px_auto]">
          <input
            ref={nameRef}
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Item name"
            aria-label="Item name"
            className={field}
          />
          <input
            type="number"
            min={0}
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="Price (Rs)"
            aria-label="Price"
            className={field}
          />
          <input
            type="number"
            min={1}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            placeholder="Qty"
            aria-label="Quantity"
            className={field}
          />
          <motion.button
            whileTap={{ scale: 0.95 }}
            type="submit"
            className="h-10 cursor-pointer rounded-full bg-f700 px-5 text-sm font-semibold text-white shadow-[0_4px_14px_rgba(34,197,94,.45)]"
          >
            {onClose ? "Add to bill" : "Add item"}
          </motion.button>
        </div>
        {err && (
          <p role="alert" className="mt-2 text-xs text-red-600">
            {err}
          </p>
        )}
      </div>
    </motion.form>
  );
}

/** From / To details of a quotation. */
function PartyFields({
  title,
  value,
  onChange,
}: {
  title: string;
  value: Party;
  onChange: (v: Party) => void;
}) {
  const field = cx(
    "h-10 w-full rounded-xl px-3 text-sm text-f900 outline-none placeholder:text-mute focus:ring-2 focus:ring-f600/40",
    surface,
    inset,
  );
  return (
    <fieldset className={cx("space-y-3 rounded-xl p-4", surface, raisedSm)}>
      <legend className="sr-only">{title}</legend>
      <div className="text-sm font-semibold text-f900">{title}</div>
      {(
        [
          ["name", "Name or business", 150],
          ["phone", "Phone / WhatsApp", 30],
          ["address", "Address", 300],
        ] as const
      ).map(([key, label, max]) => (
        <input
          key={key}
          value={value[key]}
          maxLength={max}
          placeholder={label}
          aria-label={`${title}: ${label}`}
          onChange={(e) => onChange({ ...value, [key]: e.target.value })}
          className={field}
        />
      ))}
    </fieldset>
  );
}

const STORE_PARTY: Party = { name: STORE.name, phone: STORE.phone, address: STORE.address };
const EMPTY_PARTY: Party = { name: "", phone: "", address: "" };

/* ---------------- Page ---------------- */
export default function POS() {
  const qc = useQueryClient();
  const {
    data: plants = [],
    isPending,
    isError,
    error,
    refetch,
    isFetching,
  } = usePlants();

  const [mode, setMode] = useState<Mode>("sale");
  // bill and quotation keep their own items, so inventory plants never end up in a quotation
  const [saleCart, setSaleCart] = useState<Line[]>([]);
  const [quoteCart, setQuoteCart] = useState<Line[]>([]);
  const isQuote = mode === "quotation";
  const cart = isQuote ? quoteCart : saleCart;
  const setCart = isQuote ? setQuoteCart : setSaleCart;
  const [from, setFrom] = useState<Party>(STORE_PARTY);
  const [to, setTo] = useState<Party>(EMPTY_PARTY);
  const missingParty = isQuote && (!from.name.trim() || !to.name.trim());
  const [category, setCategory] = useState("All");
  const [q, setQ] = useState("");
  const [customer, setCustomer] = useState("");
  const [discount, setDiscount] = useState(0);
  const [delivery, setDelivery] = useState(0);
  const [pay, setPay] = useState<Pay>("Cash");
  const [doc, setDoc] = useState<QuoteDoc | null>(null);
  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const quoteRef = useRef<HTMLDivElement>(null);
  const [sharing, setSharing] = useState(false);
  const [shareNote, setShareNote] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [showCustom, setShowCustom] = useState(false);
  const customSeq = useRef(0);
  const [saveError, setSaveError] = useState("");
  const [actionError, setActionError] = useState("");
  const [confirmVoid, setConfirmVoid] = useState(false);
  const [showBills, setShowBills] = useState(false);
  // "draft" = created, waiting for Confirm. "unpaid" = confirmed but the payment failed.
  const [pending, setPending] = useState<"draft" | "unpaid" | null>(null);
  const failedRef = useRef<ResumePoint | null>(null); // a draft that exists on the server but is not finished

  useScrollLock(Boolean(doc)); // bill preview

  const byId = useMemo(
    () => Object.fromEntries(plants.map((p) => [p.id, p])),
    [plants],
  );
  const categories = useMemo(
    () => ["All", ...Array.from(new Set(plants.map((p) => p.category))).sort()],
    [plants],
  );

  // If the category vanished after a refetch, fall back to All.
  useEffect(() => {
    if (!categories.includes(category)) setCategory("All");
  }, [categories, category]);

  // Cart lines resolved against the latest server data (drops removed plants, clamps to stock).
  // Price overrides and custom items are applied here, so totals and the bill always use the edited price.
  const lines = useMemo(
    () =>
      cart.flatMap<CartView>((l) => {
        if (l.name) {
          const plant: PosPlant = {
            id: l.id,
            name: l.name,
            category: "Custom",
            price: l.price ?? 0,
            stock: Infinity,
          };
          return [{ id: l.id, qty: l.qty, plant, custom: true }];
        }
        const base = byId[l.id];
        if (!base) return [];
        const qty = Math.min(l.qty, base.stock);
        if (qty <= 0) return [];
        return [
          {
            id: l.id,
            qty,
            plant: { ...base, price: l.price ?? base.price },
            basePrice: base.price,
            custom: false,
          },
        ];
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
      if (cur)
        return cur.qty >= stock
          ? c
          : c.map((l) => (l.id === id ? { ...l, qty: l.qty + 1 } : l));
      return stock > 0 ? [...c, { id, qty: 1 }] : c;
    });

  const change = (id: string, d: number) =>
    setCart((c) =>
      c
        .map((l) =>
          l.id === id
            ? {
                ...l,
                qty: l.name
                  ? l.qty + d
                  : Math.min(byId[id]?.stock ?? 0, l.qty + d),
              }
            : l,
        )
        .filter((l) => l.qty > 0),
    );

  const remove = (id: string) => setCart((c) => c.filter((l) => l.id !== id));

  // undefined = go back to the inventory price
  const setPrice = (id: string, price: number | undefined) =>
    setCart((c) => c.map((l) => (l.id === id ? { ...l, price } : l)));

  const addCustom = ({
    name,
    price,
    qty,
  }: {
    name: string;
    price: number;
    qty: number;
  }) => {
    const id = `custom-${Date.now()}-${++customSeq.current}`;
    setCart((c) => [...c, { id, qty, price, name }]);
  };

  const totals = useMemo(() => {
    const subtotal = lines.reduce((s, l) => s + l.plant.price * l.qty, 0);
    const disc = (subtotal * Math.min(100, Math.max(0, discount))) / 100;
    return { subtotal, disc, delivery, total: subtotal - disc + delivery };
  }, [lines, discount, delivery]);

  const itemCount = lines.reduce((s, l) => s + l.qty, 0);

  const billInput = useMemo<BillInput>(
    () => ({
      customerName: (isQuote ? to.name : customer).trim() || "Walk-in Customer",
      items: lines.map((l) => ({
        plantId: l.custom ? undefined : l.plant.plantId,
        sectionId: l.custom ? undefined : l.plant.sectionId,
        name: l.plant.name,
        quantity: l.qty,
        unitPrice: l.plant.price,
      })),
      discountAmount: Math.round(totals.disc * 100) / 100,
      deliveryCharge: delivery,
    }),
    [isQuote, to.name, customer, lines, totals.disc, delivery],
  );
  //  console.log("billInput", billInput);
  // Editing the bill after a failed save abandons the unfinished draft, so retry never mixes two versions.
  const cartKey = JSON.stringify([cart, discount, delivery, mode, customer]);
  useEffect(() => {
    const f = failedRef.current;
    if (f?.billId) cancelBill(f.billId, "Abandoned draft").catch(() => {});
    failedRef.current = null;
    setSaveError("");
  }, [cartKey]);

  const save = useMutation({
    mutationFn: async (confirm: boolean) => {
      const snapshot = {
        mode,
        pay,
        parties: isQuote ? { from, to } : undefined,
        customer: billInput.customerName,
        totals,
        docLines: lines.map((l) => ({
          name: l.plant.name,
          category: l.custom ? undefined : l.plant.category,
          qty: l.qty,
          price: l.plant.price,
        })),
      };

      const res =
        mode === "quotation"
          ? await saveQuotation(billInput, { from, to }, confirm)
          : await saveBill(billInput, {
              pay: pay.toLowerCase() as PayMethod,
              total: Math.round(totals.total * 100) / 100,
              resume: failedRef.current ?? undefined,
            });
      return { ...res, snapshot };
    },
    onSuccess: ({ bill, shareUrl, billId, snapshot }) => {
      failedRef.current = null;
      setSaveError("");
      setActionError("");
      setDoc({
        ...snapshot.parties,
        ...billToDoc(
          bill,
          {
            id: billId,
            mode: snapshot.mode,
            date: formatBillDate(),
            customer: snapshot.customer,
            pay: snapshot.pay,
            lines: snapshot.docLines,
            ...snapshot.totals,
          },
          shareUrl,
        ),
      });
      setPending(snapshot.mode === "sale" ? "draft" : null);
    },
    onError: (e) => {
      if (e instanceof BillStepError) {
        failedRef.current = e.billId
          ? { billId: e.billId, step: e.step }
          : null;
        setSaveError(
          e.billId
            ? `${e.message} The bill is saved as a draft, so tap Retry to continue.`
            : e.message,
        );
      } else {
        setSaveError(
          e instanceof Error ? e.message : "Could not save the bill.",
        );
      }
    },
  });

  const convert = useMutation({
    mutationFn: () => {
      if (!doc?.id) throw new Error("This quotation has not been saved yet.");
      return convertQuotationToSale(doc.id, pay.toLowerCase() as PayMethod);
    },
    onSuccess: ({ bill, shareUrl }) => {
      setActionError("");
      setDoc((d) =>
        d ? billToDoc(bill, { ...d, mode: "sale", pay }, shareUrl) : d,
      );
      qc.invalidateQueries({ queryKey: inventoryKey });
    },
    onError: (e: Error) => setActionError(e.message),
  });

  const voidBill = useMutation({
    mutationFn: () => {
      if (!doc?.id) throw new Error("Nothing to void.");
      return doc.mode === "quotation"
        ? cancelQuotation(doc.id, "Voided from POS")
        : cancelBill(doc.id, "Voided from POS");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: inventoryKey }); // stock comes back when a bill is cancelled
      reset();
    },
    onError: (e: Error) => setActionError(e.message),
  });

  // A bill is saved straight away. A quotation is only shown first; nothing is saved yet.
  const generate = () => {
    if (!isQuote) return save.mutate(false);
    setSaveError("");
    setDoc({
      preview: true,
      no: "Not saved yet",
      mode: "quotation",
      date: formatBillDate(),
      validTill: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
      customer: to.name.trim(),
      from,
      to,
      pay,
      lines: lines.map((l) => ({ name: l.plant.name, qty: l.qty, price: l.plant.price })),
      ...totals,
    });
  };

  const confirmQuote = useMutation({
    mutationFn: () => confirmQuotation(doc!.id!),
    onSuccess: (shareUrl) => {
      setActionError("");
      setDoc((d) => (d ? { ...d, status: "sent", shareUrl } : d));
      qc.invalidateQueries({ queryKey: ["quotations"] });
    },
    onError: (e: Error) => setActionError(e.message),
  });
  const draftQuote = doc?.mode === "quotation" && !!doc.id && doc.status === "draft";

  const confirmDraft = useMutation({
    mutationFn: () => {
      if (!doc?.id) throw new Error("This bill has not been saved yet.");
      return confirmSale(
        doc.id,
        pay.toLowerCase() as PayMethod,
        Math.round(doc.total * 100) / 100,
        pending === "unpaid",
      );
    },
    onSuccess: ({ bill, shareUrl }) => {
      setActionError("");
      setPending(null);
      setDoc((d) => (d ? billToDoc(bill, { ...d, pay }, shareUrl) : d));
      qc.invalidateQueries({ queryKey: inventoryKey });
    },
    onError: (e) => {
      if (e instanceof BillStepError && e.step === "payment") {
        setPending("unpaid");
        qc.invalidateQueries({ queryKey: inventoryKey });
      }
      setActionError(e.message);
    },
  });

  // Closing a draft discards it on the server and keeps the cart for editing
  const close = () => {
    if (confirmDraft.isPending || pending === "unpaid") return;
    if (doc && !doc.id) return setDoc(null); // reprint from the bills list: keep the cart
    if (pending !== "draft") return reset();
    if (doc?.id) cancelBill(doc.id, "Draft not confirmed").catch(() => {});
    setDoc(null);
    setPending(null);
    setActionError("");
  };

  const download = async () => {
    if (!doc) return;
    setDownloading(true);
    try {
      if (doc.mode === "quotation") {
        if (quoteRef.current) await downloadQuotationPdf(quoteRef.current, doc.no);
      } else if (frontRef.current && backRef.current) {
        await downloadBillPdf([frontRef.current, backRef.current], doc.no);
      }
    } catch (e) {
      console.error("PDF download failed", e);
      setActionError("Could not create the PDF.");
    } finally {
      setDownloading(false);
    }
  };

  useEffect(() => setShareNote(""), [doc?.no]);

  const share = async () => {
    if (!doc || !quoteRef.current) return;
    setSharing(true);
    try {
      setShareNote(await shareQuotationOnWhatsApp(quoteRef.current, doc));
    } catch (e) {
      console.error("Share failed", e);
      setActionError("Could not share the quotation. Use Download PDF and attach it in WhatsApp.");
    } finally {
      setSharing(false);
    }
  };

  const reset = () => {
    setDoc(null);
    setPending(null);
    setActionError("");
    setConfirmVoid(false);
    setCart([]);
    setTo(EMPTY_PARTY);
    setCustomer("");
    setDiscount(0);
    setDelivery(0);
    setPay("Cash");
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="grid items-start gap-5 p-3 lg:grid-cols-[minmax(0,1fr)_390px]">
        {/* ---------- Plant list ---------- */}
        <section className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <h1 className="text-xl font-bold text-f900">{isQuote ? "New quotation" : "Point of sale"}</h1>
              <p className="text-xs text-mute">
                {isQuote ? "Fill in the details and add your items" : "Tap a plant to add it to the bill"}
              </p>
            </div>
            <div className="ml-auto flex w-full items-center gap-3 sm:w-auto">
              {!isQuote && <label className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
                <Search
                  size={16}
                  className="absolute top-1/2 left-4 -translate-y-1/2 text-mute"
                />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search plants"
                  className={cx(
                    "h-11 w-full rounded-xl pr-4 pl-11 text-sm text-f900 outline-none placeholder:text-mute focus:ring-2 focus:ring-f600/40",
                    surface,
                    inset,
                  )}
                />
              </label>}
              <button
                onClick={() => setShowBills(true)}
                className={cx("flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-medium text-f900 hover:text-f600", surface, raisedSm)}
              >
                <ReceiptText size={16} />
                <span className="hidden sm:inline">Bills &amp; quotes</span>
              </button>
              {!isQuote && <>
              <button
                onClick={() => setShowCustom((v) => !v)}
                aria-pressed={showCustom}
                className={cx(
                  "flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-medium transition-all",
                  surface,
                  showCustom
                    ? cx(inset, "text-f600")
                    : cx(raisedSm, "text-f900 hover:text-f600"),
                )}
              >
                <PackagePlus size={16} />
                <span className="hidden sm:inline">Custom item</span>
              </button>
              <button
                onClick={() => refetch()}
                aria-label="Refresh plants"
                title="Refresh plants"
                className={cx(
                  "grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full text-f900 hover:text-f600 active:shadow-none",
                  surface,
                  raisedSm,
                )}
              >
                <RefreshCw
                  size={16}
                  className={cx(isFetching && "animate-spin")}
                />
              </button>
              </>}
            </div>
          </div>

          {isQuote ? (
            <>
              <div className="grid gap-4 md:grid-cols-2">
                <PartyFields title="From" value={from} onChange={setFrom} />
                <PartyFields title="To" value={to} onChange={setTo} />
              </div>
              <CustomItemForm onAdd={addCustom} />
            </>
          ) : (
            <>

          <AnimatePresence initial={false}>
            {showCustom && (
              <CustomItemForm
                onAdd={addCustom}
                onClose={() => setShowCustom(false)}
              />
            )}
          </AnimatePresence>

          {/* Category pills with a sliding highlight */}
          {!isPending && !isError && (
            <div
              className="flex gap-2 overflow-x-auto pb-1"
              role="tablist"
              aria-label="Plant category"
            >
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
                      className="absolute inset-0 rounded-full bg-f700 shadow-[0_4px_18px_rgba(34,197,94,.45)]"
                    />
                  )}
                  <span className="relative">{c}</span>
                </button>
              ))}
            </div>
          )}

          {isPending && <SkeletonList />}

          {isError && (
            <div
              className={cx(
                "grid place-items-center gap-3 rounded-xl p-10 text-center",
                surface,
                raisedSm,
              )}
            >
              <p className="text-sm text-f900">
                {(error as Error)?.message ?? "Could not load plants."}
              </p>
              <button
                onClick={() => refetch()}
                className="h-10 cursor-pointer rounded-full bg-f700 px-5 text-sm font-semibold text-white"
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
                    ? "No plants in inventory yet. Add some in Inventory."
                    : q
                      ? `No plants match “${q}”. Try another name or category.`
                      : "No plants in this category."}
                </div>
              )}
            </>
          )}
            </>
          )}
        </section>

        {/* ---------- Bill / quotation ---------- */}
        <aside
          className={cx(
            "flex flex-col gap-4 rounded-xl p-4 lg:sticky lg:top-1",
            surface,
            raised,
          )}
        >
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
                    className="absolute inset-0 rounded-full bg-f700 shadow-[0_4px_16px_rgba(34,197,94,.45)]"
                  />
                )}
                <span className="relative flex items-center gap-2">
                  {m === "sale" ? (
                    <ReceiptText size={15} />
                  ) : (
                    <FileText size={15} />
                  )}
                  {m === "sale" ? "Bill" : "Quotation"}
                </span>
              </button>
            ))}
          </div>

          {!isQuote && <label className="relative">
            <User
              size={15}
              className="absolute top-1/2 left-3.5 -translate-y-1/2 text-mute"
            />
            <input
              value={customer}
              onChange={(e) => setCustomer(e.target.value)}
              placeholder="Customer name or phone"
              className={cx(
                "h-10 w-full rounded-xl pr-3 pl-9 text-sm outline-none placeholder:text-mute focus:ring-2 focus:ring-f600/40",
                surface,
                inset,
              )}
            />
          </label>}

          {/* Cart header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-f900">
              <ShoppingBag size={16} /> {isQuote ? "Items" : "Cart"}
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
              <button
                onClick={() => setCart([])}
                className="cursor-pointer text-xs text-mute hover:text-red-500"
              >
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
                  <motion.span
                    animate={{ y: [0, -5, 0] }}
                    transition={{
                      repeat: Infinity,
                      duration: 2.4,
                      ease: "easeInOut",
                    }}
                  >
                    <Leaf size={26} />
                  </motion.span>
                  {isQuote ? "No items yet. Add one with the form." : "Pick a plant from the list, or add a custom item."}
                </motion.div>
              )}
              {lines.map(({ id, qty, plant: p, basePrice, custom }) => (
                <motion.div
                  key={id}
                  layout
                  initial={{ opacity: 0, x: 40, scale: 0.9 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: -40, scale: 0.9 }}
                  transition={spring}
                  className={cx(
                    "flex items-center gap-2.5 rounded-xl p-2 text-sm",
                    surface,
                    raisedSm,
                  )}
                >
                  <Thumb
                    plant={p}
                    className="h-10 w-10 shrink-0 rounded-xl"
                    iconSize={18}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-medium text-f900">
                        {p.name}
                      </span>
                      {custom && !isQuote && (
                        <span className="shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                          Custom
                        </span>
                      )}
                    </div>
                    <PriceEditor
                      price={p.price}
                      base={basePrice}
                      onChange={(v) => setPrice(id, v)}
                    />
                  </div>
                  <div
                    className={cx(
                      "flex items-center gap-1 rounded-full px-1 py-0.5",
                      surface,
                      inset,
                    )}
                  >
                    <motion.button
                      whileTap={{ scale: 0.8 }}
                      onClick={() => change(id, -1)}
                      aria-label={`Decrease ${p.name}`}
                      className="grid h-6 w-6 cursor-pointer place-items-center rounded-full text-f900 hover:bg-white/70"
                    >
                      <Minus size={13} />
                    </motion.button>
                    <motion.span
                      key={qty}
                      initial={{ y: -6, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      className="w-5 text-center text-xs font-bold"
                    >
                      {qty}
                    </motion.span>
                    <motion.button
                      whileTap={{ scale: 0.8 }}
                      onClick={() => change(id, 1)}
                      disabled={qty >= p.stock}
                      aria-label={`Increase ${p.name}`}
                      className="grid h-6 w-6 cursor-pointer place-items-center rounded-full text-f900 hover:bg-white/70 disabled:cursor-not-allowed disabled:opacity-30"
                    >
                      <Plus size={13} />
                    </motion.button>
                  </div>
                  <button
                    onClick={() => remove(id)}
                    aria-label={`Remove ${p.name}`}
                    className="cursor-pointer p-1 text-mute hover:text-red-500"
                  >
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
              <input
                type="number"
                min={0}
                max={100}
                value={discount || ""}
                placeholder="0"
                onChange={(e) => setDiscount(+e.target.value)}
                className={cx(
                  "mt-1 h-9 w-full rounded-lg px-2.5 text-sm text-f900 outline-none focus:ring-2 focus:ring-f600/40",
                  surface,
                  inset,
                )}
              />
            </label>
            <label>
              Delivery (Rs)
              <input
                type="number"
                min={0}
                value={delivery || ""}
                placeholder="0"
                onChange={(e) => setDelivery(Math.max(0, +e.target.value))}
                className={cx(
                  "mt-1 h-9 w-full rounded-lg px-2.5 text-sm text-f900 outline-none focus:ring-2 focus:ring-f600/40",
                  surface,
                  inset,
                )}
              />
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
                  {(
                    [
                      ["Cash", Banknote],
                      ["Card", CreditCard],
                      ["Online", Smartphone],
                    ] as const
                  ).map(([name, Icon]) => (
                    <button
                      key={name}
                      onClick={() => setPay(name)}
                      className={cx(
                        "flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl text-xs font-medium transition-all",
                        surface,
                        pay === name
                          ? cx(inset, "text-f600")
                          : cx(raisedSm, "text-f900"),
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
            <div className="flex justify-between text-mute">
              <span>Subtotal</span>
              <Money value={totals.subtotal} />
            </div>
            <div className="flex justify-between text-mute">
              <span>Discount</span>
              <Money value={-totals.disc} prefix="− Rs " />
            </div>
            <div className="flex justify-between text-mute">
              <span>Delivery</span>
              <Money value={totals.delivery} />
            </div>
            <div className="flex justify-between pt-1 text-lg font-bold text-f900">
              <span>Total</span>
              <Money value={totals.total} />
            </div>
          </div>

          {saveError && (
            <p
              role="alert"
              className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {saveError}
            </p>
          )}

          {missingParty && (
            <p className="text-xs text-mute">Enter the From and To names to continue.</p>
          )}

          <motion.button
            whileHover={lines.length ? { scale: 1.02 } : undefined}
            whileTap={lines.length ? { scale: 0.97 } : undefined}
            disabled={!lines.length || missingParty || save.isPending}
            onClick={generate}
            className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-full bg-f700 font-semibold text-white shadow-[0_6px_24px_rgba(34,197,94,.5)] disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
          >
            {save.isPending ? (
              <RefreshCw size={17} className="animate-spin" />
            ) : mode === "sale" ? (
              <ReceiptText size={17} />
            ) : (
              <FileText size={17} />
            )}
            {save.isPending
              ? "Saving…"
              : saveError
                ? "Retry"
                : mode === "sale"
                  ? "Generate bill"
                  : "Preview quotation"}
          </motion.button>
        </aside>
      </div>

      {showBills && <BillsModal onClose={() => setShowBills(false)} onPrint={setDoc} />}

      {/* ---------- Bill preview, print and download ---------- */}
      {createPortal(
        <>
          <AnimatePresence>
            {doc && (
              <motion.div
                key="bill-preview"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[100] overflow-y-auto overscroll-contain bg-black/45 backdrop-blur-sm"
                onClick={pending ? undefined : close}
              >
                <div className="grid min-h-full place-items-center p-4">
                  <motion.div
                    initial={{ y: 40, scale: 0.96, opacity: 0 }}
                    animate={{ y: 0, scale: 1, opacity: 1 }}
                    exit={{ y: 20, scale: 0.97, opacity: 0 }}
                    transition={spring}
                    onClick={(e) => e.stopPropagation()}
                    className={cx(
                      "w-full max-w-[860px] rounded-xl p-5",
                      surface,
                      raised,
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <motion.span
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ ...spring, delay: 0.15 }}
                        className="grid h-10 w-10 place-items-center rounded-full bg-f700 text-white"
                      >
                        <Check size={20} />
                      </motion.span>
                      <div className="min-w-0 flex-1">
                        <div className="text-base font-bold text-f900">
                          {pending === "draft"
                            ? "Draft bill: please confirm"
                            : pending === "unpaid"
                              ? "Confirmed, payment pending"
                              : doc.preview
                            ? "Check it before saving"
                            : draftQuote
                            ? "Saved as draft"
                            : doc.mode === "sale"
                            ? "Bill ready"
                            : "Quotation ready"}
                        </div>
                        <div className="flex items-center gap-2 truncate text-xs text-mute">
                          {doc.no}
                          {doc.status && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-f700 capitalize">
                              {doc.status}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        onClick={close}
                        aria-label="Close"
                        className="cursor-pointer p-1 text-mute hover:text-f900"
                      >
                        <X size={20} />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-start justify-center gap-8 py-6">
                      {doc.mode === "quotation" ? (
                        <div className="flex flex-col gap-4 shadow-xl" style={{ zoom: 0.72 }}>
                          <QuotationPages doc={doc} />
                        </div>
                      ) : [
                        {
                          label: "Front",
                          rot: -1.5,
                          node: <BillFront doc={doc} torn pending={pending} />,
                        },
                        {
                          label: "Back",
                          rot: 1.5,
                          node: <BillBack doc={doc} torn />,
                        },
                      ].map((r, i) => (
                        <motion.div
                          key={r.label}
                          initial={{ y: 50, opacity: 0, rotate: r.rot * 3 }}
                          animate={{ y: 0, opacity: 1, rotate: 0 }}
                          transition={{ ...spring, delay: 0.1 + i * 0.12 }}
                          className="flex flex-col items-center gap-2"
                        >
                          <div
                            style={{
                              filter:
                                "drop-shadow(0 10px 18px rgba(0,0,0,.28))",
                            }}
                          >
                            {r.node}
                          </div>
                          <span className="text-xs text-mute">{r.label}</span>
                        </motion.div>
                      ))}
                    </div>

                    {doc.preview || draftQuote ? (
                      <div className="flex flex-wrap items-center justify-end gap-3">
                        {saveError && <p role="alert" className="mr-auto text-xs text-red-600">{saveError}</p>}
                        {draftQuote && <p className="mr-auto text-xs text-mute">You can also confirm it later from Bills &amp; quotes.</p>}
                        <button
                          onClick={draftQuote ? reset : close}
                          disabled={save.isPending || confirmQuote.isPending}
                          className={cx("h-12 cursor-pointer rounded-full px-6 text-sm font-semibold text-f900 disabled:opacity-60", surface, raisedSm)}
                        >
                          {draftQuote ? "New quotation" : "Back to edit"}
                        </button>
                        {!draftQuote && (
                          <button
                            onClick={() => save.mutate(false)}
                            disabled={save.isPending}
                            className={cx("h-12 cursor-pointer rounded-full px-6 text-sm font-semibold text-f900 disabled:opacity-60", surface, raisedSm)}
                          >
                            Save as draft
                          </button>
                        )}
                        <button
                          onClick={() => (draftQuote ? confirmQuote.mutate() : save.mutate(true))}
                          disabled={save.isPending || confirmQuote.isPending}
                          className="h-12 cursor-pointer rounded-full bg-f700 px-8 text-sm font-semibold text-white disabled:cursor-wait disabled:opacity-70"
                        >
                          {save.isPending || confirmQuote.isPending ? "Saving…" : "Confirm quotation"}
                        </button>
                      </div>
                    ) : pending ? (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-mute">Paid by</span>
                          {(["Cash", "Card", "Online"] as Pay[]).map((m) => (
                            <button
                              key={m}
                              onClick={() => setPay(m)}
                              className={cx(
                                "h-9 cursor-pointer rounded-full px-3 text-xs font-medium",
                                surface,
                                pay === m ? cx(inset, "text-f600") : cx(raisedSm, "text-f900"),
                              )}
                            >
                              {m}
                            </button>
                          ))}
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                          {pending === "draft" ? (
                            <button
                              onClick={close}
                              disabled={confirmDraft.isPending}
                              className={cx("h-12 cursor-pointer rounded-full px-6 text-sm font-semibold text-f900 disabled:opacity-60", surface, raisedSm)}
                            >
                              Back to cart
                            </button>
                          ) : (
                            <button
                              onClick={() => voidBill.mutate()}
                              disabled={voidBill.isPending || confirmDraft.isPending}
                              className="cursor-pointer text-xs text-red-600 hover:underline disabled:opacity-60"
                            >
                              Void bill
                            </button>
                          )}
                          <motion.button
                            whileTap={{ scale: 0.97 }}
                            onClick={() => confirmDraft.mutate()}
                            disabled={confirmDraft.isPending}
                            className="h-12 cursor-pointer rounded-full bg-f700 px-8 text-sm font-semibold text-white shadow-[0_6px_24px_rgba(34,197,94,.5)] disabled:cursor-wait disabled:opacity-70"
                          >
                            {confirmDraft.isPending
                              ? "Confirming…"
                              : pending === "unpaid"
                                ? "Retry payment"
                                : "Confirm bill"}
                          </motion.button>
                        </div>
                      </div>
                    ) : (
                      <>
                    <div className={cx("grid grid-cols-1 gap-3", doc.mode === "quotation" ? "sm:grid-cols-4" : "sm:grid-cols-3")}>
                      {doc.mode === "quotation" && (
                        <button
                          onClick={share}
                          disabled={sharing}
                          className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#128c4a] text-sm font-semibold text-white disabled:cursor-wait disabled:opacity-70"
                        >
                          {sharing ? <RefreshCw size={16} className="animate-spin" /> : <MessageCircle size={16} />}
                          {sharing ? "Preparing PDF…" : "Share on WhatsApp"}
                        </button>
                      )}
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => window.print()}
                        className={cx(
                          "flex h-12 cursor-pointer items-center justify-center gap-2 rounded-full text-sm font-semibold text-f900",
                          surface,
                          raisedSm,
                        )}
                      >
                        <Printer size={16} /> Print
                      </motion.button>
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={download}
                        disabled={downloading}
                        className={cx(
                          "flex h-12 cursor-pointer items-center justify-center gap-2 rounded-full text-sm font-semibold text-f900 disabled:cursor-wait disabled:opacity-70",
                          surface,
                          raisedSm,
                        )}
                      >
                        {downloading ? (
                          <RefreshCw size={16} className="animate-spin" />
                        ) : (
                          <Download size={16} />
                        )}
                        {downloading ? "Preparing PDF…" : "Download PDF"}
                      </motion.button>
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={doc.id ? reset : close}
                        className="h-12 cursor-pointer rounded-full bg-f700 text-sm font-semibold text-white shadow-[0_6px_24px_rgba(34,197,94,.5)]"
                      >
                        {doc.id ? "New sale" : "Done"}
                      </motion.button>
                    </div>

                    {shareNote && <p role="status" className="mt-2 text-xs text-f700">{shareNote}</p>}

                    {doc.id && (
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-black/10 pt-4">
                        {doc.mode === "quotation" ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs text-mute">
                              Convert to bill, paid by
                            </span>
                            {(["Cash", "Card", "Online"] as Pay[]).map((m) => (
                              <button
                                key={m}
                                onClick={() => setPay(m)}
                                className={cx(
                                  "h-8 cursor-pointer rounded-full px-3 text-xs font-medium",
                                  surface,
                                  pay === m
                                    ? cx(inset, "text-f600")
                                    : cx(raisedSm, "text-f900"),
                                )}
                              >
                                {m}
                              </button>
                            ))}
                            <motion.button
                              whileTap={{ scale: 0.95 }}
                              disabled={convert.isPending}
                              onClick={() => convert.mutate()}
                              className="h-8 cursor-pointer rounded-full bg-f700 px-4 text-xs font-semibold text-white disabled:cursor-wait disabled:opacity-70"
                            >
                              {convert.isPending
                                ? "Converting…"
                                : "Convert to bill"}
                            </motion.button>
                          </div>
                        ) : (
                          <span className="text-xs text-mute">
                            Saved and paid by {doc.pay}
                          </span>
                        )}

                        {confirmVoid ? (
                          <div className="flex items-center gap-2 text-xs">
                            <span className="text-mute">
                              {doc.mode === "sale"
                                ? "Void this bill? Stock goes back."
                                : "Void this quotation?"}
                            </span>
                            <button
                              disabled={voidBill.isPending}
                              onClick={() => voidBill.mutate()}
                              className="h-8 cursor-pointer rounded-full bg-red-600 px-3 font-medium text-white disabled:opacity-70"
                            >
                              {voidBill.isPending ? "Voiding…" : "Yes, void"}
                            </button>
                            <button
                              onClick={() => setConfirmVoid(false)}
                              className="cursor-pointer text-mute hover:text-f900"
                            >
                              Keep
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setConfirmVoid(true)}
                            className="cursor-pointer text-xs text-red-600 hover:underline"
                          >
                            Void {doc.mode === "sale" ? "bill" : "quotation"}
                          </button>
                        )}
                      </div>
                    )}
                      </>
                    )}
                    {actionError && (
                      <p role="alert" className="mt-2 text-xs text-red-600">
                        {actionError}
                      </p>
                    )}
                  </motion.div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Off-screen copy used for printing and for the PDF (no torn edges, exact receipt width) */}
          {doc && (
            <>
              <style>{doc.mode === "quotation" ? QUOTE_PRINT_CSS : BILL_PRINT_CSS}</style>
              <div className="pos-sheet" aria-hidden ref={quoteRef}>
                {doc.mode === "quotation" ? (
                  <QuotationPages doc={doc} />
                ) : (
                  <>
                    <BillFront ref={frontRef} doc={doc} />
                    <BillBack ref={backRef} doc={doc} />
                  </>
                )}
              </div>
            </>
          )}
        </>,
        document.body,
      )}
    </MotionConfig>
  );
}