import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Check, ChevronDown, Copy, Eye, EyeOff, KeyRound, RefreshCw, Search, Sprout, Trash2, UserPlus } from "lucide-react";
import { PageHeader, cx } from "../ui";
import { useCan } from "../hooks/useCan";
import { createStaff, listStaff, readSettings, updatePermissions, writeSettings } from "../types/settingsApi";

const tabs = ["General", "Website", "Mobile App", "Irrigation", "AI & ML", "Notifications", "Users & Roles"];
const mods = ["Smart Irrigation Module", "AI Plant Detection", "Sales Prediction", "Plant Rentals", "Online Delivery"];

const line = "border border-slate-200";
const field = cx("mt-1.5 h-10 w-full appearance-none rounded-lg bg-white px-3 text-sm font-normal text-f900 outline-none transition placeholder:text-mute focus:border-f600 focus:ring-3 focus:ring-f600/15", line);
const labelCls = "block text-sm font-medium text-slate-600";

/* ---------- Settings data ---------- */
type Value = string | boolean;
type Config = Record<string, Value>;
type Item = { key: string; label: string; value: Value; type?: "text" | "email" | "number" | "time" | "url" | "tel"; options?: string[]; hint?: string };
type Section = { title: string; items: Item[] };
const i = (key: string, label: string, value: Value, extra: Partial<Item> = {}): Item => ({ key, label, value, ...extra });

const sections: Record<string, Section[]> = {
  Website: [
    { title: "Storefront", items: [
      i("web.title", "Site title", "Plantify - Online Plant Nursery"),
      i("web.url", "Website URL", "https://plantify.pk", { type: "url" }),
      i("web.currency", "Currency", "PKR", { options: ["PKR", "USD"] }),
      i("web.banner", "Announcement banner text", "Free delivery on orders above Rs. 3000"),
      i("web.maintenance", "Maintenance mode", false, { hint: "Visitors see a 'back soon' page" }),
    ] },
    { title: "Orders & Checkout", items: [
      i("web.deliveryFee", "Delivery fee (Rs.)", "250", { type: "number" }),
      i("web.freeAbove", "Free delivery above (Rs.)", "3000", { type: "number" }),
      i("web.cod", "Cash on delivery", true),
      i("web.guest", "Guest checkout", true),
      i("web.reviews", "Customer reviews", true),
    ] },
  ],
  "Mobile App": [
    { title: "App Release", items: [
      i("app.version", "Latest version", "1.0.0"),
      i("app.minVersion", "Minimum supported version", "1.0.0", { hint: "Older versions are asked to update" }),
      i("app.store", "Play Store link", "", { type: "url" }),
      i("app.forceUpdate", "Force update", false),
    ] },
    { title: "App Features", items: [
      i("app.scanner", "Plant scanner", true),
      i("app.reminders", "Watering reminders", true),
      i("app.wishlist", "Wishlist", true),
      i("app.support", "Support phone", "", { type: "tel" }),
    ] },
  ],
  Irrigation: [
    { title: "Moisture Thresholds", items: [
      i("irr.min", "Start watering below (%)", "35", { type: "number" }),
      i("irr.max", "Stop watering above (%)", "65", { type: "number" }),
      i("irr.duration", "Max run time (minutes)", "15", { type: "number" }),
      i("irr.auto", "Automatic mode", true, { hint: "Sensors control the pump" }),
    ] },
    { title: "Schedule & Safety", items: [
      i("irr.morning", "Morning cycle", "06:00", { type: "time" }),
      i("irr.evening", "Evening cycle", "18:00", { type: "time" }),
      i("irr.rain", "Skip when rain is forecast", true),
      i("irr.lowWater", "Stop pump on low tank level", true),
    ] },
  ],
  "AI & ML": [
    { title: "Plant Detection", items: [
      i("ai.confidence", "Minimum confidence (%)", "75", { type: "number" }),
      i("ai.disease", "Disease detection", true),
      i("ai.tips", "Show care tips with results", true),
    ] },
    { title: "Sales Prediction", items: [
      i("ai.horizon", "Forecast period", "30 days", { options: ["7 days", "30 days", "90 days"] }),
      i("ai.retrain", "Retrain model", "Weekly", { options: ["Daily", "Weekly", "Monthly"] }),
      i("ai.restock", "Restock suggestions", true),
    ] },
  ],
  Notifications: [
    { title: "Channels", items: [
      i("ntf.email", "Email notifications", true),
      i("ntf.sms", "SMS notifications", false),
      i("ntf.push", "Push notifications", true),
      i("ntf.to", "Send admin alerts to", "info@plantify.pk", { type: "email" }),
    ] },
    { title: "Alert Me About", items: [
      i("ntf.order", "New orders", true),
      i("ntf.stock", "Low stock", true),
      i("ntf.stockAt", "Low stock limit (units)", "10", { type: "number" }),
      i("ntf.irrigation", "Irrigation failures", true),
      i("ntf.rental", "Rental returns due", true),
    ] },
  ],
};

