import { useEffect, useRef, useState } from "react";
import {
  Bell,
  BarChart3,
  CalendarClock,
  ChevronDown,
  Droplets,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings as Cog,
  ShoppingCart,
  Sparkles,
  Sprout,
  Users,
} from "lucide-react";
import { cx, PlantArt } from "./ui";
import Dashboard from "./pages/Dashboard";
import Plants from "./pages/Plants";
import Orders from "./pages/Orders";
import Irrigation from "./pages/Irrigation";
import Detection from "./pages/Detection";
import Settings from "./pages/Settings";
import { Customers, Soon } from "./pages/Misc";

const nav = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "plants", label: "Plants & Inventory", icon: Sprout },
  { id: "orders", label: "Orders & Sales", icon: ShoppingCart },
  { id: "customers", label: "Customers", icon: Users },
  { id: "irrigation", label: "Smart Irrigation", icon: Droplets },
  { id: "ai", label: "AI Features", icon: Sparkles },
  { id: "rentals", label: "Rentals", icon: CalendarClock },
  { id: "reports", label: "Reports & Analytics", icon: BarChart3 },
  { id: "settings", label: "Settings", icon: Cog },
] as const;
type Id = (typeof nav)[number]["id"];

export default function App() {
  const [page, setPage] = useState<Id>("dashboard");
  const search = useRef<HTMLInputElement>(null);
  const main = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem("sidebar") !== "closed";
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("sidebar", open ? "open" : "closed");
    } catch {
      /* storage unavailable */
    }
  }, [open]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === "k") {
        e.preventDefault();
        search.current?.focus();
      } else if (key === "b") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  useEffect(() => {
    main.current?.scrollTo(0, 0);
  }, [page]);

  const view = {
    dashboard: <Dashboard go={(p) => setPage(p as Id)} />,
    plants: <Plants />,
    orders: <Orders />,
    customers: <Customers />,
    irrigation: <Irrigation />,
    ai: <Detection />,
    rentals: <Soon title="Rentals" />,
    reports: <Soon title="Reports & Analytics" />,
    settings: <Settings />,
  }[page];

  return (
    <div className="flex h-full">
      <aside
        className="relative z-10 shrink-0 transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
        style={{ width: open ? 240 : 72 }}
      >
        <div className="flex h-full flex-col overflow-hidden bg-f900 px-3 py-5 text-white">
          {/* Brand header: logo + collapse button (open) / logo as expand button (closed) */}
          <div
            className={cx(
              "mb-6 flex h-10 items-center",
              open ? "justify-between px-1.5" : "justify-center",
            )}
          >
            {open ? (
              <>
                <div className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-f600 shadow-lg shadow-black/20">
                    <Sprout size={20} strokeWidth={2.2} />
                  </span>
                  <span className="text-xl font-extrabold tracking-tight whitespace-nowrap">
                    Plantify
                  </span>
                </div>
                <button
                  onClick={() => setOpen(false)}
                  aria-label="Collapse sidebar"
                  title="Collapse sidebar (Ctrl+B)"
                  className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-white/60 transition-colors hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                >
                  <PanelLeftClose size={18} />
                </button>
              </>
            ) : (
              <button
                onClick={() => setOpen(true)}
                aria-label="Expand sidebar"
                title="Expand sidebar (Ctrl+B)"
                className="group grid h-10 w-10 cursor-pointer place-items-center rounded-xl bg-f600 shadow-lg shadow-black/20 transition-all hover:bg-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
              >
                <Sprout
                  size={20}
                  strokeWidth={2.2}
                  className="group-hover:hidden"
                />
                <PanelLeftOpen size={19} className="hidden group-hover:block" />
              </button>
            )}
          </div>

          <nav className="flex flex-1 flex-col gap-1" aria-label="Main">
            {nav.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setPage(id)}
                aria-current={page === id ? "page" : undefined}
                aria-label={label}
                title={open ? undefined : label}
                className={cx(
                  "flex min-h-10 cursor-pointer items-center gap-3 rounded-xl px-[15px] text-left text-[13.5px] font-medium whitespace-nowrap transition-colors",
                  page === id
                    ? "bg-f600 text-white"
                    : "text-white/75 hover:bg-white/10 hover:text-white",
                )}
              >
                <Icon size={18} strokeWidth={2} className="shrink-0" />
                <span
                  className={cx(
                    "transition-opacity duration-200",
                    open ? "opacity-100 delay-100" : "opacity-0",
                  )}
                >
                  {label}
                </span>
              </button>
            ))}
          </nav>

          <div
            aria-hidden={!open}
            className={cx(
              "w-[216px] rounded-2xl bg-f800 p-4 transition-opacity duration-200",
              open ? "opacity-100 delay-100" : "pointer-events-none opacity-0",
            )}
          >
            <p className="font-bold">Go Green</p>
            <p className="mt-0.5 text-xs text-white/75">
              Together for a greener Pakistan
            </p>
            <PlantArt kind="tree" hue={10} className="mx-auto mt-2 h-20" />
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-16 shrink-0 items-center gap-4 border-b border-line bg-white px-7">
          <label className="relative w-80">
            <Search
              size={16}
              className="absolute top-1/2 left-3 -translate-y-1/2 text-mute"
            />
            <input
              ref={search}
              placeholder="Search anything…  (Ctrl + K)"
              className="h-10 w-full rounded-xl border border-line bg-canvas pr-3 pl-9 text-sm outline-none placeholder:text-mute focus:border-f600 focus:bg-white"
            />
          </label>
          <div className="ml-auto flex items-center gap-4">
            <button
              aria-label="Notifications"
              className="relative grid h-10 w-10 cursor-pointer place-items-center rounded-xl hover:bg-f50"
            >
              <Bell size={19} />
              <span className="absolute top-2.5 right-2.5 h-2 w-2 rounded-full bg-red-500 ring-2 ring-white" />
            </button>
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-f100 font-bold text-f800">
                TA
              </span>
              <div className="leading-tight">
                <p className="text-sm font-semibold">Taimoor Arshad</p>
                <p className="text-xs text-mute">Administrator</p>
              </div>
              <ChevronDown size={16} className="text-mute" />
            </div>
          </div>
        </div>
        <main ref={main} className="flex-1 overflow-y-auto px-7 py-6">
          <div key={page} className="page mx-auto max-w-[1280px]">
            {view}
          </div>
        </main>
      </div>
    </div>
  );
}