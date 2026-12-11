import { useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Check, ChevronDown, Sprout } from "lucide-react";
import { PageHeader, cx } from "../ui";

const tabs = ["General", "Website", "Mobile App", "Irrigation", "AI & ML", "Notifications", "Users & Roles"];
const mods = ["Smart Irrigation Module", "AI Plant Detection", "Sales Prediction", "Plant Rentals", "Online Delivery"];

/* ---------- Neumorphic tokens (base surface #e4ebe6) ---------- */
const raised = "shadow-[9px_9px_20px_#b8c4bc,-9px_-9px_20px_#ffffff]";
const raisedSm = "shadow-[5px_5px_11px_#b8c4bc,-5px_-5px_11px_#ffffff]";
const inset = "shadow-[inset_6px_6px_12px_#b8c4bc,inset_-6px_-6px_12px_#ffffff]";
const insetSm = "shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]";

const field = cx(
  "mt-2.5 h-11 w-full appearance-none rounded-2xl bg-[#e4ebe6] px-4 text-sm font-medium text-f900 outline-none transition-shadow placeholder:text-mute",
  insetSm,
  "focus:shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff,0_0_0_2px_rgba(30,154,86,.45)]",
);

/* ---------- Building blocks ---------- */
function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx("rounded-[28px] bg-[#e4ebe6] p-6", raised, className)}>{children}</section>;
}

function NeuButton({
  children,
  onClick,
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#e4ebe6] px-5 text-sm font-semibold text-f800 transition-all duration-150",
        raisedSm,
        "hover:text-f600 active:scale-[.98] active:shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]",
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
        className,
      )}
    >
      {children}
    </button>
  );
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

function Led({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={cx(
        "h-2.5 w-2.5 shrink-0 rounded-full transition-all duration-300",
        on
          ? "bg-[#1e9a56] shadow-[0_0_8px_2px_rgba(30,154,86,.55)]"
          : "bg-[#c9d3cc] shadow-[inset_1px_1px_2px_#aab6ae]",
      )}
    />
  );
}

export default function Settings() {
  const [tab, setTab] = useState("General");
  const [on, setOn] = useState<Record<string, boolean>>(Object.fromEntries(mods.map((m) => [m, true])));
  const [saved, setSaved] = useState(false);

  const activeCount = mods.filter((m) => on[m]).length;

  return (
    <div className="rounded-[36px] bg-[#e4ebe6] p-7">
      <PageHeader
        crumb="Settings"
        title="System Settings"
        sub="Configure your Plantify platform"
        action={
          <NeuButton
            onClick={() => {
              setSaved(true);
              setTimeout(() => setSaved(false), 1800);
            }}
          >
            {saved ? (
              <>
                <Check size={16} className="text-f600" />
                Saved
              </>
            ) : (
              "Save Changes"
            )}
          </NeuButton>
        }
      />

      {/* Sticky tab bar: stays put while the page content scrolls underneath */}
      <div className="sticky top-0 z-30 -mx-7 mb-2 bg-[#e4ebe6] px-7 pt-2 pb-5">
      {/* Tabs: sunken track, green sliding pill (same green as the sidebar) */}
      <div
        role="tablist"
        className={cx("flex w-full flex-wrap gap-1 rounded-[22px] bg-[#e4ebe6] p-1.5", inset)}
      >
        {tabs.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cx(
              "relative shrink-0 cursor-pointer rounded-2xl px-5 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
              tab === t ? "text-white" : "text-mute hover:text-f800",
            )}
          >
            {tab === t && (
              <motion.span
                layoutId="neu-tab"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
                aria-hidden
                className="absolute inset-0 rounded-2xl border border-emerald-300/40 bg-gradient-to-b from-green-500 to-green-600 shadow-[0px_4px_18px_0_rgba(34,197,94,.55)]"
              />
            )}
            <span className="relative">{t}</span>
          </button>
        ))}
      </div>
      </div>

      {tab !== "General" ? (
        <div className={cx("grid place-items-center rounded-[28px] bg-[#e4ebe6] px-6 py-16 text-center", inset)}>
          <span className={cx("mb-4 grid h-14 w-14 place-items-center rounded-full bg-[#e4ebe6] text-f600", raisedSm)}>
            <Sprout size={24} />
          </span>
          <p className="text-mute">{tab} settings will appear here.</p>
        </div>
      ) : (
        <div className="grid grid-cols-[1fr_1fr] items-start gap-7">
          <div className="space-y-7">
            <Panel>
              <h2 className="mb-5 text-base font-bold text-f900">General Settings</h2>

              <label className="mb-5 block text-xs font-semibold tracking-wide text-mute uppercase">
                Business name
                <input defaultValue="Plantify" className={field} />
              </label>

              <label className="mb-5 block text-xs font-semibold tracking-wide text-mute uppercase">
                Email address
                <input type="email" defaultValue="info@plantify.pk" className={field} />
              </label>

              <label className="block text-xs font-semibold tracking-wide text-mute uppercase">
                Timezone
                <span className="relative block">
                  <select defaultValue="Asia/Karachi" className={cx(field, "cursor-pointer pr-10")}>
                    <option>Asia/Karachi</option>
                    <option>UTC</option>
                  </select>
                  <ChevronDown
                    size={16}
                    className="pointer-events-none absolute top-1/2 right-4 mt-[5px] -translate-y-1/2 text-mute"
                  />
                </span>
              </label>
            </Panel>

            {/* Brand card: raised plate, sunken dial, glowing seed */}
            <Panel className="flex items-center gap-6">
              <span className={cx("grid h-24 w-24 shrink-0 place-items-center rounded-full bg-[#e4ebe6]", inset)}>
                <span
                  className={cx(
                    "grid h-[68px] w-[68px] place-items-center rounded-full bg-gradient-to-br from-[#2fb96d] to-[#167a43] text-white",
                    "shadow-[5px_5px_10px_#b8c4bc,-4px_-4px_9px_#ffffff]",
                  )}
                >
                  <Sprout size={30} />
                </span>
              </span>
              <div>
                <p className="text-2xl font-extrabold tracking-tight text-f800">Plantify</p>
                <p className="mb-3 text-xs text-mute">Brand logo</p>
                <NeuButton className="min-h-9 px-4 text-xs">Change logo</NeuButton>
              </div>
            </Panel>
          </div>

          <Panel>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-base font-bold text-f900">System Features</h2>
              <span
                className={cx(
                  "rounded-full bg-[#e4ebe6] px-3 py-1 text-xs font-semibold text-f700",
                  insetSm,
                )}
              >
                {activeCount} / {mods.length} active
              </span>
            </div>

            <ul className="space-y-4 pt-3">
              {mods.map((m) => (
                <li
                  key={m}
                  className={cx(
                    "flex items-center justify-between gap-4 rounded-2xl bg-[#e4ebe6] px-4 py-3.5 transition-shadow",
                    on[m] ? raisedSm : insetSm,
                  )}
                >
                  <span className="flex items-center gap-3">
                    <Led on={on[m]} />
                    <span className={cx("font-medium transition-colors", on[m] ? "text-f900" : "text-mute")}>{m}</span>
                  </span>
                  <NeuToggle label={m} on={on[m]} onChange={(v) => setOn({ ...on, [m]: v })} />
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}
    </div>
  );
}