import { openUrl } from "@tauri-apps/plugin-opener";
import logo from "../assets/quotation-logo.png";
import { STORE, type BillDoc } from "./BillReceipt";

export type Party = { name: string; phone: string; address: string };
export type QuoteDoc = BillDoc & { from?: Party; to?: Party; preview?: boolean };

/* A4 quotation (794 x 1123 px = A4 at 96 dpi). Change the wording and colours here. */
const terms = (validTill: string) =>
  `This quotation is valid until ${validTill}. Plants are subject to availability at the time of order.`;
const PAYMENT_TERMS = "Payment by cash or bank transfer when the order is confirmed.";

const OLIVE = "#384a29";
const PAPER = "#e8e3d3";
const BODY_FONT = 'Consolas, "Cascadia Mono", "Ubuntu Mono", Menlo, monospace';
const HEAD_FONT = 'Arial, Helvetica, sans-serif';

const money = (n: number) => `Rs ${Math.round(n).toLocaleString("en-PK")}`;

const ONES = "Zero One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen".split(" ");
const TENS = ",,Twenty,Thirty,Forty,Fifty,Sixty,Seventy,Eighty,Ninety".split(",");

function words(n: number): string {
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : "");
  for (const [size, name] of [[10_000_000, "Crore"], [100_000, "Lakh"], [1000, "Thousand"], [100, "Hundred"]] as const)
    if (n >= size) return `${words(Math.floor(n / size))} ${name}${n % size ? ` ${words(n % size)}` : ""}`;
  return "";
}

/** Splits the rows over pages; the last page keeps room for totals and terms. */
function paginate(lines: BillDoc["lines"]) {
  const pages: BillDoc["lines"][] = [];
  let rest = lines;
  while (rest.length > (pages.length ? 11 : 6)) {
    const take = pages.length ? 19 : 13;
    pages.push(rest.slice(0, take));
    rest = rest.slice(take);
  }
  pages.push(rest);
  return pages;
}

const CELL = "border-2 px-4";
const LINE = { borderColor: OLIVE };

function Total({ label, value }: { label: string; value: string }) {
  return (
    <tr className="h-7">
      <td className="border-x-2 px-4 text-right" style={LINE}>{label}</td>
      <td className="border-x-2 px-4 text-right" style={LINE}>{value}</td>
    </tr>
  );
}

export function QuotationPages({ doc }: { doc: QuoteDoc }) {
  const from = doc.from ?? { name: STORE.name, phone: STORE.phone, address: STORE.address };
  const to = doc.to ?? { name: doc.customer, phone: "", address: "" };
  const pages = paginate(doc.lines);
  const validTill = doc.validTill ?? "7 days from the quotation date";
  const tax = Math.max(0, Math.round(doc.total - (doc.subtotal - doc.disc + doc.delivery)));

  return pages.map((rows, p) => {
    const last = p === pages.length - 1;
    const before = pages.slice(0, p).reduce((n, x) => n + x.length, 0); // rows on earlier pages
    return (
      <div
        key={p}
        className="quote relative flex h-[1123px] w-[794px] shrink-0 flex-col overflow-hidden px-16 pt-14 pb-10 text-[14px] text-[#14140f]"
        style={{ background: PAPER, fontFamily: BODY_FONT }}
      >
        {doc.preview && (
          <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center">
            <span className="-rotate-[30deg] text-[120px] font-extrabold opacity-10" style={{ color: OLIVE }}>PREVIEW</span>
          </div>
        )}

        <header className="flex items-start justify-between" style={{ color: OLIVE, fontFamily: HEAD_FONT }}>
          <h2 className="text-[84px] leading-none font-bold">QUOTE</h2>
          <div className="flex items-center gap-3">
            <img src={logo} alt="" className="h-14 w-14 object-contain" />
            <div className="text-right text-[38px] leading-[1.15] font-bold">
              PLANTIFY<br />.PK
            </div>
          </div>
        </header>

        {p === 0 && (
          <>
            <div className="mt-8 flex justify-between gap-8">
              <div className="leading-6">
                <div className="font-bold">QUOTE NO. {doc.preview ? "—" : doc.no}</div>
                <div>DATE: {doc.date.split(" – ")[0]}</div>
                <div>Valid Until: {validTill}</div>
              </div>
              <div className="max-w-[280px] text-right leading-6 break-words">
                <div className="uppercase">{from.name}</div>
                <div>{from.address}</div>
                <div>{from.phone}</div>
              </div>
            </div>
            <div className="mt-8 max-w-[360px] leading-6 break-words">
              <div className="mb-2 text-[20px] font-bold" style={{ color: OLIVE }}>Quote To:</div>
              <div>{to.name}</div>
              <div>{to.address}</div>
              <div>{to.phone}</div>
            </div>
          </>
        )}

        <table className="mt-8 w-full table-fixed border-collapse">
          <colgroup>
            <col />
            <col style={{ width: 92 }} />
            <col style={{ width: 150 }} />
            <col style={{ width: 140 }} />
          </colgroup>
          <thead>
            <tr className="h-12 font-bold" style={{ color: OLIVE }}>
              <th className={`${CELL} text-left`} style={LINE}>DESCRIPTION</th>
              <th className={`${CELL} text-right`} style={LINE}>QTY</th>
              <th className={`${CELL} text-right`} style={LINE}>PRICE</th>
              <th className={`${CELL} text-right`} style={LINE}>SUBTOTAL</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((l, i) => (
              <tr key={before + i} className="h-10">
                <td className={`${CELL} truncate`} style={LINE}>{l.name}</td>
                <td className={`${CELL} text-right`} style={LINE}>{String(l.qty).padStart(2, "0")}</td>
                <td className={`${CELL} text-right`} style={LINE}>{money(l.price)}</td>
                <td className={`${CELL} text-right`} style={LINE}>{money(l.price * l.qty)}</td>
              </tr>
            ))}
            {last && (
              <>
                <tr className="h-10" style={{ color: OLIVE }}>
                  <td rowSpan={5} className={CELL} style={LINE} />
                  <td rowSpan={5} className={CELL} style={LINE} />
                  <td className={`${CELL} text-right font-bold`} style={LINE}>SUB TOTAL</td>
                  <td className={`${CELL} text-right`} style={LINE}>{money(doc.subtotal)}</td>
                </tr>
                <Total label="TAX" value={money(tax)} />
                <Total label="DISCOUNT" value={money(doc.disc)} />
                <Total label="DELIVERY" value={money(doc.delivery)} />
                <tr className="h-1"><td className="border-x-2 border-b-2" style={LINE} /><td className="border-x-2 border-b-2" style={LINE} /></tr>
                <tr className="h-12 font-bold" style={{ color: OLIVE }}>
                  <td colSpan={3} className={`${CELL} text-right`} style={LINE}>TOTAL QUOTE</td>
                  <td className={`${CELL} text-right`} style={LINE}>{money(doc.total)}</td>
                </tr>
              </>
            )}
          </tbody>
        </table>

        {last && (
          <>
            <div className="mt-3 text-[12px]">In words: {words(Math.round(doc.total))} Rupees Only</div>
            <div className="mt-8 grid grid-cols-[1fr_190px_150px] items-end gap-6 text-[12px] leading-4">
              <div>
                <div className="font-bold" style={{ color: OLIVE }}>TERMS &amp; CONDITIONS</div>
                <p>{terms(validTill)}</p>
                <div className="mt-4 font-bold" style={{ color: OLIVE }}>PAYMENT TERMS</div>
                <p>{PAYMENT_TERMS}</p>
              </div>
              <div className="self-start font-bold">
                FOR ANY QUESTIONS, PLEASE CONTACT {from.phone || STORE.phone}
                <br />PLANTIFY.PK
              </div>
              <div className="border-t-2 pt-1 text-center" style={LINE}>Authorised signature</div>
            </div>
          </>
        )}

        {pages.length > 1 && <div className="mt-auto text-right text-[11px]">Page {p + 1} of {pages.length}</div>}
      </div>
    );
  });
}

