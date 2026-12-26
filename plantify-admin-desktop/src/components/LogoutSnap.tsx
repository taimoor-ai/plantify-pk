import { useEffect, useRef } from "react";
import type { RefObject } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { LogOut } from "lucide-react";
import html2canvas from "html2canvas-pro";

const FREEZE = 1000; // ms, snap ke baad frame kitni der ruka rahe
const SWEEP = 4000; // ms, right se left tak tootne ka time
const LIFE = 2600; // ms, ek particle kitni der udta hai (max)
const STEP = 3; // particle size px (bara = fast, chota = fine dust)

/* App ka asli background: el se upar tak pehla element jiske paas color/image ho */
function appBackground(el: HTMLElement) {
  for (let node: HTMLElement | null = el; node; node = node.parentElement) {
    const s = getComputedStyle(node);
    const clear = s.backgroundColor === "rgba(0, 0, 0, 0)" || s.backgroundColor === "transparent";
    if (!clear || s.backgroundImage !== "none")
      return { color: clear ? "#e6ebe4" : s.backgroundColor, image: s.backgroundImage };
  }
  return { color: "#e6ebe4", image: "none" };
}

/* Snap ki awaaz code se banti hai, koi mp3 file nahi chahiye */
function playSnap(ac: AudioContext) {
  const noise = (at: number, len: number, type: BiquadFilterType, f0: number, f1: number, vol: number, attack: number) => {
    const buf = ac.createBuffer(1, Math.ceil(ac.sampleRate * len), ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource();
    src.buffer = buf;
    const filter = ac.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(f0, at);
    filter.frequency.exponentialRampToValueAtTime(f1, at + len);
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(vol, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + len);
    src.connect(filter).connect(gain).connect(ac.destination);
    src.start(at);
  };
  const t = ac.currentTime;
  noise(t, 0.09, "bandpass", 2600, 1800, 1, 0.002); // "chutki"
  noise(t + FREEZE / 1000, (SWEEP + LIFE) / 1000, "lowpass", 1800, 120, 0.25, 0.6); // ash ki hawa
}

async function disintegrate(el: HTMLElement, ac: AudioContext, onDone: () => void | Promise<void>) {
  const bg = appBackground(el);
  const r = el.getBoundingClientRect();
  const left = Math.max(r.left, 0);
  const top = Math.max(r.top, 0);
  const w = Math.floor(Math.min(r.right, innerWidth) - left);
  const h = Math.floor(Math.min(r.bottom, innerHeight) - top);
  const scale = Math.min(devicePixelRatio, 2);

  // 1. Freeze frame: screen ki "photo"
  const shot = await html2canvas(el, {
    x: left - r.left,
    y: top - r.top,
    width: w,
    height: h,
    scale,
    backgroundColor: bg.color,
    useCORS: true,
    logging: false,
  });

  const stage = document.createElement("div");
  stage.style.cssText = `position:fixed;inset:0;z-index:2147483647;overflow:hidden`;
  stage.style.backgroundColor = bg.color;
  stage.style.backgroundImage = bg.image;
  const dust = document.createElement("canvas");
  dust.width = w;
  dust.height = h;
  const flash = document.createElement("div");
  flash.style.cssText = "position:absolute;inset:0;background:#fff;opacity:0";
  const place = `position:absolute;left:${left}px;top:${top}px;width:${w}px;height:${h}px`;
  shot.style.cssText = place;
  dust.style.cssText = place;
  stage.append(shot, dust, flash);
  document.body.append(stage);
  el.style.visibility = "hidden";

  const sctx = shot.getContext("2d")!;
  const dctx = dust.getContext("2d")!;
  const pixels = sctx.getImageData(0, 0, shot.width, shot.height).data;

  // 2. Frame ko particles mein todo
  const cols = Math.ceil(w / STEP);
  const rows = Math.ceil(h / STEP);
  const n = cols * rows;
  const delay = new Float32Array(n);
  const rgb = new Uint32Array(n);
  // bare "tukray" taake dust ka edge phata hua lage
  const CELL = 14;
  const clumpCols = Math.ceil(cols / CELL) + 1;
  const clump = Array.from({ length: clumpCols * (Math.ceil(rows / CELL) + 1) }, Math.random);

  for (let i = 0; i < n; i++) {
    const cx = i % cols;
    const cy = (i / cols) | 0;
    const px = Math.min(shot.width - 1, Math.floor((cx * STEP + 1) * scale));
    const py = Math.min(shot.height - 1, Math.floor((cy * STEP + 1) * scale));
    const o = (py * shot.width + px) * 4;
    rgb[i] = pixels[o] | (pixels[o + 1] << 8) | (pixels[o + 2] << 16);
    // thora random offset taake clumps chaukor na dikhen
    const nx = ((cx + Math.random() * CELL) / CELL) | 0;
    const ny = ((cy + Math.random() * CELL) / CELL) | 0;
    const c = clump[Math.min(clump.length - 1, ny * clumpCols + nx)];
    delay[i] = (1 - cx / cols) * SWEEP * 0.75 + c * SWEEP * 0.2 + Math.random() * SWEEP * 0.05;
  }

  const order = new Uint32Array(n).map((_, i) => i).sort((a, b) => delay[a] - delay[b]);
  const vx = new Float32Array(n).map(() => 40 + Math.random() * 260);
  const vy = new Float32Array(n).map(() => 30 + Math.random() * 190);
  const life = new Float32Array(n).map(() => LIFE * (0.5 + Math.random() * 0.5));

  const frame = dctx.createImageData(w, h);
  const buf = new Uint32Array(frame.data.buffer);

  // 3. Snap: awaaz + flash, phir freeze, phir dust
  playSnap(ac);
  flash.animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: 350, easing: "ease-out" });

  let head = 0; // sabse purana zinda particle
  let tail = 0; // agla particle jo tootega
  const start = performance.now() + FREEZE;

  const tick = async (now: number) => {
    const t = now - start;
    while (tail < n && delay[order[tail]] <= t) {
      const i = order[tail++];
      // frozen frame mein se ye tukra kaat do
      sctx.clearRect((i % cols) * STEP * scale, ((i / cols) | 0) * STEP * scale, STEP * scale + 1, STEP * scale + 1);
    }
    while (head < tail && delay[order[head]] + LIFE < t) head++;

    buf.fill(0);
    for (let k = head; k < tail; k++) {
      const i = order[k];
      const age = (t - delay[i]) / life[i];
      if (age >= 1) continue;
      const e = age * (0.3 + 0.7 * age); // dheere uthe, phir tez
      const x = ((i % cols) * STEP + vx[i] * e + Math.sin(age * 9 + i) * 6 * age) | 0;
      const y = (((i / cols) | 0) * STEP - vy[i] * e + Math.cos(age * 7 + i) * 6 * age) | 0;
      const size = age < 0.35 ? STEP : age < 0.7 ? 2 : 1;
      if (x < 0 || y < 0 || x + size > w || y + size > h) continue;
      const color = ((((1 - age * age) * 255) << 24) | rgb[i]) >>> 0;
      for (let row = 0; row < size; row++) buf.fill(color, (y + row) * w + x, (y + row) * w + x + size);
    }
    dctx.putImageData(frame, 0, 0);

    if (t < SWEEP + LIFE) return void requestAnimationFrame(tick);

    // 4. Sab ur gaya: logout, login page render hone do, phir usay fade-in karo
    try {
      await onDone();
    } finally {
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          el.style.visibility = "";
          stage.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, fill: "forwards" }).onfinish = () => {
            stage.remove();
            void ac.close();
          };
        })
      );
    }
  };
  requestAnimationFrame(tick);
}

