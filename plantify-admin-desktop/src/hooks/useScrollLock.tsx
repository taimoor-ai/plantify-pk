import { useEffect } from "react";

// Counted, so two popups can close in any order without leaving the page stuck
let locks = 0;
let restore = () => {};

function lock() {
  if (locks++ > 0) return;
  const targets = [document.documentElement, document.body, ...document.querySelectorAll<HTMLElement>("main")];
  const before = targets.map((t) => [t.style.overflow, t.style.overscrollBehavior]);
  targets.forEach((t) => {
    t.style.overflow = "hidden";
    t.style.overscrollBehavior = "none";
  });
  restore = () =>
    targets.forEach((t, n) => {
      [t.style.overflow, t.style.overscrollBehavior] = before[n];
    });
}

/** Stops the page behind a popup from scrolling while `active` is true. */
export function useScrollLock(active = true) {
  useEffect(() => {
    if (!active) return;
    lock();
    return () => {
      if (--locks === 0) restore();
    };
  }, [active]);
}