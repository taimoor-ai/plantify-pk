import { useEffect, useRef, useState } from "react";
import { useCan } from "./hooks/useCan";
import plantifyLogo from "./assets/fonts/icons/logo2.png";
import LogoutSnap from "./components/LogoutSnap";
import { useQueryClient } from "@tanstack/react-query";
import ProfileMenu from "./components/ProfileMenu";
import { motion } from "framer-motion";
import {
  Bell,
  BarChart3,
  CalendarClock,
  Droplets,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptText,
  Search,
  Settings as Cog,
  ShoppingCart,
  Sparkles,
  Sprout,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cx } from "./ui";
import Dashboard from "./pages/Dashboard";
import POS from "./pages/POS";
import Plants from "./pages/Plants";
import Orders from "./pages/Orders";
import Irrigation from "./pages/Irrigation";
import Detection from "./pages/Detection";
import Settings from "./pages/Settings";
import { Customers } from "./pages/Misc";
import NotificationBell from "./components/NotificationBell";
import ChangePasswordModal from "./components/changePasswordModel";
// imports
import Employees from "./pages/Employees";
import { Soon } from "./pages/Misc"; // replaces { Customers, Soon }

const nav = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "pos", label: "POS", icon: ReceiptText },
  { id: "plants", label: "Plants & Inventory", icon: Sprout },
  { id: "orders", label: "Orders & Sales", icon: ShoppingCart },
  { id: "employees", label: "Employee Management", icon: Users },
  { id: "irrigation", label: "Smart Irrigation", icon: Droplets },
  { id: "ai", label: "AI Features", icon: Sparkles },
  { id: "rentals", label: "Rentals", icon: CalendarClock },
  { id: "reports", label: "Reports & Analytics", icon: BarChart3 },
  { id: "settings", label: "Settings", icon: Cog },
] as const;
type Id = (typeof nav)[number]["id"];

// Soft mesh gradient: mint top-left, pale blue right, peach bottom-right.
// Radial gradients are already smooth, so no blur filter is needed (cheaper on a full-screen layer).
const appBg = {
  backgroundColor: "#eaf1ed",
  backgroundImage: [
    "radial-gradient(60% 55% at 8% 6%, rgba(143,226,196,.75) 0%, rgba(143,226,196,0) 70%)",
    "radial-gradient(45% 45% at 92% 30%, rgba(190,218,244,.65) 0%, rgba(190,218,244,0) 70%)",
    "radial-gradient(55% 50% at 88% 100%, rgba(255,201,174,.75) 0%, rgba(255,201,174,0) 70%)",
    "radial-gradient(45% 45% at 30% 100%, rgba(207,236,222,.8) 0%, rgba(207,236,222,0) 70%)",
  ].join(","),
};

const spring = { type: "spring", stiffness: 420, damping: 34 } as const;

/* ---------- Neumorphic tokens (base surface #e4ebe6) ---------- */
const raisedSm = "shadow-[5px_5px_11px_#b8c4bc,-5px_-5px_11px_#ffffff]";
const insetSm =
  "shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]";

