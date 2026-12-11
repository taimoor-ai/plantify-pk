import { useEffect, useRef } from "react";
import type { RefObject } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { LogOut } from "lucide-react";

const DURATION = 3400; // ms, poora snap
const SLOPE = 14; // dust edge kitni sharp hai
const LAG = 0.3; // gayab hone ke baad ash kitni der tak udti dikhe
const DRIFT = 340; // ash kitni door tak udti hai (px ke around)
const T_START = -0.05; // sweep ka start/end (field units)
const T_END = 1.3;

// Left = opaque (1), right = transparent (0): right side pehle gayab hogi.
// Padding 5%..95% filter region (110% wide) ke hisaab se hai.
const GRADIENT =
  "data:image/svg+xml," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256" preserveAspectRatio="none">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0.05" stop-color="#000" stop-opacity="1"/>
          <stop offset="0.95" stop-color="#000" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <rect width="256" height="256" fill="url(#g)"/>
    </svg>`
  );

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
  /** Snap khatam hone ke baad: yahan real logout karo */
  onDone: () => void;
}

export default function LogoutSnap({ open, targetRef, onClose, onDone }: Props) {
  const disp = useRef<SVGFEDisplacementMapElement>(null);
  const alphaKeep = useRef<SVGFEFuncAElement>(null);
  const alphaDust = useRef<SVGFEFuncAElement>(null);

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);

  function snap() {
    onClose(); // dialog hide karo, wo snap nahi hona chahiye
    const el = targetRef.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return onDone();

    el.style.filter = "url(#snap-dust)";
    el.style.pointerEvents = "none";
    const start = performance.now();

    const tick = (now: number) => {
      const p = Math.min((now - start) / DURATION, 1);
      const t = T_START + p * (T_END - T_START); // threshold jo right se left sweep karta hai

      // bacha hua UI: field > t wale pixels zinda
      alphaKeep.current?.setAttribute("intercept", String(-SLOPE * t));
      // dust band: t-LAG se t tak, slow fade
      alphaDust.current?.setAttribute("intercept", String(-(t - LAG) / LAG));
      // ash ka drift waqt ke saath barhta hai
      disp.current?.setAttribute("scale", String(p * DRIFT));

      if (p < 1) requestAnimationFrame(tick);
      else onDone();
    };
    requestAnimationFrame(tick);
  }

  return (
    <>
      <svg width="0" height="0" className="absolute" aria-hidden>
        <filter
          id="snap-dust"
          x="-5%"
          y="-20%"
          width="110%"
          height="140%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.09"
            numOctaves="2"
            seed="7"
            result="noise"
          />

          {/* noise ka red channel -> alpha */}
          <feColorMatrix
            in="noise"
            type="matrix"
            values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0"
            result="noiseA"
          />

          {/* directional gradient (left=1, right=0) */}
          <feImage href={GRADIENT} preserveAspectRatio="none" result="grad" />

          {/* field = noise + gradient: right pehle, ragged edge ke saath */}
          <feComposite
            in="noiseA"
            in2="grad"
            operator="arithmetic"
            k1="0"
            k2="0.25"
            k3="0.7"
            k4="0"
            result="field"
          />

          {/* Layer A: jo abhi bacha hai (still, sharp dust edge) */}
          <feComponentTransfer in="field" result="maskKeep">
            <feFuncA ref={alphaKeep} type="linear" slope={SLOPE} intercept={SLOPE * 0.05} />
          </feComponentTransfer>
          <feComposite in="SourceGraphic" in2="maskKeep" operator="in" result="keep" />

          {/* Layer B: abhi abhi gayab hua hissa = ash band (soft fade) */}
          <feComponentTransfer in="field" result="maskDust">
            <feFuncA ref={alphaDust} type="linear" slope={1 / LAG} intercept={0} />
          </feComponentTransfer>
          <feComposite in="maskDust" in2="maskKeep" operator="out" result="band" />
          <feComposite in="SourceGraphic" in2="band" operator="in" result="dustSrc" />

          {/* biased noise: ash up-right udti hai (R kam => right, G zyada => up) */}
          <feColorMatrix
            in="noise"
            type="matrix"
            values="0.4 0 0 0 0  0 0.4 0 0 0.6  0 0 0 0 0  0 0 0 0 1"
            result="wind"
          />
          <feDisplacementMap
            ref={disp}
            in="dustSrc"
            in2="wind"
            scale="0"
            xChannelSelector="R"
            yChannelSelector="G"
            result="dust"
          />

          {/* still UI upar, udti hui ash neeche */}
          <feComposite in="keep" in2="dust" operator="over" />
        </filter>
      </svg>

      <AnimatePresence>
        {open && (
          <motion.div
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
    </>
  );
}