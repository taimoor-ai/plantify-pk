import { useCan } from "../hooks/useCan";
import { useEffect, useState, type PointerEvent, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { AnimatePresence, MotionConfig, animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";

import { Badge, PlantArt, cx, rs } from "../ui";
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
  return <section className={cx("rounded-[28px] bg-[#e4ebe6] p-6", raised, lift, className)}>{children}</section>;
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
    <li aria-hidden="true" className={cx("relative flex items-center gap-4 overflow-hidden rounded-2xl px-4 py-3", raisedXs)}>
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
        "flex cursor-pointer items-center gap-1.5 rounded-full bg-[#e4ebe6] px-3.5 py-1.5 text-xs font-semibold text-f700 transition-[color,box-shadow] hover:text-f600",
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
  const W = 620,
    H = 200,
    P = 8,
    max = 300;

  const reduce = useReducedMotion();
  const [hover, setHover] = useState<number | null>(null);

  const pt = (d: number[]) =>
    d.map(
      (v, i) =>
        [P + (i * (W - P * 2)) / (d.length - 1), H - (v / max) * (H - 16) - 4] as const,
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
    const i = Math.round(((x - P) / (W - P * 2)) * (a.length - 1));
    setHover(Math.min(a.length - 1, Math.max(0, i)));
  };

  const TIP = 132;
  const tipX = hover === null ? 0 : Math.min(W - TIP, Math.max(34, a[hover][0] - TIP / 2));

  return (
    <motion.svg
      viewBox={`0 0 ${W} ${H + 30}`}
      className="w-full"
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
            <line x1={P + 24} x2={W - P} y1={y} y2={y} stroke="#c3cfc7" strokeDasharray="3 5" />
            <text x={0} y={y + 13} fontSize="10" fill="#5d6e63">
              {v}k
            </text>
          </g>
        );
      })}

      <motion.path
        d={line(thisMonth) + `L${W - P} ${H}L${P} ${H}Z`}
        fill="url(#g)"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.4, delay: 0.35, ease: snap }}
      />

      <motion.path
        d={line(lastMonth)}
        fill="none"
        stroke="#9fb0a4"
        strokeWidth="2"
        strokeDasharray="4 5"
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
          x={P + (i * (W - P * 2)) / 3}
          y={H + 28}
          fontSize="11"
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
            {b[hover] && <circle cx={b[hover][0]} cy={b[hover][1]} r="4" fill="#e4ebe6" stroke="#9fb0a4" strokeWidth="2" />}
            <circle cx={a[hover][0]} cy={a[hover][1]} r="5" fill="#e4ebe6" stroke="#1e9a56" strokeWidth="3" />
            <motion.g initial={{ x: tipX }} animate={{ x: tipX }} transition={{ duration: 0.18, ease: snap }}>
              <rect y="4" width={TIP} height="44" rx="10" fill="#ffffff" fillOpacity=".95" stroke="#c3cfc7" />
              <text x="10" y="22" fontSize="11" fontWeight="700" fill="#1e9a56">
                This month: {thisMonth[hover]}k
              </text>
              <text x="10" y="39" fontSize="11" fill="#5d6e63">
                Last month: {lastMonth[hover] ?? "-"}k
              </text>
            </motion.g>
          </motion.g>
        )}
      </AnimatePresence>
    </motion.svg>
  );
}

