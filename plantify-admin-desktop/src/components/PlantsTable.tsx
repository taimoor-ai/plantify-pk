import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Eye,
  Pencil,
  Trash2,
} from "lucide-react";
import { Badge, Card, PlantArt, rs } from "../ui";
import { stockOf } from "../data/data";
import { Plant } from "../types/plants";

type SortKey = "name" | "category" | "price" | "stock";
type SortDir = "asc" | "desc";

interface PlantTableProps {
  plants: Plant[];
  onView?: (plant: Plant) => void;
  onEdit?: (plant: Plant) => void;
  onDelete?: (plant: Plant) => void;
}

export default function PlantTable({
  plants,
  onView,
  onEdit,
  onDelete,
}: PlantTableProps) {
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir } | null>(null);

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

  const toggleSort = (key: SortKey) =>
    setSort((s) => {
      if (!s || s.key !== key) return { key, dir: "asc" };
      if (s.dir === "asc") return { key, dir: "desc" };
      return null; // third click clears sorting
    });

  const Th = ({
    k,
    children,
    className = "",
  }: {
    k?: SortKey;
    children: React.ReactNode;
    className?: string;
  }) => {
    const active = k && sort?.key === k;
    const Icon = !active ? ArrowUpDown : sort!.dir === "asc" ? ArrowUp : ArrowDown;
    return (
      <th
        scope="col"
        aria-sort={
          active ? (sort!.dir === "asc" ? "ascending" : "descending") : "none"
        }
        className={`px-4 py-3 text-left text-xs font-semibold tracking-wide whitespace-nowrap text-mute uppercase ${className}`}
      >
        {k ? (
          <button
            type="button"
            onClick={() => toggleSort(k)}
            className="group inline-flex cursor-pointer items-center gap-1.5 uppercase transition-colors hover:text-f900 focus:outline-none focus-visible:text-f900"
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
  };

  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-sm">
          <thead className="border-b border-line bg-f50">
            <tr>
              <Th k="name">Plant</Th>
              <Th k="category">Category</Th>
              <Th k="price" className="text-right">
                Price
              </Th>
              <Th k="stock" className="text-right">
                Stock
              </Th>
              <Th>Status</Th>
              <Th className="text-right">Actions</Th>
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
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Thumb plant={p} />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-ink">
                            {p.name}
                          </p>
                          <p className="truncate text-xs text-mute">
                            {p.scientificName ? (
                              <span className="italic">{p.scientificName}</span>
                            ) : (
                              "—"
                            )}
                            {p.urduName && (
                              <span dir="rtl" className="ml-2 not-italic">
                                {p.urduName}
                              </span>
                            )}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-mute">
                      {p.category}
                    </td>
                    <td className="num px-4 py-3 text-right font-semibold whitespace-nowrap text-f900">
                      {p.isSellable ? rs(p.price) : "Not for sale"}
                    </td>
                    <td className="num px-4 py-3 text-right whitespace-nowrap text-ink">
                      {p.stock} pcs
                    </td>
                    <td className="px-4 py-3">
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
      <div className="border-t border-line bg-f50/60 px-4 py-2.5 text-xs text-mute">
        Showing <b className="num text-ink">{rows.length}</b>{" "}
        {rows.length === 1 ? "plant" : "plants"}
      </div>
    </Card>
  );
}

function Thumb({ plant }: { plant: Plant }) {
  const [failed, setFailed] = useState(false);
  const img = plant.images[0];
  return (
    <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-f50 ring-1 ring-line">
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