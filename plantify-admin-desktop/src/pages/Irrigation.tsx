import { useState, type ReactNode } from "react";
import { Camera, Clock, Droplet, Droplets, Play, Square, Thermometer, Wifi, RefreshCw } from "lucide-react";
import { PageHeader, PlantArt, cx } from "../ui";
import { zones as seed, Zone } from "../data/data";

/* ---------- Neumorphic tokens (base surface #e4ebe6) ---------- */
const raised = "shadow-[9px_9px_20px_#b8c4bc,-9px_-9px_20px_#ffffff]";
const raisedSm = "shadow-[5px_5px_11px_#b8c4bc,-5px_-5px_11px_#ffffff]";
const raisedXs = "shadow-[3px_3px_6px_#b8c4bc,-3px_-3px_6px_#ffffff]";
const inset = "shadow-[inset_6px_6px_12px_#b8c4bc,inset_-6px_-6px_12px_#ffffff]";
const insetSm = "shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]";

function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx("rounded-[28px] bg-[#e4ebe6] p-6", raised, className)}>{children}</section>;
}

function NeuToggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cx(
        "relative h-8 w-[58px] shrink-0 cursor-pointer rounded-full bg-[#e4ebe6] transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
        insetSm,
      )}
    >
      <span
        className={cx(
          "absolute top-1 left-1 h-6 w-6 rounded-full transition-all duration-300 ease-out",
          on
            ? "translate-x-[26px] bg-gradient-to-br from-[#2fb96d] to-[#1e9a56] shadow-[3px_3px_7px_#b8c4bc,0_0_12px_rgba(30,154,86,.55)]"
            : "translate-x-0 bg-[#e4ebe6] shadow-[3px_3px_6px_#b8c4bc,-3px_-3px_6px_#ffffff]",
        )}
      />
    </button>
  );
}

function NeuButton({
  children,
  onClick,
  tone = "green",
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  tone?: "green" | "red" | "neutral";
  className?: string;
}) {
  const color =
    tone === "red"
      ? "text-red-600 hover:text-red-500"
      : tone === "neutral"
        ? "text-mute hover:text-f800"
        : "text-f700 hover:text-f600";
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#e4ebe6] px-4 text-sm font-semibold transition-all duration-150",
        raisedSm,
        color,
        "active:scale-[.98] active:shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]",
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
        className,
      )}
    >
      {children}
    </button>
  );
}

function Led({ state }: { state: Zone["state"] }) {
  return (
    <span
      aria-hidden
      className={cx(
        "h-2.5 w-2.5 shrink-0 rounded-full",
        state === "Active" && "bg-[#1e9a56] shadow-[0_0_8px_2px_rgba(30,154,86,.55)]",
        state === "Idle" && "bg-[#b6c0b9] shadow-[inset_1px_1px_2px_#99a49c]",
        state === "Offline" && "bg-red-500 shadow-[0_0_8px_2px_rgba(239,68,68,.45)]",
      )}
    />
  );
}

const stats = [
  { i: <Droplet size={20} />, c: "text-sky-600", l: "Water Usage", v: "48 L", d: "↓ 12% vs yesterday" },
  { i: <Thermometer size={20} />, c: "text-red-500", l: "Soil Moisture", v: "68%", d: "Optimal" },
  { i: <Wifi size={20} />, c: "text-f600", l: "Device Status", v: "Online", d: "All systems OK" },
  { i: <Clock size={20} />, c: "text-amber-600", l: "Next Watering", v: "in 2h 30m", d: "Zone 1" },
];

