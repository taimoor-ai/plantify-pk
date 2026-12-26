import axios from "axios";
import { api } from "../types/Api";
import { formatBillDate, type BillDoc } from "../components/BillReceipt";

/* =====================================================================
 * Bills API.  Routes used:
 *   POST /bills                 createBill
 *   POST /bills/:id/confirm     confirm   (server reduces stock)
 *   POST /bills/:id/payments    addBillPayment
 *   POST /bills/:id/convert     convert   (quotation -> bill)
 *   POST /bills/:id/cancel      cancel    (void)
 *   GET  /bills/:id             getBill
 *   GET  /bills/:id/share       getBillShare (public link used in the receipt QR)
 *
 * shortcut: the request/response FIELD NAMES below are guessed, because the
 * validation schemas (billBody, paymentBody, cancelBody) were not shared.
 * Everything that depends on them lives in toBillBody() and billToDoc().
 * ===================================================================== */

export type PayMethod = "cash" | "card" | "online";
export type Step = "create" | "confirm" | "payment";
export type ResumePoint = { billId?: string; step: Step };

export type BillInput = {
  type: "sale" | "quotation";
  customerName: string; // typed name; the backend takes a customer id, so this goes into notes
  items: { plantId?: string; sectionId?: string; name: string; quantity: number; unitPrice: number }[];
  discountAmount: number; // rupees
  deliveryCharge: number; // rupees
};

/** Thrown when one step of the save flow fails. `billId` is set once the draft exists on the server. */
export class BillStepError extends Error {
  constructor(
    message: string,
    public billId: string | undefined,
    public step: Step,
  ) {
    super(message);
  }
}

/* ---------------- helpers ---------------- */
const unwrap = (res: any) => res.data?.data ?? res.data;
const idOf = (x: any): string => String(x?._id ?? x?.id ?? "");

function errMsg(err: unknown, fallback: string) {
  if (axios.isAxiosError(err)) {
    if (!err.response) return "Cannot reach the server. Is the backend running?";
    const data = err.response.data;
    console.error(`[bills] ${err.config?.method?.toUpperCase()} ${err.config?.url} -> ${err.response.status}`, data);
    // validation errors usually list the exact fields that failed
    const raw = data?.errors ?? data?.details ?? data?.issues;
    const list = Array.isArray(raw)
      ? raw
          .map((e: any) => (typeof e === "string" ? e : [e.path ?? e.field, e.message].flat().filter(Boolean).join(": ")))
          .filter(Boolean)
      : [];
    const base = data?.message ?? fallback;
    return list.length ? `${base} (${list.join("; ")})` : base;
  }
  return err instanceof Error ? err.message : fallback;
}

/**
 * Body for POST /bills, shaped from the createBill controller:
 * { type: 'bill' | 'quotation', customer?, items, discount: { type, value }, deliveryCharge, notes, validUntil }.
 * Totals are computed by the server.
 * shortcut: the item line fields are guessed; change ITEM below to match buildItems / billBody.
 */
const ITEM = { inventory: "inventory", quantity: "quantity", price: "price" } as const;

function toBillBody(i: BillInput) {
  const isQuote = i.type === "quotation";

  const validUntil = new Date(
    Date.now() + 7 * 24 * 60 * 60 * 1000
  ).toISOString();

  return {
    type: isQuote ? "quotation" : "bill",

    items: i.items.map((x) => ({
      // `plant` links the line to the catalog, so confirm can reduce its stock
      ...(x.plantId
        ? { plant: x.plantId, ...(x.sectionId ? { section: x.sectionId } : {}) }
        : { name: x.name }),

      quantity: x.quantity,
      unitPrice: x.unitPrice,
    })),

    ...(i.discountAmount > 0
      ? {
          discount: {
            type: "amount",
            value: i.discountAmount,
          },
        }
      : {}),

    deliveryCharge: i.deliveryCharge,

    ...(i.customerName && i.customerName !== "Walk-in Customer"
      ? { notes: `Customer: ${i.customerName}` }
      : {}),

    ...(isQuote ? { validUntil } : {}),
  };
}

/* ---------------- single calls ---------------- */
export const createBill = async (input: BillInput) => unwrap(await api.post("/bills", toBillBody(input)));

export const getBill = async (id: string) => unwrap(await api.get(`/bills/${id}`));

export const confirmBill = async (id: string) => unwrap(await api.post(`/bills/${id}/confirm`, {}));

export const addBillPayment = async (id: string, p: { method: PayMethod; amount: number }) =>
  unwrap(await api.post(`/bills/${id}/payments`, { method: p.method, amount: p.amount })); // adjust to paymentBody

