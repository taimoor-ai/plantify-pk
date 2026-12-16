import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, X } from "lucide-react";
import { cx } from "../ui";
import { createPlant } from "../types/Api";
import { parseCsv, readPlants, TEMPLATE_CSV, type Parsed } from "../utils/csvPlants";

/* ---------- Neumorphic tokens (base surface #e4ebe6) ---------- */
const raisedSm = "shadow-[5px_5px_11px_#b8c4bc,-5px_-5px_11px_#ffffff]";
const insetSm = "shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]";
const EASE = [0.65, 0, 0.35, 1] as const; // slow in, slow out
const MAX_FILE = 1024 * 1024; // 1 MB is far more than 500 rows need
const REQUEST_TIMEOUT = 30_000; // one stuck request must never freeze the whole import

type Phase = "pick" | "preview" | "running" | "done";
type Failure = { line: number; name: string; error: string };

/** Rejects if the promise takes longer than `ms`, so a hanging request becomes a normal row failure. */
function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("Request timed out")), ms);
    p.then(
      (v) => { clearTimeout(t); resolve(v); },
      (e) => { clearTimeout(t); reject(e); },
    );
  });
}

function Btn({ children, onClick, primary, disabled }: { children: ReactNode; onClick: () => void; primary?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cx(
        "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-2xl px-5 text-sm font-semibold transition-all active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
        primary ? "bg-gradient-to-br from-[#2fb96d] to-[#1e9a56] text-white hover:brightness-105" : cx("bg-[#e4ebe6] text-f800 hover:text-f600", raisedSm),
        primary && raisedSm,
      )}
    >
      {children}
    </button>
  );
}

