import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { call } from "../types/employeeApi";
import { cx } from "../ui";
import { motion, MotionConfig } from "framer-motion";
import {
  Banknote, ChevronLeft, ChevronRight, Eye, LayoutGrid, Leaf, List, MoreVertical,
  Pause, Pencil, Plus, Check, Search, Users, UserX, X,
} from "lucide-react";
import type { ZodType } from "zod";
import {
  EMP_STATUS, KINDS, METHODS, ATTENDANCE, LEFT as LEFT_STATUSES,
  employeeBody, employeeUpdate, terminateBody, advanceBody, advanceUpdate, reasonBody,
  adjustmentBody, adjustmentUpdate, bulkBody, generateBody, payBody,
} from "../types/employeesSchema";

const PAGE_SIZE = 8;
const LEFT: string[] = [...LEFT_STATUSES];

const font = "font-['Plus_Jakarta_Sans',sans-serif]";
const focus = "outline-none focus-visible:ring-2 focus-visible:ring-green-700/50";

// Neumorphism (raised / sunk) and iPhone-style glass
const raised = "shadow-[5px_5px_12px_#c3cec6,-5px_-5px_12px_#ffffff]";
const sunk = "shadow-[inset_3px_3px_7px_#c3cec6,inset_-3px_-3px_7px_#ffffff]";
const press = "active:shadow-[inset_3px_3px_7px_#c3cec6,inset_-3px_-3px_7px_#ffffff]";
const chip = "border border-white/80 shadow-[2px_2px_5px_#c3cec6,-2px_-2px_5px_#ffffff]";
const frost = "border border-white/70 backdrop-blur-2xl backdrop-saturate-150";
const glass = cx(frost, "bg-white/45", raised);
const sheet = cx(frost, "bg-[#e8eee9]/80 shadow-2xl");

const panel = cx("rounded-3xl", glass);
const input = cx("h-11 rounded-2xl border border-white/60 bg-[#e8eee9] px-3 text-sm text-slate-800", sunk, focus);
const button = cx("inline-flex cursor-pointer items-center justify-center gap-2 rounded-2xl font-semibold transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-40", focus);
const soft = cx(button, "border border-white/60 bg-[#e8eee9]", raised, press);
const btn = cx(soft, "px-3 py-1.5 text-xs text-slate-700");
const danger = cx(soft, "px-3 py-1.5 text-xs text-red-700");
const primary = cx(button, "h-11 border border-white/30 bg-green-800 px-5 text-sm text-white hover:bg-green-900", raised);
const iconBtn = cx(soft, "h-9 w-9 text-slate-700");

const green = "bg-green-100 text-green-800";
const amber = "bg-amber-100 text-amber-800";
const red = "bg-red-100 text-red-800";
const slate = "bg-slate-100 text-slate-700";
const pill: Record<string, string> = {
  active: green, paid: green, present: green, bonus: green,
  draft: amber, inactive: amber, "on leave": amber,
  terminated: red, resigned: slate, deduction: red, cancelled: slate, void: slate,
};

const today = () => new Date().toLocaleDateString("en-CA"); // local YYYY-MM-DD
const idOf = (v: any): string => v?._id ?? v ?? "";
const rs = (n?: number) => (n == null ? "-" : `Rs. ${n.toLocaleString()}`);
const day = (d?: string) =>
  d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" }) : "-";
const human = (k: string) => k.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());

function Badge({ value }: { value?: string }) {
  if (!value) return <>-</>;
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold capitalize", chip, pill[value] ?? slate)}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />{value}
    </span>
  );
}

function Person({ name = "-", sub }: { name?: string; sub?: string }) {
  const initials = name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return (
    <span className="flex items-center gap-3 text-left">
      <span className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-full bg-green-100 text-xs font-bold text-green-800", chip)}>{initials}</span>
      <span>
        <span className="block text-sm font-semibold text-slate-900">{name}</span>
        {sub && <span className="block text-xs text-slate-500">{sub}</span>}
      </span>
    </span>
  );
}

type Field = { name: string; label: string; type?: string; options?: readonly (string | [string, string])[]; required?: boolean };
type Dialog = { title: string; fields: Field[]; initial?: Record<string, any>; schema?: ZodType; save: (v: any) => Promise<unknown> };

