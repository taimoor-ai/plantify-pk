import { useCan } from "../hooks/useCan";
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { cx, rs } from "../ui";
import { orderApi, PAYMENT_METHODS, type OrderAction, type OrderStatus } from "../types/orderApi";

const raised = "shadow-[9px_9px_20px_#b8c4bc,-9px_-9px_20px_#ffffff]";
const raisedSm = "shadow-[5px_5px_11px_#b8c4bc,-5px_-5px_11px_#ffffff]";
const inset = "shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]";
const focus = "focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50";
const button = cx("inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#e4ebe6] px-4 text-sm font-semibold capitalize text-f800 disabled:cursor-not-allowed disabled:opacity-40", raisedSm, focus);
const input = cx("min-h-11 rounded-2xl bg-[#e4ebe6] px-4 text-sm text-f900", inset, focus);

// Buttons per status, matching the backend lifecycle
function actionsFor(o: any): OrderAction[] {
  const pickup = o.fulfilment === "pickup";
  const steps: Record<OrderStatus, OrderAction[]> = {
    placed: ["confirm", "cancel"],
    confirmed: ["pack", "cancel"],
    packed: [pickup ? "deliver" : "dispatch", "cancel"],
    dispatched: ["deliver", "return"],
    delivered: ["return"],
    cancelled: [],
    returned: [],
  };
  const next = steps[o.status as OrderStatus] ?? [];
  // The bill is created on confirm, so payment is possible only after that
  const due = o.bill ? o.bill.total - (o.bill.paidAmount ?? 0) : 0;
  return due > 0 && !["cancelled", "returned"].includes(o.status) ? [...next, "payments"] : next;
}

type Field = { name: string; label: string; type?: string; options?: string[]; required?: boolean };
const reason: Field[] = [{ name: "reason", label: "Reason (optional)" }];
const fieldsFor = (action: OrderAction, method?: string): Field[] => ({
  confirm: [{ name: "deliveryCharge", label: "Delivery charge", type: "number" }],
  pack: [],
  dispatch: [
    { name: "method", label: "Method", options: ["courier", "rider"], required: true },
    ...(method === "courier" ? [{ name: "courier", label: "Courier name", required: true }, { name: "trackingNumber", label: "Tracking number" }] : []),
    ...(method === "rider" ? [{ name: "riderName", label: "Rider name", required: true }, { name: "riderPhone", label: "Rider phone" }] : []),
    { name: "expectedAt", label: "Expected on", type: "date" },
  ],
  deliver: [{ name: "receivedBy", label: "Received by" }, { name: "collectedAmount", label: "Cash collected", type: "number" }],
  cancel: reason,
  return: reason,
  payments: [
    { name: "amount", label: "Amount", type: "number", required: true },
    { name: "method", label: "Method", options: PAYMENT_METHODS, required: true },
    { name: "reference", label: "Reference" },
  ],
}[action]);

export const orderNo = (o: any): string => o.number ?? "-";
export const customer = (o: any): string => o.customerName ?? "-";
export const total = (o: any): number => o.total ?? 0;
export const day = (d?: string) => (d ? new Date(d).toLocaleDateString("en-GB") : "-");

export default function OrderModal({ id, onClose }: { id: string; onClose: () => void }) {
  const { can } = useCan();
  const qc = useQueryClient();
  const [action, setAction] = useState<OrderAction | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  // Fetched only when an order is opened
  const detail = useQuery({ queryKey: ["orders", "detail", id], queryFn: () => orderApi.get(id), staleTime: 30_000 });
  const o = detail.data?.data ?? detail.data;
  const act = useMutation({
    mutationFn: ({ name, body }: { name: OrderAction; body: object }) => orderApi.act(id, name, body),
    onSuccess: () => { setAction(null); setForm({}); },
    // Refetches only the queries on screen; others are just marked stale
    onSettled: () => qc.invalidateQueries({ queryKey: ["orders"] }),
  });
  const fields = action ? fieldsFor(action, form.method) : [];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const body = Object.fromEntries(
      fields.filter((f) => form[f.name]?.trim()).map((f) => [f.name, f.type === "number" ? Number(form[f.name]) : form[f.name].trim()]),
    );
    act.mutate({ name: action!, body });
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/30 p-4 backdrop-blur-sm" onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Order details" className={cx("max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-[28px] bg-[#e4ebe6] p-6", raised)}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-f900">{o ? `Order ${orderNo(o)}` : "Order"}</h2>
          <button autoFocus aria-label="Close" className={button} onClick={onClose}><X size={16} /></button>
        </div>
        {detail.isLoading && <p className="text-mute">Loading…</p>}
        {(detail.error || act.error) && <p role="alert" className="text-sm whitespace-pre-line text-red-700">{(act.error ?? detail.error)!.message}</p>}
        {o && (
          <>
            <div className={cx("space-y-1 rounded-2xl p-4 text-sm text-f900", inset)}>
              <p>{customer(o)}, {o.phone}</p>
              <p className="text-mute">{[o.address?.line, o.address?.city].filter(Boolean).join(", ")}</p>
              {o.items?.map((i: any, n: number) => <p key={n}>{i.quantity} × {i.name}, {rs(i.lineTotal)}</p>)}
              <p className="font-bold">Total: {rs(total(o))}</p>
              <p className="capitalize">Status: {o.status} ({o.fulfilment})</p>
              {o.bill && <p>Bill {o.bill.number}: paid {rs(o.bill.paidAmount ?? 0)}, due {rs(o.bill.total - (o.bill.paidAmount ?? 0))}</p>}
              {o.history?.map((h: any, n: number) => <p key={n} className="text-xs text-mute capitalize">{h.status}, {day(h.at)}</p>)}
            </div>
            <div className="flex flex-wrap gap-3">
              {(can("orders.update") ? actionsFor(o) : []).map((a) => (
                <button key={a} className={cx(button, action === a && inset)} onClick={() => { setAction(a); setForm({}); act.reset(); }}>
                  {a === "payments" ? "Add payment" : a}
                </button>
              ))}
            </div>
            {act.data?.warnings?.length > 0 && <p role="alert" className="text-sm text-amber-800">Warning: {act.data.warnings.map((w: any) => w.message ?? w.name).join(", ")}</p>}
            {act.data?.paymentError && <p role="alert" className="text-sm text-red-700">Delivered, but payment failed: {act.data.paymentError.message ?? String(act.data.paymentError)}</p>}
            {action && (
              <form onSubmit={submit} className="grid gap-3">
                {fields.map((f) => {
                  const props = {
                    required: f.required, value: form[f.name] ?? "", className: input,
                    onChange: (e: { target: { value: string } }) => setForm({ ...form, [f.name]: e.target.value }),
                  };
                  return (
                    <label key={f.name} className="grid gap-1 text-xs font-semibold text-f900">
                      {f.label}
                      {f.options ? (
                        <select {...props}>
                          <option value="">Select</option>
                          {f.options.map((x) => <option key={x}>{x}</option>)}
                        </select>
                      ) : (
                        <input {...props} type={f.type ?? "text"} min={f.type === "number" ? 0 : undefined} step="any" />
                      )}
                    </label>
                  );
                })}
                <button type="submit" disabled={act.isPending} className={button}>{act.isPending ? "Saving…" : `Confirm ${action === "payments" ? "payment" : action}`}</button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}