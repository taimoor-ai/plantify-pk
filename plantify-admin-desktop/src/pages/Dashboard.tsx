import { useCan } from "../hooks/useCan";
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { AnimatePresence, MotionConfig, animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";

import { Badge, cx, rs } from "../ui";
import { lastMonth, Status, statusTone, thisMonth } from "../data/data";
import { orderApi, type OrderStatus } from "../types/orderApi";
import OrderModal, { orderNo, customer, total, day } from "../components/OrderModel";
import AnimatedSelect from "../components/AnimatedSelect";
import StatsCards from "../components/statsCard";

/* ---------- Neumorphic tokens (base surface #e4ebe6) ---------- */
const raised = "shadow-[9px_9px_20px_#b8c4bc,-9px_-9px_20px_#ffffff]";
const raisedSm = "shadow-[5px_5px_11px_#b8c4bc,-5px_-5px_11px_#ffffff]";
const raisedXs = "shadow-[3px_3px_6px_#b8c4bc,-3px_-3px_6px_#ffffff]";
const insetSm = "shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]";

// Hover lift: same neumorphic light source, slightly deeper
const lift =
  "transition-all duration-300 ease-out hover:-translate-y-0.5 hover:shadow-[12px_12px_26px_#b3bfb7,-11px_-11px_24px_#ffffff] motion-reduce:transition-none motion-reduce:hover:translate-y-0";

// Snappy timing: fast start, soft landing (expo-out)
const snap = [0.16, 1, 0.3, 1] as const;

const COMPARE = "#3b82f6"; // last-month line

// Animation Variants
const containerVariants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.05 } },
};

const itemVariants = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.28, ease: snap },
  },
};

// Same badge colours as the Orders page
const TONE: Record<OrderStatus, string> = {
  placed: "Pending", confirmed: "Confirmed", packed: "Confirmed", dispatched: "Dispatch",
  delivered: "Delivered", cancelled: "Cancelled", returned: "Cancelled",
};

function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx("flex min-h-0 flex-col rounded-2xl bg-[#e4ebe6] p-4", raised, lift, className)}>{children}</section>;
}

