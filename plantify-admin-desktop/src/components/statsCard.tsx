
import { motion } from "framer-motion";
import {
  ArrowUp,
  TrendingUp,
  ShoppingCart,
  Sprout,
  Wifi,
} from "lucide-react";

import { IconTile } from "../ui";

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
      className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      {data.map((stat) => {
        const Icon = stat.icon;

        return (
          <motion.div
            key={stat.id}
            variants={itemVariants}
            whileHover={cardHover}
            className="flex items-center gap-4 rounded-2xl border border-line bg-white p-5 shadow-card"
          >
            <IconTile tone={stat.tone}>
              <Icon size={30} />
            </IconTile>

            <div className="min-w-0">
              <p className="text-xs text-mute">
                {stat.label}
              </p>

              <p className="num text-xl font-bold">
                {stat.value}
              </p>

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
