// src/pages/SupplierRental.tsx
import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Row } from "../types/supplier";
import { useCan } from "../hooks/useCan";

const raised = "rounded-xl bg-[#e4ebe6] shadow-[5px_5px_11px_#b8c4bc,-5px_-5px_11px_#ffffff]";
const field =
  "h-10 w-full rounded-xl bg-[#e4ebe6] px-3 text-sm text-f900 outline-none shadow-[inset_3px_3px_6px_#b8c4bc,inset_-3px_-3px_6px_#ffffff] focus-visible:ring-2 focus-visible:ring-f600/50";
const btn = "cursor-pointer rounded-full px-4 py-2 text-sm font-medium disabled:opacity-50";
const primary = `${btn} bg-f900 text-white`;
const quiet = `${btn} text-f900 hover:bg-white/60`;

const money = (v: unknown) => (typeof v === "number" ? v.toLocaleString() : "–");
const day = (v: unknown) => (typeof v === "string" ? v.slice(0, 10) : "");

type Field = [name: string, label: string, type?: string, required?: boolean];

function RecordForm({ fields, initial, submit, onSubmit, onDone }: {
  fields: Field[];
  initial?: Row;
  submit: string;
  onSubmit: (body: Row) => Promise<unknown>;
  onDone?: () => void;
}) {
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: onSubmit,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["supply"] });
      onDone?.();
    },
  });

  function handle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const body: Row = {};
    fields.forEach(([name, , type]) => {
      const value = String(new FormData(form).get(name) ?? "").trim();
      if (value) body[name] = type === "number" ? Number(value) : value;
    });
    save.mutate(body, { onSuccess: () => form.reset() });
  }

  return (
    <form onSubmit={handle} className="grid gap-3 sm:grid-cols-2">
      {fields.map(([name, label, type = "text", required]) => (
        <label key={name} className="text-xs text-mute">
          {label}
          <input name={name} type={type} required={required} step="any"
            defaultValue={initial?.[name] ?? ""} className={`${field} mt-1`} />
        </label>
      ))}
      <div className="flex items-center gap-3 sm:col-span-2">
        <button className={primary} disabled={save.isPending}>{submit}</button>
        {onDone && <button type="button" className={quiet} onClick={onDone}>Close</button>}
        {save.error && <p role="alert" className="text-sm text-red-600">{save.error.message}</p>}
      </div>
    </form>
  );
}

const supplierFields: Field[] = [
  ["name", "Name", "text", true],
  ["contactPerson", "Contact person"],
  ["phone", "Phone"],
  ["email", "Email", "email"],
  ["city", "City"],
  ["category", "Category"],
  ["address", "Address"],
  ["openingBalance", "Opening balance", "number"],
];

