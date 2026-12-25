import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronDown,
  KeyRound,
  LogOut,
  Mail,
  Phone,
  Settings as Cog,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { cx } from "../ui";
import { useMe } from "../hooks/useMe";

const raisedSm = "shadow-[5px_5px_11px_#b8c4bc,-5px_-5px_11px_#ffffff]";
const insetSm = "shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]";
const popup = "shadow-[12px_12px_26px_#b0bdb5,-12px_-12px_26px_#ffffff]";

const roleLabel = (r?: string) =>
  r === "admin" ? "Administrator" : r ? r.charAt(0).toUpperCase() + r.slice(1) : "";

const initials = (name?: string) =>
  (name ?? "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

function Item({
  icon: Icon,
  label,
  onClick,
  danger,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={cx(
        "flex h-10 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-sm font-medium transition-all",
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
        danger ? "text-red-600 hover:bg-red-500/10" : "text-f900 hover:text-f600",
        "hover:shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]",
      )}
    >
      <Icon size={17} className={danger ? "text-red-500" : "text-f600"} />
      {label}
    </button>
  );
}

export default function ProfileMenu({
  onOpenSettings,
  onChangePassword,
  onLogout,
}: {
  onOpenSettings?: () => void;
  onChangePassword: () => void;
  onLogout: () => void;
}) {
  const { data: me, isPending, isError } = useMe();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  
  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  const run = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={cx(
          "flex cursor-pointer items-center gap-3 rounded-full bg-[#e4ebe6] py-1.5 pr-4 pl-1.5 text-left",
          raisedSm,
          "focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
        )}
      >
        <span
          className={cx(
            "grid h-10 w-10 place-items-center rounded-full bg-[#e4ebe6] font-bold text-f800",
            insetSm,
          )}
        >
          {isPending ? "" : initials(me?.name) || <UserRound size={18} />}
        </span>
        <div className="min-w-[96px] leading-tight">
          {isPending ? (
            <>
              <span className="block h-3.5 w-24 animate-pulse rounded bg-f900/10" />
              <span className="mt-1.5 block h-3 w-16 animate-pulse rounded bg-f900/10" />
            </>
          ) : (
            <>
              <p className="max-w-[160px] truncate text-sm font-semibold text-f900">
                {me?.name ?? (isError ? "Account" : "")}
              </p>
              <p className="text-xs text-mute">{roleLabel(me?.role)}</p>
            </>
          )}
        </div>
        <ChevronDown
          size={16}
          className={cx("text-mute transition-transform duration-200", open && "rotate-180")}
        />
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
            className={cx(
              "absolute top-full right-0 z-50 mt-3 w-72 rounded-3xl bg-[#e4ebe6] p-3",
              popup,
            )}
          >
            {/* Identity of the logged-in user */}
            <div className={cx("mb-2 rounded-2xl bg-[#e4ebe6] p-4", insetSm)}>
              <div className="flex items-center gap-3">
                <span
                  className={cx(
                    "grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#e4ebe6] text-lg font-bold text-f800",
                    raisedSm,
                  )}
                >
                  {initials(me?.name) || <UserRound size={20} />}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-f900">{me?.name}</p>
                  {me?.role && (
                    <span className="mt-0.5 inline-block rounded-full bg-f600/15 px-2 py-0.5 text-[11px] font-semibold text-f700">
                      {roleLabel(me.role)}
                    </span>
                  )}
                </div>
              </div>
              <dl className="mt-3 space-y-1.5 text-xs text-mute">
                {me?.email && (
                  <div className="flex items-center gap-2">
                    <Mail size={13} className="shrink-0" />
                    <dd className="truncate">{me.email}</dd>
                  </div>
                )}
                {me?.phone && (
                  <div className="flex items-center gap-2">
                    <Phone size={13} className="shrink-0" />
                    <dd className="truncate">{me.phone}</dd>
                  </div>
                )}
              </dl>
            </div>

            {onOpenSettings && <Item icon={UserRound} label="My Profile" onClick={run(onOpenSettings!)} />}
           <Item icon={KeyRound} label="Change Password" onClick={run(onChangePassword)} />
            {onOpenSettings && <Item icon={Cog} label="Settings" onClick={run(onOpenSettings!)} />}
            <div className="my-2 h-px bg-f900/10" />
            <Item icon={LogOut} label="Log out" danger onClick={run(onLogout)} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}