// Unscaled size of an element (ignores the stage transform)
function useSize(width: number, height: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width, height });
  useEffect(() => {
    const observer = new ResizeObserver(([e]) => {
      if (e.contentRect.width && e.contentRect.height) setSize(e.contentRect);
    });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}

// Fits a fixed design into the space left in the app window, times the user's zoom
const BASE_W = 1100;
const BASE_H = 820;
const ZOOM_KEY = "dashboard-zoom";

function useFit() {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ fit: 1, w: BASE_W, h: BASE_H });
  const [zoom, setZoom] = useState(() => {
    try {
      return Number(localStorage.getItem(ZOOM_KEY)) || 1;
    } catch {
      return 1;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(ZOOM_KEY, String(zoom));
    } catch {
      /* storage blocked: zoom just isn't remembered */
    }
  }, [zoom]);

  useEffect(() => {
    const el = ref.current!;
    const update = () => {
      const w = el.clientWidth; // excludes the scrollbar
      // 24px = bottom padding of the app layout
      const h = window.innerHeight - el.getBoundingClientRect().top - 24;
      const fit = Math.min(w / BASE_W, h / BASE_H);
      if (fit > 0) setBox({ fit, w, h });
    };
    const observer = new ResizeObserver(update);
    observer.observe(el);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  // width always fits the window (no sideways scroll); zooming in only makes the page taller
  const scale = box.fit * zoom;
  const width = box.w / scale;
  const grown = zoom > 1;
  const stage = { zoom: scale, width, ...(grown ? { minHeight: box.h / scale } : { height: box.h / scale }) };
  const step = (by: number) => setZoom((z) => Math.min(1.5, Math.max(0.8, Math.round((z + by) * 10) / 10)));
  return { ref, height: box.h, stage, grown, narrow: grown && width < 1000, zoom, step, reset: () => setZoom(1) };
}

function ZoomControl({ zoom, step, reset }: { zoom: number; step: (by: number) => void; reset: () => void }) {
  const button = cx(
    "h-9 cursor-pointer rounded-full bg-[#e4ebe6] text-sm font-bold text-f800 focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50 disabled:opacity-40",
    raisedXs,
  );
  return (
    <div className="flex items-center gap-2" role="group" aria-label="Zoom">
      <button type="button" aria-label="Zoom out" disabled={zoom <= 0.8} onClick={() => step(-0.1)} className={cx(button, "w-9")}>−</button>
      <button type="button" title="Reset zoom" onClick={reset} className={cx(button, "num w-16")}>{Math.round(zoom * 100)}%</button>
      <button type="button" aria-label="Zoom in" disabled={zoom >= 1.5} onClick={() => step(0.1)} className={cx(button, "w-9")}>+</button>
    </div>
  );
}

// Sample values: replace with API data
const TODAY = { value: 86.2, goal: 100, points: [1, 2, 8, 21, 42, 64, 86] };
const REGIONS: [string, number][] = [["Punjab", 46], ["Islamabad", 27], ["Sindh", 17], ["KPK", 7], ["Others", 3]];
const AI: [string, number][] = [["Plant care", 50], ["Orders", 26], ["Disease scan", 16], ["Other", 8]];

function Title({ children, sub }: { children: ReactNode; sub?: string }) {
  return (
    <div>
      <h2 className="text-[17px] font-bold tracking-tight text-f900">{children}</h2>
      {sub && <p className="text-[13px] text-mute">{sub}</p>}
    </div>
  );
}

function Bar({ pct }: { pct: number }) {
  return (
    <div className={cx("h-2.5 rounded-full bg-[#e4ebe6]", insetSm)}>
      <motion.div
        className="h-full rounded-full bg-f600"
        initial={{ width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 0.6, delay: 0.3, ease: snap }}
      />
    </div>
  );
}

function TodayPanel({ className }: { className?: string }) {
  // x runs 0-24h; each point is 3h apart
  const path = TODAY.points.map((v, i) => `${i ? "L" : "M"}${i * 3} ${100 - (v / 110) * 100}`).join(" ");
  return (
    <Panel className={className}>
      <Title sub="Sales so far">Today</Title>
      <p className="num mt-1 text-[32px] font-extrabold tracking-tight text-f900">
        Rs {TODAY.value}k
        <span className="ml-2 text-[13px] font-semibold text-f600">{Math.round((TODAY.value / TODAY.goal) * 100)}% of goal</span>
      </p>
      <div className={cx("mt-3 flex min-h-0 flex-1 flex-col rounded-xl p-3", insetSm)}>
        <div className="relative min-h-0 flex-1">
          <svg viewBox="0 0 24 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
            <line x1="0" x2="24" y1={100 - (TODAY.goal / 110) * 100} y2={100 - (TODAY.goal / 110) * 100} stroke="#d99a2b" vectorEffect="non-scaling-stroke" />
            <path d={`${path} L18 100 L0 100 Z`} fill="#1e9a56" fillOpacity=".14" />
            <motion.path
              d={path}
              fill="none"
              stroke="#1e9a56"
              strokeWidth="3"
              vectorEffect="non-scaling-stroke"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.4, delay: 0.25, ease: snap }}
            />
          </svg>
        </div>
        <div className="mt-1 flex justify-between text-xs text-mute">
          <span>12 am</span><span>6 am</span><span>12 pm</span><span>6 pm</span><span>12 am</span>
        </div>
      </div>
    </Panel>
  );
}

function CountUp({ value, suffix = "" }: { value: number; suffix?: string }) {
  const reduce = useReducedMotion();
  const count = useMotionValue(0);
  const text = useTransform(count, (v) => `${Math.round(v)}${suffix}`);

  useEffect(() => {
    if (reduce) {
      count.set(value);
      return;
    }
    const controls = animate(count, value, { duration: 0.8, delay: 0.3, ease: snap });
    return () => controls.stop();
  }, [value, reduce, count]);

  return <motion.span>{text}</motion.span>;
}

