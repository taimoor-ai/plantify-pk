import { useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Eye, Heart, Leaf, Pencil, Star, Trash2 } from "lucide-react";
import { PlantArt, cx, rs } from "../ui";
import { stockOf } from "../data/data";
import { Plant } from "../types/plants";

interface PlantCardProps {
  plant: Plant;
  /** Position in the grid, used to stagger the entrance animation */
  index?: number;
  /** Optional rating (Plant interface has no rating field yet) */
  rating?: number;
  reviews?: number;
  /** Controlled wishlist state. If omitted the card manages it itself */
  wished?: boolean;
  onToggleWish?: (plant: Plant, wished: boolean) => void;
  onView?: (plant: Plant) => void;
  onEdit?: (plant: Plant) => void;
  onDelete?: (plant: Plant) => void;
}

type Status = "in" | "low" | "out";

/* ---------- Neumorphic tokens (base surface #e4ebe6) ---------- */
const raised = "shadow-[9px_9px_20px_#b8c4bc,-9px_-9px_20px_#ffffff]";
const raisedHover = "hover:shadow-[13px_13px_28px_#b0bdb5,-13px_-13px_28px_#ffffff]";
const raisedSm = "shadow-[5px_5px_11px_#b8c4bc,-5px_-5px_11px_#ffffff]";
const raisedXs = "shadow-[3px_3px_6px_#b8c4bc,-3px_-3px_6px_#ffffff]";
const insetSm = "shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]";
const pressed = "active:shadow-[inset_3px_3px_6px_#b8c4bc,inset_-3px_-3px_6px_#ffffff]";

const statusStyle: Record<Status, { badge: string; text: string; dot: string }> = {
  in: {
    badge: "bg-f900 text-white",
    text: "text-green-800",
    dot: "bg-green-600 shadow-[0_0_8px_2px_rgba(30,154,86,.5)]",
  },
  low: {
    badge: "bg-amber-600 text-white",
    text: "text-amber-800",
    dot: "bg-amber-500 shadow-[0_0_8px_2px_rgba(245,158,11,.45)]",
  },
  out: {
    badge: "bg-red-600 text-white",
    text: "text-red-800",
    dot: "bg-red-500 shadow-[0_0_8px_2px_rgba(239,68,68,.45)]",
  },
};