function Overlay({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  return createPortal(
    <div className={cx(font, "fixed inset-0 z-[100] grid place-items-center bg-slate-900/25 p-4 backdrop-blur-md")}>{children}</div>,
    document.body,
  );
}

function FormModal({ title, fields, initial = {}, schema, save, onClose }: Dialog & { onClose: () => void }) {
  const qc = useQueryClient();
  const [v, setV] = useState<Record<string, any>>(initial);
  const m = useMutation({
    mutationFn: () => {
      const body: Record<string, any> = {};
      fields.forEach((f) => {
        const x = v[f.name];
        if (x != null && x !== "") body[f.name] = f.type === "number" ? Number(x) : x;
      });
      const { emergencyName, emergencyPhone, ...rest } = body;
      if (emergencyName || emergencyPhone) rest.emergencyContact = { name: emergencyName, phone: emergencyPhone };
      if (!schema) return save(rest);
      const result = schema.safeParse(rest);
      if (!result.success)
        throw new Error(result.error.issues.map((i) => {
          const label = fields.find((f) => f.name === i.path[0])?.label;
          return label ? `${label}: ${i.message}` : i.message;
        }).join("\n"));
      return save(result.data);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["hr"] });
      onClose();
    },
  });
  const wide = fields.length > 5;
  return (
    <Overlay onClose={onClose}>
      <motion.form
        initial={{ opacity: 0, scale: 0.92, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 380, damping: 30 }}
        onSubmit={(e) => { e.preventDefault(); m.mutate(); }}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx("flex max-h-[90vh] w-full flex-col overflow-hidden rounded-3xl text-slate-800", sheet, wide ? "max-w-xl" : "max-w-md")}
      >
        <h2 className="px-6 pt-5 text-base font-bold">{title}</h2>
        <div className={cx("grid gap-4 overflow-y-auto px-6", wide && "sm:grid-cols-2", fields.length > 0 && "py-5")}>
          {fields.map((f, i) => {
            const props = {
              required: f.required,
              autoFocus: i === 0,
              value: v[f.name] ?? "",
              className: cx(input, "w-full"),
              onChange: (e: { target: { value: string } }) => setV({ ...v, [f.name]: e.target.value }),
            };
            return (
              <label key={f.name} className="flex flex-col gap-1.5 text-xs font-semibold">
                <span>{f.label}{f.required && <span className="text-red-600"> *</span>}</span>
                {f.options ? (
                  <select {...props}>
                    <option value="">Select</option>
                    {f.options.map((o) => {
                      const [val, text] = Array.isArray(o) ? o : [o, o];
                      return <option key={val} value={val}>{text}</option>;
                    })}
                  </select>
                ) : (
                  <input type={f.type ?? "text"} {...props} />
                )}
              </label>
            );
          })}
        </div>
        {m.error && <p role="alert" className="px-6 py-2 text-sm whitespace-pre-line text-red-600">{m.error.message}</p>}
        <div className="flex justify-end gap-2 px-6 py-5">
          <button type="button" autoFocus={!fields.length} onClick={onClose} className={cx(btn, "h-11 px-4")}>Cancel</button>
          <button disabled={m.isPending} className={primary}>{m.isPending ? "Saving…" : "Confirm"}</button>
        </div>
      </motion.form>
    </Overlay>
  );
}

// Readable view for API objects, instead of raw JSON
function Value({ k = "", v }: { k?: string; v: any }): ReactNode {
  if (v == null || v === "") return "-";
  if (Array.isArray(v))
    return v.length ? (
      <div className="space-y-2">{v.map((x, i) => <div key={i} className={cx("rounded-2xl bg-white/55 p-3", chip)}><Value v={x} /></div>)}</div>
    ) : "None";
  if (typeof v === "object")
    return (
      <dl className="space-y-1.5">
        {Object.entries(v).filter(([key]) => !["_id", "__v"].includes(key)).map(([key, val]) => (
          <div key={key} className={cx("gap-4", val && typeof val === "object" ? "space-y-1" : "flex justify-between")}>
            <dt className="text-slate-500">{human(key)}</dt>
            <dd className={cx("font-medium", !(val && typeof val === "object") && "text-right")}><Value k={key} v={val} /></dd>
          </div>
        ))}
      </dl>
    );
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) return day(v);
  if (typeof v === "number" && /salary|amount|pay|installment|balance/i.test(k)) return rs(v);
  return String(v);
}

