import { useEffect } from "react";
import { animate, motion, useMotionValue, useTransform } from "framer-motion";
import { ArrowUp, TrendingUp, ShoppingCart, Sprout, Wifi, type LucideIcon } from "lucide-react";

import { cx } from "../ui";
import { useStats } from "../hooks/useStats"; // adjust to where you put useStats.ts

/* ---------- Neumorphic tokens (base surface #e4ebe6) ---------- */
const raised = "shadow-[9px_9px_20px_#b8c4bc,-9px_-9px_20px_#ffffff]";
const raisedHover = "hover:shadow-[12px_12px_26px_#b0bdb5,-12px_-12px_26px_#ffffff]";

const toneColor: Record<string, string> = {
  green: "text-f600",
  amber: "text-amber-600",
  blue: "text-sky-600",
  red: "text-red-500",
};

const snappy = { type: "spring", stiffness: 420, damping: 32, mass: 0.8 } as const;

const containerVariants = { hidden: {}, visible: { transition: { staggerChildren: 0.09 } } };
const itemVariants = {
  hidden: { opacity: 0, y: 14 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.38, ease: "easeOut" as const } },
};
const cardHover = { y: -4, transition: { duration: 0.2, ease: "easeOut" as const } };

/** A stat value is either a number (counts up) or plain text (shown as is). */
export type StatCard = {
  id: string;
  icon: LucideIcon;
  label: string;
  value: number | string;
  prefix?: string; // e.g. "Rs. "
  description: string;
  tone: keyof typeof toneColor;
};

function Value({ value, prefix = "" }: { value: number | string; prefix?: string }) {
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => prefix + Math.round(v).toLocaleString());
  useEffect(() => {
    if (typeof value !== "number") return;
    const c = animate(mv, value, snappy);
    return () => c.stop();
  }, [value, mv]);
  return typeof value === "number" ? <motion.span>{text}</motion.span> : <>{value}</>;
}

const rs = (n: number) => `Rs. ${Math.round(n).toLocaleString()}`;

export default function StatsCards({ data }: { data?: StatCard[] }) {
  const { data: s, isPending, isError } = useStats();

  const live: StatCard[] = [
    {
      id: "sales",
      icon: TrendingUp,
      label: "Sales This Month",
      value: s?.sales.month.revenue ?? (isPending ? "…" : 0),
      prefix: "Rs. ",
      description: s ? `Today ${rs(s.sales.today.revenue)}` : isError ? "Could not load" : "Loading",
      tone: "green",
    },
    {
      id: "orders",
      icon: ShoppingCart,
      label: "Total Orders",
      value: s?.orders.total ?? (isPending ? "…" : 0),
      description: s ? `${s.orders.needsAction} waiting to confirm` : isError ? "Could not load" : "Loading",
      tone: "amber",
    },
    {
      id: "plants",
      icon: Sprout,
      label: "Plants in Stock",
      value: s ? s.catalog.inStock + s.catalog.lowStock : isPending ? "…" : 0,
      description: s ? `${s.catalog.lowStock} low, ${s.catalog.outOfStock} out` : isError ? "Could not load" : "Loading",
      tone: "green",
    },
    {
      // No irrigation endpoint in your routes yet, so this stays static.
      id: "irrigation",
      icon: Wifi,
      label: "Irrigation Status",
      value: "Online",
      description: "All systems OK",
      tone: "blue",
    },
  ];

  const cards = data ?? live;

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="grid grid-cols-4 gap-4 xl:gap-7" // always one row; cards shrink on narrower windows
    >
      {cards.map((stat) => {
        const Icon = stat.icon;
        return (
          <motion.div
            key={stat.id}
            variants={itemVariants}
            whileHover={cardHover}
            className={cx(
              "flex items-center gap-3 rounded-[28px] bg-[#e4ebe6] p-4 transition-shadow duration-200 xl:gap-4 xl:p-5",
              raised,
              raisedHover,
            )}
          >
            {/* Sunken icon well */}
            <span
              className={cx(
                "grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#e4ebe6] xl:h-[60px] xl:w-[60px]",
                "shadow-[inset_5px_5px_10px_#b8c4bc,inset_-5px_-5px_10px_#ffffff]",
                toneColor[stat.tone] ?? "text-f600",
              )}
            >
              <Icon className="h-5 w-5 xl:h-[26px] xl:w-[26px]" />
            </span>

            <div className="min-w-0">
              <p className="truncate text-xs text-mute">{stat.label}</p>
              <p className="num truncate text-lg font-bold text-f900 xl:text-xl">
                <Value value={stat.value} prefix={stat.prefix} />
              </p>
              <p className="flex items-center gap-1 truncate text-xs font-semibold text-f700">
                {stat.description.startsWith("+") && <ArrowUp size={12} strokeWidth={3} />}
                {stat.description}
              </p>
            </div>
          </motion.div>
        );
      })}
    </motion.div>
  );
}