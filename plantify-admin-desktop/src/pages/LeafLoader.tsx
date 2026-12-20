import { useId } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cx } from "../ui";

interface LeafLoaderProps {
  /** Leaf size in px */
  size?: number;
  /** Text under the leaf */
  label?: string;
  /** Cover the whole screen (use while the app boots or after login) */
  fullscreen?: boolean;
  /** Raised neumorphic disc behind the leaf */
  plate?: boolean;
  className?: string;
}

// Leaf outline and the midrib that sits over the water
const LEAF = "M20 80 C 10 40, 40 10, 88 12 C 90 60, 60 90, 20 80 Z";
const RIB = "M20 80 Q 45 52 80 20";
// Wave one period = 50 units wide, 4 periods so it can slide by 50 and loop without a jump
const WAVE =
  "M0 10 Q 12.5 2 25 10 T 50 10 T 75 10 T 100 10 T 125 10 T 150 10 T 175 10 T 200 10 V 140 H 0 Z";

/**
 * Plantify loader: a leaf that fills with green water, level rising from the bottom,
 * then fades and starts again (like the Overleaf loader, in the Plantify green).
 */
export default function LeafLoader({
  size = 96,
  label = "Loading…",
  fullscreen = false,
  plate = true,
  className,
}: LeafLoaderProps) {
  const id = useId().replace(/:/g, "");
  const still = useReducedMotion(); // no movement for people who turned animations off

  const leaf = (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      aria-hidden
      className="overflow-visible"
    >
      <defs>
        <clipPath id={`leaf-${id}`}>
          <path d={LEAF} />
        </clipPath>
        <linearGradient id={`water-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2fb96d" />
          <stop offset="1" stopColor="#167a43" />
        </linearGradient>
      </defs>

      {/* Empty leaf */}
      <path d={LEAF} fill="rgba(30,154,86,.10)" />

      {/* Water, clipped to the leaf */}
      <g clipPath={`url(#leaf-${id})`}>
        <motion.g
          initial={{ y: still ? 44 : 100, opacity: 1 }}
          animate={
            still
              ? { y: 44, opacity: 1 }
              : { y: [100, -6, -6, 100], opacity: [1, 1, 0, 0] }
          }
          transition={
            still
              ? undefined
              : {
                  duration: 3.2,
                  times: [0, 0.72, 0.9, 1],
                  ease: ["easeInOut", "linear", "linear"],
                  repeat: Infinity,
                }
          }
        >
          {/* back wave: lighter, slower, opposite direction */}
          <motion.path
            d={WAVE}
            fill="#6fcf97"
            opacity={0.65}
            initial={{ x: -50 }}
            animate={still ? { x: -25 } : { x: [-50, 0] }}
            transition={still ? undefined : { duration: 1.9, ease: "linear", repeat: Infinity }}
          />
          {/* front wave */}
          <motion.path
            d={WAVE}
            fill={`url(#water-${id})`}
            initial={{ x: 0 }}
            animate={still ? { x: 0 } : { x: [0, -50] }}
            transition={still ? undefined : { duration: 1.3, ease: "linear", repeat: Infinity }}
          />
        </motion.g>

        {/* midrib, light line over the water */}
        <path d={RIB} fill="none" stroke="#e4ebe6" strokeOpacity={0.75} strokeWidth="2" strokeLinecap="round" />
      </g>

      {/* Outline and stem */}
      <path d={LEAF} fill="none" stroke="#1e9a56" strokeWidth="3" strokeLinejoin="round" />
      <path d="M20 80 L 9 93" fill="none" stroke="#1e9a56" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );

  const content = (
    <div
      role="status"
      aria-live="polite"
      className={cx("flex flex-col items-center gap-5", className)}
    >
      {plate ? (
        <div
          className="grid place-items-center rounded-full bg-[#e4ebe6] shadow-[9px_9px_20px_#b8c4bc,-9px_-9px_20px_#ffffff]"
          style={{ width: size * 1.75, height: size * 1.75 }}
        >
          <div
            className="grid place-items-center rounded-full bg-[#e4ebe6] shadow-[inset_6px_6px_12px_#b8c4bc,inset_-6px_-6px_12px_#ffffff]"
            style={{ width: size * 1.4, height: size * 1.4 }}
          >
            {leaf}
          </div>
        </div>
      ) : (
        leaf
      )}
      <p className="text-sm font-semibold tracking-wide text-f800">{label}</p>
    </div>
  );

  if (!fullscreen) return content;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#e4ebe6]">{content}</div>
  );
}