export default function PlantCard({
  plant,
  index = 0,
  rating,
  reviews,
  wished,
  onToggleWish,
  onView,
  onEdit,
  onDelete,
}: PlantCardProps) {
  const [localWish, setLocalWish] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const isWished = wished ?? localWish;
  const { label, level: status } = stockOf(plant) as { label: string; level: Status };
  const st = statusStyle[status];
  const img = plant.images[0];
  const showImg = !!img && !imgFailed;

  const toggleWish = () => {
    const next = !isWished;
    if (wished === undefined) setLocalWish(next);
    onToggleWish?.(plant, next);
  };

  // Stagger: each card enters slightly after the previous one (capped)
  const delay = Math.min(index, 12) * 0.06;

  return (
    <motion.article
      layout
      tabIndex={0}
      aria-label={plant.name}
      initial={{ opacity: 0, y: 28, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.92, transition: { duration: 0.18 } }}
      transition={{
        duration: 0.5,
        delay,
        ease: [0.22, 1, 0.36, 1],
        layout: { duration: 0.35, ease: [0.22, 1, 0.36, 1] },
      }}
      whileHover={{ y: -6 }}
      className={cx(
        "group relative flex flex-col rounded-[28px] bg-[#e4ebe6] outline-none transition-shadow duration-300",
        raised,
        raisedHover,
        "focus-visible:ring-4 focus-visible:ring-f600/30",
      )}
    >
      {/* Image: sunken frame */}
      <div className={cx("relative m-3 mb-0 rounded-3xl bg-[#e4ebe6] p-[5px]", insetSm)}>
        <div className="relative overflow-hidden rounded-[19px] bg-f50">
          {showImg ? (
            <img
              src={img}
              // src={"https://images.pexels.com/photos/4034467/pexels-photo-4034467.jpeg"}
              alt={plant.name}
              loading="lazy"
              onError={() => setImgFailed(true)}
              className="aspect-[4/3.4] w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.07] group-focus-within:scale-[1.07]"
            />
          ) : (
            <div className="grid aspect-[4/3.4] w-full place-items-center px-6 pt-4 transition-transform duration-700 ease-out group-hover:scale-105">
              <PlantArt kind="round" hue={0} className="h-full max-h-40" />
            </div>
          )}

          {/* soft bottom fade */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/10 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
        </div>

        {/* Stock badge (top-left) */}
        <motion.span
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: delay + 0.25, duration: 0.35 }}
          className={`absolute top-4 left-4 rounded-full px-3 py-1 text-xs font-bold tracking-wide shadow-md ${st.badge}`}
        >
          {label}
        </motion.span>

        {/* Wishlist (top-right) */}
        <motion.button
          type="button"
          onClick={toggleWish}
          whileTap={{ scale: 0.8 }}
          aria-label={isWished ? "Remove from wishlist" : "Add to wishlist"}
          aria-pressed={isWished}
          className={cx(
            "absolute top-4 right-4 grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-[#e4ebe6] transition-shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
            isWished ? insetSm : raisedXs,
          )}
        >
          <motion.span
            key={String(isWished)}
            initial={{ scale: 0.5 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 500, damping: 14 }}
            className="grid place-items-center"
          >
            <Heart
              size={18}
              className={isWished ? "fill-red-500 text-red-500" : "text-f900/70"}
            />
          </motion.span>
        </motion.button>
      </div>

      {/* Content */}
      <div className="flex flex-1 flex-col px-5 pt-4 pb-5">
        <h3 className="truncate text-lg leading-tight font-bold text-f900">
          {plant.name}
        </h3>

        <p className="mt-1 flex items-center gap-1.5 text-sm text-mute">
          <Leaf size={14} className="shrink-0 text-f600" />
          <span className="truncate">{plant.category} Plant</span>
          {plant.urduName && (
            <span dir="rtl" className="ml-auto truncate text-xs">
              {plant.urduName}
            </span>
          )}
        </p>

        {rating !== undefined && (
          <p className="mt-1.5 flex items-center gap-1 text-sm">
            <Star size={15} className="fill-amber-400 text-amber-400" />
            <span className="font-semibold text-f900">{rating.toFixed(1)}</span>
            {reviews !== undefined && (
              <span className="text-mute">({reviews})</span>
            )}
          </p>
        )}

        {/* Price + stock pill */}
        <div className="mt-3 flex items-center justify-between gap-2">
          <p className="num text-2xl font-extrabold tracking-tight text-f900">
            {plant.isSellable ? rs(plant.price ?? 0) : "Not for sale"}
          </p>
          <span
            className={cx(
              "inline-flex shrink-0 items-center gap-2 rounded-full bg-[#e4ebe6] px-3 py-1.5 text-xs font-semibold",
              insetSm,
              st.text,
            )}
          >
            <i className={`h-2 w-2 rounded-full ${st.dot}`} />
            {label}
          </span>
        </div>

        {plant.stock !== undefined && <p className="num mt-1 text-xs text-mute">{plant.stock} pcs available</p>}

        {/* Actions */}
        <div className="mt-5 flex items-center gap-2.5">
          <IconBtn label="View details" onClick={() => onView?.(plant)}>
            <Eye size={17} />
          </IconBtn>
          {onEdit && (
          <IconBtn label="Edit plant" onClick={() => onEdit?.(plant)}>
            <Pencil size={17} />
          </IconBtn>
          )}
          {onDelete && (
          <IconBtn
            label="Delete plant"
            danger
            onClick={() => onDelete?.(plant)}
          >
            <Trash2 size={17} />
          </IconBtn>
          )}

          {onEdit && (
          <motion.button
            type="button"
            onClick={() => onEdit?.(plant)}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            className={cx(
              "h-10 flex-1 cursor-pointer rounded-2xl bg-gradient-to-br from-[#2fb96d] to-[#1e9a56] text-sm font-semibold text-white transition-all",
              raisedSm,
              "hover:brightness-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#e4ebe6]",
            )}
          >
            Edit
          </motion.button>
          )}
        </div>
      </div>
    </motion.article>
  );
}

function IconBtn({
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
    <motion.button
      type="button"
      onClick={onClick}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.92 }}
      aria-label={label}
      title={label}
      className={cx(
        "grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full bg-[#e4ebe6] text-f900/70 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
        raisedXs,
        pressed,
        danger ? "hover:text-red-500" : "hover:text-f600",
      )}
    >
      {children}
    </motion.button>
  );
}