const defaults: Config = {
  name: "Plantify",
  email: "info@plantify.pk",
  timezone: "Asia/Karachi",
  ...Object.fromEntries(mods.map((m) => [m, true])),
  ...Object.fromEntries(Object.values(sections).flatMap((s) => s.flatMap((x) => x.items.map((it) => [it.key, it.value])))),
};

const loadConfig = (): Config => ({ ...defaults, ...readSettings() });

function validate(c: Config): string {
  if (!String(c.name).trim()) return "Business name is required.";
  if (!/^\S+@\S+\.\S+$/.test(String(c.email))) return "Enter a valid business email.";
  if (Number(c["irr.min"]) >= Number(c["irr.max"])) return "Irrigation: start level must be lower than stop level.";
  const conf = Number(c["ai.confidence"]);
  if (conf < 0 || conf > 100) return "AI: confidence must be between 0 and 100.";
  return "";
}

/* ---------- Users & roles data ---------- */
const roles = {
  Admin: "Full access: settings, users, orders, products, reports",
  Staff: "Only what the admin allows",
};
const permissions = {
  "orders.view": "View orders",
  "orders.update": "Update order status",
  "products.manage": "Add and edit products",
  "inventory.manage": "Manage inventory",
  "bills.manage": "Bills and quotations",
  "customers.manage": "Manage customers",
  "passports.manage": "Plant passports",
  "delivery.manage": "Delivery and vehicles",
  "content.manage": "FAQs, reviews and subscribers",
  "reports.view": "View reports",
  "irrigation.manage": "Control irrigation",
  "settings.update": "Change system settings",
};
const basic = ["orders.view"];
type Role = keyof typeof roles;
type User = { id: string; name: string; email: string; role: Role; active: boolean; permissions: string[] };

function makePassword(length = 12) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#$%&*";
  return Array.from(crypto.getRandomValues(new Uint32Array(length)), (n) => chars[n % chars.length]).join("");
}

/* ---------- Building blocks ---------- */
function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={cx("space-y-4 rounded-xl bg-white p-6 shadow-sm", line)}>
      <h2 className="font-bold text-f900">{title}</h2>
      {children}
    </section>
  );
}

function Button({ children, onClick, className, type = "button", disabled, label, primary }: {
  children: ReactNode; onClick?: () => void; className?: string; type?: "button" | "submit"; disabled?: boolean; label?: string; primary?: boolean;
}) {
  return (
    <button type={type} onClick={onClick} disabled={disabled} aria-label={label} title={label}
      className={cx("inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border px-4 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50 disabled:cursor-not-allowed disabled:opacity-40",
        primary ? "border-transparent bg-[#1e9a56] text-white hover:bg-[#178247]" : "border-slate-200 bg-white text-f800 hover:bg-slate-50", className)}>
      {children}
    </button>
  );
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={cx("relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50 focus-visible:ring-offset-2", on ? "bg-[#1e9a56]" : "bg-slate-300")}>
      <span className={cx("absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform", on && "translate-x-5")} />
    </button>
  );
}

function ToggleRow({ label, hint, on, onChange }: { label: string; hint?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4 last:border-0 last:pb-0">
      <span>
        <span className="block text-sm font-medium text-f900">{label}</span>
        {hint && <span className="block text-xs text-mute">{hint}</span>}
      </span>
      <Toggle label={label} on={on} onChange={onChange} />
    </div>
  );
}

function Select({ value, options, onChange, label }: { value: string; options: string[]; onChange: (v: string) => void; label: string }) {
  return (
    <span className="relative block">
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={cx(field, "cursor-pointer pr-9")}>
        {options.map((o) => <option key={o}>{o}</option>)}
      </select>
      <ChevronDown size={16} className="pointer-events-none absolute top-1/2 right-3 mt-[3px] -translate-y-1/2 text-mute" />
    </span>
  );
}

function Dialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/30 p-4" onClick={onClose}>
      <motion.div role="dialog" aria-modal="true" aria-label={title} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
        onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
        <h3 className="mb-3 text-lg font-bold text-f900">{title}</h3>
        {children}
      </motion.div>
    </div>
  );
}

