import { useMemo, useState } from "react";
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
import { Badge, Card, PlantArt, rs } from "../ui";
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
      const x = a[sort.key];
      const y = b[sort.key];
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
    <Card className="overflow-hidden">
      {/* Mobile / small tablet: sort bar + cards */}
      <div className="md:hidden">
        <MobileSortBar sort={sort} onToggle={toggleSort} onClear={() => setSort(null)} />
        {rows.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="divide-y divide-line/70">
            <AnimatePresence initial>
              {rows.map((p, i) => (
                <PlantCardRow key={p._id} plant={p} index={i} {...actions} />
              ))}
            </AnimatePresence>
          </ul>
        )}
      </div>

      {/* md and up: table */}
      <div className="hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead className="border-b border-line bg-f50">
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
                  const s = stockOf(p.stock);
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
                      className="group border-b border-line/70 transition-colors last:border-0 hover:bg-green-50/60 focus-within:bg-green-50/60"
                    >
                      <td className="max-w-[260px] px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Thumb plant={p} />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-ink">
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
                        {p.isSellable ? rs(p.price) : "Not for sale"}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap text-ink">
                        <span className="num">{p.stock} pcs</span>
                        {/* status badge folds into the stock cell when its column is hidden */}
                        <div className="mt-1  flex justify-end lg:hidden">
                          <Badge tone={s.tone}>{s.label}</Badge>
                        </div>
                      </td>
                      <td className="hidden px-4 py-3 lg:table-cell">
                        <Badge tone={s.tone}>{s.label}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <RowBtn label="View details" onClick={() => onView?.(p)}>
                            <Eye size={16} />
                          </RowBtn>
                          <RowBtn label="Edit plant" onClick={() => onEdit?.(p)}>
                            <Pencil size={16} />
                          </RowBtn>
                          <RowBtn
                            label="Delete plant"
                            danger
                            onClick={() => onDelete?.(p)}
                          >
                            <Trash2 size={16} />
                          </RowBtn>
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

      <div className="border-t border-line bg-f50/60 px-4 py-2.5 text-xs text-mute">
        Showing <b className="num text-ink">{rows.length}</b>{" "}
        {rows.length === 1 ? "plant" : "plants"}
      </div>
    </Card>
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
  children: React.ReactNode;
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
                ? "text-green-700"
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
    <div className="border-b border-line bg-f50 px-3 py-2.5">
      <div
        role="group"
        aria-label="Sort plants"
        className="-mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <span className="shrink-0 text-xs font-medium text-mute">Sort by</span>
        {SORT_OPTIONS.map(({ key, label }) => {
          const active = sort?.key === key;
          const Icon = !active ? null : sort!.dir === "asc" ? ArrowUp : ArrowDown;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onToggle(key)}
              aria-pressed={active}
              className={`inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full border px-3 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500/40 ${
                active
                  ? "border-green-700 bg-green-700 text-white"
                  : "border-line bg-white text-mute hover:border-green-200 hover:text-green-700"
              }`}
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
            className="shrink-0 cursor-pointer px-1 text-xs text-mute underline-offset-2 hover:text-green-700 hover:underline"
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
  const s = stockOf(p.stock);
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
      className="p-3.5 sm:p-4"
    >
      <div className="flex items-start gap-3">
        <Thumb plant={p} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 font-semibold leading-snug text-ink">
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

      <div className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-line/70 ring-1 ring-line/70">
        <div className="bg-white px-3 py-2">
          <p className="text-[11px] text-mute">Price</p>
          <p className="num text-sm font-semibold text-f900">
            {p.isSellable ? rs(p.price) : "Not for sale"}
          </p>
        </div>
        <div className="bg-white px-3 py-2">
          <p className="text-[11px] text-mute">Stock</p>
          <p className="num text-sm font-semibold text-ink">{p.stock} pcs</p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <ActionBtn label="View" onClick={() => onView?.(p)}>
          <Eye size={15} />
        </ActionBtn>
        <ActionBtn label="Edit" onClick={() => onEdit?.(p)}>
          <Pencil size={15} />
        </ActionBtn>
        <ActionBtn label="Delete" danger onClick={() => onDelete?.(p)}>
          <Trash2 size={15} />
        </ActionBtn>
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
    <div className="grid place-items-center gap-2 px-4 py-14 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-f50 text-green-700 ring-1 ring-line">
        <Sprout size={22} />
      </span>
      <p className="font-semibold text-ink">No plants to show</p>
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
      className={`${dim} shrink-0 overflow-hidden rounded-xl bg-f50 ring-1 ring-line`}
    >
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
  );
}

function RowBtn({
  children,
  label,
  onClick,
  danger,
}: {
  children: React.ReactNode;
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
      className={`grid h-9 w-9 cursor-pointer place-items-center rounded-lg border border-transparent text-gray-500 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500/40 ${
        danger
          ? "hover:border-red-200 hover:bg-red-50 hover:text-red-600"
          : "hover:border-green-200 hover:bg-green-50 hover:text-green-700"
      }`}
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
  children: React.ReactNode;
  label: string;
  onClick?: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg border text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500/40 ${
        danger
          ? "border-red-200 text-red-600 hover:bg-red-50"
          : "border-line text-ink hover:border-green-200 hover:bg-green-50 hover:text-green-700"
      }`}
    >
      {children}
      {label}
    </button>
  );
}