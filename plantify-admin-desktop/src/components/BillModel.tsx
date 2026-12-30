import { useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Printer, ReceiptText, Search, Trash2, X } from "lucide-react";
import { cx } from "../ui";
import { useScrollLock } from "../hooks/useScrollLock";
import { api } from "../types/Api";
import { PAYMENT_METHODS } from "../types/orderApi";
import { inventoryKey } from "../hooks/usePlants";
import { addBillPayment, cancelBill, confirmBill, getBill, getBillShare, type PayMethod } from "../hooks/useBills";
import { cancelQuotation, confirmQuotation, convertQuotation, getQuotation, listQuotations, updateQuotation } from "../hooks/useQuotations";
import { formatBillDate, type BillDoc } from "./BillReceipt";

const raisedSm = "shadow-[4px_4px_9px_#b8c4bc,-4px_-4px_9px_#ffffff]";
const inset = "shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]";
const btn = cx("h-9 cursor-pointer rounded-full bg-[#e4ebe6] px-4 text-xs font-semibold text-f900 disabled:opacity-50", raisedSm);
const green = "h-9 cursor-pointer rounded-full bg-f700 px-4 text-xs font-semibold text-white disabled:opacity-50";
const field = cx("h-9 rounded-lg bg-[#e4ebe6] px-3 text-sm text-f900 outline-none focus:ring-2 focus:ring-f600/40", inset);
const rs = (n: number) => `Rs ${Math.round(n || 0).toLocaleString()}`;
const refId = (v: any): string | undefined => (typeof v === "string" ? v : v?._id);
const errText = (e: unknown) =>
  axios.isAxiosError(e) ? (e.response?.data?.message ?? "Request failed.") : e instanceof Error ? e.message : "Request failed.";
const customerName = (b: any) => b.client?.businessName ?? b.customer?.name ?? b.notes?.match(/^Customer: (.+)$/)?.[1] ?? "Walk-in Customer";
type Kind = "bill" | "quotation";
const party = (p: any) => p && { name: p.businessName, phone: p.phone ?? "", address: p.address ?? "" };
const TYPES = [["bill", "Bills"], ["quotation", "Quotations"]];

const STATUSES: Record<Kind, string[][]> = {
  bill: [["", "Any status"], ["draft", "Draft"], ["confirmed", "Confirmed"], ["paid", "Paid"], ["cancelled", "Cancelled"]],
  quotation: [["", "Any status"], ["draft", "Draft"], ["sent", "Sent"], ["accepted", "Accepted"], ["rejected", "Rejected"], ["converted", "Converted"], ["cancelled", "Cancelled"]],
};
const BADGE: Record<string, string> = {
  draft: "bg-amber-100 text-amber-800",
  confirmed: "bg-emerald-100 text-emerald-800",
  cancelled: "bg-red-100 text-red-700",
  paid: "bg-emerald-100 text-emerald-800",
  sent: "bg-sky-100 text-sky-800",
  accepted: "bg-emerald-100 text-emerald-800",
  rejected: "bg-red-100 text-red-700",
};
const badge = (status: string) => cx("rounded-md px-2 py-0.5 text-[11px] font-semibold capitalize", BADGE[status] ?? "bg-canvas text-ink");

function Filter({ title, options, value, onChange }: { title: string; options: string[][]; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <p className="mb-1.5 px-3 text-[11px] font-semibold tracking-wider text-mute uppercase">{title}</p>
      {options.map(([v, label]) => (
        <button key={label} aria-pressed={value === v} onClick={() => onChange(v)}
          className={cx("block w-full cursor-pointer rounded-lg px-3 py-2 text-left text-sm", value === v ? "bg-[#1e9a56] font-semibold text-white" : "text-f900 hover:bg-white/60")}>
          {label}
        </button>
      ))}
    </div>
  );
}

