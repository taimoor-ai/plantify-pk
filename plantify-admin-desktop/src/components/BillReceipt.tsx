import { forwardRef } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Bot,
  Droplets,
  Flower2,
  Globe,
  MapPin,
  MessageCircle,
  ShoppingCart,
  Sprout,
  Sun,
  Truck,
} from "lucide-react";
import { cx } from "../ui";
import plantifyLogo from "../assets/fonts/icons/logo2.png";

/* ---------------- Shop details come from your .env file (VITE_STORE_*) ---------------- */
const env = import.meta.env;
export const STORE = {
  name: (env.VITE_STORE_NAME as string) || "Plantify Nursery",
  address: (env.VITE_STORE_ADDRESS as string) || "123 Green Avenue, Lahore",
  phone: (env.VITE_STORE_PHONE as string) || "+92 300 1234567",
  site: (env.VITE_STORE_SITE as string) || "plantify.pk",
  careUrl: (env.VITE_STORE_CARE_URL as string) || "https://plantify.pk/care", // opened when a customer scans the QR codes
  assistant: "Greenie",
  tagline: "Grow Green. Live Better.",
  footer: "Together for a Greener Pakistan",
};

export type BillDoc = {
  no: string;
  id?: string; // server id, set once the bill is saved
  status?: string;
  shareUrl?: string; // public bill link from /bills/:id/share, used for the QR codes
  mode: "sale" | "quotation";
  date: string;
  validTill?: string; // quotations only
  customer: string;
  pay: string;
  note?: string; // replaces the "Paid by" line, e.g. on a reprint with a balance due
  lines: { name: string; category?: string; qty: number; price: number }[];
  subtotal: number;
  disc: number;
  delivery: number;
  total: number;
};

const DARK = "#0b5a1e";
const MID = "#1f7a34";
const SOFT = "#d9edc9";
const INK = "#14301c";

const script = { fontFamily: '"Caveat","Segoe Script","Brush Script MT",cursive' } as const;
const num = (n: number) => Math.round(n).toLocaleString();

/* ---------------- Helpers used by the POS page ---------------- */
export function makeBillNo(mode: "sale" | "quotation", n: number, d = new Date()) {
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  return `${mode === "sale" ? "PLF" : "QTN"}-${ymd}-${String(n).padStart(5, "0")}`;
}

export function formatBillDate(d = new Date()) {
  const date = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const time = d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
  return `${date} – ${time}`;
}

/**
 * Print sheet CSS. Prints at 80 mm width (thermal roll size); "Save as PDF" in the print dialog
 * gives the same size. 80 mm is about 302 px, and the receipt is designed at 360 px, hence the zoom.
 */
export const BILL_PRINT_CSS = `
.pos-sheet{position:fixed;left:-10000px;top:0;display:flex;flex-direction:column}
@page{size:80mm auto;margin:0}
@media print{
  html,body{background:#fff!important;height:auto!important;overflow:visible!important}
  body > *:not(.pos-sheet){display:none!important}
  .pos-sheet{position:static!important;display:block!important}
  .pos-sheet .bill{zoom:.8386;break-after:page}
  .pos-sheet .bill:last-child{break-after:auto}
}`;

/** Renders each receipt side to an image and saves them as a two-page, 80 mm wide PDF. */
export async function downloadBillPdf(nodes: HTMLElement[], filename: string) {
  const [{ toPng }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);
  let pdf: InstanceType<typeof jsPDF> | null = null;
  const w = 80;
  for (const node of nodes) {
    const url = await toPng(node, { pixelRatio: 3, backgroundColor: "#ffffff", cacheBust: true });
    const h = (w * node.offsetHeight) / node.offsetWidth;
    if (!pdf) pdf = new jsPDF({ unit: "mm", format: [w, h], orientation: "portrait" });
    else pdf.addPage([w, h], "portrait");
    pdf.addImage(url, "PNG", 0, 0, w, h);
  }
  pdf?.save(`${filename}.pdf`);
}