function History({ title, list, cancel }: {
  title: string;
  list: { data?: Row[]; error: Error | null; isLoading: boolean };
  cancel: (id: string) => Promise<unknown>;
}) {
  const qc = useQueryClient();
  const drop = useMutation({
    mutationFn: cancel,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["supply"] }),
  });
  const error = list.error ?? drop.error;
  return (
    <div>
      <h3 className="mb-2 font-semibold text-f900">{title}</h3>
      {error && <p role="alert" className="text-sm text-red-600">{error.message}</p>}
      {list.isLoading && <p className="text-sm text-mute">Loading…</p>}
      {list.data?.length === 0 && <p className="text-sm text-mute">Nothing recorded yet.</p>}
      <ul className="divide-y divide-black/10">
        {list.data?.map((r) => (
          <li key={r._id} className="flex items-center gap-3 py-2 text-sm text-f900">
            <span>{day(r.date ?? r.createdAt)}</span>
            <span className="truncate text-mute">{r.invoiceNumber ?? r.reference ?? r.note}</span>
            <span className="ml-auto font-medium tabular-nums">{money(r.total ?? r.amount)}</span>
            {r.status === "cancelled" ? (
              <span className="text-mute">Cancelled</span>
            ) : (
              <button className="cursor-pointer text-red-600"
                onClick={() => window.confirm("Cancel this record?") && drop.mutate(r._id)}>
                Cancel
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Detail({ supplier, onClose }: { supplier: Row; onClose: () => void }) {
  const id: string = supplier._id;
  const qc = useQueryClient();
  const purchases = useQuery({ queryKey: ["supply", "purchases", id], queryFn: () => api.purchases(id) });
  const payments = useQuery({ queryKey: ["supply", "payments", id], queryFn: () => api.payments(id) });
  const off = useMutation({
    mutationFn: () => api.deactivate(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["supply"] });
      onClose();
    },
  });
  return (
    <section className={`${raised} space-y-6 p-5`}>
      <div className="flex items-center gap-3">
        <h2 className="text-xl font-bold text-f900">{supplier.name}</h2>
        <button className={`${quiet} ml-auto`} onClick={onClose}>Close</button>
        <button className={`${btn} text-red-600`}
          onClick={() => window.confirm("Deactivate this supplier?") && off.mutate()}>
          Deactivate
        </button>
      </div>
      {off.error && <p role="alert" className="text-sm text-red-600">{off.error.message}</p>}
      <details>
        <summary className="cursor-pointer text-sm font-medium">Edit details</summary>
        <div className="mt-3">
          <RecordForm fields={supplierFields} initial={supplier} submit="Save changes"
            onSubmit={(b) => api.saveSupplier(b, id)} />
        </div>
      </details>
      <RecordForm submit="Record purchase"
        fields={[["total", "Slip total", "number", true], ["invoiceNumber", "Invoice number"], ["date", "Date", "date"]]}
        onSubmit={(b) => api.addPurchase({ ...b, supplier: id })} />
      <History title="Purchases" list={purchases} cancel={api.cancelPurchase} />
      <RecordForm submit="Record payment"
        fields={[["amount", "Amount paid", "number", true], ["reference", "Reference"], ["date", "Date", "date"]]}
        onSubmit={(b) => api.addPayment({ ...b, supplier: id })} />
      <History title="Payments" list={payments} cancel={api.cancelPayment} />
    </section>
  );
}

function Suppliers() {
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<string>();
  const list = useQuery({ queryKey: ["supply", "suppliers", q], queryFn: () => api.suppliers(q) });
  const supplier = list.data?.find((s) => s._id === selected);
  return (
    <div className="space-y-4">
      <div className="flex gap-3">
        <input aria-label="Search suppliers" placeholder="Search suppliers" maxLength={60}
          value={q} onChange={(e) => setQ(e.target.value)} className={`${field} max-w-xs`} />
        <button className={`${primary} ml-auto`} onClick={() => setAdding(true)}>Add supplier</button>
      </div>
      {adding && (
        <div className={`${raised} p-5`}>
          <RecordForm fields={supplierFields} submit="Save supplier"
            onSubmit={(b) => api.saveSupplier(b)} onDone={() => setAdding(false)} />
        </div>
      )}
      {list.error && <p role="alert" className="text-sm text-red-600">{list.error.message}</p>}
      {list.isLoading && <p className="text-sm text-mute">Loading…</p>}
      {list.data?.length === 0 && <p className="text-sm text-mute">No suppliers found. Add one to start recording purchases.</p>}
      <ul className="grid gap-3 md:grid-cols-3">
        {list.data?.map((s) => (
          <li key={s._id}>
            <button onClick={() => setSelected(s._id)} aria-pressed={selected === s._id}
              className={`${raised} w-full cursor-pointer p-4 text-left aria-pressed:ring-2 aria-pressed:ring-f600`}>
              <span className="block font-semibold text-f900">{s.name}</span>
              <span className="block text-sm text-mute">{[s.category, s.city, s.phone].filter(Boolean).join(", ")}</span>
              {typeof s.balance === "number" && (
                <span className="mt-2 block text-sm text-f900">Balance {money(s.balance)}</span>
              )}
            </button>
          </li>
        ))}
      </ul>
      {supplier && <Detail key={supplier._id} supplier={supplier} onClose={() => setSelected(undefined)} />}
    </div>
  );
}

export default function SupplierRental() {
  const { me } = useCan();
  const admin = me?.role === "admin"; // supplier routes are admin only
  const [tab, setTab] = useState<"suppliers" | "rentals">("suppliers");
  const shown = admin ? tab : "rentals";
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-f900">Suppliers & rentals</h1>
      <div className="flex gap-2">
        {(admin ? (["suppliers", "rentals"] as const) : (["rentals"] as const)).map((t) => (
          <button key={t} onClick={() => setTab(t)} aria-pressed={shown === t}
            className={`${quiet} capitalize aria-pressed:bg-f900 aria-pressed:text-white`}>
            {t}
          </button>
        ))}
      </div>
      {shown === "suppliers" ? (
        <Suppliers />
      ) : (
        <p className={`${raised} p-5 text-sm text-mute`}>Rental records are not connected yet.</p>
      )}
    </div>
  );
}