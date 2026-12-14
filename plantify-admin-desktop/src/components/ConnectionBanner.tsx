import { useEffect, useState } from "react";
import { Wifi, WifiOff } from "lucide-react";
import { cx } from "../ui";

// Tiny public endpoints that answer 204 with an empty body; nothing about the user is sent.
const PROBES = [
  "https://www.gstatic.com/generate_204",
  "https://cp.cloudflare.com/generate_204",
];
const TIMEOUT_MS = 4000;
const CHECK_UP_MS = 8000; // while online
const CHECK_DOWN_MS = 3000; // while offline: notice the reconnect quickly
const CHECK_RETRY_MS = 1500; // after one miss: confirm before showing the banner

// navigator.onLine only says "some network adapter is up" (VPN, WSL or Hyper-V adapters keep it true
// even with WiFi off), so we really try to reach the internet.
async function reachable() {
  if (!navigator.onLine) return false;
  for (const url of PROBES) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    try {
      await fetch(url, { mode: "no-cors", cache: "no-store", signal: ctl.signal });
      return true;
    } catch {
      /* try the next probe */
    } finally {
      clearTimeout(t);
    }
  }
  return false;
}

export default function ConnectionBanner() {
  const [online, setOnline] = useState(true);
  const [show, setShow] = useState(false);

  useEffect(() => {
    let alive = true;
    let up = true;
    let misses = 0;
    let timer: number | undefined;
    let hide: number | undefined;

    const tick = async () => {
      const ok = await reachable();
      if (!alive) return;
      misses = ok ? 0 : misses + 1;
      const next = ok || (up && misses < 2); // one miss alone is not an outage
      if (next !== up) {
        up = next;
        setOnline(next);
        window.clearTimeout(hide);
        if (next) hide = window.setTimeout(() => setShow(false), 3000); // keep "Back online" briefly
        else setShow(true);
      }
      timer = window.setTimeout(tick, up ? (misses ? CHECK_RETRY_MS : CHECK_UP_MS) : CHECK_DOWN_MS);
    };
    const kick = () => {
      window.clearTimeout(timer);
      void tick();
    };
    const onOffline = () => {
      misses = 1; // the OS already says offline, so the next failed check confirms it
      kick();
    };

    kick();
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", kick);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      window.clearTimeout(hide);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", kick);
    };
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-hidden={!show}
      className={cx(
        "pointer-events-none fixed inset-x-0 bottom-0 z-50 flex items-center justify-center gap-2.5 px-4 py-3 text-sm font-semibold text-white transition-[transform,opacity,background-color] ease-[cubic-bezier(0.22,1,0.36,1)]",
        online ? "bg-f700" : "bg-ink",
        // slides up slowly (0.8s), leaves a little quicker (0.5s)
        show ? "translate-y-0 opacity-100 duration-[800ms]" : "translate-y-full opacity-0 duration-500",
      )}
    >
      {online ? <Wifi size={16} /> : <WifiOff size={16} />}
      {online ? "Back online" : "No internet connection"}
    </div>
  );
}