function RailButton({
  icon: Icon,
  label,
  expanded,
  active,
  danger,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  expanded: boolean;
  active?: boolean;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <div className="group relative">
      {active && (
        <motion.span
          layoutId="rail-active"
          transition={spring}
          aria-hidden
          className="absolute inset-0 rounded-full border border-emerald-300/40 bg-gradient-to-b from-green-500 to-green-600 shadow-[0px_4px_32px_0_rgba(34,197,94,.55)]"
        />
      )}
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        aria-current={active ? "page" : undefined}
        className={cx(
          "relative z-10 flex h-10 w-full cursor-pointer items-center gap-3 overflow-hidden rounded-full px-[11px] text-[13.5px] font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
          active
            ? "text-white"
            : danger
              ? "text-white/70 hover:bg-red-500/15 hover:text-red-300"
              : "text-white/70 hover:bg-white/10 hover:text-white",
        )}
      >
        <span className="relative block h-[18px] w-[18px] shrink-0 overflow-hidden">
          <Icon
            size={18}
            strokeWidth={2}
            className="block duration-[1.125s] ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:-translate-y-7"
          />
          <Icon
            size={18}
            strokeWidth={2}
            aria-hidden
            className="absolute top-7 left-0 duration-[1.125s] ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:top-0"
          />
        </span>
        <span
          className={cx(
            "relative block h-5 overflow-hidden leading-5 transition-opacity duration-200",
            expanded ? "opacity-100 delay-100" : "opacity-0",
          )}
        >
          <span className="block duration-[1.125s] ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:-translate-y-7">
            {label}
          </span>
          <span
            aria-hidden
            className="absolute top-7 left-0 duration-[1.125s] ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:top-0"
          >
            {label}
          </span>
        </span>
      </button>

      {active && !expanded && (
        <motion.span
          layoutId="rail-notch"
          transition={spring}
          aria-hidden
          className="pointer-events-none absolute top-[10px] -right-[18px] h-5 w-[6px] rounded-r-full bg-f900"
        />
      )}

      {!expanded && (
        <span
          role="tooltip"
          className="pointer-events-none absolute top-1/2 left-full z-50 ml-[26px] -translate-x-1 -translate-y-1/2 rounded-lg bg-f900 px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-white opacity-0 shadow-lg shadow-black/20 transition-all duration-150 group-focus-within:translate-x-0 group-focus-within:opacity-100 group-hover:translate-x-0 group-hover:opacity-100"
        >
          <span className="absolute top-1/2 -left-1 h-2 w-2 -translate-y-1/2 rotate-45 bg-f900" />
          <span className="relative">{label}</span>
        </span>
      )}
    </div>
  );
}