export default function Dashboard({ go }: { go: (p: string) => void }) {
  const { me, canOpen } = useCan();
  const reduce = useReducedMotion();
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
      <div className="rounded-[36px] bg-[#e4ebe6] p-7">
        <motion.div variants={containerVariants} initial="hidden" animate="visible">
          {/* Header */}
          <motion.header variants={itemVariants} className="relative z-10 mb-7 flex items-end justify-between">
            <div>
              <h1 className="text-[26px] font-bold tracking-tight text-f900">Welcome back{me?.name ? `, ${me.name}` : ""}</h1>
              <p className="text-mute">Here's what's happening with your nursery today.</p>
            </div>

            <AnimatedSelect
              options={["Last 30 Days", "Last 7 Days", "This Year"]}
              defaultValue="Last 30 Days"
              onChange={(value) => console.log(value)}
            />
          </motion.header>

          {/* Statistics Cards */}
          <StatsCards />

          {/* Sales Overview and Irrigation Zones */}
          <motion.div variants={itemVariants} className="mt-7 mb-7 grid grid-cols-[1fr_340px] gap-7">
            <Panel>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-bold text-f900">Sales Overview</h2>

                <div className="flex gap-4 text-xs text-mute">
                  <span className="flex items-center gap-1.5">
                    <i className="h-2.5 w-2.5 rounded-full bg-f600 shadow-[0_0_6px_rgba(30,154,86,.6)]" />
                    This Month
                  </span>
                  <span className="flex items-center gap-1.5">
                    <i className="h-2.5 w-2.5 rounded-full bg-stone-400" />
                    Last Month
                  </span>
                </div>
              </div>

              <div className={cx("rounded-2xl bg-[#e4ebe6] p-3", insetSm)}>
                <Chart />
              </div>
            </Panel>

            <Panel>
              <div className="mb-5 flex items-center justify-between">
                <h2 className="text-base font-bold text-f900">Irrigation Zones</h2>
                {canOpen("irrigation") && (
                <LinkButton onClick={() => go("irrigation")}>
                  Details <ArrowRight size={13} />
                </LinkButton>
                )}
              </div>

              <div className="flex items-center gap-5">
                {/* Dial: raised bezel, sunken track, glowing progress arc */}
                <div className={cx("grid h-[116px] w-[116px] shrink-0 place-items-center rounded-full bg-[#e4ebe6]", raisedSm)}>
                  <div className={cx("relative grid h-[92px] w-[92px] place-items-center rounded-full bg-[#e4ebe6]", insetSm)}>
                    <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90 p-[7px]">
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
                    <span className="num relative text-xl font-bold text-f900">
                      <CountUp value={75} suffix="%" />
                    </span>
                  </div>
                </div>

                <div>
                  <p className="num text-3xl font-bold text-f900">
                    <CountUp value={2} /> / 3
                  </p>
                  <p className="mb-2 text-mute">Zones active</p>
                  <Badge>Auto mode on</Badge>
                </div>
              </div>
            </Panel>
          </motion.div>

          {/* Recent Orders and Promotional Card: reveals when scrolled into view */}
          <motion.div
            variants={itemVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
            className="grid grid-cols-[1fr_340px] gap-7"
          >
            <Panel>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-bold text-f900">Recent Orders</h2>
                {canOpen("orders") && (
                <LinkButton onClick={() => go("orders")}>
                  View all <ArrowRight size={13} />
                </LinkButton>
                )}
              </div>

              <ul className="space-y-3" aria-busy={query.isLoading}>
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
                      className={cx("flex w-full cursor-pointer items-center gap-4 rounded-2xl bg-[#e4ebe6] px-4 py-3 text-left transition-colors hover:bg-[#e9efeb] focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50", raisedXs)}
                    >
                      <span className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#e4ebe6] text-sm font-bold text-f800", insetSm)}>
                        {String(customer(o) ?? "?").charAt(0).toUpperCase()}
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-f900">{customer(o)}</span>
                        <span className="num block text-xs text-mute">
                          {orderNo(o)} · {day(o.createdAt)}
                        </span>
                      </span>

                      <span className="num font-semibold text-f900">{rs(total(o))}</span>

                      <span className="w-28 text-right capitalize">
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

            {/* Promo: raised plate with a soft green wash */}
            <Panel className="group flex flex-col justify-between overflow-hidden !bg-gradient-to-br !from-[#eaf5dc] !to-[#d6ecc0] text-f900">
              <div>
                <p className="text-xl leading-tight font-bold">
                  Grow more.
                  <br />
                  Greener Pakistan.
                </p>
                <p className="mt-2 text-sm text-f900/80">
                  Together we can make Pakistan greener and healthier.
                </p>
              </div>

              <div className="mt-6 flex items-end justify-between">
                <button
                  type="button"
                  onClick={() => go("plants")}
                  className={cx(
                    "inline-flex min-h-10 cursor-pointer items-center justify-center rounded-2xl bg-gradient-to-br from-[#2fb96d] to-[#1e9a56] px-5 text-sm font-semibold text-white transition-all",
                    "shadow-[5px_5px_11px_#b3c4a4,-5px_-5px_11px_#f6fdea]",
                    "hover:brightness-105 active:scale-[.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
                  )}
                >
                  Learn More
                </button>

                <div className="origin-bottom transition-transform duration-300 ease-out group-hover:scale-105 motion-reduce:transition-none">
                  <PlantArt kind="round" hue={15} className="h-24" />
                </div>
              </div>
            </Panel>
          </motion.div>
        </motion.div>
        {openId && <OrderModal id={openId} onClose={() => setOpenId(null)} />}
      </div>
    </MotionConfig>
  );
}