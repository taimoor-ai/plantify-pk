import { useState, useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Check } from "lucide-react";
import { cx } from "../ui";

interface AnimatedSelectProps {
  options?: string[];
  defaultValue?: string;
  onChange?: (value: string) => void;
}

/* ---------- Neumorphic tokens (base surface #e4ebe6) ---------- */
const raised = "shadow-[9px_9px_20px_#b8c4bc,-9px_-9px_20px_#ffffff]";
const raisedSm = "shadow-[5px_5px_11px_#b8c4bc,-5px_-5px_11px_#ffffff]";
const insetSm = "shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]";

export default function AnimatedSelect({
  options = ["Last 30 Days", "Last 7 Days", "This Year"],
  defaultValue = "Last 30 Days",
  onChange,
}: AnimatedSelectProps) {
  const [selected, setSelected] = useState(defaultValue);
  const [open, setOpen] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, []);

  // Close dropdown on Escape
  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const handleSelect = (value: string) => {
    setSelected(value);
    setOpen(false);
    onChange?.(value);
  };

  return (
    <div ref={dropdownRef} className="relative z-10 w-40">
      {/* Trigger: raised when closed, pressed in while open */}
      <motion.button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        whileTap={{ scale: 0.98 }}
        aria-expanded={open}
        aria-haspopup="listbox"
        className={cx(
          "flex h-11 w-full cursor-pointer items-center justify-between rounded-2xl bg-[#e4ebe6] px-4 text-sm font-semibold text-f900 transition-shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
          open ? insetSm : raisedSm,
        )}
      >
        <span className="truncate">{selected}</span>

        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: 0.25, ease: "easeInOut" }}
          className={cx("ml-2 shrink-0", open ? "text-f600" : "text-mute")}
        >
          <ChevronDown size={16} />
        </motion.span>
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="listbox"
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{
              duration: 0.22,
              ease: [0.22, 1, 0.36, 1],
            }}
            className={cx(
              "absolute top-[52px] left-0 z-50 w-full origin-top space-y-1 rounded-2xl bg-[#e4ebe6] p-2",
              raised,
            )}
          >
            {options.map((option) => {
              const active = selected === option;
              return (
                <button
                  key={option}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => handleSelect(option)}
                  className={cx(
                    "flex w-full cursor-pointer items-center justify-between rounded-xl bg-[#e4ebe6] px-3 py-2.5 text-left text-sm transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
                    active
                      ? cx("font-semibold text-f600", insetSm)
                      : "text-f900/70 hover:text-f700",
                  )}
                >
                  {option}

                  {active && (
                    <Check
                      size={15}
                      className="text-f600 drop-shadow-[0_0_4px_rgba(30,154,86,.5)]"
                    />
                  )}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}