export default function App({ onLogout }: { onLogout: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const [confirming, setConfirming] = useState(false);
  const [page, setPage] = useState<Id>("dashboard");
  const search = useRef<HTMLInputElement>(null);
  const main = useRef<HTMLElement>(null);
  const [changingPassword, setChangingPassword] = useState(false);
  const qc = useQueryClient();
  const [expanded, setExpanded] = useState(() => {
    try {
      return localStorage.getItem("sidebar-expanded") === "true";
    } catch {
      return false;
    }
  });
  const { me, canOpen } = useCan();
  // If the chosen page is not allowed, show the first page that is
  const current: Id | undefined = canOpen(page)
    ? page
    : nav.find((n) => canOpen(n.id))?.id;

  useEffect(() => {
    if (me && !["admin", "staff"].includes(me.role)) {
      qc.clear();
      onLogout();
    }
  }, [me, qc, onLogout]);
  useEffect(() => {
    try {
      localStorage.setItem("sidebar-expanded", String(expanded));
    } catch {
      /* storage unavailable */
    }
  }, [expanded]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === "k") {
        e.preventDefault();
        search.current?.focus();
      } else if (key === "b") {
        e.preventDefault();
        setExpanded((o) => !o);
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  useEffect(() => {
    main.current?.scrollTo(0, 0);
  }, [current]);

  const views = {
    dashboard: <Dashboard go={(p) => setPage(p as Id)} />,
    pos: <POS />,
    plants: <Plants />,
    orders: <Orders />,
    employees: <Employees />,
    irrigation: <Irrigation />,
    ai: <Detection />,
    rentals: <Soon title="Rentals" />,
    reports: <Soon title="Reports & Analytics" />,
    settings: <Settings />,
  };

  return (
    <>
      {/* App shell is pinned to the viewport height, so the sidebar never changes size */}
      <div ref={root} style={appBg} className="h-screen w-full overflow-hidden">
        <div className="flex h-full w-full">
          {/* Floating pill sidebar */}
          <aside className="relative z-20 h-full shrink-0 p-3">
            <motion.div
              initial={false}
              animate={{ width: expanded ? 232 : 64 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="flex h-full flex-col rounded-[32px] bg-f900 px-3 py-5 text-white shadow-xl shadow-black/20 ring-1 ring-white/5 [@media(max-height:700px)]:py-3"
            >
              {/* Brand */}
              <div className="relative mb-5 h-10 w-10 shrink-0 [@media(max-height:700px)]:mb-3">
                <span className="grid h-10 w-10 place-items-center">
                  <img
                    src={plantifyLogo}
                    alt="Plantify Logo"
                    className="h-10 w-10 object-contain"
                  />
                </span>
                <span
                  aria-hidden={!expanded}
                  className={cx(
                    "pointer-events-none absolute top-1/2 left-[52px] -translate-y-1/2 text-[28px] rugis-font font-extrabold tracking-tight whitespace-nowrap transition-opacity duration-200",
                    expanded ? "opacity-100 delay-100" : "opacity-0",
                  )}
                >
                  Plantify
                </span>
              </div>

              {/* Main navigation */}
              <nav
                className="mt-3 flex shrink-0 grow flex-col gap-1.5 [@media(max-height:700px)]:gap-1.5"
                aria-label="Main"
              >
                {nav
                  .filter((n) => canOpen(n.id))
                  .map(({ id, label, icon }) => (
                    <RailButton
                      key={id}
                      icon={icon}
                      label={label}
                      expanded={expanded}
                      active={current === id}
                      onClick={() => setPage(id)}
                    />
                  ))}
              </nav>

              {/* Utilities */}
              <div className="mt-3 flex shrink-0 flex-col gap-1.5 border-t border-white/10 pt-3 [@media(max-height:700px)]:mt-2 [@media(max-height:700px)]:gap-0.5 [@media(max-height:700px)]:pt-2">
                <RailButton
                  icon={expanded ? PanelLeftClose : PanelLeftOpen}
                  label={expanded ? "Collapse" : "Expand"}
                  expanded={expanded}
                  onClick={() => setExpanded((o) => !o)}
                />
              </div>
            </motion.div>
          </aside>

          {/* Right column: min-h-0 lets it shrink so only <main> scrolls */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div className="flex h-20 shrink-0 items-center gap-4 px-6 pt-1">
              <label className="relative w-80">
                <Search
                  size={16}
                  className="absolute top-1/2 left-4 -translate-y-1/2 text-mute"
                />
                <input
                  ref={search}
                  placeholder="Search anything…  (Ctrl + K)"
                  className={cx(
                    "h-11 w-full rounded-2xl bg-[#e4ebe6] pr-4 pl-11 text-sm text-f900 outline-none transition-shadow placeholder:text-mute",
                    insetSm,
                    "focus:shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff,0_0_0_2px_rgba(30,154,86,.45)]",
                  )}
                />
              </label>
              <div className="ml-auto flex items-center gap-5">
                <button
                  aria-label="Notifications"
                  className={cx(
                    "relative grid h-11 w-11 cursor-pointer place-items-center rounded-full bg-[#e4ebe6] text-f900 transition-all hover:text-f600",
                    raisedSm,
                    "active:shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]",
                    "focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
                  )}
                >
                  <NotificationBell onNavigate={(p) => setPage(p as Id)} />
                  <span className="absolute top-2.5 right-2.5 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-[#e4ebe6]" />
                </button>
                <ProfileMenu
                  onOpenSettings={
                    canOpen("settings") ? () => setPage("settings") : undefined
                  }
                  onChangePassword={() => setChangingPassword(true)}
                  onLogout={() => setConfirming(true)}
                />
              </div>
            </div>

            {/* Pages carry their own padding and surface, so keep this tight */}
            <main
              ref={main}
              className="min-h-0 flex-1 overflow-y-auto px-3 pt-1 pb-4"
            >
              {/* every page root has its own solid card background: clear it so the gradient shows through */}
              <div
                key={current}
                className="page mx-auto max-w-[1280px] [&>*]:!bg-transparent"
              >
                {current && views[current]}
              </div>
            </main>
          </div>
        </div>
      </div>
      <LogoutSnap
        open={confirming}
        targetRef={root}
        onClose={() => setConfirming(false)}
        onDone={async () => {
           qc.clear(); // purane user ka cached data (name, stats) saaf
          onLogout();
        }}
      />
      {/* <LogoutSnap
        open={confirming}
        targetRef={root}
        onClose={() => setConfirming(false)}
        onDone={() => {
          qc.clear(); // purane user ka cached data (name, stats) saaf
          onLogout();
        }}
      /> */}
      {changingPassword && (
        <ChangePasswordModal onClose={() => setChangingPassword(false)} />
      )}
    </>
  );
}
