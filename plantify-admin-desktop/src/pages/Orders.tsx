import { useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  FilePlus2,
  MoreHorizontal,
  QrCode,
  ReceiptText,
  ShoppingCart,
  Sprout,
} from "lucide-react";
import { Badge, PageHeader, cx, rs } from "../ui";
import { orders, Status, statusTone } from "../data/data";
import StatsCards from "../components/statsCard";
import AnimatedSelect from "../components/AnimatedSelect";

const tabs: ("All Orders" | Status)[] = [
  "All Orders",
  "Confirmed",
  "Pending",
  "Dispatch",
  "Delivered",
  "Cancelled",
];

/* ---------- Neumorphic tokens (base surface #e4ebe6) ---------- */
const raised = "shadow-[9px_9px_20px_#b8c4bc,-9px_-9px_20px_#ffffff]";
const raisedSm = "shadow-[5px_5px_11px_#b8c4bc,-5px_-5px_11px_#ffffff]";
const raisedXs = "shadow-[3px_3px_6px_#b8c4bc,-3px_-3px_6px_#ffffff]";
const inset = "shadow-[inset_6px_6px_12px_#b8c4bc,inset_-6px_-6px_12px_#ffffff]";
const insetSm = "shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]";

function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx("rounded-[28px] bg-[#e4ebe6] p-6", raised, className)}>{children}</section>;
}

function NeuButton({
  children,
  onClick,
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#e4ebe6] px-5 text-sm font-semibold text-f800 transition-all duration-150",
        raisedSm,
        "hover:text-f600 active:scale-[.98] active:shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]",
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
        className,
      )}
    >
      {children}
    </button>
  );
}

export default function Orders() {
  const [tab, setTab] = useState<(typeof tabs)[number]>("All Orders");
  const rows = tab === "All Orders" ? orders : orders.filter((o) => o.status === tab);

  return (
    <div className="rounded-[36px] bg-[#e4ebe6] p-7">
      <PageHeader
        crumb="Orders / All Orders"
        title="Orders & Sales"
        sub="Manage orders, quotations and sales"
        action={
          <AnimatedSelect
            options={["last 30 days", "last 7 days", "last 24 hours"]}
            defaultValue="last 30 days"
          />
        }
      />

      <StatsCards />

      <div className="mt-7 grid grid-cols-[1fr_290px] items-start gap-7">
        <Panel className="!p-5">
          {/* Tabs: sunken track, raised sliding pill */}
          <div
            role="tablist"
            className={cx("mb-5 flex gap-1 overflow-x-auto rounded-[22px] bg-[#e4ebe6] p-1.5", inset)}
          >
            {tabs.map((t) => (
              <button
                key={t}
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={cx(
                  "relative shrink-0 cursor-pointer rounded-2xl px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
                  tab === t ? "text-f700" : "text-mute hover:text-f800",
                )}
              >
                {tab === t && (
                  <motion.span
                    layoutId="neu-orders-tab"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    aria-hidden
                    className={cx("absolute inset-0 rounded-2xl bg-[#e4ebe6]", raisedSm)}
                  />
                )}
                <span className="relative">{t}</span>
              </button>
            ))}
          </div>

          <table className="w-full text-left">
            <thead>
              <tr className="text-xs tracking-wide text-mute uppercase">
                {["Order #", "Customer", "Amount", "Status", "Date", ""].map((h, i) => (
                  <th key={h || i} className="px-4 py-3 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#cdd8d0]">
              {rows.map((o) => (
                <tr key={o.id} className="transition-colors hover:bg-white/40">
                  <td className="num px-4 py-3.5 font-semibold text-f900">{o.id}</td>
                  <td className="px-4 text-f900">{o.customer}</td>
                  <td className="num px-4 text-f900">{rs(o.amount)}</td>
                  <td className="px-4">
                    <Badge tone={statusTone[o.status]}>{o.status}</Badge>
                  </td>
                  <td className="num px-4 text-mute">{o.date}</td>
                  <td className="px-3">
                    <button
                      aria-label={`Actions for ${o.id}`}
                      className={cx(
                        "grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-[#e4ebe6] text-mute transition-all hover:text-f700",
                        raisedXs,
                        "active:shadow-[inset_3px_3px_6px_#b8c4bc,inset_-3px_-3px_6px_#ffffff]",
                        "focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
                      )}
                    >
                      <MoreHorizontal size={16} />
                    </button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-mute">
                    <span
                      className={cx(
                        "inline-block rounded-2xl bg-[#e4ebe6] px-6 py-4",
                        insetSm,
                      )}
                    >
                      No {tab.toLowerCase()} orders right now.
                    </span>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Panel>

        <div className="space-y-7">
          <Panel className="space-y-4">
            <h2 className="text-base font-bold text-f900">Quick Actions</h2>
            <NeuButton className="w-full justify-start">
              <FilePlus2 size={16} className="text-f600" />
              Create Quotation
            </NeuButton>
            <NeuButton className="w-full justify-start">
              <ShoppingCart size={16} className="text-f600" />
              New Order
            </NeuButton>
            <NeuButton className="w-full justify-start">
              <ReceiptText size={16} className="text-f600" />
              POS Billing
            </NeuButton>
          </Panel>

          {/* Smart Billing: sunken card with a raised QR badge */}
          <div className={cx("rounded-[28px] bg-[#e4ebe6] p-6", inset)}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-bold text-f900">Smart Billing</p>
                <p className="mt-1 text-sm text-mute">Generate QR bills &amp; plant care tips.</p>
              </div>
              <span
                className={cx(
                  "relative grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-[#e4ebe6] text-f800",
                  raisedSm,
                )}
              >
                <QrCode size={28} />
                <Sprout size={15} className="absolute -top-1.5 -right-1.5 text-f600" />
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}