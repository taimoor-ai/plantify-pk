import { useMemo, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Eye,
  Pencil,
  Sprout,
  Trash2,
} from "lucide-react";
import { Badge, PlantArt, cx, rs } from "../ui";
import { stockOf } from "../data/data";
import { Plant } from "../types/plants";

type SortKey = "name" | "category" | "price" | "stock";
type SortDir = "asc" | "desc";
type SortState = { key: SortKey; dir: SortDir } | null;

interface PlantTableProps {
  plants: Plant[];
  onView?: (plant: Plant) => void;
  onEdit?: (plant: Plant) => void;
  onDelete?: (plant: Plant) => void;
}

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "name", label: "Name" },
  { key: "category", label: "Category" },
  { key: "price", label: "Price" },
  { key: "stock", label: "Stock" },
];

/* ---------- Neumorphic tokens (base surface #e4ebe6) ---------- */
const raised = "shadow-[9px_9px_20px_#b8c4bc,-9px_-9px_20px_#ffffff]";
const raisedSm = "shadow-[5px_5px_11px_#b8c4bc,-5px_-5px_11px_#ffffff]";
const raisedXs = "shadow-[3px_3px_6px_#b8c4bc,-3px_-3px_6px_#ffffff]";
const insetSm = "shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]";
const pressed = "active:shadow-[inset_3px_3px_6px_#b8c4bc,inset_-3px_-3px_6px_#ffffff]";

export default function PlantTable({
  plants,
  onView,
  onEdit,
  onDelete,
}: PlantTableProps) {
  const [sort, setSort] = useState<SortState>(null);

  const rows = useMemo(() => {
    if (!sort) return plants;
    const m = sort.dir === "asc" ? 1 : -1;
    return [...plants].sort((a, b) => {
      const rank = { out: 0, low: 1, in: 2 } as const;
      // stock sorts by quantity when the API sends it, otherwise by status; a missing price counts as 0
      const val = (p: Plant) =>
        sort.key === "stock" ? p.stock ?? rank[stockOf(p).level] : sort.key === "price" ? p.price ?? 0 : p[sort.key];
      const x = val(a);
      const y = val(b);
      if (typeof x === "number" && typeof y === "number") return (x - y) * m;
      return String(x).localeCompare(String(y)) * m;
    });
  }, [plants, sort]);

  // asc -> desc -> cleared
  const toggleSort = (key: SortKey) =>
    setSort((s) => {
      if (!s || s.key !== key) return { key, dir: "asc" };
      if (s.dir === "asc") return { key, dir: "desc" };
      return null;
    });

  const actions = { onView, onEdit, onDelete };

  return (
    <section className={cx("overflow-hidden rounded-[28px] bg-[#e4ebe6]", raised)}>
      {/* Mobile / small tablet: sort bar + cards */}
      <div className="md:hidden">
        <MobileSortBar sort={sort} onToggle={toggleSort} onClear={() => setSort(null)} />
        {rows.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="space-y-4 p-4">
            <AnimatePresence initial>
              {rows.map((p, i) => (
                <PlantCardRow key={p._id} plant={p} index={i} {...actions} />
              ))}
            </AnimatePresence>
          </ul>
        )}
      </div>

      {/* md and up: table */}
      <div className="hidden p-3 md:block">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead className="border-b border-[#cdd8d0]">
              <tr>
                <Th k="name" sort={sort} onSort={toggleSort}>
                  Plant
                </Th>
                <Th
                  k="category"
                  sort={sort}
                  onSort={toggleSort}
                  className="hidden lg:table-cell"
                >
                  Category
                </Th>
                <Th k="price" sort={sort} onSort={toggleSort} className="text-right">
                  Price
                </Th>
                <Th k="stock" sort={sort} onSort={toggleSort} className="text-right">
                  Stock
                </Th>
                <Th className="hidden lg:table-cell">Status</Th>
                <Th className="text-right">
                  <span className="sr-only lg:not-sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              <AnimatePresence initial>
                {rows.map((p, i) => {
                  const s = stockOf(p);
                  return (
                    <motion.tr
                      key={p._id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{
                        opacity: 1,
                        y: 0,
                        transition: {
                          duration: 0.3,
                          delay: Math.min(i, 14) * 0.03,
                        },
                      }}
                      exit={{ opacity: 0, transition: { duration: 0.15 } }}
                      className="group border-b border-[#cdd8d0] transition-colors last:border-0 focus-within:bg-white/40 hover:bg-white/40"
                    >
                      <td className="max-w-[260px] px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Thumb plant={p} />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-f900">
                              {p.name}
                            </p>
                            <PlantSubtitle plant={p} />
                            {/* category moves under the name when its column is hidden */}
                            <p className="mt-0.5 truncate text-xs text-mute lg:hidden">
                              {p.category}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="hidden px-4 py-3 whitespace-nowrap text-mute lg:table-cell">
                        {p.category}
                      </td>
                      <td className="num px-4 py-3 text-right font-semibold whitespace-nowrap text-f900">
                        {p.isSellable ? rs(p.price ?? 0) : "Not for sale"}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap text-f900">
                        {p.stock !== undefined && <span className="num">{p.stock} pcs</span>}
                        {/* status badge folds into the stock cell when its column is hidden */}
                        <div className="mt-1 flex justify-end lg:hidden">
                          <Badge tone={s.tone}>{s.label}</Badge>
                        </div>
                      </td>
                      <td className="hidden px-4 py-3 lg:table-cell">
                        <Badge tone={s.tone}>{s.label}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2.5">
                          <RowBtn label="View details" onClick={() => onView?.(p)}>
                            <Eye size={16} />
                          </RowBtn>
                          {onEdit && (
                          <RowBtn label="Edit plant" onClick={() => onEdit?.(p)}>
                            <Pencil size={16} />
                          </RowBtn>
                          )}
                          {onDelete && (
                          <RowBtn
                            label="Delete plant"
                            danger
                            onClick={() => onDelete?.(p)}
                          >
                            <Trash2 size={16} />
                          </RowBtn>
                          )}
                        </div>
                      </td>
                    </motion.tr>
                  );
                })}
              </AnimatePresence>
            </tbody>
          </table>
        </div>
        {rows.length === 0 && <EmptyState />}
      </div>

      {/* Footer: sunken strip */}
      <div
        className={cx(
          "mx-4 mb-4 rounded-2xl bg-[#e4ebe6] px-4 py-2.5 text-xs text-mute",
          insetSm,
        )}
      >
        Showing <b className="num text-f900">{rows.length}</b>{" "}
        {rows.length === 1 ? "plant" : "plants"}
      </div>
    </section>
  );
}

