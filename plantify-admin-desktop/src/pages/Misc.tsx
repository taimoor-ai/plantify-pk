import type { ReactNode } from "react";
import { Hammer } from "lucide-react";
import { PageHeader, cx, rs } from "../ui";
import { customers } from "../data/data";

/* ---------- Neumorphic tokens (base surface #e4ebe6) ---------- */
const raised = "shadow-[9px_9px_20px_#b8c4bc,-9px_-9px_20px_#ffffff]";
const raisedSm = "shadow-[5px_5px_11px_#b8c4bc,-5px_-5px_11px_#ffffff]";
const inset = "shadow-[inset_6px_6px_12px_#b8c4bc,inset_-6px_-6px_12px_#ffffff]";
const insetSm = "shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]";

function Shell({ children }: { children: ReactNode }) {
  return <div className="rounded-[36px] bg-[#e4ebe6] p-7">{children}</div>;
}

function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx("rounded-[28px] bg-[#e4ebe6] p-6", raised, className)}>{children}</section>;
}

export function Customers() {
  return (
    <Shell>
      <PageHeader crumb="Customers" title="Customers" sub="People who buy from your nursery" />
      <Panel className="!p-5">
        <table className="w-full text-left">
          <thead>
            <tr className="text-xs tracking-wide text-mute uppercase">
              {["Name", "City", "Orders", "Total spent"].map((h) => (
                <th key={h} className="px-4 py-3 font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#cdd8d0]">
            {customers.map((c) => (
              <tr key={c.name} className="transition-colors hover:bg-white/40">
                <td className="px-4 py-3.5">
                  <span className="flex items-center gap-3">
                    <span
                      className={cx(
                        "grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#e4ebe6] text-sm font-bold text-f800",
                        insetSm,
                      )}
                    >
                      {c.name[0]}
                    </span>
                    <span className="font-semibold text-f900">{c.name}</span>
                  </span>
                </td>
                <td className="px-4 text-f900">{c.city}</td>
                <td className="num px-4 text-f900">{c.orders}</td>
                <td className="num px-4 font-semibold text-f900">{rs(c.spent)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </Shell>
  );
}

export function Soon({ title }: { title: string }) {
  return (
    <Shell>
      <PageHeader crumb={title} title={title} sub="Not part of this design pass yet" />
      <div className={cx("grid place-items-center gap-4 rounded-[28px] bg-[#e4ebe6] px-6 py-20 text-center text-mute", inset)}>
        <span className={cx("grid h-16 w-16 place-items-center rounded-full bg-[#e4ebe6] text-f600", raisedSm)}>
          <Hammer size={26} />
        </span>
        <p>{title} screen is next on the build list.</p>
      </div>
    </Shell>
  );
}