export default function Irrigation() {
  const [auto, setAuto] = useState(true);
  const [zones, setZones] = useState<Zone[]>(seed);
  const [log, setLog] = useState([
    { t: "Zone 1 · Watering completed", a: "2 mins ago" },
    { t: "Zone 2 · Manual stop", a: "15 mins ago" },
  ]);

  const set = (id: number, state: Zone["state"], msg: string) => {
    setZones((zs) => zs.map((z) => (z.id === id ? { ...z, state } : z)));
    const z = zones.find((x) => x.id === id)!;
    setLog((l) => [{ t: `${z.name} · ${msg}`, a: "just now" }, ...l].slice(0, 5));
  };

  return (
    <div className="rounded-[36px] bg-[#e4ebe6] p-7">
      <PageHeader
        crumb="Smart Irrigation / Dashboard"
        title="Irrigation Dashboard"
        sub="Monitor and control your smart watering system"
        action={
          <div
            className={cx(
              "flex items-center gap-4 rounded-2xl bg-[#e4ebe6] py-2 pr-3 pl-5 text-sm font-semibold text-f900",
              raisedSm,
            )}
          >
            Auto Mode
            <NeuToggle on={auto} onChange={setAuto} label="Auto mode" />
          </div>
        }
      />

      {/* Stats: four raised tiles with sunken icon wells */}
      <div className="mb-7 grid grid-cols-4 gap-7">
        {stats.map((s) => (
          <Panel key={s.l} className="flex items-center gap-4 !p-5">
            <span
              className={cx(
                "grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#e4ebe6]",
                inset,
                s.c,
              )}
            >
              {s.i}
            </span>
            <div className="min-w-0">
              <p className="text-xs text-mute">{s.l}</p>
              <p className="num text-xl font-bold text-f900">{s.v}</p>
              <p className="text-xs text-mute">{s.d}</p>
            </div>
          </Panel>
        ))}
      </div>

      <div className="grid grid-cols-[1fr_1fr] items-start gap-7">
        <Panel>
          <h2 className="mb-5 text-base font-bold text-f900">Zones Control</h2>
          <div className="grid grid-cols-3 gap-4">
            {zones.map((z) => (
              <div
                key={z.id}
                className={cx("rounded-3xl bg-[#e4ebe6] p-3.5 text-center", raisedSm)}
              >
                <p className="font-semibold text-f900">{z.name}</p>
                <p className="text-xs text-mute">{z.area}</p>
                <PlantArt
                  kind={z.kind}
                  className={cx("mx-auto my-3 h-20 w-full rounded-2xl bg-[#e4ebe6]", insetSm)}
                />
                <p className="mb-3 flex items-center justify-center gap-2 text-xs font-medium text-f900">
                  <Led state={z.state} />
                  {z.state}
                </p>
                {z.state === "Active" && (
                  <NeuButton tone="red" className="w-full" onClick={() => set(z.id, "Idle", "Manual stop")}>
                    <Square size={14} />
                    Stop
                  </NeuButton>
                )}
                {z.state === "Idle" && (
                  <NeuButton className="w-full" onClick={() => set(z.id, "Active", "Watering started")}>
                    <Play size={14} />
                    Start
                  </NeuButton>
                )}
                {z.state === "Offline" && (
                  <NeuButton tone="neutral" className="w-full" onClick={() => set(z.id, "Idle", "Reconnected")}>
                    <RefreshCw size={14} />
                    Check
                  </NeuButton>
                )}
              </div>
            ))}
          </div>
        </Panel>

        <div className="space-y-7">
          {/* Camera: raised frame holding a dark recessed screen */}
          <Panel className="!p-4">
            <div
              className={cx(
                "relative grid h-44 place-items-center overflow-hidden rounded-2xl bg-f950 text-white",
                "shadow-[inset_4px_4px_10px_rgba(0,0,0,.55),inset_-2px_-2px_6px_rgba(255,255,255,.06)]",
              )}
            >
              <span className="absolute top-3 left-3 flex items-center gap-1.5 rounded-full bg-black/40 px-2.5 py-1 text-xs font-semibold">
                <i className="h-2 w-2 rounded-full bg-red-500 shadow-[0_0_6px_rgba(239,68,68,.8)]" />
                Live view
              </span>
              <div className="text-center text-white/75">
                <Camera size={28} className="mx-auto mb-1.5" />
                <p className="text-sm">No camera stream connected</p>
              </div>
            </div>
          </Panel>

          <Panel>
            <h2 className="mb-4 text-base font-bold text-f900">Recent Activity</h2>
            <ul className="space-y-3">
              {log.map((l, i) => (
                <li
                  key={i}
                  className={cx(
                    "flex items-center gap-3 rounded-2xl bg-[#e4ebe6] px-4 py-3 text-sm text-f900",
                    raisedXs,
                  )}
                >
                  <Droplets size={16} className="shrink-0 text-sky-600" />
                  {l.t}
                  <span className="ml-auto shrink-0 text-xs text-mute">{l.a}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}