/* ---------- Desktop header cell ---------- */

function Th({
  k,
  sort,
  onSort,
  children,
  className = "",
}: {
  k?: SortKey;
  sort?: SortState;
  onSort?: (k: SortKey) => void;
  children: ReactNode;
  className?: string;
}) {
  const active = !!k && sort?.key === k;
  const Icon = !active ? ArrowUpDown : sort!.dir === "asc" ? ArrowUp : ArrowDown;
  const alignRight = className.includes("text-right");
  return (
    <th
      scope="col"
      aria-sort={
        active ? (sort!.dir === "asc" ? "ascending" : "descending") : undefined
      }
      className={`px-4 py-3 text-left text-xs font-semibold tracking-wide whitespace-nowrap text-mute uppercase ${className}`}
    >
      {k ? (
        <button
          type="button"
          onClick={() => onSort?.(k)}
          className={`group inline-flex cursor-pointer items-center gap-1.5 uppercase transition-colors hover:text-f900 focus:outline-none focus-visible:text-f900 ${
            alignRight ? "flex-row-reverse" : ""
          }`}
        >
          {children}
          <Icon
            size={13}
            className={
              active
                ? "text-f600 drop-shadow-[0_0_4px_rgba(30,154,86,.5)]"
                : "opacity-40 transition-opacity group-hover:opacity-100"
            }
          />
        </button>
      ) : (
        children
      )}
    </th>
  );
}

/* ---------- Mobile sort bar ---------- */