function downloadTemplate() {
  const url = URL.createObjectURL(new Blob([TEMPLATE_CSV], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "plantify-plants-template.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Dialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [phase, setPhase] = useState<Phase>("pick");
  const [fileName, setFileName] = useState("");
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [readErr, setReadErr] = useState("");
  const [progress, setProgress] = useState(0);
  const [created, setCreated] = useState(0);
  const [failed, setFailed] = useState<Failure[]>([]);
  const [stopping, setStopping] = useState(false);
  const [stopped, setStopped] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const alive = useRef(true);
  const cancel = useRef(false);
  const running = phase === "running";

  // Must set `true` on mount: in React StrictMode (dev) effects run mount -> cleanup -> mount,
  // and without this the flag stayed `false` and the import loop quit after the first row.
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Closing during an import stops it (after the request in flight) instead of being blocked.
  const close = () => {
    if (running) cancel.current = true;
    onClose();
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, onClose]);

  async function pick(file?: File) {
    if (!file) return;
    setReadErr("");
    if (file.size > MAX_FILE) return setReadErr("File is larger than 1 MB.");
    if (!/\.csv$/i.test(file.name) && file.type !== "text/csv") return setReadErr("Please choose a .csv file.");
    try {
      const result = readPlants(parseCsv(await file.text()));
      if (result.fatal) return setReadErr(result.fatal);
      setFileName(file.name);
      setParsed(result);
      setPhase("preview");
    } catch {
      setReadErr("Could not read that file.");
    }
  }

  const ok = parsed?.rows.filter((r) => r.plant) ?? [];
  const bad = parsed?.rows.filter((r) => r.error) ?? [];

  async function run() {
    cancel.current = false;
    setStopping(false);
    setStopped(false);
    setPhase("running");
    setProgress(0);
    const errs: Failure[] = [];
    let made = 0;
    // One at a time: simple, and the backend sees the same requests as the add form
    for (const r of ok) {
      if (cancel.current) break;
      try {
        await withTimeout(createPlant(r.plant!), REQUEST_TIMEOUT);
        made++;
      } catch (e) {
        errs.push({ line: r.line, name: r.name, error: e instanceof Error ? e.message : "Failed" });
      }
      if (alive.current) setProgress((p) => p + 1);
    }
    // Refresh the list even if the dialog was closed part-way, so imported plants show up.
    if (made) onDone();
    if (!alive.current) return;
    setCreated(made);
    setFailed(errs);
    setStopped(cancel.current);
    setPhase("done");
  }

  const stop = () => {
    cancel.current = true;
    setStopping(true);
  };

  return (
    <motion.div className="fixed inset-0 z-40 grid place-items-center p-6" initial="hidden" animate="visible" exit="hidden">
      <motion.div
        aria-hidden
        onClick={close}
        className="absolute inset-0 bg-f950/35 backdrop-blur-[2px]"
        variants={{ hidden: { opacity: 0 }, visible: { opacity: 1 } }}
        transition={{ duration: 0.4, ease: EASE }}
      />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-title"
        className="relative flex max-h-full w-[760px] max-w-full flex-col rounded-[32px] bg-[#e4ebe6] shadow-2xl shadow-black/25"
        variants={{ hidden: { opacity: 0, y: 24, scale: 0.97 }, visible: { opacity: 1, y: 0, scale: 1 } }}
        transition={{ duration: 0.5, ease: EASE }}
      >
        <header className="flex items-start justify-between gap-4 px-8 pt-7 pb-4">
          <div>
            <h2 id="import-title" className="text-xl font-bold text-f900">Import plants</h2>
            <p className="text-sm text-mute">Add many plants from a CSV file. Stock is added later from Inventory.</p>
          </div>
          <button type="button" onClick={close} aria-label="Close" className={cx("grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full bg-[#e4ebe6] text-f900 transition-all hover:text-red-600", raisedSm)}>
            <X size={18} />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-8 pb-6">
          {phase === "pick" && (
            <div>
              <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className={cx("flex w-full cursor-pointer flex-col items-center gap-3 rounded-[24px] bg-[#e4ebe6] px-6 py-12 text-f800 transition-colors hover:text-f600 focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50", insetSm)}
              >
                <FileSpreadsheet size={34} className="text-f600" />
                <span className="text-sm font-semibold">Choose a CSV file</span>
                <span className="text-xs text-mute">Up to 500 plants, 1 MB</span>
              </button>
              {readErr && <p role="alert" className="mt-3 text-sm font-medium text-red-700">{readErr}</p>}

              <div className="mt-5 flex items-center justify-between gap-4">
                <p className="text-xs text-mute">
                  Required columns: <b className="text-f900">name</b>, <b className="text-f900">category</b>, and <b className="text-f900">price</b> for plants on sale.
                  Use <b className="text-f900">;</b> between values in list columns (tags, images, bestSeason).
                </p>
                <Btn onClick={downloadTemplate}><Download size={16} className="text-f600" />Template</Btn>
              </div>
            </div>
          )}

          {phase === "preview" && parsed && (
            <div>
              <p className="mb-3 text-sm text-f900">
                <b>{fileName}</b>: <span className="font-semibold text-f600">{ok.length} ready</span>
                {bad.length > 0 && <>, <span className="font-semibold text-red-700">{bad.length} with errors (will be skipped)</span></>}
              </p>
              {parsed.ignored.length > 0 && <p className="mb-3 text-xs text-mute">Ignored columns: {parsed.ignored.join(", ")}</p>}
              <div className={cx("max-h-[320px] overflow-auto rounded-2xl bg-[#e4ebe6]", insetSm)}>
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-[#e4ebe6] text-mute">
                    <tr>{["Line", "Name", "Category", "Price", "Status"].map((h) => <th key={h} className="px-4 py-2.5 font-semibold">{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {parsed.rows.map((r) => (
                      <tr key={r.line} className="border-t border-white/60 align-top text-f900">
                        <td className="num px-4 py-2">{r.line}</td>
                        <td className="px-4 py-2 font-semibold">{r.name || "—"}</td>
                        <td className="px-4 py-2 capitalize">{r.category || "—"}</td>
                        <td className="num px-4 py-2">{r.price || "—"}</td>
                        <td className="px-4 py-2">
                          {r.error ? (
                            <span className="flex gap-1.5 text-red-700"><AlertCircle size={14} className="mt-0.5 shrink-0" />{r.error}</span>
                          ) : (
                            <span className="flex items-center gap-1.5 text-f600"><CheckCircle2 size={14} />Ready</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {running && (
            <div className="py-10 text-center" role="status">
              <p className="mb-4 text-sm font-semibold text-f900">
                {stopping ? "Stopping after the current plant…" : `Importing ${Math.min(progress + 1, ok.length)} of ${ok.length}…`}
              </p>
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={ok.length}
                aria-valuenow={progress}
                className={cx("mx-auto h-3 max-w-md overflow-hidden rounded-full bg-[#e4ebe6]", insetSm)}
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#2fb96d] to-[#1e9a56] transition-[width] duration-300"
                  style={{ width: `${(progress / Math.max(ok.length, 1)) * 100}%` }}
                />
              </div>
              <p className="num mt-3 text-xs text-mute">{progress} done</p>
            </div>
          )}

          {phase === "done" && (
            <div role="status">
              <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-f900">
                <CheckCircle2 size={18} className="text-f600" />
                {stopped ? "Import stopped: " : ""}
                {created} plant{created === 1 ? "" : "s"} imported{failed.length > 0 && <>, <span className="text-red-700">{failed.length} failed</span></>}
              </p>
              {failed.length > 0 && (
                <ul className={cx("max-h-[260px] space-y-2 overflow-auto rounded-2xl bg-[#e4ebe6] p-4 text-xs", insetSm)}>
                  {failed.map((f) => (
                    <li key={f.line} className="text-red-700"><b>Line {f.line} · {f.name}:</b> {f.error}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <footer className="flex items-center justify-end gap-3 border-t border-white/60 px-8 py-4">
          {phase === "preview" && (
            <>
              <Btn onClick={() => { setPhase("pick"); setParsed(null); }}>Choose another file</Btn>
              <Btn primary disabled={ok.length === 0} onClick={() => void run()}>Import {ok.length} plant{ok.length === 1 ? "" : "s"}</Btn>
            </>
          )}
          {running && <Btn onClick={stop} disabled={stopping}>{stopping ? "Stopping…" : "Stop import"}</Btn>}
          {phase === "done" && <Btn primary onClick={onClose}>Done</Btn>}
          {phase === "pick" && <Btn onClick={onClose}>Cancel</Btn>}
        </footer>
      </motion.div>
    </motion.div>
  );
}

export default function ImportPlantsModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  // Mounted only while open, so every opening starts fresh.
  return <AnimatePresence>{open && <Dialog onClose={onClose} onDone={onDone} />}</AnimatePresence>;
}