/* ---------------- Decoration ---------------- */
function tornClip(depth = 7, teeth = 28) {
  const pts: string[] = [];
  for (let i = 0; i <= teeth * 2; i++) pts.push(`${(i / (teeth * 2)) * 100}% ${i % 2 ? "0px" : `${depth}px`}`);
  for (let i = teeth * 2; i >= 0; i--)
    pts.push(`${(i / (teeth * 2)) * 100}% calc(100% - ${i % 2 ? "0px" : `${depth}px`})`);
  return `polygon(${pts.join(",")})`;
}
const TORN = tornClip();

const Dash = () => <div className="my-3 border-t border-dashed" style={{ borderColor: `${INK}66` }} />;

function Swoosh() {
  return (
    <svg viewBox="0 0 160 10" className="mx-auto mt-1 h-2.5 w-40" fill="none" aria-hidden>
      <path d="M2 7 C 40 1, 120 1, 158 6" stroke={DARK} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function LeafWave() {
  return (
    <svg viewBox="0 0 360 56" className="mt-3 block w-full" aria-hidden>
      <path d="M0 56 V30 C 50 8, 110 8, 170 26 S 290 40, 360 14 V56 Z" fill="#2e8b3d" />
      <path d="M0 56 V42 C 60 26, 120 30, 190 40 S 300 48, 360 34 V56 Z" fill={DARK} />
      <path d="M22 40 C 4 30, 6 10, 30 4 C 34 22, 32 34, 22 40Z" fill="#2e8b3d" />
      <path d="M338 38 C 356 28, 354 8, 330 2 C 326 20, 328 32, 338 38Z" fill="#2e8b3d" />
    </svg>
  );
}

/* ---------------- Front: the invoice ---------------- */
export const BillFront = forwardRef<
  HTMLDivElement,
  { doc: BillDoc; torn?: boolean; pending?: "draft" | "unpaid" | null }
>(function BillFront(
  { doc, torn, pending },
  ref,
) {
  const isSale = doc.mode === "sale";
  return (
    <div
      ref={ref}
      className="bill relative w-[360px] shrink-0 bg-white"
      style={{ color: INK, clipPath: torn ? TORN : undefined }}
    >
      {pending === "draft" && (
        <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center">
          <span className="-rotate-[30deg] text-[96px] font-extrabold tracking-widest text-red-600/20">DRAFT</span>
        </div>
      )}
      <div className={cx("px-6", torn ? "pt-10" : "pt-7")}>
        {/* Brand */}
        <div className="text-center">
          <img src={plantifyLogo} alt="" className="mx-auto h-14 w-14 object-contain" />
          <div className="rugis-font -mt-1 text-[52px] leading-none font-extrabold tracking-tight" style={{ color: DARK }}>
            Plantify
          </div>
          <div className="mt-1 text-[15px] font-medium" style={{ color: DARK }}>
            {STORE.tagline}
          </div>
          <Swoosh />
        </div>

        {/* Store */}
        <div className="mt-3 text-center">
          <div className="text-xl font-bold">{STORE.name}</div>
          <div className="mt-0.5 flex items-center justify-center gap-1.5 text-[14px]">
            <MapPin size={15} fill={DARK} stroke="#fff" /> {STORE.address}
          </div>
        </div>
        <div className="mt-3 border-t" style={{ borderColor: DARK }} />

        {/* Title */}
        <div className="mt-3 flex justify-center">
          <span className="rounded-lg px-6 py-1 text-[19px] font-extrabold tracking-wide text-white" style={{ background: MID }}>
            {pending === "draft" ? "DRAFT BILL" : isSale ? "SALES INVOICE" : "QUOTATION"}
          </span>
        </div>

        {/* Meta */}
        <div className="mt-3 grid grid-cols-[88px_1fr] gap-y-0.5 text-[15px]">
          <span className="font-bold">{isSale ? "Bill No:" : "Quote No:"}</span>
          <span>{doc.no}</span>
          <span className="font-bold">Date:</span>
          <span>{doc.date}</span>
          <span className="font-bold">Customer:</span>
          <span>{doc.customer}</span>
        </div>

        <Dash />

        {/* Items */}
        <table className="w-full border-collapse text-[14px]">
          <thead>
            <tr className="text-white" style={{ background: MID }}>
              <th className="px-2 py-1.5 text-left font-semibold">Item</th>
              <th className="w-9 px-1 py-1.5 text-center font-semibold">Qty</th>
              <th className="w-[58px] px-1 py-1.5 text-center leading-tight font-semibold">Unit Price</th>
              <th className="w-[58px] px-1 py-1.5 text-center font-semibold">Total</th>
            </tr>
          </thead>
          <tbody>
            {doc.lines.map((l, i) => (
              <tr key={`${l.name}-${i}`}>
                <td className="border px-2 py-1.5 leading-tight" style={{ borderColor: `${MID}55` }}>
                  <div className="font-medium">{l.name}</div>
                  {l.category && <div className="text-[11px] opacity-70">({l.category})</div>}
                </td>
                <td className="border px-1 py-1.5 text-center" style={{ borderColor: `${MID}55` }}>{l.qty}</td>
                <td className="border px-1 py-1.5 text-center" style={{ borderColor: `${MID}55` }}>{num(l.price)}</td>
                <td className="border px-1 py-1.5 text-center" style={{ borderColor: `${MID}55` }}>{num(l.price * l.qty)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <Dash />

        {/* Totals */}
        <div className="ml-auto w-[210px] space-y-0.5 text-[15px]">
          <div className="flex justify-between"><span>Subtotal:</span><span>{num(doc.subtotal)}</span></div>
          <div className="flex justify-between"><span>Discount:</span><span>{num(doc.disc)}</span></div>
          {doc.delivery > 0 && <div className="flex justify-between"><span>Delivery:</span><span>{num(doc.delivery)}</span></div>}
        </div>
        <div className="mt-2 flex items-center justify-between rounded-lg px-3 py-2 text-[19px] font-extrabold" style={{ background: SOFT }}>
          <span>Grand Total:</span>
          <span>PKR {num(doc.total)}</span>
        </div>
        <div className="mt-1.5 text-center text-[12px] opacity-75">
          {pending === "draft"
            ? "Not confirmed yet. No payment recorded."
            : pending === "unpaid"
              ? "Payment pending."
              : isSale
                ? (doc.note ?? `Paid by ${doc.pay}`)
                : "This quotation is valid for 7 days."}
        </div>

        {/* Thank you */}
        <div className="mt-3 text-center">
          <div className="text-[42px] leading-none font-bold" style={{ ...script, color: DARK }}>
            Thank You! <span className="text-[30px]">♡</span>
          </div>
          <div className="mt-1 text-[17px]">{isSale ? "for choosing Plantify" : "We look forward to serving you"}</div>
        </div>

        <Dash />

        {/* QR + contact */}
        <div className="flex items-center gap-3">
          <QRCodeSVG value={doc.shareUrl ?? STORE.careUrl} size={86} level="M" />
          <div className="flex-1 text-[13.5px] leading-snug">
            <div className="ml-auto w-fit text-right">Scan for Plant Care Tips<br />&amp; More!</div>
            <svg width="54" height="34" viewBox="0 0 54 34" fill="none" stroke={DARK} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="-mt-1" aria-hidden>
              <path d="M50 4 C 40 26, 20 30, 6 22" />
              <path d="M13 15 L6 22 L15 27" />
            </svg>
          </div>
        </div>
        <div className="mt-2 flex items-center justify-center gap-3 text-[14px]">
          <span className="flex items-center gap-1.5"><MessageCircle size={17} /> {STORE.phone}</span>
          <span className="h-5 w-px bg-black/40" />
          <span className="flex items-center gap-1.5"><Globe size={17} /> {STORE.site}</span>
        </div>
      </div>
      <LeafWave />
    </div>
  );
});

/* ---------------- Back: care tips and services ---------------- */
const SERVICES = [
  { icon: ShoppingCart, label: "Online Plant Store" },
  { icon: Droplets, label: "Smart Irrigation" },
  { icon: Flower2, label: "Plant Rental Services" },
  { icon: Truck, label: "Nationwide Delivery" },
];

export const BillBack = forwardRef<HTMLDivElement, { doc?: BillDoc; torn?: boolean }>(function BillBack({ doc, torn }, ref) {
  return (
    <div
      ref={ref}
      className="bill w-[360px] shrink-0 bg-white"
      style={{ color: INK, clipPath: torn ? TORN : undefined }}
    >
      <div className={cx("px-6", torn ? "pt-10" : "pt-7")}>
        <div className="text-center text-[36px] leading-[1.05] font-bold" style={{ ...script, color: DARK }}>
          Smart Plant Care
          <br />
          with Plantify.
        </div>
        <Swoosh />

        <div className="mx-auto mt-4 w-fit rounded-2xl border-[3px] p-2.5" style={{ borderColor: MID }}>
          <QRCodeSVG value={doc?.shareUrl ?? STORE.careUrl} size={150} level="M" />
        </div>
        <p className="mt-3 text-center text-[14.5px] leading-snug">
          Scan this QR to get personalized
          <br />
          care tips for your plants.
        </p>

        {/* Care tips */}
        <div className="mt-4 rounded-2xl p-4" style={{ background: SOFT }}>
          <div className="flex items-center gap-2 border-b pb-2" style={{ borderColor: `${MID}4d` }}>
            <Sprout size={28} style={{ color: MID }} />
            <span className="text-[23px] font-bold">Care Tips</span>
          </div>
          <ul className="mt-3 space-y-3.5 text-[14px] leading-tight">
            <li className="flex items-center gap-3">
              <Droplets size={28} fill={DARK} stroke={DARK} className="shrink-0" />
              <span>Water: 2–3 times a week<br />(or when soil feels dry)</span>
            </li>
            <li className="flex items-center gap-3">
              <Sun size={28} stroke={DARK} className="shrink-0" />
              <span>Light: Bright, indirect sunlight</span>
            </li>
            <li className="flex items-center gap-3">
              <Sprout size={28} stroke={MID} className="shrink-0" />
              <span>Feed: Organic fertilizer monthly</span>
            </li>
          </ul>
        </div>

        {/* Services */}
        <div className="mt-4 flex items-center gap-3">
          <span className="h-px flex-1 bg-black/50" />
          <span className="text-[19px] font-bold">Our Services</span>
          <span className="h-px flex-1 bg-black/50" />
        </div>
        <div className="mt-2 grid grid-cols-4 text-center text-[11px] leading-tight">
          {SERVICES.map(({ icon: Icon, label }, i) => (
            <div key={label} className={cx("flex flex-col items-center gap-1 px-1", i > 0 && "border-l border-black/25")}>
              <Icon size={30} stroke={DARK} />
              <span>{label}</span>
            </div>
          ))}
        </div>

        {/* AI assistant */}
        <div className="mt-4 flex items-center gap-3">
          <div className="grid h-16 w-16 shrink-0 place-items-center rounded-full" style={{ background: SOFT }}>
            <Bot size={36} stroke={DARK} />
          </div>
          <div className="flex-1 rounded-2xl px-4 py-3 text-[14px] leading-snug" style={{ background: SOFT }}>
            <div className="text-[16px] font-bold">Have any questions?</div>
            Chat with our AI Assistant
            <div className="text-[17px] font-bold">“{STORE.assistant}”!</div>
          </div>
        </div>

        <div className="mt-4 text-center text-[24px] font-bold" style={{ ...script, color: DARK }}>
          {STORE.footer}
        </div>
        <Swoosh />
      </div>
      <LeafWave />
    </div>
  );
});