function PermissionList({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <fieldset>
      <legend className={labelCls}>Access and permissions</legend>
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {Object.entries(permissions).map(([key, text]) => (
          <label key={key} className={cx("flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-f900", line)}>
            <input type="checkbox" className="h-4 w-4 accent-[#1e9a56]" checked={value.includes(key)}
              onChange={(e) => onChange(e.target.checked ? [...value, key] : value.filter((k) => k !== key))} />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/* ---------- Users & Roles tab ---------- */
type Confirm = { title: string; text: string; action: string; run: () => void };

function UsersTab() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("Staff");
  const [password, setPassword] = useState(() => makePassword());
  const [show, setShow] = useState(false);
  const [perms, setPerms] = useState<string[]>(basic);
  const [editing, setEditing] = useState<User | null>(null);
  const [saveError, setSaveError] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [credentials, setCredentials] = useState<{ email: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const isLastAdmin = (u: User) => u.role === "Admin" && u.active && users.filter((x) => x.role === "Admin" && x.active).length === 1;
  const patch = (id: string, change: Partial<User>) => setUsers((list) => list.map((u) => (u.id === id ? { ...u, ...change } : u)));
  const closeCredentials = () => { setCredentials(null); setCopied(false); };

  async function create() {
    const user = { name: name.trim(), email: email.trim().toLowerCase(), role };
    setBusy(true);
    setError("");
    try {
      const { user: saved } = await createStaff({ name: user.name, email: user.email, password, role: role.toLowerCase(), permissions: role === "Staff" ? perms : [] });
      // The password is deliberately not kept in the users list
      setUsers((list) => [...list, { ...user, id: saved._id, active: true, permissions: role === "Staff" ? perms : [] }]);
      setCredentials({ email: user.email, password });
      setName("");
      setEmail("");
      setRole("Staff");
      setPassword(makePassword());
      setShow(false);
      setPerms(basic);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create the user.");
    } finally {
      setBusy(false);
    }
  }

  async function saveAccess() {
    if (!editing) return;
    setSaveError("");
    try {
      await updatePermissions(editing.id, editing.permissions);
      patch(editing.id, { permissions: editing.permissions });
      setEditing(null);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Could not save permissions.");
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!name.trim()) return setError("Enter the user's name.");
    if (!/^\S+@\S+\.\S+$/.test(clean)) return setError("Enter a valid email address.");
    if (users.some((u) => u.email === clean)) return setError("A user with this email already exists.");
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    setError("");
    if (role === "Admin") setConfirm({ title: "Give admin access?", text: `${clean} will have full control, including managing other users.`, action: "Create admin", run: create });
    else create();
  }

  function changeRole(u: User, next: Role) {
    if (isLastAdmin(u) && next !== "Admin") return setError("At least one active admin is required.");
    setError("");
    if (next === "Admin") setConfirm({ title: "Give admin access?", text: `${u.name} (${u.email}) will have full control.`, action: "Make admin", run: () => patch(u.id, { role: next }) });
    else patch(u.id, { role: next });
  }

  const copy = async () => {
    if (!credentials) return;
    try {
      await navigator.clipboard.writeText(`Email: ${credentials.email}\nTemporary password: ${credentials.password}`);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  useEffect(() => {
    listStaff()
      .then((list) =>
        setUsers(
          list
            .filter((u) => u.role === "admin" || u.role === "staff")
            .map((u) => ({ id: u._id, name: u.name, email: u.email, role: u.role === "admin" ? "Admin" : "Staff", active: u.isActive, permissions: u.permissions ?? [] })),
        ),
      )
      .catch(() => setError("Could not load users."))
      .finally(() => setLoading(false));
  }, []);

  const shown = users.filter((u) => `${u.name} ${u.email} ${u.role}`.toLowerCase().includes(query.toLowerCase()));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Panel title="Add new user">
          <form onSubmit={submit} noValidate className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className={labelCls}>Full name
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ali Khan" className={field} />
              </label>
              <label className={labelCls}>Email address
                <input type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="user@example.com" className={field} />
              </label>
            </div>
            <label className={labelCls}>Role
              <Select label="Role" value={role} options={Object.keys(roles)} onChange={(v) => setRole(v as Role)} />
            </label>
            <div>
              <label htmlFor="temp-password" className={labelCls}>Default (temporary) password</label>
              <div className="flex items-end gap-2">
                <input id="temp-password" type={show ? "text" : "password"} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={field} />
                <Button label={show ? "Hide password" : "Show password"} onClick={() => setShow(!show)}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</Button>
                <Button label="Generate password" onClick={() => setPassword(makePassword())}><RefreshCw size={16} /></Button>
              </div>
            </div>
            {role === "Staff" && <PermissionList value={perms} onChange={setPerms} />}
            <Button primary type="submit" disabled={busy} className="w-full"><UserPlus size={16} /> {busy ? "Creating..." : "Create user"}</Button>
          </form>
        </Panel>

        <Panel title="Role permissions">
          <ul className="space-y-2">
            {Object.entries(roles).map(([r, text]) => (
              <li key={r} className={cx("rounded-lg px-3 py-3", r === role && "bg-emerald-100/60")}>
                <p className="flex justify-between text-sm font-semibold text-f900">
                  {r}<span className="text-xs font-normal text-mute">{users.filter((u) => u.role === r).length} users</span>
                </p>
                <p className="mt-0.5 text-xs text-mute">{text}</p>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</p>}

      <Panel title={`Team members (${users.length})`}>
        <label className="relative block sm:w-72">
          <Search size={16} className="pointer-events-none absolute top-1/2 left-3 mt-[3px] -translate-y-1/2 text-mute" />
          <input aria-label="Search users" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search users" className={cx(field, "pl-9")} />
        </label>
        <ul className="divide-y divide-slate-100">
          {shown.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-4 py-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-100 font-bold text-emerald-800">{u.name.charAt(0).toUpperCase()}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-f900">{u.name}</p>
                <p className="truncate text-xs text-mute">{u.email} · {u.active ? "Active" : "Disabled"}</p>
              </div>
              <div className="-mt-1.5 w-36">
                <Select label={`Role of ${u.name}`} value={u.role} options={Object.keys(roles)} onChange={(v) => changeRole(u, v as Role)} />
              </div>
              {u.role === "Staff" && (
                <Button onClick={() => { setSaveError(""); setEditing(u); }}>Access ({u.permissions.length})</Button>
              )}
              <Toggle label={`${u.name} account active`} on={u.active}
                onChange={(v) => (isLastAdmin(u) ? setError("At least one active admin is required.") : patch(u.id, { active: v }))} />
              <Button label={`Delete ${u.name}`} disabled={isLastAdmin(u)}
                onClick={() => setConfirm({ title: "Delete user?", text: `${u.name} (${u.email}) will lose access permanently.`, action: "Delete", run: () => setUsers((list) => list.filter((x) => x.id !== u.id)) })}>
                <Trash2 size={16} />
              </Button>
            </li>
          ))}
          {shown.length === 0 && <li className="py-6 text-center text-sm text-mute">{loading ? "Loading users..." : query ? "No users match your search." : "No admin or staff users yet."}</li>}
        </ul>
      </Panel>

      {editing && (
        <Dialog title={`Access for ${editing.name}`} onClose={() => setEditing(null)}>
          <PermissionList value={editing.permissions} onChange={(v) => setEditing({ ...editing, permissions: v })} />
          {saveError && <p role="alert" className="mt-3 text-sm text-red-700">{saveError}</p>}
          <div className="mt-5 flex justify-end gap-3">
            <Button onClick={() => setEditing(null)}>Cancel</Button>
            <Button primary onClick={saveAccess}>Save access</Button>
          </div>
        </Dialog>
      )}

      {confirm && (
        <Dialog title={confirm.title} onClose={() => setConfirm(null)}>
          <p className="mb-6 text-sm text-mute">{confirm.text}</p>
          <div className="flex justify-end gap-3">
            <Button onClick={() => setConfirm(null)}>Cancel</Button>
            <Button className="!text-red-700" onClick={() => { confirm.run(); setConfirm(null); }}>{confirm.action}</Button>
          </div>
        </Dialog>
      )}

      {credentials && (
        <Dialog title="User created" onClose={closeCredentials}>
          <p className="mb-4 text-sm text-mute">Share these securely. The password will not be shown again.</p>
          <div className="mb-6 space-y-1 rounded-lg bg-slate-100 p-4 text-sm break-all text-f900">
            <p>{credentials.email}</p>
            <p className="flex items-center gap-2 font-mono"><KeyRound size={14} /> {credentials.password}</p>
          </div>
          <div className="flex justify-end gap-3">
            <Button onClick={copy}>{copied ? <Check size={16} /> : <Copy size={16} />} {copied ? "Copied" : "Copy"}</Button>
            <Button primary onClick={closeCredentials}>Done</Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

/* ---------- Page ---------- */
export default function Settings() {
  const { isAdmin } = useCan(); // user management is admin-only
  const [tab, setTab] = useState("General");
  const [config, setConfig] = useState<Config>(loadConfig);
  const [savedConfig, setSavedConfig] = useState<Config>(config);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const dirty = JSON.stringify(config) !== JSON.stringify(savedConfig);
  const set = (key: string, value: Value) => {
    setConfig((c) => ({ ...c, [key]: value }));
    setStatus(null);
  };
  const activeCount = mods.filter((m) => config[m]).length;

  function save() {
    const problem = validate(config);
    if (problem) return setStatus({ ok: false, text: problem });
    try {
      writeSettings(config);
      setSavedConfig(config);
      setStatus({ ok: true, text: "Settings saved." });
    } catch {
      setStatus({ ok: false, text: "Could not save settings." });
    }
  }

  const renderItem = (it: Item) => {
    if (typeof it.value === "boolean")
      return <ToggleRow key={it.key} label={it.label} hint={it.hint} on={Boolean(config[it.key])} onChange={(v) => set(it.key, v)} />;
    return (
      <label key={it.key} className={labelCls}>
        {it.label}
        {it.options ? (
          <Select label={it.label} value={String(config[it.key])} options={it.options} onChange={(v) => set(it.key, v)} />
        ) : (
          <input type={it.type ?? "text"} min={it.type === "number" ? 0 : undefined} value={String(config[it.key])} onChange={(e) => set(it.key, e.target.value)} className={field} />
        )}
        {it.hint && <span className="mt-1 block text-xs font-normal text-mute">{it.hint}</span>}
      </label>
    );
  };

  return (
    <div className="min-h-full rounded-2xl bg-slate-50 p-8">
      <PageHeader crumb="Settings" title="System Settings" sub="Configure your Plantify platform"
        action={<Button primary onClick={save} disabled={!dirty}>{!dirty && status?.ok ? <><Check size={16} /> Saved</> : "Save changes"}</Button>} />

      <div className="mt-6 grid grid-cols-1 items-start gap-8 lg:grid-cols-[200px_minmax(0,1fr)]">
        <nav role="tablist" aria-orientation="vertical" className="flex gap-1 overflow-x-auto lg:sticky lg:top-6 lg:flex-col">
          {tabs.filter((t) => isAdmin || t !== "Users & Roles").map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
              className={cx("relative shrink-0 cursor-pointer rounded-lg px-4 py-2.5 text-left text-sm font-semibold whitespace-nowrap transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
                tab === t ? "text-white" : "text-slate-600 hover:bg-slate-100 hover:text-f900")}>
              {tab === t && (
                <motion.span layoutId="settings-tab" aria-hidden
                  transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  className="absolute inset-0 rounded-lg bg-gradient-to-r from-[#1e9a56] to-[#2fb96d] shadow-md shadow-emerald-600/30" />
              )}
              <span className="relative">{t}</span>
            </button>
          ))}
        </nav>

        <div className="min-w-0">
          {(status || dirty) && (
            <p role="status" className={cx("mb-5 rounded-lg bg-white px-4 py-3 text-sm font-medium", line, status && !status.ok ? "text-red-700" : "text-f700")}>
              {status?.text ?? "You have unsaved changes."}
            </p>
          )}

          {tab === "Users & Roles" ? null : (
            <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
              {tab === "General" ? (
                <>
                  <Panel title="General settings">
                    <div className="flex items-center gap-4 border-b border-slate-100 pb-4">
                      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#1e9a56] text-white"><Sprout size={24} /></span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-bold text-f900">{String(config.name) || "Plantify"}</p>
                        <p className="text-xs text-mute">Brand logo</p>
                      </div>
                      <Button>Change logo</Button>
                    </div>
                    {renderItem(i("name", "Business name", ""))}
                    {renderItem(i("email", "Email address", "", { type: "email" }))}
                    {renderItem(i("timezone", "Timezone", "", { options: ["Asia/Karachi", "UTC"] }))}
                  </Panel>
                  <Panel title="System features">
                    <p className="text-xs text-mute">{activeCount} of {mods.length} active</p>
                    {mods.map((m) => <ToggleRow key={m} label={m} on={Boolean(config[m])} onChange={(v) => set(m, v)} />)}
                  </Panel>
                </>
              ) : (
                sections[tab].map((s) => <Panel key={s.title} title={s.title}>{s.items.map(renderItem)}</Panel>)
              )}
            </div>
          )}

          {/* Stays mounted so added users survive tab switches */}
          <div hidden={tab !== "Users & Roles"}>
            {isAdmin && <UsersTab />}
          </div>
        </div>
      </div>
    </div>
  );
}