function MobileSortBar({
  sort,
  onToggle,
  onClear,
}: {
  sort: SortState;
  onToggle: (k: SortKey) => void;
  onClear: () => void;
}) {
  return (
    <div className="p-4 pb-0">
      <div
        role="group"
        aria-label="Sort plants"
        className={cx(
          "flex items-center gap-2 overflow-x-auto rounded-2xl bg-[#e4ebe6] p-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          insetSm,
        )}
      >
        <span className="shrink-0 pl-2 text-xs font-medium text-mute">Sort by</span>
        {SORT_OPTIONS.map(({ key, label }) => {
          const active = sort?.key === key;
          const Icon = !active ? null : sort!.dir === "asc" ? ArrowUp : ArrowDown;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onToggle(key)}
              aria-pressed={active}
              className={cx(
                "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[#e4ebe6] px-3.5 text-xs font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
                active ? cx("text-f600", raisedXs) : "text-mute hover:text-f700",
              )}
            >
              {label}
              {Icon && <Icon size={12} />}
            </button>
          );
        })}
        {sort && (
          <button
            type="button"
            onClick={onClear}
            className="shrink-0 cursor-pointer px-2 text-xs text-mute underline-offset-2 hover:text-f700 hover:underline"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
}

/* ---------- Mobile card row ---------- */

function PlantCardRow({
  plant: p,
  index: i,
  onView,
  onEdit,
  onDelete,
}: { plant: Plant; index: number } & Omit<PlantTableProps, "plants">) {
  const s = stockOf(p);
  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 8 }}
      animate={{
        opacity: 1,
        y: 0,
        transition: { duration: 0.3, delay: Math.min(i, 8) * 0.03 },
      }}
      exit={{ opacity: 0, transition: { duration: 0.15 } }}
      className={cx("rounded-3xl bg-[#e4ebe6] p-4", raisedSm)}
    >
      <div className="flex items-start gap-3">
        <Thumb plant={p} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 leading-snug font-semibold text-f900">
              {p.name}
            </p>
            <div className="shrink-0">
              <Badge tone={s.tone}>{s.label}</Badge>
            </div>
          </div>
          <PlantSubtitle plant={p} />
          <p className="mt-1 text-xs text-mute">{p.category}</p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className={cx("rounded-2xl bg-[#e4ebe6] px-3 py-2", insetSm)}>
          <p className="text-[11px] text-mute">Price</p>
          <p className="num text-sm font-semibold text-f900">
            {p.isSellable ? rs(p.price ?? 0) : "Not for sale"}
          </p>
        </div>
        <div className={cx("rounded-2xl bg-[#e4ebe6] px-3 py-2", insetSm)}>
          <p className="text-[11px] text-mute">Stock</p>
          <p className="num text-sm font-semibold text-f900">{p.stock !== undefined ? `${p.stock} pcs` : s.label}</p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3">
        <ActionBtn label="View" onClick={() => onView?.(p)}>
          <Eye size={15} />
        </ActionBtn>
        {onEdit && (
        <ActionBtn label="Edit" onClick={() => onEdit?.(p)}>
          <Pencil size={15} />
        </ActionBtn>
        )}
        {onDelete && (
        <ActionBtn label="Delete" danger onClick={() => onDelete?.(p)}>
          <Trash2 size={15} />
        </ActionBtn>
        )}
      </div>
    </motion.li>
  );
}

/* ---------- Shared bits ---------- */

function PlantSubtitle({ plant }: { plant: Plant }) {
  return (
    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-mute">
      {plant.scientificName ? (
        <span className="truncate italic">{plant.scientificName}</span>
      ) : (
        <span>—</span>
      )}
      {plant.urduName && (
        <span dir="rtl" className="not-italic">
          {plant.urduName}
        </span>
      )}
    </p>
  );
}

function EmptyState() {
  return (
    <div className="grid place-items-center gap-3 px-4 py-14 text-center">
      <span
        className={cx(
          "grid h-14 w-14 place-items-center rounded-full bg-[#e4ebe6] text-f600",
          raisedSm,
        )}
      >
        <Sprout size={22} />
      </span>
      <p className="font-semibold text-f900">No plants to show</p>
      <p className="max-w-xs text-sm text-mute">
        Try changing your search or filters, or add a new plant.
      </p>
    </div>
  );
}

function Thumb({ plant, size = "md" }: { plant: Plant; size?: "md" | "lg" }) {
  const [failed, setFailed] = useState(false);
  const img = plant.images?.[0];
  const dim = size === "lg" ? "h-16 w-16 sm:h-[72px] sm:w-[72px]" : "h-11 w-11";
  return (
    <div
      className={cx(
        dim,
        "shrink-0 overflow-hidden rounded-2xl bg-[#e4ebe6] p-[3px]",
        insetSm,
      )}
    >
      <div className="h-full w-full overflow-hidden rounded-[13px]">
        {img && !failed ? (
          <img
            src={img}
            alt={plant.name}
            loading="lazy"
            onError={() => setFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="grid h-full w-full place-items-center">
            <PlantArt kind="round" hue={0} className="h-9" />
          </div>
        )}
      </div>
    </div>
  );
}

function RowBtn({
  children,
  label,
  onClick,
  danger,
}: {
  children: ReactNode;
  label: string;
  onClick?: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cx(
        "grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-[#e4ebe6] text-mute transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
        raisedXs,
        pressed,
        danger ? "hover:text-red-500" : "hover:text-f600",
      )}
    >
      {children}
    </button>
  );
}

/** Labeled, thumb-sized button used in the mobile cards. */
function ActionBtn({
  children,
  label,
  onClick,
  danger,
}: {
  children: ReactNode;
  label: string;
  onClick?: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-2xl bg-[#e4ebe6] text-sm font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
        raisedXs,
        pressed,
        danger ? "text-red-600 hover:text-red-500" : "text-f800 hover:text-f600",
      )}
    >
      {children}
      {label}
    </button>
  );
}