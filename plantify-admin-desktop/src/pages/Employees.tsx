import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { call } from "../types/employeeApi";
import { cx } from "../ui";
import { motion } from "framer-motion";
import { Banknote, CalendarCheck, Plus, ReceiptText, Search, Users } from "lucide-react";

// MATCH THESE to the constants in your backend models
const EMP_STATUS = ["active", "inactive", "terminated", "resigned"];
const KINDS = ["bonus", "deduction"];
const METHODS = ["cash", "bank", "easypaisa", "jazzcash"];
const ATTENDANCE = ["present", "absent", "leave", "half-day"];

const font = "font-['Plus_Jakarta_Sans',sans-serif]";
const raised = "shadow-[5px_5px_12px_#bcc8c0,-5px_-5px_12px_#ffffff]";
const inset = "shadow-[inset_3px_3px_7px_#bcc8c0,inset_-3px_-3px_7px_#ffffff]";
const surface = "bg-[#e4ebe6]";
const card = cx("rounded-3xl", surface, raised);
const press = "transition-all active:shadow-[inset_3px_3px_7px_#bcc8c0,inset_-3px_-3px_7px_#ffffff]";
const focus = "outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50";
const input = cx("h-10 rounded-xl px-3 text-sm font-medium text-f900", surface, inset, focus);
const button = "inline-flex cursor-pointer items-center justify-center gap-2 rounded-full font-semibold disabled:cursor-not-allowed disabled:opacity-40";
const btn = cx(button, focus, surface, raised, press, "px-3.5 py-1.5 text-xs text-f900");
const danger = cx(button, focus, surface, raised, press, "px-3.5 py-1.5 text-xs text-red-600");
const primary = cx(button, focus, press, "h-10 bg-emerald-700 px-5 text-[13px] text-white shadow-[5px_5px_12px_#bcc8c0,-5px_-5px_12px_#ffffff] hover:bg-emerald-800");
const pill: Record<string, string> = {
  active: "text-emerald-700", paid: "text-emerald-700", present: "text-emerald-700", bonus: "text-emerald-700",
  draft: "text-amber-700", inactive: "text-amber-700",
  terminated: "text-red-700", resigned: "text-red-700", deduction: "text-red-700",
};

const today = () => new Date().toLocaleDateString("en-CA"); // local YYYY-MM-DD
const idOf = (v: any): string => v?._id ?? v ?? "";
const rs = (n?: number) => (n == null ? "-" : `Rs ${n.toLocaleString()}`);

type Field = { name: string; label: string; type?: string; options?: (string | [string, string])[]; required?: boolean };
type Dialog = { title: string; fields: Field[]; initial?: Record<string, any>; save: (v: any) => Promise<unknown> };

