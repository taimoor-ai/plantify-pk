import { useState } from "react";
import { Camera, Clock, Droplet, Droplets, Play, Square, Thermometer, Wifi, RefreshCw } from "lucide-react";
import { Btn, Card, IconTile, PageHeader, PlantArt, Toggle, cx } from "../ui";
import { zones as seed, Zone } from "../data/data";

export default function Irrigation() {
  const [auto, setAuto] = useState(true);
  const [zones, setZones] = useState<Zone[]>(seed);
  const [log, setLog] = useState([{ t: "Zone 1 · Watering completed", a: "2 mins ago" }, { t: "Zone 2 · Manual stop", a: "15 mins ago" }]);

  const set = (id: number, state: Zone["state"], msg: string) => {
    setZones(zones.map((z) => (z.id === id ? { ...z, state } : z)));
    const z = zones.find((x) => x.id === id)!;
    setLog([{ t: `${z.name} · ${msg}`, a: "just now" }, ...log].slice(0, 5));
  };
  const dot = { Active: "bg-f600", Idle: "bg-stone-400", Offline: "bg-red-500" };

  return (
    <>
      <PageHeader crumb="Smart Irrigation / Dashboard" title="Irrigation Dashboard" sub="Monitor and control your smart watering system"
        action={<div className="flex items-center gap-3 rounded-xl border border-line bg-white py-1.5 pr-2 pl-4 text-sm font-semibold">Auto Mode <Toggle on={auto} onChange={setAuto} label="Auto mode" /></div>} />

      <Card className="mb-5 grid grid-cols-4 divide-x divide-line">
        {[
          { i: <Droplet size={20} />, t: "blue" as const, l: "Water Usage", v: "48 L", d: "↓ 12% vs yesterday" },
          { i: <Thermometer size={20} />, t: "red" as const, l: "Soil Moisture", v: "68%", d: "Optimal" },
          { i: <Wifi size={20} />, t: "green" as const, l: "Device Status", v: "Online", d: "All systems OK" },
          { i: <Clock size={20} />, t: "amber" as const, l: "Next Watering", v: "in 2h 30m", d: "Zone 1" },
        ].map((s) => (
          <div key={s.l} className="flex items-center gap-4 p-5">
            <IconTile tone={s.t}>{s.i}</IconTile>
            <div><p className="text-xs text-mute">{s.l}</p><p className="num text-xl font-bold">{s.v}</p><p className="text-xs text-mute">{s.d}</p></div>
          </div>
        ))}
      </Card>

      <div className="grid grid-cols-[1fr_1fr] gap-5">
        <Card className="p-5">
          <h2 className="mb-4 text-base font-bold">Zones Control</h2>
          <div className="grid grid-cols-3 gap-3">
            {zones.map((z) => (
              <div key={z.id} className="rounded-2xl border border-line p-3 text-center">
                <p className="font-semibold">{z.name}</p><p className="text-xs text-mute">{z.area}</p>
                <PlantArt kind={z.kind} className="mx-auto my-2 h-20 rounded-xl bg-f50" />
                <p className="mb-3 flex items-center justify-center gap-1.5 text-xs font-medium"><i className={cx("h-2 w-2 rounded-full", dot[z.state])} />{z.state}</p>
                {z.state === "Active" && <Btn variant="danger" className="w-full" onClick={() => set(z.id, "Idle", "Manual stop")}><Square size={14} />Stop</Btn>}
                {z.state === "Idle" && <Btn className="w-full" onClick={() => set(z.id, "Active", "Watering started")}><Play size={14} />Start</Btn>}
                {z.state === "Offline" && <Btn variant="ghost" className="w-full" onClick={() => set(z.id, "Idle", "Reconnected")}><RefreshCw size={14} />Check</Btn>}
              </div>
            ))}
          </div>
        </Card>
        <div className="space-y-5">
          <Card className="overflow-hidden">
            <div className="relative grid h-44 place-items-center bg-f950 text-white">
              <span className="absolute top-3 left-3 flex items-center gap-1.5 rounded-full bg-black/40 px-2.5 py-1 text-xs font-semibold"><i className="h-2 w-2 rounded-full bg-red-500" />Live view</span>
              <div className="text-center text-white/75"><Camera size={28} className="mx-auto mb-1.5" /><p className="text-sm">No camera stream connected</p></div>
            </div>
          </Card>
          <Card className="p-5">
            <h2 className="mb-2 text-base font-bold">Recent Activity</h2>
            <ul className="divide-y divide-line">
              {log.map((l, i) => (
                <li key={i} className="flex items-center gap-3 py-2.5 text-sm"><Droplets size={16} className="text-sky-600" />{l.t}<span className="ml-auto text-xs text-mute">{l.a}</span></li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