export default function BillsModal({ onClose, onPrint }: { onClose: () => void; onPrint: (doc: BillDoc) => void }) {
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<Kind>("bill");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [id, setId] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  useScrollLock();

  const list = useQuery({
    queryKey: [kind === "bill" ? "bills" : "quotations", "list", search, status, page],
    queryFn: async () => {
      const params = { page, limit: 15, ...(search.trim() && { q: search.trim() }), ...(status && { status }) };
      return kind === "bill" ? (await api.get("/bills", { params: { ...params, type: "bill" } })).data : listQuotations(params);
    },
    placeholderData: keepPreviousData,
  });
  const rows: any[] = list.data?.data ?? [];
  const filter = (set: (v: string) => void) => (v: string) => { set(v); setPage(1); };

  // Esc closes, "/" jumps to search, arrow keys move through the list
  const onKey = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement;
    if (e.key === "Escape") return onClose();
    if (e.key === "/" && el !== searchRef.current) {
      e.preventDefault();
      searchRef.current?.focus();
    }
    const inList = el === searchRef.current || el.closest("tbody");
    if (inList && (e.key === "ArrowDown" || e.key === "ArrowUp") && rows.length) {
      e.preventDefault();
      const at = rows.findIndex((r) => r._id === id);
      const next = Math.min(rows.length - 1, Math.max(0, at + (e.key === "ArrowDown" ? 1 : -1)));
      setId(rows[next]._id);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[90] grid place-items-center bg-black/50 p-3" onKeyDown={onKey}>
      <div role="dialog" aria-modal="true" aria-label="Bills" className="flex h-[94vh] w-full max-w-[1240px] flex-col overflow-hidden rounded-xl bg-[#e4ebe6] shadow-2xl">
        {/* Title bar */}
        <header className="flex items-center gap-4 bg-f900 px-4 py-2.5 text-white">
          <ReceiptText size={18} />
          <h2 className="mr-auto text-sm font-semibold">Plantify POS · Bills and quotations</h2>
          <label className="relative">
            <Search size={14} className="absolute top-1/2 left-3 -translate-y-1/2 text-white/60" />
            <input ref={searchRef} autoFocus value={search} maxLength={30} placeholder={kind === "bill" ? "Search bill number   ( / )" : "Search number or customer   ( / )"} aria-label="Search"
              onChange={(e) => filter(setSearch)(e.target.value)}
              className="h-8 w-72 rounded-md bg-white/10 pr-3 pl-9 text-sm outline-none placeholder:text-white/50 focus:bg-white/20" />
          </label>
          <button aria-label="Close" onClick={onClose} className="cursor-pointer rounded-md p-1.5 hover:bg-red-500"><X size={18} /></button>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-[170px_minmax(0,1fr)_380px]">
          <aside className="space-y-5 overflow-y-auto border-r border-black/10 p-3">
            <Filter title="Type" options={TYPES} value={kind} onChange={(v) => { setKind(v as Kind); setStatus(""); setSearch(""); setPage(1); setId(null); }} />
            <Filter title="Status" options={STATUSES[kind]} value={status} onChange={filter(setStatus)} />
          </aside>

          <div className="overflow-y-auto overscroll-contain bg-white">
            <table className="w-full text-left text-sm text-f900">
              <thead className="sticky top-0 bg-canvas text-[11px] tracking-wider text-mute uppercase">
                <tr>
                  {["Number", "Customer", "Date", "Status"].map((h) => <th key={h} className="px-3 py-2.5 font-semibold">{h}</th>)}
                  <th className="px-3 py-2.5 text-right font-semibold">Total</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((b) => (
                  <tr key={b._id} tabIndex={0} aria-selected={id === b._id} onClick={() => setId(b._id)} onKeyDown={(e) => e.key === "Enter" && setId(b._id)}
                    className={cx("cursor-pointer border-b border-line outline-none focus-visible:bg-emerald-50", id === b._id ? "bg-emerald-100/70" : "hover:bg-canvas")}>
                    <td className="px-3 py-2.5 font-semibold whitespace-nowrap">{b.number}</td>
                    <td className="max-w-40 truncate px-3">{customerName(b)}</td>
                    <td className="px-3 whitespace-nowrap text-mute">{new Date(b.createdAt).toLocaleDateString()}</td>
                    <td className="px-3"><span className={badge(b.status)}>{b.status}</span></td>
                    <td className="px-3 text-right font-semibold whitespace-nowrap">{rs(b.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 && (
              <p className="py-16 text-center text-sm text-mute">{list.isLoading ? "Loading…" : list.error ? errText(list.error) : kind === "bill" ? "No bills found." : "No quotations found."}</p>
            )}
          </div>

          <div className="flex min-h-0 flex-col border-l border-black/10">
            {id ? <Detail key={id} id={id} kind={kind} onOpenBill={(billId) => { setKind("bill"); setStatus(""); setSearch(""); setPage(1); setId(billId); }} onPrint={onPrint} /> : (
              <div className="m-auto text-center text-sm text-mute">
                <ReceiptText size={34} className="mx-auto mb-2 opacity-50" />
                Select a {kind} to see its details.
              </div>
            )}
          </div>
        </div>

        {/* Status bar */}
        <footer className="flex items-center gap-4 border-t border-black/10 px-4 py-2 text-xs text-mute">
          <span>{list.data?.meta?.total ?? rows.length} records</span>
          {kind === "bill" && <span>This page: {rs(rows.filter((r) => r.status === "confirmed" || r.status === "paid").reduce((t, r) => t + (r.total ?? 0), 0))} confirmed sales</span>}
          <span className="mr-auto">↑ ↓ select · / search · Esc close</span>
          <button className={btn} disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page}</span>
          <button className={btn} disabled={rows.length < 15} onClick={() => setPage(page + 1)}>Next</button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

type Edit = { items: any[]; discount: number; delivery: number };

function Detail({ id, kind, onOpenBill, onPrint }: { id: string; kind: Kind; onOpenBill: (id: string) => void; onPrint: (doc: BillDoc) => void }) {
  const isQuote = kind === "quotation";
  const qc = useQueryClient();
  const detail = useQuery({ queryKey: [isQuote ? "quotations" : "bills", "detail", id], queryFn: () => (isQuote ? getQuotation(id) : getBill(id)) });
  const [edit, setEdit] = useState<Edit | null>(null);
  const [method, setMethod] = useState<string>(PAYMENT_METHODS[0]);
  const [amount, setAmount] = useState("");
  const [asking, setAsking] = useState(false);

  const act = useMutation({
    mutationFn: (run: () => Promise<unknown>) => run(),
    onSuccess: () => { setEdit(null); setAsking(false); setAmount(""); },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["bills"] });
      qc.invalidateQueries({ queryKey: ["quotations"] });
      qc.invalidateQueries({ queryKey: inventoryKey });
    },
  });

  const b: any = detail.data;
  if (!b) return <p className="self-center text-center text-sm text-mute">{detail.error ? errText(detail.error) : "Loading…"}</p>;

  const items: any[] = b.items ?? [];
  const isDraft = b.status === "draft";
  const closed = ["cancelled", "converted"].includes(b.status);
  const editable = isDraft || (isQuote && b.status === "sent");
  const convertible = isQuote && ["draft", "sent", "accepted"].includes(b.status);
  const subtotal = items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
  const due = Math.max(0, (b.total ?? 0) - (b.paidAmount ?? 0));

  const startEdit = () =>
    setEdit({
      items: items.map((i) => ({ ...i })),
      // a percent discount is shown as rupees while editing
      discount: b.discount?.type === "percent" ? Math.round((subtotal * b.discount.value) / 100) : (b.discount?.value ?? 0),
      delivery: b.deliveryCharge ?? 0,
    });

  const saveEdit = () =>
    act.mutate(() => {
      const body = {
        items: edit!.items.map((i) => ({
          ...(i.plant
            ? { plant: refId(i.plant), ...(i.section && { section: refId(i.section) }), ...(i.affectsStock === false && { affectsStock: false }) }
            : { name: i.name, ...(["other_plant", "custom"].includes(i.kind) && { kind: i.kind }) }),
          quantity: Number(i.quantity),
          unitPrice: Number(i.unitPrice),
          // a quotation line has extra details that must survive an edit
          ...(isQuote && { description: i.description, image: i.image, unit: i.unit, taxRate: i.taxRate, customFields: i.customFields }),
        })),
        discount: { type: "amount" as const, value: edit!.discount },
        deliveryCharge: edit!.delivery,
      };
      return isQuote ? updateQuotation(id, body) : api.patch(`/bills/${id}`, body);
    });

  const change = (n: number, patch: object) => setEdit({ ...edit!, items: edit!.items.map((i, x) => (x === n ? { ...i, ...patch } : i)) });

  const print = async () => {
    // the quotation sheet has no QR, and printing must not confirm a draft
    const shareUrl = isQuote ? undefined : await getBillShare(id).catch(() => undefined);
    // no `id` on the document: this is a reprint, so the preview shows print and download only
    onPrint({
      ...(isQuote && { from: party(b.from), to: party(b.client) }),
      no: b.number, mode: isQuote ? "quotation" : "sale", date: formatBillDate(new Date(b.createdAt)), customer: customerName(b),
      validTill: b.validTill ? new Date(b.validTill).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : undefined,
      pay: b.payments?.at(-1)?.method ?? "cash", shareUrl,
      note: due > 0 ? `Paid ${rs(b.paidAmount)}. Balance due ${rs(due)}.` : "Paid in full.",
      lines: items.map((i) => ({ name: i.name, qty: i.quantity, price: i.unitPrice })),
      subtotal, disc: b.discountAmount ?? Math.max(0, subtotal + (b.deliveryCharge ?? 0) - b.total), delivery: b.deliveryCharge ?? 0, total: b.total,
    });
  };

  return (
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-4 text-sm text-f900">
      <div className="flex justify-between">
        <div>
          <p className="font-bold">{b.number}</p>
          <p className="text-xs text-mute">{customerName(b)} · {formatBillDate(new Date(b.createdAt))}</p>
        </div>
        <span className={cx("self-start", badge(b.status))}>{b.status}</span>
      </div>

      {(edit?.items ?? items).map((i, n) => (
        <div key={n} className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate">{i.name}</span>
          {edit ? (
            <>
              <input type="number" min={1} aria-label={`Quantity of ${i.name}`} value={i.quantity} onChange={(e) => change(n, { quantity: e.target.value })} className={cx(field, "w-20")} />
              <input type="number" min={0} aria-label={`Price of ${i.name}`} value={i.unitPrice} onChange={(e) => change(n, { unitPrice: e.target.value })} className={cx(field, "w-28")} />
              <button aria-label={`Remove ${i.name}`} disabled={edit.items.length === 1} onClick={() => setEdit({ ...edit, items: edit.items.filter((_, x) => x !== n) })} className="cursor-pointer text-mute hover:text-red-500 disabled:opacity-30">
                <Trash2 size={15} />
              </button>
            </>
          ) : (
            <span>{i.quantity} × {rs(i.unitPrice)}</span>
          )}
        </div>
      ))}

      {edit ? (
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs text-mute">Discount (Rs)
            <input type="number" min={0} value={edit.discount} onChange={(e) => setEdit({ ...edit, discount: +e.target.value })} className={cx(field, "mt-1 block w-28")} />
          </label>
          <label className="text-xs text-mute">Delivery (Rs)
            <input type="number" min={0} value={edit.delivery} onChange={(e) => setEdit({ ...edit, delivery: +e.target.value })} className={cx(field, "mt-1 block w-28")} />
          </label>
          <button className={green} disabled={act.isPending} onClick={saveEdit}>Save changes</button>
          <button className={btn} onClick={() => setEdit(null)}>Cancel edit</button>
        </div>
      ) : (
        <>
          <p className="rounded-lg bg-white px-3 py-2.5 text-lg font-bold">
            Total {rs(b.total)}
            {!isQuote && <span className="ml-3 text-xs font-medium text-mute">Paid {rs(b.paidAmount)} · Due {rs(due)}</span>}
          </p>

          {!isQuote && !isDraft && !closed && due > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <input type="number" min={1} aria-label="Payment amount" placeholder={String(due)} value={amount} onChange={(e) => setAmount(e.target.value)} className={cx(field, "w-28")} />
              <select aria-label="Payment method" value={method} onChange={(e) => setMethod(e.target.value)} className={field}>
                {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
              </select>
              <button className={green} disabled={act.isPending} onClick={() => act.mutate(() => addBillPayment(id, { method: method as PayMethod, amount: Number(amount) || due }))}>Add payment</button>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {editable && <button className={btn} onClick={startEdit}>Edit</button>}
            {isDraft && !isQuote && <button className={green} disabled={act.isPending} onClick={() => act.mutate(() => confirmBill(id))}>Confirm bill</button>}
            {isQuote && isDraft && (
              <button className={green} disabled={act.isPending} onClick={() => act.mutate(() => confirmQuotation(id))}>Confirm quotation</button>
            )}
            {convertible && (
              <button className={green} disabled={act.isPending}
                onClick={() => act.mutate(async () => { const bill: any = await convertQuotation(id); if (bill?._id) onOpenBill(bill._id); })}>
                Convert to bill
              </button>
            )}
            {!isDraft && b.status !== "cancelled" && <button className={btn} onClick={print}><Printer size={13} className="mr-1 inline" />Print</button>}
            {isDraft && isQuote && <button className={btn} onClick={print}>Print</button>}
            {!closed && (asking ? (
              <>
                <button className={cx(btn, "!text-red-700")} disabled={act.isPending} onClick={() => act.mutate(() => (isQuote ? cancelQuotation : cancelBill)(id, "Cancelled from bills list"))}>Yes, cancel it</button>
                <button className={btn} onClick={() => setAsking(false)}>Keep</button>
              </>
            ) : (
              <button className={cx(btn, "!text-red-700")} onClick={() => setAsking(true)}>Cancel {isQuote ? "quotation" : "bill"}</button>
            ))}
          </div>
        </>
      )}

      {act.error && <p role="alert" className="text-xs text-red-700">{errText(act.error)}</p>}
    </div>
  );
}