function FormModal({ title, fields, initial = {}, save, onClose }: Dialog & { onClose: () => void }) {
  const qc = useQueryClient();
  const [v, setV] = useState<Record<string, any>>(initial);
  const m = useMutation({
    mutationFn: () => {
      const body: Record<string, any> = {};
      fields.forEach((f) => {
        const x = v[f.name];
        if (x !== undefined && x !== "") body[f.name] = f.type === "number" ? Number(x) : x;
      });
      return save(body);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["hr"] });
      onClose();
    },
  });
  const wide = fields.length > 5;
  return createPortal(
    <div className="fixed inset-0 z-[100] grid place-items-center bg-black/30 p-4">
      <motion.form
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.15 }}
        onSubmit={(e) => { e.preventDefault(); m.mutate(); }}
        onKeyDown={(e) => e.key === "Escape" && onClose()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx(font, "flex max-h-[90vh] w-full flex-col overflow-hidden rounded-3xl bg-[#e4ebe6] text-f900 shadow-2xl", wide ? "max-w-xl" : "max-w-md")}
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
        {m.error && <p role="alert" className="px-6 py-2 text-sm text-red-600">{m.error.message}</p>}
        <div className="flex justify-end gap-2 px-6 py-5">
          <button type="button" autoFocus={!fields.length} onClick={onClose} className={cx(btn, "h-10 px-4")}>Cancel</button>
          <button disabled={m.isPending} className={primary}>{m.isPending ? "Saving…" : "Confirm"}</button>
        </div>
      </motion.form>
    </div>,
    document.body,
  );
}

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className={cx(card, "overflow-x-auto px-3 pb-2")}>
      <table className="w-full text-left text-sm text-f900">
        <thead>
          <tr>
            {head.map((h) => <th key={h} className={cx("px-5 py-3 text-xs font-semibold text-mute", h === "Actions" && "text-right")}>{h}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-black/[0.07]">
          {rows.map((r, i) => (
            <tr key={i} className="transition-colors hover:bg-white/40">
              {r.map((c, j) => (
                <td key={j} className="px-5 py-3 whitespace-nowrap tabular-nums">
                  {j === 0 && typeof c === "string" ? (
                    <span className="flex items-center gap-3 font-semibold">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#e4ebe6] text-xs font-bold text-emerald-700 shadow-[3px_3px_7px_#bcc8c0,-3px_-3px_7px_#ffffff]">
                        {c.charAt(0).toUpperCase()}
                      </span>
                      {c}
                    </span>
                  ) : typeof c === "string" && pill[c] ? (
                    <span className={cx("inline-block rounded-full px-3 py-1 text-xs font-semibold capitalize", inset, pill[c])}>{c}</span>
                  ) : c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p className="px-5 py-14 text-center text-sm text-mute">No records to show.</p>}
    </div>
  );
}

const useList = (url: string, params?: object) =>
  useQuery({ queryKey: ["hr", url, params], queryFn: () => call<any>("get", url, params) });
const list = (d: any): any[] => (Array.isArray(d) ? d : d?.items ?? []);

const TABS = ["Employees", "Attendance", "Advances", "Bonus & deductions", "Payroll"] as const;
const actions = "flex justify-end gap-3 py-1";

export default function Employees() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Employees");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [month, setMonth] = useState(today().slice(0, 7));
  const [date, setDate] = useState(today());
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [report, setReport] = useState<unknown>(null);
  const [q, setQ] = useState("");
  const qc = useQueryClient();

  const emps = useList("/employees", { limit: "200" });
  const advances = useList("/advances", { limit: "200" });
  const adjustments = useList("/adjustments", { month, limit: "200" });
  const payroll = useList("/payroll", { month, limit: "200" });
  const attendance = useList("/attendance", { from: date, to: date });

  const people = list(emps.data);
  const name = (v: any) => v?.name ?? people.find((p) => p._id === v)?.name ?? "-";
  const who: Field = { name: "employee", label: "Employee", required: true, options: people.map((p) => [p._id, p.name]) };
  const open = (title: string, fields: Field[], save: Dialog["save"], initial?: object) =>
    setDialog({ title, fields, save, initial });
  const view = useMutation({ mutationFn: (url: string) => call("get", url, url.includes("summary") ? { month } : undefined), onSuccess: setReport });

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
  ];
  const adjFields: Field[] = [
    { name: "amount", label: "Amount", type: "number", required: true },
    { name: "month", label: "Month", type: "month", required: true },
    { name: "reason", label: "Reason" },
  ];
  const reason: Field = { name: "reason", label: "Reason (optional)" };

  const saveAttendance = useMutation({
    mutationFn: () => call("post", "/attendance/bulk", { date, entries: Object.entries(marks).map(([employee, status]) => ({ employee, status })) }),
    onSuccess: () => { setMarks({}); qc.invalidateQueries({ queryKey: ["hr"] }); },
  });

  const error = [emps, advances, adjustments, payroll, attendance].find((q) => q.error)?.error ?? view.error ?? saveAttendance.error;
  const active = people.filter((p) => !["terminated", "resigned"].includes(p.status));
  const stats = [
    ["Active employees", active.length, Users],
    ["Monthly salaries", rs(active.reduce((s, p) => s + (p.salary ?? 0), 0)), Banknote],
    ["Marked on date", list(attendance.data).length, CalendarCheck],
    ["Payslips this month", list(payroll.data).length, ReceiptText],
  ] as const;
  const shown = people.filter((p) => `${p.name} ${p.designation ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  const changes = Object.keys(marks).length;

  const addButton = (label: string, onClick: () => void) => (
    <button className={primary} onClick={onClick}><Plus size={16} />{label}</button>
  );

  return (
    <div className={cx("mx-auto max-w-6xl space-y-7 rounded-3xl bg-[#e4ebe6] p-4 text-f900 sm:p-6", font)}>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Your team</h1>
          <p className="mt-1 text-sm text-mute">Attendance, advances and payroll in one place.</p>
        </div>
        {tab === "Employees" && addButton("Add employee", () => open("Add employee", empFields, (b) => call("post", "/employees", b)))}
        {tab === "Advances" && addButton("Give advance", () => open("Give advance", [
          who,
          { name: "amount", label: "Amount", type: "number", required: true },
          { name: "installment", label: "Monthly installment", type: "number" },
          { name: "date", label: "Date", type: "date" },
          { name: "method", label: "Method", options: METHODS },
          reason,
        ], (b) => call("post", "/advances", b)))}
        {tab === "Bonus & deductions" && addButton("Add entry", () => open("Add bonus or deduction", [who, { name: "kind", label: "Type", options: KINDS, required: true }, ...adjFields], (b) => call("post", "/adjustments", b), { month }))}
        {tab === "Payroll" && addButton("Generate payroll", () => open(`Generate payroll for ${month}?`, [], () => call("post", "/payroll/generate", { month })))}
        {tab === "Attendance" && (
          <button className={primary} disabled={!changes || saveAttendance.isPending} onClick={() => saveAttendance.mutate()}>
            {saveAttendance.isPending ? "Saving…" : changes ? `Save attendance (${changes})` : "Save attendance"}
          </button>
        )}
      </header>

      <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
        {stats.map(([label, value, Icon]) => (
          <div key={label} className={cx(card, "min-w-0 p-5")}>
            <p className="flex items-center gap-2 text-xs font-medium text-mute"><Icon size={15} className="text-emerald-700" />{label}</p>
            <p className="mt-2 truncate text-2xl font-bold tracking-tight tabular-nums">{value}</p>
          </div>
        ))}
      </div>

      <nav className={cx("flex w-fit max-w-full gap-1 overflow-x-auto rounded-full p-1.5", inset)}>
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} aria-pressed={t === tab} className={cx("relative shrink-0 cursor-pointer rounded-full px-4 py-2 text-[13px] font-semibold", focus, t === tab ? "text-emerald-700" : "text-mute hover:text-f900")}>
            {t === tab && <motion.span layoutId="hr-tab" className={cx("absolute inset-0 rounded-full", surface, raised)} />}
            <span className="relative">{t}</span>
          </button>
        ))}
      </nav>

      {tab !== "Advances" && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {tab === "Employees" && (
            <label className="relative w-full sm:w-72">
              <Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-mute" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or role" aria-label="Search employees" className={cx(input, "w-full pl-9")} />
            </label>
          )}
          {tab === "Attendance" && (
            <>
              <div className="flex flex-wrap gap-3">
                <input type="date" aria-label="Attendance date" value={date} onChange={(e) => { setDate(e.target.value); setMarks({}); }} className={input} />
                <input type="month" aria-label="Summary month" value={month} onChange={(e) => setMonth(e.target.value)} className={input} />
              </div>
              <button className={cx(btn, "h-10 px-4")} onClick={() => view.mutate("/attendance/summary")}>Month summary</button>
            </>
          )}
          {(tab === "Bonus & deductions" || tab === "Payroll") && (
            <input type="month" aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value)} className={input} />
          )}
        </div>
      )}
      {error && <p role="alert" className="rounded-xl px-4 py-3 text-sm text-red-700">{error.message}</p>}

      {tab === "Employees" && (
        <Table head={["Name", "Designation", "Salary", "Status", "Actions"]} rows={shown.map((p) => [
          p.name, p.designation ?? "-", rs(p.salary), p.status,
          <div className={actions}>
            <button className={btn} onClick={() => open("Edit employee", empFields, (b) => call("patch", `/employees/${p._id}`, b), { ...p, joiningDate: p.joiningDate?.slice(0, 10) })}>Edit</button>
            <button className={btn} onClick={() => view.mutate(`/employees/${p._id}/statement`)}>Statement</button>
            <button className={danger} onClick={() => open(`End employment: ${p.name}`, [
              { name: "status", label: "Type", options: ["terminated", "resigned"], required: true },
              { name: "leavingDate", label: "Leaving date", type: "date" },
              { name: "note", label: "Note" },
            ], (b) => call("post", `/employees/${p._id}/terminate`, b))}>End</button>
          </div>,
        ])} />
      )}

      {tab === "Attendance" && (
        <Table head={["Employee", "Status"]} rows={active.map((p) => [
          p.name,
          <select aria-label={`Attendance for ${p.name}`} className={cx(input, "w-40 capitalize")} value={marks[p._id] ?? list(attendance.data).find((a) => idOf(a.employee) === p._id)?.status ?? ""}
            onChange={(e) => setMarks({ ...marks, [p._id]: e.target.value })}>
            <option value="" disabled>Not marked</option>
            {ATTENDANCE.map((s) => <option key={s}>{s}</option>)}
          </select>,
        ])} />
      )}

      {tab === "Advances" && (
        <Table head={["Employee", "Amount", "Installment", "Status", "Actions"]} rows={list(advances.data).map((a) => [
          name(a.employee), rs(a.amount), rs(a.installment), a.status,
          <div className={actions}>
            <button className={btn} onClick={() => open("Edit advance", [{ name: "installment", label: "Monthly installment", type: "number" }, reason], (b) => call("patch", `/advances/${a._id}`, b), a)}>Edit</button>
            <button className={danger} onClick={() => open("Cancel this advance?", [reason], (b) => call("post", `/advances/${a._id}/cancel`, b))}>Cancel</button>
          </div>,
        ])} />
      )}

      {tab === "Bonus & deductions" && (
        <Table head={["Employee", "Type", "Amount", "Status", "Actions"]} rows={list(adjustments.data).map((a) => [
          name(a.employee), a.kind, rs(a.amount), a.status,
          <div className={actions}>
            <button className={btn} onClick={() => open("Edit entry", adjFields, (b) => call("patch", `/adjustments/${a._id}`, b), a)}>Edit</button>
            <button className={danger} onClick={() => open("Cancel this entry?", [], () => call("delete", `/adjustments/${a._id}`))}>Cancel</button>
          </div>,
        ])} />
      )}

      {tab === "Payroll" && (
        <Table head={["Employee", "Net pay", "Status", "Actions"]} rows={list(payroll.data).map((p) => [
          name(p.employee), rs(p.netPay ?? p.netSalary), p.status,
          <div className={actions}>
            <button className={btn} onClick={() => view.mutate(`/payroll/${p._id}`)}>View</button>
            {p.status === "draft" && <>
              <button className={btn} onClick={() => open("Mark as paid", [
                { name: "method", label: "Method", options: METHODS, required: true },
                { name: "reference", label: "Reference" },
              ], (b) => call("post", `/payroll/${p._id}/pay`, b))}>Pay</button>
              <button className={danger} onClick={() => open("Discard this draft?", [], () => call("delete", `/payroll/${p._id}`))}>Discard</button>
            </>}
            {p.status === "paid" && <button className={danger} onClick={() => open("Void this payment?", [reason], (b) => call("post", `/payroll/${p._id}/void`, b))}>Void</button>}
          </div>,
        ])} />
      )}

      {report != null && (
        <div className={cx(card, "p-4")}>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Details</h2>
            <button className={btn} onClick={() => setReport(null)}>Close details</button>
          </div>
          <pre className="mt-3 max-h-80 overflow-auto rounded-2xl p-4 text-xs shadow-[inset_3px_3px_7px_#bcc8c0,inset_-3px_-3px_7px_#ffffff]">{JSON.stringify(report, null, 2)}</pre>
        </div>
      )}
      {dialog && <FormModal {...dialog} onClose={() => setDialog(null)} />}
    </div>
  );
}