function OrderSkeleton() {
  return (
    <li aria-hidden="true" className={cx("relative flex items-center gap-4 overflow-hidden rounded-xl px-4 py-3", raisedXs)}>
      <span className="h-10 w-10 shrink-0 rounded-full bg-[#d3ddd6]" />
      <span className="flex-1 space-y-2">
        <span className="block h-3 w-1/3 rounded-full bg-[#d3ddd6]" />
        <span className="block h-2.5 w-1/4 rounded-full bg-[#d3ddd6]" />
      </span>
      <span className="h-3 w-16 rounded-full bg-[#d3ddd6]" />
      <span className="h-5 w-20 rounded-full bg-[#d3ddd6]" />
      <motion.span
        className="absolute inset-0 bg-gradient-to-r from-transparent via-white/60 to-transparent"
        initial={{ x: "-100%" }}
        animate={{ x: "100%" }}
        transition={{ duration: 1.2, repeat: Infinity, ease: "linear" }}
      />
    </li>
  );
}

function LinkButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileTap={{ scale: 0.96 }}
      className={cx(
        "flex cursor-pointer items-center gap-1.5 rounded-full bg-[#e4ebe6] px-3.5 py-1.5 text-[13px] font-semibold text-f700 transition-[color,box-shadow] hover:text-f600",
        "[&_svg]:transition-transform [&_svg]:duration-200 hover:[&_svg]:translate-x-0.5",
        raisedXs,
        "active:shadow-[inset_3px_3px_6px_#b8c4bc,inset_-3px_-3px_6px_#ffffff]",
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
      )}
    >
      {children}
    </motion.button>
  );
}

function Chart() {
  const [boxRef, { width: W, height }] = useSize(720, 260);
  const H = height - 30,
    P = 8,
    L = 40,
    max = 300;

  const reduce = useReducedMotion();
  const [hover, setHover] = useState<number | null>(null);

  const pt = (d: number[]) =>
    d.map(
      (v, i) =>
        [L + (i * (W - L - P)) / (d.length - 1), H - (v / max) * (H - 16) - 4] as const,
    );

  const line = (d: number[]) =>
    pt(d)
      .map(([x, y], i) => (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1))
      .join(" ");

  const a = pt(thisMonth);
  const b = pt(lastMonth);
  const last = a[a.length - 1];

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * W;
    const i = Math.round(((x - L) / (W - L - P)) * (a.length - 1));
    setHover(Math.min(a.length - 1, Math.max(0, i)));
  };

  const TIP = 156;
  const tipX = hover === null ? 0 : Math.min(W - TIP, Math.max(34, a[hover][0] - TIP / 2));

  return (
    <div ref={boxRef} className="relative h-full">
    <motion.svg
      viewBox={`0 0 ${W} ${H + 30}`}
      className="absolute inset-0 h-full w-full"
      role="img"
      aria-label="Sales this month versus last month, in thousands of rupees"
      onPointerMove={onMove}
      onPointerDown={onMove}
      onPointerLeave={() => setHover(null)}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: 0.1, ease: snap }}
    >
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1e9a56" stopOpacity=".28" />
          <stop offset="1" stopColor="#1e9a56" stopOpacity="0" />
        </linearGradient>
        <filter id="glow" x="-10%" y="-30%" width="120%" height="160%">
          <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#1e9a56" floodOpacity=".45" />
        </filter>
      </defs>

      {[0, 100, 200, 300].map((v) => {
        const y = H - (v / max) * (H - 16) - 4;
        return (
          <g key={v}>
            <line x1={L} x2={W - P} y1={y} y2={y} stroke="#d3ddd6" />
            <text x={0} y={y + 13} fontSize="12" fill="#5d6e63">
              {v}k
            </text>
          </g>
        );
      })}

      <motion.path
        d={line(thisMonth) + `L${W - P} ${H}L${L} ${H}Z`}
        fill="url(#g)"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.4, delay: 0.35, ease: snap }}
      />

      <motion.path
        d={line(lastMonth)}
        fill="none"
        stroke={COMPARE}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.3, delay: 0.2, ease: snap }}
      />

      <motion.path
        d={line(thisMonth)}
        fill="none"
        stroke="#1e9a56"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        filter="url(#glow)"
        initial={{ pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={reduce ? { duration: 0 } : { duration: 0.8, delay: 0.15, ease: snap }}
      />

      <motion.circle
        cx={last[0]}
        cy={last[1]}
        r="6"
        fill="#e4ebe6"
        stroke="#1e9a56"
        strokeWidth="3.5"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.2, delay: 0.8 }}
      />

      {["Week 1", "Week 2", "Week 3", "Week 4"].map((w, i) => (
        <text
          key={w}
          x={L + (i * (W - L - P)) / 3}
          y={H + 28}
          fontSize="12.5"
          fill="#5d6e63"
          textAnchor={i === 0 ? "start" : i === 3 ? "end" : "middle"}
        >
          {w}
        </text>
      ))}

      {/* Hover guide and tooltip */}
      <AnimatePresence>
        {hover !== null && (
          <motion.g
            pointerEvents="none"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <line x1={a[hover][0]} x2={a[hover][0]} y1={8} y2={H} stroke="#1e9a56" strokeOpacity=".35" />
            {b[hover] && <circle cx={b[hover][0]} cy={b[hover][1]} r="4" fill="#e4ebe6" stroke={COMPARE} strokeWidth="2" />}
            <circle cx={a[hover][0]} cy={a[hover][1]} r="5" fill="#e4ebe6" stroke="#1e9a56" strokeWidth="3" />
            <motion.g initial={{ x: tipX }} animate={{ x: tipX }} transition={{ duration: 0.18, ease: snap }}>
              <rect y="4" width={TIP} height="44" rx="10" fill="#ffffff" fillOpacity=".95" stroke="#c3cfc7" />
              <text x="10" y="22" fontSize="12.5" fontWeight="700" fill="#1e9a56">
                This month: {thisMonth[hover]}k
              </text>
              <text x="10" y="39" fontSize="12.5" fontWeight="700" fill={COMPARE}>
                Last month: {lastMonth[hover] ?? "-"}k
              </text>
            </motion.g>
          </motion.g>
        )}
      </AnimatePresence>
    </motion.svg>
    </div>
  );
}

