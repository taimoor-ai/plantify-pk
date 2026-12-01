import { useMemo, useState } from "react";
import { Download, Plus, Search, Tags, Upload, X } from "lucide-react";
import { Badge, Btn, Card, PageHeader, PlantArt, rs } from "../ui";
import { Plant, plants as seed, stockOf } from "../data";

const cats = ["All Categories", "Indoor", "Outdoor", "Succulent", "Flowering"];

export default function Plants() {
  const [list, setList] = useState<Plant[]>(seed);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState(cats[0]);
  const [stock, setStock] = useState("All");
  const [adding, setAdding] = useState(false);
  const [err, setErr] = useState("");

  const shown = useMemo(
    () => list.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()) && (cat === cats[0] || p.category === cat) && (stock === "All" || stockOf(p.stock).label === stock)),
    [list, q, cat, stock]
  );
  const total = list.reduce((s, p) => s + p.stock, 0);
  const low = list.filter((p) => p.stock > 0 && p.stock < 10).reduce((s, p) => s + p.stock, 0);
  const out = list.filter((p) => p.stock === 0).length;

  function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = String(f.get("name")).trim(), price = Number(f.get("price")), n = Number(f.get("stock"));
    if (!name || !(price > 0) || !(n >= 0)) return setErr("Enter a name, a price above 0 and a stock of 0 or more.");
    setList([{ id: Date.now(), name, price, stock: n, category: String(f.get("cat")), kind: "round", hue: Math.round(Math.random() * 20 - 10) }, ...list]);
    setErr(""); setAdding(false);
  }

  const C = 2 * Math.PI * 52;
  const seg = (v: number) => (v / total) * C;
  const inS = total - low;

  return (
    <>
      <PageHeader crumb="Inventory / Plants" title="Plants & Inventory" sub="Manage your plant catalog and stock" action={<Btn onClick={() => setAdding(!adding)}>{adding ? <X size={16} /> : <Plus size={16} />}{adding ? "Cancel" : "Add Plant"}</Btn>} />

      {adding && (
        <Card className="mb-5 p-5">
          <form onSubmit={add} className="grid grid-cols-[2fr_1fr_1fr_1fr_auto] items-end gap-3">
            {[["name", "Plant name", "text"], ["price", "Price (Rs.)", "number"], ["stock", "Stock", "number"]].map(([n, l, t]) => (
              <label key={n} className="text-xs font-semibold text-mute">{l}
                <input name={n} type={t} min={0} className="mt-1 h-10 w-full rounded-xl border border-line px-3 text-sm font-normal text-ink" />
              </label>
            ))}
            <label className="text-xs font-semibold text-mute">Category
              <select name="cat" className="mt-1 h-10 w-full rounded-xl border border-line px-3 text-sm font-normal text-ink">{cats.slice(1).map((c) => <option key={c}>{c}</option>)}</select>
            </label>
            <Btn type="submit">Save</Btn>
            {err && <p role="alert" className="col-span-5 text-sm text-red-700">{err}</p>}
          </form>
        </Card>
      )}

      <div className="grid grid-cols-[1fr_300px] items-start gap-5">
        <div>
          <div className="mb-4 flex gap-3">
            <label className="relative flex-1">
              <Search size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-mute" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search plants…" className="h-10 w-full rounded-xl border border-line bg-white pr-3 pl-9 text-sm" />
            </label>
            <select aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value)} className="h-10 cursor-pointer rounded-xl border border-line bg-white px-3 text-sm">{cats.map((c) => <option key={c}>{c}</option>)}</select>
            <select aria-label="Stock" value={stock} onChange={(e) => setStock(e.target.value)} className="h-10 cursor-pointer rounded-xl border border-line bg-white px-3 text-sm">{["All", "In stock", "Low stock", "Out of stock"].map((c) => <option key={c}>{c}</option>)}</select>
          </div>
          {shown.length === 0 ? (
            <Card className="p-10 text-center text-mute">No plants match these filters. Clear the search or pick another category.</Card>
          ) : (
            <div className="grid grid-cols-4 gap-4">
              {shown.map((p) => {
                const s = stockOf(p.stock);
                return (
                  <Card key={p.id} className="overflow-hidden transition-shadow hover:shadow-md">
                    <div className="bg-f50 px-4 pt-3"><PlantArt kind={p.kind} hue={p.hue} className="mx-auto h-32" /></div>
                    <div className="p-3.5">
                      <p className="truncate font-semibold">{p.name}</p>
                      <p className="num text-sm text-mute">{rs(p.price)}</p>
                      <div className="mt-2 flex items-center justify-between"><Badge tone={s.tone}>{s.label}</Badge><span className="num text-xs text-mute">{p.stock} pcs</span></div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-5">
          <Card className="p-5">
            <h2 className="mb-3 text-base font-bold">Stock Overview</h2>
            <div className="relative mx-auto grid h-40 w-40 place-items-center">
              <svg viewBox="0 0 120 120" className="-rotate-90" aria-hidden>
                <circle cx="60" cy="60" r="52" fill="none" stroke="#fecaca" strokeWidth="12" />
                <circle cx="60" cy="60" r="52" fill="none" stroke="#f59e0b" strokeWidth="12" strokeDasharray={`${seg(low + inS)} ${C}`} />
                <circle cx="60" cy="60" r="52" fill="none" stroke="#1e9a56" strokeWidth="12" strokeDasharray={`${seg(inS)} ${C}`} />
              </svg>
              <p className="absolute text-center"><span className="num block text-3xl font-bold">{total.toLocaleString()}</span><span className="text-xs text-mute">Total plants</span></p>
            </div>
            <ul className="mt-4 space-y-2 text-sm">
              {[["bg-f600", "In stock", inS], ["bg-amber-500", "Low stock", low], ["bg-red-300", "Out of stock (SKUs)", out]].map(([c, l, v]) => (
                <li key={String(l)} className="flex items-center gap-2"><i className={`h-2.5 w-2.5 rounded-full ${c}`} />{l}<b className="num ml-auto">{Number(v).toLocaleString()}</b></li>
              ))}
            </ul>
          </Card>
          <Card className="space-y-2 p-5">
            <h2 className="mb-1 text-base font-bold">Quick Actions</h2>
            <Btn variant="ghost" className="w-full"><Upload size={16} />Import CSV</Btn>
            <Btn variant="ghost" className="w-full"><Download size={16} />Export Data</Btn>
            <Btn variant="ghost" className="w-full"><Tags size={16} />Manage Categories</Btn>
          </Card>
        </div>
      </div>
    </>
  );
}