export const QUOTE_PRINT_CSS = `
.pos-sheet{position:fixed;left:-10000px;top:0;display:flex;flex-direction:column}
@page{size:A4;margin:0}
@media print{
  html,body{background:#fff!important;height:auto!important;overflow:visible!important}
  body > *:not(.pos-sheet){display:none!important}
  .pos-sheet{position:static!important;display:block!important}
  .pos-sheet .quote{break-after:page;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .pos-sheet .quote:last-child{break-after:auto}
}`;

async function makePdf(root: HTMLElement) {
  const [{ toJpeg }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const pages = Array.from(root.querySelectorAll<HTMLElement>(".quote"));
  for (const [i, node] of pages.entries()) {
    const image = await toJpeg(node, { pixelRatio: 2, quality: 0.92, backgroundColor: "#ffffff" });
    if (i) pdf.addPage("a4");
    pdf.addImage(image, "JPEG", 0, 0, 210, 297);
  }
  return pdf;
}

export async function downloadQuotationPdf(root: HTMLElement, no: string) {
  (await makePdf(root)).save(`${no}.pdf`);
}

/** 03001234567 or +92 300 1234567 typed in the customer field -> 923001234567 */
function whatsappNumber(customer: string) {
  const match = customer.match(/(?:\+?92|0)[\s-]?3\d{2}[\s-]?\d{7}/);
  return match ? match[0].replace(/\D/g, "").replace(/^0/, "92") : "";
}

/**
 * Shares the PDF through the system share sheet when the device supports it.
 * Otherwise saves the PDF and opens WhatsApp, where the file has to be attached by hand.
 * Returns a note for the user, if there is something left to do.
 */
export async function shareQuotationOnWhatsApp(root: HTMLElement, doc: QuoteDoc): Promise<string> {
  const pdf = await makePdf(root);
  const file = new File([pdf.output("blob")], `${doc.no}.pdf`, { type: "application/pdf" });
  const text = `Quotation ${doc.no} from plantify.pk. Total: ${money(doc.total)}`;

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
      return "";
    } catch (e) {
      if ((e as Error).name === "AbortError") return ""; // user closed the share sheet
    }
  }

  pdf.save(`${doc.no}.pdf`);
  const url = `https://wa.me/${whatsappNumber(doc.to?.phone || doc.customer)}?text=${encodeURIComponent(text)}`;
  try {
    await openUrl(url); // Tauri app
  } catch {
    window.open(url, "_blank"); // plain browser during development
  }
  return `${doc.no}.pdf is saved in your Downloads folder. Attach it in the WhatsApp chat.`;
}
