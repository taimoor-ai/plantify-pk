import { useRef, useState, type ReactNode } from "react";
import { CheckCircle2, ImagePlus, Loader2, ScanSearch, UploadCloud } from "lucide-react";
import { PageHeader, PlantArt, cx } from "../ui";
import { detectCatalog } from "../data/data";

const related = [
  { n: "Pothos", k: "round" as const },
  { n: "Philodendron", k: "round" as const },
  { n: "Spider Plant", k: "spike" as const },
];

/* ---------- Neumorphic tokens (base surface #e4ebe6) ---------- */
const raised = "shadow-[9px_9px_20px_#b8c4bc,-9px_-9px_20px_#ffffff]";
const raisedSm = "shadow-[5px_5px_11px_#b8c4bc,-5px_-5px_11px_#ffffff]";
const raisedXs = "shadow-[3px_3px_6px_#b8c4bc,-3px_-3px_6px_#ffffff]";
const inset = "shadow-[inset_6px_6px_12px_#b8c4bc,inset_-6px_-6px_12px_#ffffff]";
const insetSm = "shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]";

function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx("rounded-[28px] bg-[#e4ebe6] p-6", raised, className)}>{children}</section>;
}

function NeuButton({
  children,
  onClick,
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#e4ebe6] px-5 text-sm font-semibold text-f800 transition-all duration-150",
        raisedSm,
        "hover:text-f600 active:scale-[.98] active:shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]",
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
        className,
      )}
    >
      {children}
    </button>
  );
}

function Empty({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="grid min-h-80 place-items-center text-center text-mute">
      <div>
        <span
          className={cx(
            "mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-[#e4ebe6] text-f600",
            raisedSm,
          )}
        >
          {icon}
        </span>
        <p className="max-w-[220px] text-sm">{children}</p>
      </div>
    </div>
  );
}

export default function Detection() {
  const input = useRef<HTMLInputElement>(null);
  const [img, setImg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<(typeof detectCatalog)[number] | null>(null);
  const [err, setErr] = useState("");
  const [over, setOver] = useState(false);

  function pick(f?: File) {
    if (!f) return;
    if (!/^image\/(jpeg|png)$/.test(f.type) || f.size > 5 * 1024 * 1024) return setErr("Use a JPG or PNG up to 5 MB.");
    setErr("");
    setRes(null);
    setBusy(true);
    if (img) URL.revokeObjectURL(img);
    setImg(URL.createObjectURL(f));
    // shortcut: mock classifier picks by file size; swap for the real model/API call when the backend is ready
    setTimeout(() => {
      setRes(detectCatalog[f.size % detectCatalog.length]);
      setBusy(false);
    }, 1100);
  }

  return (
    <div className="rounded-[36px] bg-[#e4ebe6] p-7">
      <PageHeader
        crumb="AI Features / Plant Detection"
        title="AI Plant Detection"
        sub="Identify plants and get care recommendations"
      />

      <div className="grid grid-cols-[1fr_1fr_300px] items-start gap-7">
        {/* Upload */}
        <Panel>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              pick(e.dataTransfer.files[0]);
            }}
            className={cx(
              "grid min-h-80 place-items-center rounded-3xl bg-[#e4ebe6] p-6 text-center transition-all",
              inset,
              over && "ring-2 ring-f600/50",
            )}
          >
            {img ? (
              <img src={img} alt="Uploaded plant" className={cx("max-h-72 rounded-2xl object-contain", raisedSm)} />
            ) : (
              <div>
                <span
                  className={cx(
                    "mx-auto mb-4 grid h-20 w-20 place-items-center rounded-full bg-[#e4ebe6] text-f600",
                    raised,
                  )}
                >
                  <UploadCloud size={36} strokeWidth={1.6} />
                </span>
                <p className="font-semibold text-f900">Upload a plant photo</p>
                <p className="text-sm text-mute">or drag and drop</p>
                <p className="mt-1 text-xs text-mute">Supports JPG, PNG (max 5 MB)</p>
              </div>
            )}
          </div>

          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png"
            hidden
            onChange={(e) => pick(e.target.files?.[0])}
          />
          <NeuButton className="mt-5 w-full" onClick={() => input.current?.click()}>
            <ImagePlus size={16} />
            {img ? "Choose another image" : "Choose Image"}
          </NeuButton>
          {err && (
            <p role="alert" className="mt-3 text-sm text-red-700">
              {err}
            </p>
          )}
        </Panel>

        {/* Result */}
        <Panel>
          {busy && (
            <div className="grid min-h-80 place-items-center text-mute">
              <div className="text-center">
                <span
                  className={cx(
                    "mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-[#e4ebe6] text-f600",
                    raisedSm,
                  )}
                >
                  <Loader2 size={22} className="animate-spin" />
                </span>
                <p className="text-sm">Analysing photo…</p>
              </div>
            </div>
          )}

          {!busy && !res && (
            <Empty icon={<ScanSearch size={22} />}>Results appear here after you upload a photo.</Empty>
          )}

          {res && (
            <>
              <p
                className={cx(
                  "inline-flex items-center gap-2 rounded-full bg-[#e4ebe6] px-3.5 py-1.5 text-sm font-bold text-f700",
                  insetSm,
                )}
              >
                <CheckCircle2 size={18} />
                Plant identified
              </p>

              <h2 className="mt-5 text-2xl font-bold tracking-tight text-f900">{res.name}</h2>
              <p className="text-sm text-mute italic">{res.sci}</p>

              <div className="mt-6">
                <div className="mb-2 flex justify-between text-sm">
                  <span className="text-mute">Confidence</span>
                  <b className="num text-f800">{res.conf}%</b>
                </div>
                <div className={cx("h-3.5 rounded-full bg-[#e4ebe6] p-[3px]", insetSm)}>
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#2fb96d] to-[#1e9a56] shadow-[0_0_8px_rgba(30,154,86,.5)] transition-all duration-700"
                    style={{ width: res.conf + "%" }}
                  />
                </div>
              </div>

              <h3 className="mt-7 mb-3 font-bold text-f900">Care tips</h3>
              <ul className="space-y-3 text-sm">
                {res.tips.map((t) => (
                  <li
                    key={t}
                    className={cx("flex items-start gap-3 rounded-2xl bg-[#e4ebe6] px-3.5 py-3", raisedXs)}
                  >
                    <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-f600" />
                    <span className="text-f900">{t}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>

        {/* Related */}
        <Panel>
          <h2 className="mb-4 text-base font-bold text-f900">Related plants</h2>
          <div className="grid grid-cols-2 gap-4">
            {related.map((r) => (
              <div key={r.n} className={cx("rounded-2xl bg-[#e4ebe6] p-2.5 text-center", raisedSm)}>
                <PlantArt kind={r.k} className={cx("h-16 w-full rounded-xl bg-[#e4ebe6]", insetSm)} />
                <p className="mt-2 text-xs font-medium text-f900">{r.n}</p>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}