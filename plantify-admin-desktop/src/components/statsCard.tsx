import { motion } from "framer-motion";
import { ArrowUp, TrendingUp, ShoppingCart, Sprout, Wifi } from "lucide-react";

import { cx } from "../ui";

/* ---------- Neumorphic tokens (base surface #e4ebe6) ---------- */
const raised = "shadow-[9px_9px_20px_#b8c4bc,-9px_-9px_20px_#ffffff]";
const raisedHover = "hover:shadow-[12px_12px_26px_#b0bdb5,-12px_-12px_26px_#ffffff]";
const insetSm = "shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]";

const toneColor: Record<string, string> = {
  green: "text-f600",
  amber: "text-amber-600",
  blue: "text-sky-600",
  red: "text-red-500",
};

const containerVariants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.09,
    },
  },
};

const itemVariants = {
  hidden: {
    opacity: 0,
    y: 14,
  },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.38,
      ease: "easeOut" as const,
    },
  },
};

const cardHover = {
  y: -4,
  transition: {
    duration: 0.2,
    ease: "easeOut" as const,
  },
};

const stats = [
  {
    id: "sales",
    icon: TrendingUp,
    label: "Total Sales",
    value: "Rs. 0.00",
    description: "+0.00%",
    tone: "green",
  },
  {
    id: "orders",
    icon: ShoppingCart,
    label: "Total Orders",
    value: "0000",
    description: "+0.00%",
    tone: "amber",
  },
  {
    id: "plants",
    icon: Sprout,
    label: "Plants in Stock",
    value: "0000",
    description: "+0.00%",
    tone: "green",
  },
  {
    id: "irrigation",
    icon: Wifi,
    label: "Irrigation Status",
    value: "Online",
    description: "All systems OK",
    tone: "blue",
  },
];

export default function StatsCards({ data = stats }) {
  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="grid grid-cols-1 gap-7 sm:grid-cols-2 xl:grid-cols-4"
    >
      {data.map((stat) => {
        const Icon = stat.icon;

        return (
          <motion.div
            key={stat.id}
            variants={itemVariants}
            whileHover={cardHover}
            className={cx(
              "flex items-center gap-4 rounded-[28px] bg-[#e4ebe6] p-5 transition-shadow duration-200",
              raised,
              raisedHover,
            )}
          >
            {/* Sunken icon well */}
            <span
              className={cx(
                "grid h-[60px] w-[60px] shrink-0 place-items-center rounded-full bg-[#e4ebe6]",
                "shadow-[inset_5px_5px_10px_#b8c4bc,inset_-5px_-5px_10px_#ffffff]",
                toneColor[stat.tone] ?? "text-f600",
              )}
            >
              <Icon size={26} />
            </span>

            <div className="min-w-0">
              <p className="text-xs text-mute">{stat.label}</p>

              <p className="num text-xl font-bold text-f900">{stat.value}</p>

              <p className="flex items-center gap-1 text-xs font-semibold text-f700">
                {stat.description.startsWith("+") && (
                  <ArrowUp size={12} strokeWidth={3} />
                )}

                {stat.description}
              </p>
            </div>
          </motion.div>
        );
      })}
    </motion.div>
  );
}