import { ArrowRight, ShoppingCart, Sprout, TrendingUp, Wifi, Droplets } from "lucide-react";
import { Badge, Btn, Card, IconTile, PlantArt, rs } from "../ui";
import { lastMonth, orders, statusTone, thisMonth } from "../data";

function Chart() {
  const W = 620, H = 200, P = 8, max = 300;
  const pt = (d: number[]) => d.map((v, i) => [P + (i * (W - P * 2)) / (d.length - 1), H - (v / max) * (H - 16) - 4] as const);
  const line = (d: number[]) => pt(d).map(([x, y], i) => (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1)).join(" ");
  const a = pt(thisMonth);
  const last = a[a.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H + 24}`} className="w-full" role="img" aria-label="Sales this month versus last month, in thousands of rupees">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1e9a56" stopOpacity=".22" />
          <stop offset="1" stopColor="#1e9a56" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0, 100, 200, 300].map((v) => {
        const y = H - (v / max) * (H - 16) - 4;
        return (
          <g key={v}>
            <line x1={P} x2={W - P} y1={y} y2={y} stroke="#e2e8e2" strokeDasharray="3 5" />
            <text x={0} y={y + 13} fontSize="10" fill="#5d6e63">{v}k</text>
          </g>
        );
      })}
      <path d={line(thisMonth) + `L${W - P} ${H}L${P} ${H}Z`} fill="url(#g)" />
      <path d={line(lastMonth)} fill="none" stroke="#9fb0a4" strokeWidth="2" strokeDasharray="4 5" />
      <path d={line(thisMonth)} fill="none" stroke="#1e9a56" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r="5" fill="#fff" stroke="#1e9a56" strokeWidth="3" />
      {["Week 1", "Week 2", "Week 3", "Week 4"].map((w, i) => (
        <text key={w} x={P + (i * (W - P * 2)) / 3} y={H + 20} fontSize="11" fill="#5d6e63" textAnchor={i === 0 ? "start" : i === 3 ? "end" : "middle"}>{w}</text>
      ))}
    </svg>
  );
}

export default function Dashboard({ go }: { go: (p: string) => void }) {
  return (
    <>
      <header className="mb-5 flex items-end justify-between">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight">Welcome back, Taimoor</h1>
          <p className="text-mute">Here's what's happening with your nursery today.</p>
        </div>
        <select aria-label="Date range" className="h-10 cursor-pointer rounded-xl border border-line bg-white px-3 text-sm font-medium">
          <option>Last 30 Days</option><option>Last 7 Days</option><option>This Year</option>
        </select>
      </header>

      <Card className="mb-5 grid grid-cols-4 divide-x divide-line">
        {[
          { i: <TrendingUp size={20} />, l: "Total Sales", v: "Rs. 482,750", d: "+12.5%", t: "green" as const },
          { i: <ShoppingCart size={20} />, l: "Total Orders", v: "1,248", d: "+8.2%", t: "amber" as const },
          { i: <Sprout size={20} />, l: "Plants in Stock", v: "3,750", d: "+3.1%", t: "green" as const },
          { i: <Wifi size={20} />, l: "Irrigation Status", v: "Online", d: "All systems OK", t: "blue" as const },
        ].map((s) => (
          <div key={s.l} className="flex items-center gap-4 p-5">
            <IconTile tone={s.t}>{s.i}</IconTile>
            <div>
              <p className="text-xs text-mute">{s.l}</p>
              <p className="num text-xl font-bold">{s.v}</p>
              <p className="text-xs font-semibold text-f700">{s.d}</p>
            </div>
          </div>
        ))}
      </Card>

      <div className="mb-5 grid grid-cols-[1fr_340px] gap-5">
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold">Sales Overview</h2>
            <div className="flex gap-4 text-xs text-mute">
              <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-f600" />This Month</span>
              <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-stone-400" />Last Month</span>
            </div>
          </div>
          <Chart />
        </Card>
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold">Irrigation Zones</h2>
            <button onClick={() => go("irrigation")} className="flex cursor-pointer items-center gap-1 text-xs font-semibold text-f700 hover:underline">View details <ArrowRight size={13} /></button>
          </div>
          <div className="flex items-center gap-5">
            <div className="relative grid h-28 w-28 place-items-center">
              <svg viewBox="0 0 100 100" className="-rotate-90"><circle cx="50" cy="50" r="42" fill="none" stroke="#e3f3e8" strokeWidth="10" /><circle cx="50" cy="50" r="42" fill="none" stroke="#1e9a56" strokeWidth="10" strokeLinecap="round" strokeDasharray="198 264" /></svg>
              <p className="absolute text-center"><span className="num text-2xl font-bold">75%</span></p>
            </div>
            <div>
              <p className="num text-3xl font-bold">2 / 3</p>
              <p className="text-mute">Zones active</p>
              <Badge>Auto mode on</Badge>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-[1fr_340px] gap-5">
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold">Recent Orders</h2>
            <button onClick={() => go("orders")} className="flex cursor-pointer items-center gap-1 text-xs font-semibold text-f700 hover:underline">View all <ArrowRight size={13} /></button>
          </div>
          <ul className="divide-y divide-line">
            {orders.slice(0, 3).map((o) => (
              <li key={o.id} className="flex items-center gap-4 py-3">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-f100 text-sm font-bold text-f800">{o.customer[0]}</span>
                <div className="flex-1"><p className="font-semibold">{o.customer}</p><p className="num text-xs text-mute">{o.id} · {o.date}</p></div>
                <p className="num font-semibold">{rs(o.amount)}</p>
                <span className="w-24 text-right"><Badge tone={statusTone[o.status]}>{o.status}</Badge></span>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="flex flex-col justify-between overflow-hidden !border-f900 !bg-f900 p-5 text-white">
          <div>
            <p className="text-xl leading-tight font-bold">Grow more.<br />Greener Pakistan.</p>
            <p className="mt-2 text-sm text-white/75">Together we can make Pakistan greener and healthier.</p>
          </div>
          <div className="flex items-end justify-between">
            <Btn className="bg-white !text-f900 hover:bg-f100" onClick={() => go("plants")}>Browse plants</Btn>
            <PlantArt kind="round" hue={15} className="h-24" />
          </div>
        </Card>
      </div>
    </>
  );
}
