import { useState } from "react";
import { Clock, FilePlus2, MoreHorizontal, QrCode, ReceiptText, ShoppingCart, TrendingUp, Wallet, Sprout } from "lucide-react";
import { Badge, Btn, Card, IconTile, PageHeader, rs } from "../ui";
import { orders, Status, statusTone } from "../data";

const tabs: ("All Orders" | Status)[] = ["All Orders", "Confirmed", "Pending", "Dispatch", "Delivered", "Cancelled"];

export default function Orders() {
  const [tab, setTab] = useState<(typeof tabs)[number]>("All Orders");
  const rows = tab === "All Orders" ? orders : orders.filter((o) => o.status === tab);
  return (
    <>
      <PageHeader crumb="Orders / All Orders" title="Orders & Sales" sub="Manage orders, quotations and sales" action={<select aria-label="Date range" className="h-10 cursor-pointer rounded-xl border border-line bg-white px-3 text-sm font-medium"><option>Last 30 Days</option><option>Last 7 Days</option></select>} />

      <Card className="mb-5 grid grid-cols-4 divide-x divide-line">
        {[
          { i: <ShoppingCart size={20} />, t: "amber" as const, l: "Total Orders", v: "1,248", d: "+8.2%" },
          { i: <TrendingUp size={20} />, t: "green" as const, l: "Total Revenue", v: "Rs. 482,750", d: "+12.5%" },
          { i: <Wallet size={20} />, t: "blue" as const, l: "Avg. Order Value", v: "Rs. 387", d: "+4.1%" },
          { i: <Clock size={20} />, t: "amber" as const, l: "Pending Orders", v: "124", d: "" },
        ].map((s) => (
          <div key={s.l} className="flex items-center gap-4 p-5">
            <IconTile tone={s.t}>{s.i}</IconTile>
            <div><p className="text-xs text-mute">{s.l}</p><p className="num text-xl font-bold">{s.v}</p>{s.d && <p className="text-xs font-semibold text-f700">{s.d}</p>}</div>
          </div>
        ))}
      </Card>

      <div className="grid grid-cols-[1fr_290px] items-start gap-5">
        <Card>
          <div role="tablist" className="flex gap-1 border-b border-line px-4 pt-3">
            {tabs.map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`-mb-px cursor-pointer border-b-2 px-3 pb-3 text-sm font-medium transition-colors ${tab === t ? "border-f600 text-f800" : "border-transparent text-mute hover:text-ink"}`}>{t}</button>
            ))}
          </div>
          <table className="w-full text-left">
            <thead><tr className="text-xs text-mute">{["Order #", "Customer", "Amount", "Status", "Date", ""].map((h) => <th key={h} className="px-5 py-3 font-semibold">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {rows.map((o) => (
                <tr key={o.id} className="hover:bg-f50">
                  <td className="num px-5 py-3.5 font-semibold">{o.id}</td>
                  <td className="px-5">{o.customer}</td>
                  <td className="num px-5">{rs(o.amount)}</td>
                  <td className="px-5"><Badge tone={statusTone[o.status]}>{o.status}</Badge></td>
                  <td className="num px-5 text-mute">{o.date}</td>
                  <td className="px-3"><button aria-label={`Actions for ${o.id}`} className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg hover:bg-white"><MoreHorizontal size={16} /></button></td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={6} className="px-5 py-10 text-center text-mute">No {tab.toLowerCase()} orders right now.</td></tr>}
            </tbody>
          </table>
        </Card>
        <div className="space-y-5">
          <Card className="space-y-2 p-5">
            <h2 className="mb-1 text-base font-bold">Quick Actions</h2>
            <Btn variant="ghost" className="w-full"><FilePlus2 size={16} />Create Quotation</Btn>
            <Btn variant="ghost" className="w-full"><ShoppingCart size={16} />New Order</Btn>
            <Btn variant="ghost" className="w-full"><ReceiptText size={16} />POS Billing</Btn>
          </Card>
          <Card className="!bg-f50 p-5">
            <div className="flex items-start justify-between"><div><p className="font-bold">Smart Billing</p><p className="mt-1 text-sm text-mute">Generate QR bills &amp; plant care tips.</p></div><span className="relative"><QrCode size={34} className="text-f800" /><Sprout size={16} className="absolute -top-2 -right-2 text-f600" /></span></div>
          </Card>
        </div>
      </div>
    </>
  );
}