/*
  Neumorphism palette
  base   : #e6ebe4
  dark   : #c3c8c1  (neeche-right ka shadow)
  light  : #ffffff  (upar-left ka highlight)
  Tailwind class strings poore likhe hain taake JIT unhe pakad sake.
*/
const RAISED_BTN =
  "bg-[#e6ebe4] shadow-[6px_6px_14px_#c3c8c1,-6px_-6px_14px_#ffffff] " +
  "hover:shadow-[4px_4px_10px_#c3c8c1,-4px_-4px_10px_#ffffff] " +
  "active:shadow-[inset_4px_4px_9px_#c3c8c1,inset_-4px_-4px_9px_#ffffff] " +
  "transition-shadow duration-200";

interface Props {
  open: boolean;
  /** Jis element ko dust banana hai (poora app root) */
  targetRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  /** Snap khatam hone ke baad: yahan logout karke login page par le jao */
  onDone: () => void | Promise<void>;
}

export default function LogoutSnap({ open, targetRef, onClose, onDone }: Props) {
  const busy = useRef(false);

  useEffect(() => {
    if (!open) return;
    busy.current = false;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);

  function snap() {
    if (busy.current) return;
    busy.current = true;
    onClose(); // dialog hide karo, wo snap nahi hona chahiye
    const el = targetRef.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return onDone();

    el.style.pointerEvents = "none";
    const ac = new AudioContext(); // click ke andar banana zaroori hai
    const restore = () => (el.style.pointerEvents = "");
    disintegrate(el, ac, () => {
      restore();
      onDone();
    }).catch((err) => {
      console.error("Snap fail:", err);
      restore();
      void ac.close();
      onDone(); // effect fail ho tab bhi logout ho
    });
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          data-html2canvas-ignore
          className="fixed inset-0 z-[100] grid place-items-center bg-[#e6ebe4]/75 backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-title"
            onMouseDown={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 420, damping: 30 }}
            className="w-[360px] rounded-[32px] bg-[#e6ebe4] p-7 text-center shadow-[14px_14px_30px_#c3c8c1,-14px_-14px_30px_#ffffff]"
          >
            {/* inset circle = "dabaya hua" icon well */}
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[#e6ebe4] text-red-500 shadow-[inset_5px_5px_10px_#c3c8c1,inset_-5px_-5px_10px_#ffffff]">
              <LogOut size={22} />
            </span>

            <h2 id="logout-title" className="mt-5 text-lg font-bold text-ink">
              Log out of Plantify?
            </h2>
            <p className="mt-1 text-sm text-mute">
              You will need to sign in again to manage your nursery.
            </p>

            <div className="mt-7 flex gap-4">
              <button
                autoFocus
                type="button"
                onClick={onClose}
                className={`h-12 flex-1 cursor-pointer rounded-2xl text-sm font-semibold text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600/40 ${RAISED_BTN}`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={snap}
                className={`h-12 flex-1 cursor-pointer rounded-2xl text-sm font-bold text-red-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40 ${RAISED_BTN}`}
              >
                Log out
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}