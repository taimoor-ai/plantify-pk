import { useEffect, useRef, useState, type ReactNode } from "react";
import { Camera, CloudRain, Droplet, Droplets, Play, Square, Thermometer, Wifi } from "lucide-react";
import { PageHeader, PlantArt, cx } from "../ui";
import { zones as seed, Zone } from "../data/data";
import { useIrrigation } from "../hooks/useIrrigation";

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

function NeuButton({ children, onClick, tone = "green" }: { children: ReactNode; onClick: () => void; tone?: "green" | "red" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "inline-flex min-h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#e4ebe6] px-4 text-sm font-semibold transition-all duration-150",
        raisedSm,
        tone === "red" ? "text-red-600 hover:text-red-500" : "text-f700 hover:text-f600",
        "active:scale-[.98] active:shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]",
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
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

export default function Irrigation() {
  const { data, online, setZone, setAuto } = useIrrigation();
  const [log, setLog] = useState<{ t: string; a: string }[]>([]);
  const prev = useRef<boolean[] | null>(null);

  const live = online ? data : null;
  // one card per zone reported by the ESP32
  const zones: Zone[] = (data?.on ?? []).map((on, i) => ({
    ...(seed[i] ?? seed[0]),
    id: i + 1,
    name: `Zone ${i + 1}`,
    state: !live ? "Offline" : on ? "Active" : "Idle",
  }));

  // add a log entry when the device reports a zone turning on or off
  useEffect(() => {
    if (!data) return;
    data.on.forEach((on, i) => {
      if (prev.current && i < prev.current.length && prev.current[i] !== on) {
        const t = `Zone ${i + 1} · Watering ${on ? "started" : "stopped"}`;
        setLog((l) => [{ t, a: new Date().toLocaleTimeString() }, ...l].slice(0, 5));
      }
    });
    prev.current = [...data.on];
  }, [data]);

  const stats = [
    { i: <Droplet size={20} />, c: "text-sky-600", l: "Water Usage", v: live ? `${live.litres.toFixed(1)} L` : "--", d: "Since device started" },
    { i: <Droplets size={20} />, c: "text-f600", l: "Soil Moisture", v: live ? `${Math.round(live.moist.reduce((a, b) => a + b, 0) / live.moist.length)}%` : "--", d: live ? live.moist.map((m, i) => `Z${i + 1} ${m}%`).join(" · ") : "No data" },
    { i: <Wifi size={20} />, c: "text-f600", l: "Device Status", v: online ? "Online" : "Offline", d: live ? (live.tankOk ? "Tank OK" : "Tank empty") : "Waiting for device" },
    live?.rain
      ? { i: <CloudRain size={20} />, c: "text-sky-600", l: "Weather", v: "Rain", d: "Auto watering paused" }
      : { i: <Thermometer size={20} />, c: "text-red-500", l: "Temperature", v: live?.temp != null ? `${Math.round(live.temp)}°C` : "--", d: live?.hum != null ? `Humidity ${Math.round(live.hum)}%` : "No data" },
  ];

  return (
    <div className="rounded-[36px] bg-[#e4ebe6] p-7">
      <PageHeader
        crumb="Smart Irrigation / Dashboard"
        title="Irrigation Dashboard"
        sub="Monitor and control your smart watering system"
        action={
          <div className={cx("flex items-center gap-4 rounded-2xl bg-[#e4ebe6] py-2 pr-3 pl-5 text-sm font-semibold text-f900", raisedSm)}>
            Auto Mode
            <NeuToggle on={live?.auto ?? false} onChange={setAuto} label="Auto mode" />
          </div>
        }
      />

      <div className="mb-7 grid grid-cols-4 gap-7">
        {stats.map((s) => (
          <Panel key={s.l} className="flex items-center gap-4 !p-5">
            <span className={cx("grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#e4ebe6]", inset, s.c)}>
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
          {zones.length === 0 && <p className="text-sm text-mute">Waiting for device</p>}
          <div className="grid grid-cols-3 gap-4">
            {zones.map((z) => (
              <div key={z.id} className={cx("rounded-3xl bg-[#e4ebe6] p-3.5 text-center", raisedSm)}>
                <p className="font-semibold text-f900">{z.name}</p>
                <p className="text-xs text-mute">{z.area}</p>
                <PlantArt kind={z.kind} className={cx("mx-auto my-3 h-20 w-full rounded-2xl bg-[#e4ebe6]", insetSm)} />
                <p className="mb-3 flex items-center justify-center gap-2 text-xs font-medium text-f900">
                  <Led state={z.state} />
                  {z.state}
                </p>
                {z.state === "Active" && (
                  <NeuButton tone="red" onClick={() => setZone(z.id, false)}>
                    <Square size={14} />
                    Stop
                  </NeuButton>
                )}
                {z.state === "Idle" && (
                  <NeuButton onClick={() => setZone(z.id, true)}>
                    <Play size={14} />
                    Start
                  </NeuButton>
                )}
              </div>
            ))}
          </div>
        </Panel>

        <div className="space-y-7">
          <Panel className="!p-4">
            <div className="relative grid h-44 place-items-center overflow-hidden rounded-2xl bg-f950 text-white shadow-[inset_4px_4px_10px_rgba(0,0,0,.55),inset_-2px_-2px_6px_rgba(255,255,255,.06)]">
              <div className="text-center text-white/75">
                <Camera size={28} className="mx-auto mb-1.5" />
                <p className="text-sm">No camera stream connected</p>
              </div>
            </div>
          </Panel>

          <Panel>
            <h2 className="mb-4 text-base font-bold text-f900">Recent Activity</h2>
            {log.length === 0 && <p className="text-sm text-mute">No activity yet</p>}
            <ul className="space-y-3">
              {log.map((l, i) => (
                <li key={i} className={cx("flex items-center gap-3 rounded-2xl bg-[#e4ebe6] px-4 py-3 text-sm text-f900", raisedXs)}>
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