export const convertBill = async (id: string) => unwrap(await api.post(`/bills/${id}/convert`, {}));

export const cancelBill = async (id: string, reason?: string) => {
  try {
    return unwrap(await api.post(`/bills/${id}/cancel`, { reason })); // adjust to cancelBody
  } catch (e) {
    throw new Error(errMsg(e, "Could not cancel the bill."));
  }
};

export const getBillShare = async (id: string): Promise<string | undefined> => {
  const r = unwrap(await api.get(`/bills/${id}/share`));
  return typeof r === "string" ? r : (r?.url ?? r?.shareUrl ?? r?.link);
};

/* ---------------- flows ---------------- */
const FALLBACK: Record<Step, string> = {
  create: "Could not save the bill.",
  confirm: "Could not confirm the bill.",
  payment: "Could not record the payment.",
};

/** Final record + share link, fetched together so the receipt shows exactly what is stored. */
async function bundle(billId: string) {
  const [bill, shareUrl] = await Promise.all([
    getBill(billId).catch(() => null),
    getBillShare(billId).catch(() => undefined), // the QR falls back to the care-tips link
  ]);
  return { bill, shareUrl, billId };
}

/**
 * Bills and quotations are only created here. A bill is confirmed later with confirmSale().
 * If a later step fails the draft already exists, so pass `resume` to continue from that step
 * instead of creating a duplicate.
 */
export async function saveBill(
  input: BillInput,
  o: { pay: PayMethod; total: number; resume?: ResumePoint },
) {
    // console.log("saveBill input", input, "resume", o.resume);
  let billId = o.resume?.billId;
  let step: Step = o.resume?.step ?? "create";
  try {
    if (step === "create") {
      billId = idOf(await createBill(input));
      if (!billId) throw new Error("Server did not return the bill id.");
      step = "confirm";
    }
  } catch (e) {
    throw new BillStepError(errMsg(e, FALLBACK[step]), billId, step);
  }
  return bundle(billId!);
}

/** Draft bill -> confirm (stock reduced) -> payment. `confirmed` skips confirm when only the payment failed. */
export async function confirmSale(id: string, method: PayMethod, total: number, confirmed = false) {
  let step: Step = confirmed ? "payment" : "confirm";
  try {
    if (step === "confirm") {
      await confirmBill(id);
      step = "payment";
    }
    await addBillPayment(id, { method, amount: total });
  } catch (e) {
    throw new BillStepError(errMsg(e, FALLBACK[step]), id, step);
  }
  return bundle(id);
}

/** Quotation -> bill: convert, confirm, then take payment. */
export async function convertBillToSale(id: string, method: PayMethod, total: number) {
  let billId = id;
  try {
    const converted = await convertBill(id);
    billId = idOf(converted) || id;
    try {
      await confirmBill(billId);
    } catch (e) {
      // shortcut: if convert already confirms the bill, the server answers 409; carry on.
      if (!(axios.isAxiosError(e) && e.response?.status === 409)) throw e;
    }
    await addBillPayment(billId, { method, amount: total });
  } catch (e) {
    throw new Error(errMsg(e, "Could not convert the quotation."));
  }
  return bundle(billId);
}

/* ---------------- server bill -> receipt ---------------- */
const pick = (...vals: unknown[]) => {
  for (const v of vals) {
    const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
    if (Number.isFinite(n)) return n;
  }
  return undefined;
};

export type DocBase = Omit<BillDoc, "no"> & { no?: string };

/** The server's number, date and totals win over the local snapshot, so the receipt matches the database. */
export function billToDoc(b: any, base: DocBase, shareUrl?: string): BillDoc {
  const id = idOf(b) || base.id;
  const created = b?.createdAt ? new Date(b.createdAt) : null;
  return {
    ...base,
    id,
    no: String(b?.number ?? b?.billNumber ?? b?.billNo ?? b?.quotationNumber ?? base.no ?? (id ? id.slice(-6).toUpperCase() : "—")),
    status: b?.status ? String(b.status) : base.status,
    date: created && !Number.isNaN(+created) ? formatBillDate(created) : base.date,
    subtotal: pick(b?.subtotal, b?.subTotal) ?? base.subtotal,
    disc: pick(b?.discountAmount) ?? base.disc,
    delivery: pick(b?.deliveryCharge) ?? base.delivery,
    total: pick(b?.total, b?.grandTotal) ?? base.total,
    shareUrl: shareUrl ?? base.shareUrl,
  };
}