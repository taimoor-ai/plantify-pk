import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Banknote, Bell, CheckCircle2, MessageSquare, ShoppingCart, Sprout, type LucideIcon } from "lucide-react";
import { cx } from "../ui";
import { useCan } from "../hooks/useCan";
import { useNotifications, type Notice } from "../hooks/useNotifications";

const raisedSm = "shadow-[5px_5px_11px_#b8c4bc,-5px_-5px_11px_#ffffff]";
const insetSm = "shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]";
const popup = "shadow-[12px_12px_26px_#b0bdb5,-12px_-12px_26px_#ffffff]";

const icons: Record<Notice["type"], LucideIcon> = {
  order: ShoppingCart,
  "stock-out": AlertTriangle,
  "stock-low": Sprout,
  bill: Banknote,
  review: MessageSquare,
};
const tones: Record<Notice["tone"], string> = {
  amber: "text-amber-600",
  red: "text-red-500",
  blue: "text-sky-600",
};

const ago = (iso: string | null) => {
  if (!iso) return "";
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
};

// "Seen" is remembered per user in this browser: id -> the count the user last looked at.
const loadSeen = (k: string): Record<string, number> => {
  try { return JSON.parse(localStorage.getItem(k) ?? "{}"); } catch { return {}; }
};
const saveSeen = (k: string, v: Record<string, number>) => {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ }
};

export default function NotificationBell({ onNavigate }: { onNavigate: (page: string) => void }) {
  const { me, can, canOpen } = useCan();
  const { data } = useNotifications();
  // Only notices about things this user is allowed to open
  const items = useMemo(
    () => (data?.items ?? []).filter((i) => (i.type === "review" ? can("content.manage") : i.page ? canOpen(i.page) : true)),
    [data, me], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const storeKey = `notif-seen:${me?._id ?? ""}`;

  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState<Record<string, number>>({});
  const [highlight, setHighlight] = useState<string[]>([]);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => { if (me) setSeen(loadSeen(storeKey)); }, [me, storeKey]);

  // An item is unread when its count is higher than what the user last saw
  const unreadIds = useMemo(
    () => (me ? items.filter((i) => i.count > (seen[i.id] ?? 0)).map((i) => i.id) : []),
    [items, seen, me],
  );

  // If a problem shrinks or gets fixed, lower the remembered count so a new rise shows up as unread again
  useEffect(() => {
    if (!me || !data) return;
    const next = { ...seen };
    let changed = false;
    for (const id of Object.keys(next)) {
      const c = items.find((i) => i.id === id)?.count ?? 0;
      if (next[id] > c) { next[id] = c; changed = true; }
    }
    if (changed) { setSeen(next); saveSeen(storeKey, next); }
  }, [items, data, me, seen, storeKey]);

  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, [open]);

  const toggle = () => {
    if (!open) {
      setHighlight(unreadIds); // keep them highlighted while the list is open
      const next = Object.fromEntries(items.map((i) => [i.id, i.count]));
      setSeen(next);
      saveSeen(storeKey, next);
    }
    setOpen((o) => !o);
  };

  const unread = unreadIds.length;

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-label={unread ? `Notifications, ${unread} new` : "Notifications"}
        aria-haspopup="menu"
        aria-expanded={open}
        className={cx(
          "relative grid h-11 w-11 cursor-pointer place-items-center rounded-full bg-[#e4ebe6] text-f900 transition-all hover:text-f600",
          raisedSm,
          "active:shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]",
          "focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
        )}
      >
        <Bell size={19} />
        <AnimatePresence>
          {unread > 0 && (
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
              transition={{ type: "spring", stiffness: 520, damping: 28 }}
              className="absolute -top-0.5 -right-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white ring-2 ring-[#e4ebe6]"
            >
              {unread > 9 ? "9+" : unread}
            </motion.span>
          )}
        </AnimatePresence>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 520, damping: 36 }}
            style={{ transformOrigin: "top right" }}
            className={cx("absolute top-full right-0 z-50 mt-3 w-80 rounded-3xl bg-[#e4ebe6] p-3", popup)}
          >
            <h2 className="px-2 pt-1 pb-2 text-sm font-bold text-f900">Notifications</h2>

            {items.length === 0 ? (
              <div className={cx("flex flex-col items-center gap-2 rounded-2xl px-4 py-8 text-center text-sm text-mute", insetSm)}>
                <CheckCircle2 size={22} className="text-f600" />
                You're all caught up
              </div>
            ) : (
              <ul className="space-y-2">
                {items.map((n) => {
                  const Icon = icons[n.type];
                  const fresh = highlight.includes(n.id);
                  const clickable = !!n.page;
                  return (
                    <li key={n.id}>
                      <button
                        type="button"
                        role="menuitem"
                        disabled={!clickable}
                        onClick={() => { setOpen(false); if (n.page) onNavigate(n.page); }}
                        className={cx(
                          "flex w-full items-start gap-3 rounded-2xl bg-[#e4ebe6] p-3 text-left transition-all",
                          fresh ? raisedSm : insetSm,
                          clickable ? "cursor-pointer hover:-translate-y-0.5" : "cursor-default",
                          "focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
                        )}
                      >
                        <span className={cx("mt-0.5 shrink-0", tones[n.tone])}><Icon size={18} /></span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="truncate text-[13px] font-semibold text-f900">{n.title}</span>
                            {fresh && <i className="h-2 w-2 shrink-0 rounded-full bg-red-500" aria-label="new" />}
                          </span>
                          <span className="block text-xs text-mute">{n.body}</span>
                          {n.at && <span className="mt-0.5 block text-[11px] text-mute/80">{ago(n.at)}</span>}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}