function Table({ head, rows, foot }: { head: string[]; rows: ReactNode[][]; foot?: ReactNode }) {
  return (
    <div className={cx(panel, "overflow-hidden")}>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm text-slate-700">
          <thead className="bg-white/40">
            <tr>
              {head.map((h) => <th key={h} className={cx("px-5 py-3.5 text-xs font-bold whitespace-nowrap text-slate-600", h === "Actions" && "text-right")}>{h}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-300/40">
            {rows.map((r, i) => (
              <tr key={i} className="transition-colors hover:bg-white/55">
                {r.map((c, j) => <td key={j} className="px-5 py-3 whitespace-nowrap tabular-nums">{c}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <p className="px-5 py-14 text-center text-sm text-slate-500">No records to show.</p>}
      {foot}
    </div>
  );
}

const useList = (url: string, params?: object) =>
  useQuery({
    queryKey: ["hr", url, params],
    queryFn: () => call<any>("get", url, params),
    enabled: Object.values(params ?? {}).every(Boolean), // skip if a date/month is cleared
  });
const list = (d: any): any[] => (Array.isArray(d) ? d : d?.items ?? []);

const TABS = ["Employees", "Attendance", "Advances", "Bonus & deductions", "Payroll"] as const;
const actions = "flex justify-end gap-2";

export default function Employees() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Employees");
  const [dir, setDir] = useState(1); // slide direction for tab change
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [month, setMonth] = useState(today().slice(0, 7));
  const [date, setDate] = useState(today());
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [report, setReport] = useState<{ title: string; data: unknown } | null>(null);
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("");
  const [status, setStatus] = useState("");
  const [layout, setLayout] = useState<"list" | "grid">("list");
  const [page, setPage] = useState(1);
  const [menu, setMenu] = useState<{ p: any; top: number; right: number } | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();

  const emps = useList("/employees", { limit: "200" });
  const advances = useList("/advances", { limit: "200" });
  const adjustments = useList("/adjustments", { month, limit: "200" });
  const payroll = useList("/payroll", { month, limit: "200" });
  const attendance = useList("/attendance", { from: date, to: date });
  const todays = useList("/attendance", { from: today(), to: today() });

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const people = list(emps.data);
  const name = (v: any) => v?.name ?? people.find((p) => p._id === v)?.name ?? "-";
  const who: Field = { name: "employee", label: "Employee", required: true, options: people.map((p) => [p._id, p.name]) };
  const open = (title: string, fields: Field[], schema: ZodType | undefined, save: Dialog["save"], initial?: object) =>
    setDialog({ title, fields, schema, save, initial });
  const view = useMutation({
    mutationFn: (r: { title: string; url: string; params?: object }) => call<any>("get", r.url, r.params),
    onSuccess: (data, r) => setReport({ title: r.title, data }),
  });

  const empFields: Field[] = [
    { name: "name", label: "Name", required: true },
    { name: "fatherName", label: "Father's name" },
    { name: "phone", label: "Phone" },
    { name: "cnic", label: "CNIC" },
    { name: "address", label: "Address" },
    { name: "designation", label: "Designation" },
    { name: "department", label: "Department" },
    { name: "joiningDate", label: "Joining date", type: "date", required: true },
    { name: "salary", label: "Monthly salary", type: "number", required: true },
    { name: "status", label: "Status", options: EMP_STATUS },
    { name: "emergencyName", label: "Emergency contact name" },
    { name: "emergencyPhone", label: "Emergency contact phone" },
    { name: "workingDaysPerMonth", label: "Working days per month (20-31)", type: "number" },
    { name: "notes", label: "Notes" },
  ];
  const editFields: Field[] = [
    ...empFields,
    { name: "leavingDate", label: "Leaving date", type: "date" },
    { name: "salaryEffectiveFrom", label: "New salary effective from", type: "date" },
    { name: "salaryNote", label: "Salary change note" },
  ];
  const adjFields: Field[] = [
    { name: "amount", label: "Amount", type: "number", required: true },
    { name: "month", label: "Month", type: "month", required: true },
    { name: "reason", label: "Reason" },
  ];
  const reason: Field = { name: "reason", label: "Reason (optional)" };

  const saveAttendance = useMutation({
    mutationFn: async () => call("post", "/attendance/bulk", bulkBody.parse({ date, entries: Object.entries(marks).map(([employee, status]) => ({ employee, status })) })),
    onSuccess: () => { setMarks({}); qc.invalidateQueries({ queryKey: ["hr"] }); },
  });

  const error = [emps, advances, adjustments, payroll, attendance, todays].find((x) => x.error)?.error ?? view.error ?? saveAttendance.error;

  const onLeave = new Set(list(todays.data).filter((a) => a.status === "leave").map((a) => idOf(a.employee)));
  const statusOf = (p: any): string => (p.status === "active" && onLeave.has(p._id) ? "on leave" : p.status ?? "active");
  const staff = people.filter((p) => !LEFT.includes(p.status));
  const activePeople = people.filter((p) => (p.status ?? "active") === "active");
  const departments = [...new Set(people.map((p) => p.department).filter(Boolean))] as string[];

  const shown = people.filter((p) =>
    `${p.name} ${p.cnic ?? ""} ${p.phone ?? ""} ${p.department ?? ""} ${p.designation ?? ""}`.toLowerCase().includes(q.trim().toLowerCase()) &&
    (!dept || p.department === dept) &&
    (!status || (status === "left" ? LEFT.includes(p.status) : statusOf(p) === status)),
  );
  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const visible = shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const changes = Object.keys(marks).length;
  const filtered = Boolean(q || dept || status);

  const goTab = (t: (typeof TABS)[number]) => {
    setDir(TABS.indexOf(t) >= TABS.indexOf(tab) ? 1 : -1);
    setTab(t);
  };
  const filter = (next: string) => { goTab("Employees"); setStatus(next); setPage(1); };
  const stats = [
    { label: "Total employees", value: people.length, Icon: Users, filterKey: "", tone: "bg-green-100/55", icon: "bg-green-800" },
    { label: "Active today", value: activePeople.filter((p) => !onLeave.has(p._id)).length, Icon: Check, filterKey: "active", tone: "bg-emerald-100/55", icon: "bg-emerald-600" },
    { label: "On leave today", value: activePeople.filter((p) => onLeave.has(p._id)).length, Icon: Pause, filterKey: "on leave", tone: "bg-amber-100/55", icon: "bg-amber-600" },
    { label: "Left (terminated or resigned)", value: people.length - staff.length, Icon: UserX, filterKey: "left", tone: "bg-slate-200/55", icon: "bg-slate-600" },
  ];

  const edit = (p: any) =>
    open("Edit employee", editFields, employeeUpdate, (b) => call("patch", `/employees/${p._id}`, b), {
      ...p,
      joiningDate: p.joiningDate?.slice(0, 10),
      leavingDate: p.leavingDate?.slice(0, 10),
      emergencyName: p.emergencyContact?.name,
      emergencyPhone: p.emergencyContact?.phone,
    });

  const empActions = (p: any) => (
    <div className={actions}>
      <button className={iconBtn} aria-label={`View ${p.name}`} title="View details" onClick={() => setReport({ title: p.name, data: p })}><Eye size={16} /></button>
      <button className={iconBtn} aria-label={`Edit ${p.name}`} title="Edit" onClick={() => edit(p)}><Pencil size={16} /></button>
      <button className={iconBtn} aria-label={`More actions for ${p.name}`} title="More" onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        setMenu({ p, top: Math.min(r.bottom + 4, window.innerHeight - 100), right: window.innerWidth - r.right });
      }}><MoreVertical size={16} /></button>
    </div>
  );

  const deptTag = (d?: string) =>
    d ? <span className={cx("inline-flex items-center gap-1.5 rounded-lg bg-green-50 px-2.5 py-1 text-xs font-medium text-green-900", chip)}><Leaf size={12} />{d}</span> : "-";

  const addButton = (label: string, onClick: () => void) => (
    <button className={primary} onClick={onClick}><Plus size={16} />{label}</button>
  );

  const pager = (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/60 px-5 py-3 text-sm text-slate-600">
      <span>Showing {shown.length ? (current - 1) * PAGE_SIZE + 1 : 0}–{Math.min(current * PAGE_SIZE, shown.length)} of {shown.length} employees</span>
      <div className="flex items-center gap-3">
        <button className={iconBtn} aria-label="Previous page" disabled={current === 1} onClick={() => setPage(current - 1)}><ChevronLeft size={16} /></button>
        <span className="text-xs font-semibold">Page {current} of {pages}</span>
        <button className={iconBtn} aria-label="Next page" disabled={current === pages} onClick={() => setPage(current + 1)}><ChevronRight size={16} /></button>
      </div>
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className={cx("mx-auto max-w-7xl space-y-5 rounded-[2rem] bg-[#e8eee9] bg-[radial-gradient(circle_at_10%_0%,#bbf7d0,transparent_40%),radial-gradient(circle_at_95%_25%,#bae6fd,transparent_35%),radial-gradient(circle_at_50%_90%,#fde68a,transparent_35%)] p-4 text-slate-800 sm:p-6", font)}>
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className={cx("grid h-16 w-16 place-items-center rounded-3xl bg-green-800 text-white", raised)}><Users size={30} /></span>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">Employee Management</h1>
              <p className="mt-1 text-sm text-slate-500">Manage your team and keep track of employee records</p>
            </div>
          </div>
          {tab === "Employees" && addButton("Add employee", () => open("Add employee", empFields, employeeBody, (b) => call("post", "/employees", b)))}
          {tab === "Advances" && addButton("Give advance", () => open("Give advance", [
            who,
            { name: "amount", label: "Amount", type: "number", required: true },
            { name: "installment", label: "Monthly installment", type: "number" },
            { name: "date", label: "Date", type: "date" },
            { name: "method", label: "Method", options: METHODS },
            reason,
          ], advanceBody, (b) => call("post", "/advances", b)))}
          {tab === "Bonus & deductions" && addButton("Add entry", () => open("Add bonus or deduction", [who, { name: "kind", label: "Type", options: KINDS, required: true }, ...adjFields], adjustmentBody, (b) => call("post", "/adjustments", b), { month }))}
          {tab === "Payroll" && addButton("Generate payroll", () => open(`Generate payroll for ${month}?`, [{ ...who, required: false, label: "Employee (empty = everyone)" }], generateBody.partial({ month: true }), (b) => call("post", "/payroll/generate", generateBody.parse({ ...b, month }))))}
          {tab === "Attendance" && (
            <button className={primary} disabled={!changes || saveAttendance.isPending} onClick={() => saveAttendance.mutate()}>
              {saveAttendance.isPending ? "Saving…" : changes ? `Save attendance (${changes})` : "Save attendance"}
            </button>
          )}
        </header>

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {stats.map(({ label, value, Icon, filterKey, tone, icon }) => (
            <button key={label} onClick={() => filter(filterKey)} aria-pressed={status === filterKey} className={cx("flex cursor-pointer items-center gap-4 rounded-3xl p-4 text-left transition-transform hover:-translate-y-0.5 active:scale-95", frost, raised, tone, focus, filterKey && status === filterKey && "ring-2 ring-green-700")}>
              <span className={cx("grid h-12 w-12 shrink-0 place-items-center rounded-full text-white", icon)}><Icon size={22} /></span>
              <span className="min-w-0">
                <span className="block text-2xl font-bold text-slate-900 tabular-nums">{emps.isLoading ? "…" : value}</span>
                <span className="block text-xs text-slate-600">{label}</span>
              </span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <motion.nav layoutScroll className={cx("flex max-w-full gap-1 overflow-x-auto rounded-2xl bg-[#e8eee9] p-1.5", sunk)}>
            {TABS.map((t) => (
              <button key={t} onClick={() => goTab(t)} aria-pressed={t === tab} className={cx("relative shrink-0 cursor-pointer rounded-xl px-4 py-2 text-[13px] font-semibold transition-colors", focus, t === tab ? "text-white" : "text-slate-600")}>
                {t === tab && (
                  <motion.span layoutId="tab-pill" transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl border border-white/40 bg-green-800/85 shadow-[inset_0_1px_1px_rgba(255,255,255,0.6),0_4px_10px_rgba(22,101,52,0.35)] backdrop-blur-xl" />
                )}
                <span className="relative">{t}</span>
              </button>
            ))}
          </motion.nav>
          <p className="flex items-center gap-2 text-sm text-slate-600">
            <Banknote size={16} className="text-green-800" />
            Monthly salaries: <b className="text-slate-900">{rs(staff.reduce((s, p) => s + (p.salary ?? 0), 0))}</b>
          </p>
        </div>

        <motion.div key={tab} className="space-y-5"
          initial={{ opacity: 0, x: 32 * dir, scale: 0.98 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 300, damping: 30 }}>
          {tab === "Employees" && (
            <div className="flex flex-wrap items-center gap-3">
              <label className="relative min-w-60 flex-1">
                <Search size={16} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400" />
                <input ref={search} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search name, CNIC, phone or department (Ctrl + K)" aria-label="Search employees" className={cx(input, "w-full pl-10")} />
              </label>
              <select aria-label="Department" value={dept} onChange={(e) => { setDept(e.target.value); setPage(1); }} className={input}>
                <option value="">All departments</option>
                {departments.map((d) => <option key={d}>{d}</option>)}
              </select>
              <select aria-label="Status" value={status} onChange={(e) => filter(e.target.value)} className={cx(input, "capitalize")}>
                <option value="">All status</option>
                {["active", "on leave", "inactive", "terminated", "resigned", "left"].map((s) => <option key={s} value={s}>{human(s)}</option>)}
              </select>
              {filtered && <button className={cx(btn, "h-11")} onClick={() => { setQ(""); setDept(""); setStatus(""); setPage(1); }}><X size={14} />Clear</button>}
              <div className={cx("flex rounded-2xl bg-[#e8eee9] p-1", sunk)}>
                {([["grid", LayoutGrid], ["list", List]] as const).map(([v, Icon]) => (
                  <button key={v} onClick={() => setLayout(v)} aria-pressed={layout === v} className={cx(button, "px-3 py-1.5 text-xs capitalize", layout === v ? "bg-green-800 text-white" : "text-slate-600")}>
                    <Icon size={15} />{v}
                  </button>
                ))}
              </div>
            </div>
          )}
          {tab === "Attendance" && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-3">
                <input type="date" aria-label="Attendance date" value={date} onChange={(e) => { setDate(e.target.value); setMarks({}); }} className={input} />
                <input type="month" aria-label="Summary month" value={month} onChange={(e) => setMonth(e.target.value)} className={input} />
              </div>
              <button className={cx(btn, "h-11 px-4")} disabled={!month} onClick={() => view.mutate({ title: `Attendance summary ${month}`, url: "/attendance/summary", params: { month } })}>Month summary</button>
            </div>
          )}
          {(tab === "Bonus & deductions" || tab === "Payroll") && (
            <input type="month" aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value)} className={input} />
          )}
          {error && <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error.message}</p>}

          {tab === "Employees" && layout === "list" && (
            <Table head={["Employee", "Designation", "Department", "Joining date", "Status", "Salary", "Actions"]} foot={pager} rows={visible.map((p) => [
              <Person name={p.name} sub={p.phone} />, p.designation ?? "-", deptTag(p.department), day(p.joiningDate),
              <Badge value={statusOf(p)} />, rs(p.salary), empActions(p),
            ])} />
          )}

          {tab === "Employees" && layout === "grid" && (
            <div className={cx(panel, "overflow-hidden")}>
              <div className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-4">
                {visible.map((p) => (
                  <article key={p._id} className={cx("space-y-3 rounded-2xl p-4", glass)}>
                    <Person name={p.name} sub={p.designation} />
                    <div className="flex flex-wrap gap-2">{deptTag(p.department)}<Badge value={statusOf(p)} /></div>
                    <p className="text-sm font-bold">{rs(p.salary)}</p>
                    {empActions(p)}
                  </article>
                ))}
              </div>
              {!visible.length && <p className="px-5 py-14 text-center text-sm text-slate-500">No records to show.</p>}
              {pager}
            </div>
          )}

          {tab === "Attendance" && (
            <Table head={["Employee", "Status"]} rows={staff.filter((p) => p.status !== "inactive").map((p) => [
              <Person name={p.name} sub={p.designation} />,
              <select aria-label={`Attendance for ${p.name}`} className={cx(input, "w-40 capitalize")} value={marks[p._id] ?? list(attendance.data).find((a) => idOf(a.employee) === p._id)?.status ?? ""}
                onChange={(e) => setMarks({ ...marks, [p._id]: e.target.value })}>
                <option value="" disabled>Not marked</option>
                {ATTENDANCE.map((s) => <option key={s}>{s}</option>)}
              </select>,
            ])} />
          )}

          {tab === "Advances" && (
            <Table head={["Employee", "Amount", "Installment", "Status", "Actions"]} rows={list(advances.data).map((a) => [
              <Person name={name(a.employee)} />, rs(a.amount), rs(a.installment), <Badge value={a.status} />,
              <div className={actions}>
                <button className={btn} onClick={() => open("Edit advance", [{ name: "installment", label: "Monthly installment", type: "number" }, reason], advanceUpdate, (b) => call("patch", `/advances/${a._id}`, b), a)}>Edit</button>
                <button className={danger} onClick={() => open("Cancel this advance?", [reason], reasonBody, (b) => call("post", `/advances/${a._id}/cancel`, b))}>Cancel</button>
              </div>,
            ])} />
          )}

          {tab === "Bonus & deductions" && (
            <Table head={["Employee", "Type", "Amount", "Status", "Actions"]} rows={list(adjustments.data).map((a) => [
              <Person name={name(a.employee)} />, <Badge value={a.kind} />, rs(a.amount), <Badge value={a.status} />,
              <div className={actions}>
                <button className={btn} onClick={() => open("Edit entry", adjFields, adjustmentUpdate, (b) => call("patch", `/adjustments/${a._id}`, b), a)}>Edit</button>
                <button className={danger} onClick={() => open("Cancel this entry?", [], undefined, () => call("delete", `/adjustments/${a._id}`))}>Cancel</button>
              </div>,
            ])} />
          )}

          {tab === "Payroll" && (
            <Table head={["Employee", "Net pay", "Status", "Actions"]} rows={list(payroll.data).map((p) => [
              <Person name={name(p.employee)} />, rs(p.netPay ?? p.netSalary), <Badge value={p.status} />,
              <div className={actions}>
                <button className={btn} onClick={() => view.mutate({ title: `Payslip: ${name(p.employee)}`, url: `/payroll/${p._id}` })}>View</button>
                {p.status === "draft" && <>
                  <button className={btn} onClick={() => open("Mark as paid", [
                    { name: "method", label: "Method", options: METHODS, required: true },
                    { name: "reference", label: "Reference" },
                    { name: "paidAt", label: "Paid on", type: "date" },
                  ], payBody, (b) => call("post", `/payroll/${p._id}/pay`, b))}>Pay</button>
                  <button className={danger} onClick={() => open("Discard this draft?", [], undefined, () => call("delete", `/payroll/${p._id}`))}>Discard</button>
                </>}
                {p.status === "paid" && <button className={danger} onClick={() => open("Void this payment?", [reason], reasonBody, (b) => call("post", `/payroll/${p._id}/void`, b))}>Void</button>}
              </div>,
            ])} />
          )}
        </motion.div>

        {menu && (
          <MenuLayer onClose={() => setMenu(null)}>
            <div style={{ top: menu.top, right: menu.right }} className={cx("fixed w-48 rounded-2xl p-1 text-sm", sheet)}>
              <button autoFocus className="block w-full rounded-xl px-3 py-2 text-left hover:bg-white/70" onClick={() => { view.mutate({ title: `Statement: ${menu.p.name}`, url: `/employees/${menu.p._id}/statement` }); setMenu(null); }}>Statement</button>
              {!LEFT.includes(menu.p.status) && (
                <button className="block w-full rounded-xl px-3 py-2 text-left text-red-700 hover:bg-red-50" onClick={() => {
                  const p = menu.p;
                  setMenu(null);
                  open(`End employment: ${p.name}`, [
                    { name: "status", label: "Type", options: LEFT, required: true },
                    { name: "leavingDate", label: "Leaving date", type: "date" },
                    { name: "note", label: "Note" },
                  ], terminateBody, (b) => call("post", `/employees/${p._id}/terminate`, b));
                }}>End employment</button>
              )}
            </div>
          </MenuLayer>
        )}

        {report && (
          <Overlay onClose={() => setReport(null)}>
            <div role="dialog" aria-modal="true" aria-label={report.title} className={cx("flex max-h-[85vh] w-full max-w-lg flex-col rounded-3xl text-sm text-slate-800", sheet)}>
              <div className="flex items-center justify-between border-b border-white/60 px-6 py-4">
                <h2 className="text-base font-bold">{report.title}</h2>
                <button autoFocus className={iconBtn} aria-label="Close" onClick={() => setReport(null)}><X size={16} /></button>
              </div>
              <div className="overflow-y-auto px-6 py-4"><Value v={report.data} /></div>
            </div>
          </Overlay>
        )}
        {dialog && <FormModal {...dialog} onClose={() => setDialog(null)} />}
      </div>
    </MotionConfig>
  );
}

// Click-outside layer for the row menu (no dark backdrop)
function MenuLayer({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return createPortal(
    <div className={cx(font, "fixed inset-0 z-[90]")} onClick={(e) => e.target === e.currentTarget && onClose()} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      {children}
    </div>,
    document.body,
  );
}