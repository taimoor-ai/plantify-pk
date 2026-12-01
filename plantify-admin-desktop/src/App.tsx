import { useEffect, useRef, useState } from "react";
import { Bell, BarChart3, CalendarClock, ChevronDown, Droplets, LayoutDashboard, Search, Settings as Cog, ShoppingCart, Sparkles, Sprout, Users } from "lucide-react";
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

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        search.current?.focus();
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
      <aside className="flex w-60 shrink-0 flex-col bg-f900 px-3 py-5 text-white">
        <div className="mb-6 flex items-center gap-2.5 px-3">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-f600"><Sprout size={20} strokeWidth={2.2} /></span>
          <span className="text-xl font-extrabold tracking-tight">Plantify</span>
        </div>
        <nav className="flex flex-1 flex-col gap-1" aria-label="Main">
          {nav.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setPage(id)}
              aria-current={page === id ? "page" : undefined}
              className={cx(
                "flex min-h-10 cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-[13.5px] font-medium transition-colors",
                page === id ? "bg-f600 text-white" : "text-white/75 hover:bg-white/10 hover:text-white"
              )}
            >
              <Icon size={18} strokeWidth={2} /> {label}
            </button>
          ))}
        </nav>
        <div className="overflow-hidden rounded-2xl bg-f800 p-4">
          <p className="font-bold">Go Green</p>
          <p className="mt-0.5 text-xs text-white/75">Together for a greener Pakistan</p>
          <PlantArt kind="tree" hue={10} className="mx-auto mt-2 h-20" />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-16 shrink-0 items-center gap-4 border-b border-line bg-white px-7">
          <label className="relative w-80">
            <Search size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-mute" />
            <input
              ref={search}
              placeholder="Search anything…  (Ctrl + K)"
              className="h-10 w-full rounded-xl border border-line bg-canvas pr-3 pl-9 text-sm outline-none placeholder:text-mute focus:border-f600 focus:bg-white"
            />
          </label>
          <div className="ml-auto flex items-center gap-4">
            <button aria-label="Notifications" className="relative grid h-10 w-10 cursor-pointer place-items-center rounded-xl hover:bg-f50">
              <Bell size={19} />
              <span className="absolute top-2.5 right-2.5 h-2 w-2 rounded-full bg-red-500 ring-2 ring-white" />
            </button>
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-f100 font-bold text-f800">TA</span>
              <div className="leading-tight">
                <p className="text-sm font-semibold">Taimoor Arshad</p>
                <p className="text-xs text-mute">Administrator</p>
              </div>
              <ChevronDown size={16} className="text-mute" />
            </div>
          </div>
        </div>
        <main ref={main} className="flex-1 overflow-y-auto px-7 py-6">
          <div key={page} className="page mx-auto max-w-[1280px]">{view}</div>
        </main>
      </div>
    </div>
  );
}
