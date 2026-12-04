import { useState } from "react";
import { motion } from "framer-motion";
import { Eye, Heart, Leaf, Pencil, Star, Trash2 } from "lucide-react";
import { PlantArt, rs } from "../ui";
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

const statusStyle: Record<Status, { badge: string; pill: string; dot: string }> = {
  in: {
    badge: "bg-f900 text-white",
    pill: "bg-green-100 text-green-800",
    dot: "bg-green-600",
  },
  low: {
    badge: "bg-amber-600 text-white",
    pill: "bg-amber-100 text-amber-800",
    dot: "bg-amber-500",
  },
  out: {
    badge: "bg-red-600 text-white",
    pill: "bg-red-100 text-red-800",
    dot: "bg-red-500",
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
  const label = stockOf(plant.stock).label;
  const status: Status =
    plant.stock === 0 ? "out" : plant.stock < 10 ? "low" : "in";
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
      className="group relative flex flex-col overflow-hidden  rounded-3xl border border-line bg-white shadow-sm outline-none transition-[box-shadow,border-color] duration-300 hover:border-green-200 hover:shadow-xl hover:shadow-green-900/10 focus-visible:border-green-500 focus-visible:ring-4 focus-visible:ring-green-500/20 focus-within:border-green-400 focus-within:shadow-xl focus-within:shadow-green-900/10"
    >
      {/* Image */}
      <div className="relative m-2.5 mb-0 overflow-hidden bg-f50">
        {showImg ? (
          <img
            // src={img}
            src={"https://images.pexels.com/photos/4034467/pexels-photo-4034467.jpeg"}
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

        {/* Stock badge (top-left) */}
        <motion.span
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: delay + 0.25, duration: 0.35 }}
          className={`absolute top-3 left-3 rounded-lg px-2.5 py-1 text-xs font-bold tracking-wide shadow-md ${st.badge}`}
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
          className="absolute top-3 right-3 grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-white/90 shadow-md backdrop-blur transition-colors hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500/40"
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
              className={
                isWished ? "fill-red-500 text-red-500" : "text-gray-700"
              }
            />
          </motion.span>
        </motion.button>
      </div>

      {/* Content */}
      <div className="flex flex-1 flex-col px-4 pt-3.5 pb-4">
        <h3 className="truncate text-lg leading-tight font-bold text-ink">
          {plant.name}
        </h3>

        <p className="mt-1 flex items-center gap-1.5 text-sm text-mute">
          <Leaf size={14} className="shrink-0 text-green-600" />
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
            <span className="font-semibold text-ink">{rating.toFixed(1)}</span>
            {reviews !== undefined && (
              <span className="text-mute">({reviews})</span>
            )}
          </p>
        )}

        {/* Price + stock pill */}
        <div className="mt-3 flex items-center justify-between gap-2">
          <p className="num text-2xl font-extrabold tracking-tight text-f900">
            {plant.isSellable ? rs(plant.price) : "Not for sale"}
          </p>
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${st.pill}`}
          >
            <i className={`h-2 w-2 rounded-full ${st.dot}`} />
            {label}
          </span>
        </div>

        <p className="num mt-1 text-xs text-mute">{plant.stock} pcs available</p>

        {/* Actions */}
        <div className="mt-4 flex items-center gap-2">
          <IconBtn label="View details" onClick={() => onView?.(plant)}>
            <Eye size={17} />
          </IconBtn>
          <IconBtn label="Edit plant" onClick={() => onEdit?.(plant)}>
            <Pencil size={17} />
          </IconBtn>
          <IconBtn
            label="Delete plant"
            danger
            onClick={() => onDelete?.(plant)}
          >
            <Trash2 size={17} />
          </IconBtn>

          <motion.button
            type="button"
            onClick={() => onEdit?.(plant)}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            className="h-10 flex-1 cursor-pointer rounded-xl bg-f900 text-sm font-semibold text-white shadow-md shadow-green-900/20 transition-colors hover:bg-f800 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500/50 focus-visible:ring-offset-2"
          >
            Edit
          </motion.button>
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
  children: React.ReactNode;
  label: string;
  onClick?: () => void;
  danger?: boolean;
}) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.9 }}
      aria-label={label}
      title={label}
      className={`grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-xl border border-line bg-white text-gray-700 shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500/40 ${
        danger
          ? "hover:border-red-200 hover:bg-red-50 hover:text-red-600"
          : "hover:border-green-300 hover:bg-green-50 hover:text-green-700"
      }`}
    >
      {children}
    </motion.button>
  );
}