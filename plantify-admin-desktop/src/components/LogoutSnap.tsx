// src/components/LogoutSnap.tsx
import { useEffect, useRef } from "react";
import type { RefObject } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { LogOut } from "lucide-react";

const DURATION = 2600; // ms for the whole disintegration
const SLOPE = 20; // how sharp the dust edge is

interface Props {
  open: boolean;
  /** The element that gets turned to dust (the whole app root) */
  targetRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  /** Called when the snap has finished: do the real logout here */
  onDone: () => void;
}

export default function LogoutSnap({ open, targetRef, onClose, onDone }: Props) {
  const disp = useRef<SVGFEDisplacementMapElement>(null);
  const alpha = useRef<SVGFEFuncAElement>(null);

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);

  function snap() {
    onClose(); // hide the dialog, it must not be snapped itself
    const el = targetRef.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return onDone();

    el.style.filter = "url(#snap-dust)";
    el.style.pointerEvents = "none";
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min((now - start) / DURATION, 1);
      const e = p * p * (3 - 2 * p); // smoothstep
      // more of the noise falls under the threshold each frame: pixels vanish
      alpha.current?.setAttribute("intercept", String(-SLOPE * (0.15 + e * 0.8)));
      // and the survivors drift apart
      disp.current?.setAttribute("scale", String(e * 280));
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
          x="-10%"
          y="-10%"
          width="120%"
          height="120%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.035"
            numOctaves="3"
            seed="7"
            result="noise"
          />
          <feDisplacementMap
            ref={disp}
            in="SourceGraphic"
            in2="noise"
            scale="0"
            xChannelSelector="R"
            yChannelSelector="G"
            result="moved"
          />
          {/* noise red channel -> alpha, then threshold it */}
          <feColorMatrix
            in="noise"
            type="matrix"
            values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0"
            result="noiseAlpha"
          />
          <feComponentTransfer in="noiseAlpha" result="mask">
            <feFuncA ref={alpha} type="linear" slope={SLOPE} intercept={-SLOPE * 0.15} />
          </feComponentTransfer>
          <feComposite in="moved" in2="mask" operator="in" />
        </filter>
      </svg>

      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-[100] grid place-items-center bg-f900/40 backdrop-blur-sm"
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
              className="w-[360px] rounded-3xl border border-line bg-white p-6 text-center shadow-2xl"
            >
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-red-50 text-red-600">
                <LogOut size={22} />
              </span>
              <h2 id="logout-title" className="mt-4 text-lg font-bold text-ink">
                Log out of Plantify?
              </h2>
              <p className="mt-1 text-sm text-mute">
                You will need to sign in again to manage your nursery.
              </p>
              <div className="mt-6 flex gap-3">
                <button
                  autoFocus
                  type="button"
                  onClick={onClose}
                  className="h-11 flex-1 cursor-pointer rounded-xl border border-line text-sm font-semibold text-ink transition-colors hover:bg-f50 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500/40"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={snap}
                  className="h-11 flex-1 cursor-pointer rounded-xl bg-f900 text-sm font-semibold text-white shadow-md shadow-green-900/20 transition-colors hover:bg-f800 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500/50 focus-visible:ring-offset-2"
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