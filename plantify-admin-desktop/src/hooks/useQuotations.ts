import { api } from "../types/Api";
import type { Party } from "../components/QuotationSheet";
import { addBillPayment, confirmBill, errMsg, getBill, getBillShare, idOf, unwrap, type BillInput, type PayMethod } from "./useBills";

/* =====================================================================
 * Quotations API.  Routes used:
 *   POST  /quotations               create
 *   GET   /quotations               list
 *   GET   /quotations/:id           get (+ shareUrl)
 *   PATCH /quotations/:id           update   (draft or sent only)
 *   POST  /quotations/:id/send      mark as sent, returns the public link
 *   POST  /quotations/:id/convert   quotation -> draft bill
 *   POST  /quotations/:id/cancel    cancel
 * ===================================================================== */

const VALID_DAYS = 7; // the printed receipt says "valid for 7 days"

const toParty = (p: Party) => ({
  businessName: p.name.trim(),
  ...(p.phone.trim() && { phone: p.phone.trim() }),
  ...(p.address.trim() && { address: p.address.trim() }),
});

function toQuotationBody(i: BillInput, parties: { from: Party; to: Party }) {
  const walkIn = !i.customerName || i.customerName === "Walk-in Customer";
  return {
    from: toParty(parties.from),
    client: toParty(parties.to),
    items: i.items.map((x) => ({
      ...(x.plantId ? { plant: x.plantId, ...(x.sectionId ? { section: x.sectionId } : {}) } : { name: x.name }),
      quantity: x.quantity,
      unitPrice: x.unitPrice,
    })),
    ...(i.discountAmount > 0 ? { discount: { type: "amount", value: i.discountAmount } } : {}),
    deliveryCharge: i.deliveryCharge,
    validTill: new Date(Date.now() + VALID_DAYS * 24 * 60 * 60 * 1000).toISOString(),
    // the server copies notes to the bill on convert, which keeps the typed customer name
    ...(walkIn ? {} : { notes: `Customer: ${i.customerName}` }),
  };
}

async function call<T>(fallback: string, run: () => Promise<T>) {
  try {
    return await run();
  } catch (e) {
    throw new Error(errMsg(e, fallback));
  }
}

export const listQuotations = async (params: object) => (await api.get("/quotations", { params })).data;

export const getQuotation = async (id: string) => unwrap(await api.get(`/quotations/${id}`));

export const updateQuotation = async (id: string, body: object) => unwrap(await api.patch(`/quotations/${id}`, body));

export const convertQuotation = async (id: string) => unwrap(await api.post(`/quotations/${id}/convert`, {}));

export const cancelQuotation = (id: string, reason?: string) =>
  call("Could not cancel the quotation.", async () => unwrap(await api.post(`/quotations/${id}/cancel`, { reason })));

/** Confirms a draft: it is marked "sent" and its public link starts working. */
export const confirmQuotation = (id: string) =>
  call("Could not confirm the quotation.", async (): Promise<string | undefined> =>
    (await api.post(`/quotations/${id}/send`, { channel: "link" })).data?.shareUrl,
  );

/** Saves a new quotation. With `confirm` false it stays a draft. */
export async function saveQuotation(input: BillInput, parties: { from: Party; to: Party }, confirm: boolean) {
  const created: any = await call("Could not save the quotation.", async () =>
    unwrap(await api.post("/quotations", toQuotationBody(input, parties))),
  );
  const billId = idOf(created);
  // if confirming fails the draft is already saved, and the preview offers Confirm again
  const shareUrl = confirm ? await confirmQuotation(billId).catch(() => undefined) : undefined;
  const bill = await getQuotation(billId).catch(() => created);
  return { bill, shareUrl, billId };
}

/**
 * Quotation -> bill, confirm, take payment. Safe to run again after a failure:
 * it picks up the bill that already exists instead of converting twice.
 */
export async function convertQuotationToSale(id: string, method: PayMethod) {
  let billId = "";
  try {
    const quotation: any = await getQuotation(id);
    billId = quotation.bill ? String(quotation.bill) : idOf(await convertQuotation(id));
    let bill: any = await getBill(billId);
    if (bill.status === "draft") {
      await confirmBill(billId);
      bill = await getBill(billId);
    }
    if (bill.status === "confirmed") await addBillPayment(billId, { method, amount: bill.balance ?? bill.total });
  } catch (e) {
    const message = errMsg(e, "Could not convert the quotation.");
    throw new Error(billId ? `${message} The bill was created: try again, or finish it under Bills.` : message);
  }
  const [bill, shareUrl] = await Promise.all([getBill(billId).catch(() => null), getBillShare(billId).catch(() => undefined)]);
  return { bill, shareUrl, billId };
}