export default function Dashboard({ go }: { go: (p: string) => void }) {
  const { me, canOpen } = useCan();
  const reduce = useReducedMotion();
  const view = useFit();
  const [openId, setOpenId] = useState<string | null>(null);
  const params = { page: "1", limit: "3" };
  const query = useQuery({
    queryKey: ["orders", "list", params],
    queryFn: () => orderApi.list(params),
    enabled: canOpen("orders"),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  const d = query.data;
  const recent: any[] = (Array.isArray(d) ? d : d?.items ?? d?.data ?? []).slice(0, 3);
  const emptyText = !canOpen("orders")
    ? "You do not have access to orders."
    : query.error
      ? query.error.message
      : "No orders yet.";
  return (
    <MotionConfig reducedMotion="user">
      <div>
      {/* outside the zoomed area, so the buttons never move */}
      <div className="flex justify-end px-5 pb-1">
        <ZoomControl zoom={view.zoom} step={view.step} reset={view.reset} />
      </div>
      <div ref={view.ref} className="w-full overflow-x-hidden overflow-y-auto antialiased" style={{ height: view.height, scrollbarGutter: "stable" }}>
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="flex flex-col gap-4 p-5"
          style={view.stage}
        >
          {/* Header */}
          <motion.header variants={itemVariants} className="relative z-10 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-[30px] font-extrabold tracking-tight text-f900">Welcome back{me?.name ? `, ${me.name}` : ""}</h1>
              <p className="text-mute">Here's what's happening with your nursery today.</p>
            </div>

            <div className="flex items-center gap-4">
            <AnimatedSelect
              options={["Last 30 Days", "Last 7 Days", "This Year"]}
              defaultValue="Last 30 Days"
              onChange={(value) => console.log(value)}
            />
            </div>
          </motion.header>

          {/* Statistics Cards */}
          <StatsCards />

          {/* Sales + Today */}
          <motion.div variants={itemVariants} className={cx(
              "grid grid-cols-12 gap-4",
              view.narrow ? "shrink-0 auto-rows-[300px]" : "grid-rows-[minmax(0,1fr)]",
              !view.narrow && (view.grown ? "h-[300px] shrink-0" : "min-h-0 flex-1"),
            )}>
            <Panel className={view.narrow ? "col-span-12" : "col-span-8"}>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[17px] font-bold tracking-tight text-f900">Sales Overview</h2>

                <div className="flex gap-4 text-[13px] text-mute">
                  <span className="flex items-center gap-1.5">
                    <i className="h-2.5 w-2.5 rounded-full bg-f600 shadow-[0_0_6px_rgba(30,154,86,.6)]" />
                    This Month
                  </span>
                  <span className="flex items-center gap-1.5">
                    <i className="h-2.5 w-2.5 rounded-full bg-[#3b82f6]" />
                    Last Month
                  </span>
                </div>
              </div>

              <div className={cx("min-h-0 flex-1 rounded-xl bg-[#e4ebe6] p-3", insetSm)}>
                <Chart />
              </div>
            </Panel>

            <TodayPanel className={view.narrow ? "col-span-12" : "col-span-4"} />
          </motion.div>

          {/* Orders, Regions, AI, Irrigation */}
          <motion.div variants={itemVariants} className={cx(
              "grid shrink-0 gap-4",
              view.narrow ? "auto-rows-[276px] grid-cols-2" : "h-[276px] grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))] grid-rows-[minmax(0,1fr)]",
            )}>
            <Panel>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[17px] font-bold tracking-tight text-f900">Recent Orders</h2>
                {canOpen("orders") && (
                <LinkButton onClick={() => go("orders")}>
                  View all <ArrowRight size={13} />
                </LinkButton>
                )}
              </div>

              <ul className="flex min-h-0 flex-1 flex-col justify-between gap-2" aria-busy={query.isLoading}>
                {query.isLoading && (
                  <>
                    <li className="sr-only">Loading orders…</li>
                    <OrderSkeleton />
                    <OrderSkeleton />
                    <OrderSkeleton />
                  </>
                )}
                {recent.map((o, index) => (
                  <motion.li
                    key={o._id}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.25, delay: 0.18 + index * 0.05, ease: snap }}
                  >
                    <motion.button
                      type="button"
                      onClick={() => setOpenId(o._id)}
                      aria-label={`Open order ${orderNo(o)}`}
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.99 }}
                      className={cx("flex w-full cursor-pointer items-center gap-3 rounded-xl bg-[#e4ebe6] px-3 py-1.5 text-left transition-colors hover:bg-[#e9efeb] focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50", raisedXs)}
                    >
                      <span className={cx("grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#e4ebe6] text-sm font-bold text-f800", insetSm)}>
                        {String(customer(o) ?? "?").charAt(0).toUpperCase()}
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-f900">{customer(o)}</span>
                        <span className="num block truncate text-xs text-mute">
                          {orderNo(o)} · {day(o.createdAt)}
                        </span>
                      </span>

                      <span className="num text-sm font-semibold whitespace-nowrap text-f900">{rs(total(o))}</span>

                      <span className="w-20 text-right capitalize">
                        {/* key on status: badge pops only when the status changes */}
                        <motion.span
                          key={o.status}
                          className="inline-block"
                          initial={{ opacity: 0, scale: 0.85 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ duration: 0.2, ease: snap }}
                        >
                          <Badge tone={statusTone[TONE[o.status as OrderStatus] as Status]}>{o.status}</Badge>
                        </motion.span>
                      </span>
                    </motion.button>
                  </motion.li>
                ))}
                {!query.isLoading && recent.length === 0 && (
                  <motion.li
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, ease: snap }}
                    className="py-8 text-center text-sm text-mute"
                  >
                    {emptyText}
                  </motion.li>
                )}
              </ul>
            </Panel>

            <Panel>
              <Title sub="Last 30 days">Revenue by region</Title>
              <ul className="mt-2 flex flex-1 flex-col justify-between">
                {REGIONS.map(([name, pct]) => (
                  <li key={name}>
                    <div className="mb-0.5 flex justify-between text-[13px]">
                      <span className="text-mute">{name}</span>
                      <span className="num font-bold text-f900">{pct}%</span>
                    </div>
                    <Bar pct={pct} />
                  </li>
                ))}
              </ul>
            </Panel>

            <Panel>
              <Title sub="Today">AI assistant</Title>
              <p className="num mt-1 text-[32px] font-extrabold tracking-tight text-f900">
                <CountUp value={1240} />
                <span className="ml-1.5 text-[13px] font-medium text-mute">requests</span>
              </p>
              <ul className="mt-2 flex flex-1 flex-col justify-end gap-1.5">
                {AI.map(([name, pct]) => (
                  <li key={name}>
                    <div className="mb-0.5 flex justify-between text-[13px]">
                      <span className="text-mute">{name}</span>
                      <span className="num font-bold text-f900">{pct}%</span>
                    </div>
                    <Bar pct={pct} />
                  </li>
                ))}
              </ul>
            </Panel>

            <div className="flex min-h-0 flex-col gap-4">
            <Panel className="flex-1 justify-between">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-[17px] font-bold tracking-tight text-f900">Irrigation</h2>
                {canOpen("irrigation") && (
                <LinkButton onClick={() => go("irrigation")}>
                  Details <ArrowRight size={13} />
                </LinkButton>
                )}
              </div>

              <div className="flex items-center gap-3">
                {/* Dial: raised bezel, sunken track, glowing progress arc */}
                <div className={cx("grid h-[84px] w-[84px] shrink-0 place-items-center rounded-full bg-[#e4ebe6]", raisedSm)}>
                  <div className={cx("relative grid h-[68px] w-[68px] place-items-center rounded-full bg-[#e4ebe6]", insetSm)}>
                    <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90 p-[5px]">
                      <circle cx="50" cy="50" r="42" fill="none" stroke="#d3ddd6" strokeWidth="9" />
                      <motion.circle
                        cx="50"
                        cy="50"
                        r="42"
                        fill="none"
                        stroke="#1e9a56"
                        strokeWidth="9"
                        strokeLinecap="round"
                        style={{ filter: "drop-shadow(0 0 3px rgba(30,154,86,.6))" }}
                        initial={{ pathLength: 0, opacity: 0 }}
                        animate={{ pathLength: 0.75, opacity: 1 }}
                        transition={reduce ? { duration: 0 } : { duration: 0.8, delay: 0.3, ease: snap }}
                      />
                    </svg>
                    <span className="num relative text-[17px] font-bold tracking-tight text-f900">
                      <CountUp value={75} suffix="%" />
                    </span>
                  </div>
                </div>

                <div>
                  <p className="num text-2xl font-bold text-f900">
                    <CountUp value={2} /> / 3
                  </p>
                  <p className="text-[13px] text-mute">Zones active</p>
                </div>
              </div>
            </Panel>

            {/* Promo */}
            <Panel className="shrink-0 !flex-row items-center justify-between gap-2 !bg-f100">
              <p className="text-[13px] leading-tight font-bold text-f900">Grow more.<br />Greener Pakistan.</p>
              <button
                type="button"
                onClick={() => go("plants")}
                className="shrink-0 cursor-pointer rounded-xl bg-f700 px-2.5 py-2 text-[13px] font-semibold whitespace-nowrap text-white shadow-[5px_5px_11px_#b3c4a4,-5px_-5px_11px_#f6fdea] transition-all hover:brightness-105 active:scale-[.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50"
              >
                Learn More
              </button>
            </Panel>
            </div>
          </motion.div>
        </motion.div>
        {openId && createPortal(<OrderModal id={openId} onClose={() => setOpenId(null)} />, document.body)}
      </div>
      </div>
    </MotionConfig>
  );
}