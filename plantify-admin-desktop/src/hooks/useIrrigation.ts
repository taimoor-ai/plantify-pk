import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export type Telemetry = {
  auto: boolean; rain: boolean; tankOk: boolean;
  temp: number | null; hum: number | null; litres: number;
  moist: number[]; on: boolean[];
};

export function useIrrigation() {
  const [data, setData] = useState<Telemetry | null>(null);
  const [online, setOnline] = useState(false);
  const last = useRef(0);

  useEffect(() => {
    const un = listen<string>("irrigation:telemetry", (e) => {
      try {
        setData(JSON.parse(e.payload));
        last.current = Date.now();
        setOnline(true);
      } catch { /* ignore bad messages */ }
    });
    const timer = setInterval(() => setOnline(Date.now() - last.current < 7000), 1000);
    return () => { clearInterval(timer); un.then((f) => f()); };
  }, []);

  const send = (cmd: object) =>
    invoke("irrigation_command", { payload: JSON.stringify(cmd) }).catch(console.error);

  return {
    data,
    online,
    setZone: (zone: number, on: boolean) => send({ zone, on }),
    setAuto: (auto: boolean) => send({ auto }),
  };
}