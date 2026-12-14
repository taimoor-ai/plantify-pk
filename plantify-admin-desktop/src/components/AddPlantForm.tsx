import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Plus, Trash2, Upload, X } from "lucide-react";
import { cx } from "../ui";
import { getConditions, uploadPlantImage } from "../types/Api";
import { createPortal } from "react-dom";
/** What the form sends to POST /plants. Empty fields are left out so the backend defaults apply. */
export type NewPlant = { name: string; isSellable: boolean; isActive: boolean } & Record<string, unknown>;

/* ---------- Neumorphic tokens (base surface #e4ebe6) ---------- */
const raisedSm = "shadow-[5px_5px_11px_#b8c4bc,-5px_-5px_11px_#ffffff]";
const raisedXs = "shadow-[3px_3px_6px_#b8c4bc,-3px_-3px_6px_#ffffff]";
// Slow in, slow out: starts gently, speeds up in the middle, settles gently.
const EASE = [0.65, 0, 0.35, 1] as const;
const insetSm = "shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]";

const input = cx(
  "mt-2 h-11 w-full appearance-none rounded-2xl bg-[#e4ebe6] px-4 text-sm font-medium normal-case tracking-normal text-f900 outline-none transition-shadow placeholder:text-mute/70",
  insetSm,
  "focus:shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff,0_0_0_2px_rgba(30,154,86,.45)]",
  "aria-[invalid=true]:shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff,0_0_0_2px_rgba(220,38,38,.5)]",
);
const area = cx(input, "h-auto min-h-[84px] resize-none py-3");

// These lists mirror models/Plant.js; keep them in sync with the backend enums.
const CATEGORIES = ["indoor", "outdoor", "flowering", "succulent", "palm", "herb", "fruit", "seasonal", "other"];
const DIFFICULTY = ["easy", "medium", "hard"];
const PLACEMENT = ["indoor", "outdoor", "both"];
const SUNLIGHT = ["", "low", "indirect", "partial", "full"]; // "" = not set
const LEVELS = ["low", "medium", "high"];
const SEASONS = ["spring", "summer", "monsoon", "autumn", "winter"];

const MAX_IMAGE = 5 * 1024 * 1024;
const SAFE_URL = /^https:\/\/[^\s]+$/i; // https only: blocks javascript:, data:, http:

type Routine = { task: string; frequencyDays: string; season: string; note: string };
type Condition = { condition: string; notes: string };
type MlClass = { label: string; condition: string };
type Cond = { _id: string; name: string };

type Form = {
  name: string; urduName: string; scientificName: string; family: string;
  localNames: string[]; category: string; description: string; images: string[]; tags: string[];
  isSellable: boolean; price: string; isActive: boolean;
  difficulty: string; placement: string; sunlightLevel: string; sunlightNote: string;
  waterMin: string; waterMax: string; overwateringRisk: string; waterNote: string;
  soil: string; minC: string; maxC: string; humidity: string;
  fertDays: string; fertNote: string; toxic: "" | "yes" | "no"; bestSeason: string[];
  careRoutine: Routine[]; commonConditions: Condition[]; mlClasses: MlClass[];
};

const empty: Form = {
  name: "", urduName: "", scientificName: "", family: "",
  localNames: [], category: "indoor", description: "", images: [], tags: [],
  isSellable: true, price: "", isActive: true,
  difficulty: "easy", placement: "both", sunlightLevel: "", sunlightNote: "",
  waterMin: "", waterMax: "", overwateringRisk: "medium", waterNote: "",
  soil: "", minC: "", maxC: "", humidity: "",
  fertDays: "", fertNote: "", toxic: "", bestSeason: [],
  careRoutine: [], commonConditions: [], mlClasses: [],
};

const num = (s: string) => (s.trim() === "" ? undefined : Number(s));

function validate(f: Form) {
  const e: Record<string, string> = {};
  const has = (s: string) => s.trim() !== "";
  if (!f.name.trim()) e.name = "Plant name is required.";
  if (f.isSellable && !(Number(f.price) > 0)) e.price = "Enter a price above 0.";
  if (!f.isSellable && has(f.price) && !(Number(f.price) >= 0)) e.price = "Price cannot be negative.";
  f.images.forEach((u, i) => { if (!SAFE_URL.test(u)) e[`images.${i}`] = "Only https:// links are allowed."; });
  if (has(f.waterMin) && !(Number(f.waterMin) >= 0)) e.waterMin = "Days, 0 or more.";
  if (has(f.waterMax) && !(Number(f.waterMax) >= 0)) e.waterMax = "Days, 0 or more.";
  if (has(f.waterMin) && has(f.waterMax) && Number(f.waterMin) > Number(f.waterMax)) e.waterMax = "Max must be at least min.";
  if (has(f.minC) && !Number.isFinite(Number(f.minC))) e.minC = "Enter a temperature.";
  if (has(f.maxC) && !Number.isFinite(Number(f.maxC))) e.maxC = "Enter a temperature.";
  if (has(f.minC) && has(f.maxC) && Number(f.minC) > Number(f.maxC)) e.maxC = "Max must be at least min.";
  if (has(f.fertDays) && !(Number(f.fertDays) >= 1)) e.fertDays = "At least 1 day.";
  f.careRoutine.forEach((r, i) => {
    if (!r.task.trim()) e[`careRoutine.${i}.task`] = "Describe the task.";
    if (!(Number(r.frequencyDays) >= 1)) e[`careRoutine.${i}.frequencyDays`] = "At least 1 day.";
  });
  f.commonConditions.forEach((c, i) => { if (!c.condition) e[`commonConditions.${i}.condition`] = "Pick a condition."; });
  f.mlClasses.forEach((m, i) => { if (!m.label.trim()) e[`mlClasses.${i}.label`] = "Label is required."; });
  return e;
}

/** Drops "", NaN, empty arrays and empty objects, so blank fields are never sent as 0 or "". null and false stay. */
function prune(v: unknown): unknown {
  if (Array.isArray(v)) {
    const a = v.map(prune).filter((x) => x !== undefined);
    return a.length ? a : undefined;
  }
  if (v && typeof v === "object") {
    const o = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, prune(x)]).filter(([, x]) => x !== undefined));
    return Object.keys(o).length ? o : undefined;
  }
  return v === "" || (typeof v === "number" && Number.isNaN(v)) ? undefined : v;
}

function toPlant(f: Form): NewPlant {
  return prune({
    name: f.name.trim(), urduName: f.urduName.trim(), scientificName: f.scientificName.trim(), family: f.family.trim(),
    localNames: f.localNames, category: f.category, description: f.description.trim(),
    images: f.images, tags: f.tags,
    isSellable: f.isSellable, isActive: f.isActive, price: num(f.price),
    care: {
      difficulty: f.difficulty, placement: f.placement,
      sunlight: { level: f.sunlightLevel, note: f.sunlightNote.trim() },
      water: { intervalDays: { min: num(f.waterMin), max: num(f.waterMax) }, overwateringRisk: f.overwateringRisk, note: f.waterNote.trim() },
      soil: f.soil.trim(), temperature: { minC: num(f.minC), maxC: num(f.maxC) }, humidity: f.humidity,
      fertilizer: { intervalDays: num(f.fertDays), note: f.fertNote.trim() },
      toxicToPets: f.toxic === "" ? undefined : f.toxic === "yes",
      bestSeason: f.bestSeason,
    },
    careRoutine: f.careRoutine.map((r) => ({ task: r.task.trim(), frequencyDays: Number(r.frequencyDays), season: r.season, note: r.note.trim() })),
    commonConditions: f.commonConditions.map((c) => ({ condition: c.condition, notes: c.notes.trim() })),
    mlClasses: f.mlClasses.map((m) => ({ label: m.label.trim(), condition: m.condition || null })),
  }) as NewPlant;
}

/* ---------- small building blocks ---------- */

const caption = "block text-xs font-semibold tracking-wide text-mute uppercase";

function Err({ msg }: { msg?: string }) {
  return msg ? (
    <span role="alert" className="mt-1.5 block text-[11px] font-medium tracking-normal text-red-700 normal-case">{msg}</span>
  ) : null;
}

/** Label wrapping a single input, so clicking the label focuses it. */
function Field({ label, error, className, children }: { label: string; error?: string; className?: string; children: ReactNode }) {
  return (
    <label className={cx(caption, className)}>
      {label}
      {children}
      <Err msg={error} />
    </label>
  );
}

/** Same look, for controls that are not one input (chips, toggles). */
function Group({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className={cx(caption, className)}>
      {label}
      <div className="mt-2">{children}</div>
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="mb-9">
      <h3 className="text-sm font-bold text-f900">{title}</h3>
      {hint ? <p className="mt-0.5 mb-4 text-xs text-mute">{hint}</p> : <div className="mb-4" />}
      {children}
    </section>
  );
}

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cx("relative h-7 w-[52px] shrink-0 cursor-pointer rounded-full bg-[#e4ebe6] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50", insetSm)}
    >
      <span
        className={cx(
          "absolute top-1 left-1 h-5 w-5 rounded-full transition-all duration-300 ease-[cubic-bezier(0.65,0,0.35,1)]",
          on ? "translate-x-6 bg-f600 shadow-[0_0_8px_rgba(30,154,86,.55)]" : "bg-[#e4ebe6] " + raisedXs,
        )}
      />
    </button>
  );
}

function ToggleRow({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm font-medium text-f900">
      {label}
      <Switch on={on} onChange={onChange} label={label} />
    </div>
  );
}

/** Type a value, press Enter or comma to add it. Backspace on an empty box removes the last one. */
function Chips({ value, onChange, placeholder }: { value: string[]; onChange: (v: string[]) => void; placeholder: string }) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const v = draft.trim().replace(/,$/, "");
    if (v && !value.includes(v)) onChange([...value, v]);
    setDraft("");
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      add();
    } else if (e.key === "Backspace" && !draft && value.length) onChange(value.slice(0, -1));
  };
  return (
    <div className={cx("flex min-h-11 flex-wrap items-center gap-1.5 rounded-2xl bg-[#e4ebe6] p-2", insetSm)}>
      {value.map((v) => (
        <span key={v} className={cx("inline-flex max-w-full items-center gap-1 rounded-full bg-[#e4ebe6] py-1 pr-1.5 pl-3 text-xs font-semibold normal-case text-f800", raisedXs)}>
          <span className="truncate">{v}</span>
          <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(value.filter((x) => x !== v))} className="grid h-4 w-4 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-red-100 hover:text-red-700">
            <X size={11} />
          </button>
        </span>
      ))}
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKey}
        onBlur={add}
        placeholder={value.length ? "" : placeholder}
        className="h-7 min-w-[120px] flex-1 bg-transparent px-2 text-sm font-medium normal-case tracking-normal text-f900 outline-none placeholder:text-mute/70"
      />
    </div>
  );
}

function PillToggles({ options, value, onChange }: { options: string[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = value.includes(o);
        return (
          <button
            key={o}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}
            className={cx(
              "cursor-pointer rounded-full bg-[#e4ebe6] px-4 py-1.5 text-xs font-semibold capitalize normal-case transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50",
              on ? cx(insetSm, "text-f600") : cx(raisedXs, "text-mute hover:text-f900"),
            )}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

function RepeatRow({ index, onRemove, children }: { index: number; onRemove: () => void; children: ReactNode }) {
  return (
    <div className={cx("mb-4 rounded-2xl bg-[#e4ebe6] p-4", raisedSm)}>
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[11px] font-bold tracking-wide text-mute uppercase">#{index + 1}</span>
        <button type="button" aria-label={`Remove item ${index + 1}`} onClick={onRemove} className="grid h-8 w-8 cursor-pointer place-items-center rounded-full text-mute transition-colors hover:bg-red-100 hover:text-red-700">
          <Trash2 size={15} />
        </button>
      </div>
      {children}
    </div>
  );
}

function AddButton({ children, onClick, disabled, icon }: { children: ReactNode; onClick: () => void; disabled?: boolean; icon?: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cx("inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-2xl bg-[#e4ebe6] px-4 text-sm font-semibold text-f800 transition-all hover:text-f600 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50", raisedSm)}
    >
      {icon ?? <Plus size={15} className="text-f600" />}
      {children}
    </button>
  );
}

type Opt = string | { value: string; label: string };

function Select({ value, onChange, options, invalid }: { value: string; onChange: (v: string) => void; options: Opt[]; invalid?: boolean }) {
  return (
    <div className="relative">
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={invalid ? true : undefined} className={cx(input, "cursor-pointer pr-10 capitalize")}>
        {options.map((o) => {
          const v = typeof o === "string" ? o : o.value;
          return <option key={v} value={v}>{typeof o === "string" ? o || "—" : o.label}</option>;
        })}
      </select>
      <ChevronDown size={16} aria-hidden className="pointer-events-none absolute top-1/2 right-4 mt-1 -translate-y-1/2 text-mute" />
    </div>
  );
}

/* ---------- the drawer ---------- */

function FormDrawer({ onClose, onSubmit }: { onClose: () => void; onSubmit: (p: NewPlant) => Promise<void> }) {
  const [f, setF] = useState<Form>(empty);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [serverErr, setServerErr] = useState("");
  const [conds, setConds] = useState<Cond[] | null>(null);
  const [condErr, setCondErr] = useState("");
  const [uploading, setUploading] = useState(false);
  const [imgErr, setImgErr] = useState("");
  const bodyRef = useRef<HTMLFormElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((s) => ({ ...s, [k]: v }));
  const text = (k: keyof Form, extra: Record<string, unknown> = {}) => ({
    value: f[k] as string,
    onChange: (e: { target: { value: string } }) => set(k, e.target.value as never),
    "aria-invalid": errors[k as string] ? true : undefined,
    className: input,
    ...extra,
  });
  const patch = <T,>(k: "careRoutine" | "commonConditions" | "mlClasses", i: number, p: Partial<T>) =>
    setF((s) => ({ ...s, [k]: (s[k] as unknown as T[]).map((x, j) => (j === i ? { ...x, ...p } : x)) }));
  const drop = (k: "careRoutine" | "commonConditions" | "mlClasses", i: number) =>
    setF((s) => ({ ...s, [k]: (s[k] as unknown[]).filter((_, j) => j !== i) }));

  useEffect(() => {
    const k = (e: globalThis.KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose, busy]);

  // Conditions come from the backend, so admins pick by name instead of pasting ids.
  useEffect(() => {
    let alive = true;
    getConditions()
      .then((c) => alive && setConds(c))
      .catch((err) => alive && setCondErr(err instanceof Error ? err.message : "Could not load conditions."));
    return () => {
      alive = false;
    };
  }, []);

  async function pickImage(file?: File) {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > MAX_IMAGE) return setImgErr("Use a JPG, PNG or WebP up to 5 MB.");
    setImgErr("");
    setUploading(true);
    try {
      const url = await uploadPlantImage(file);
      setF((s) => (s.images.includes(url) ? s : { ...s, images: [...s.images, url] }));
    } catch (err) {
      setImgErr(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    if (busy) return;
    const found = validate(f);
    setErrors(found);
    if (Object.keys(found).length) {
      // wait a moment so the red borders are rendered, then jump to the first problem
      setTimeout(() => bodyRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 30);
      return;
    }
    setBusy(true);
    setServerErr("");
    try {
      await onSubmit(toPlant(f));
    } catch (err) {
      setServerErr(err instanceof Error ? err.message : "Could not save the plant.");
      setBusy(false);
    }
  }

  const errCount = Object.keys(errors).length;
  const e = (k: string) => errors[k];
  const condOptions = (blank: string): Opt[] => [{ value: "", label: blank }, ...(conds ?? []).map((c) => ({ value: c._id, label: c.name }))];
  const condHint = condErr || (conds === null ? "Loading conditions…" : conds.length === 0 ? "No conditions exist yet." : "");

  return (
    <motion.div className="fixed inset-0 z-40 flex justify-end" initial="hidden" animate="visible" exit="hidden">
      <motion.div
        aria-hidden
        onClick={() => !busy && onClose()}
        className="absolute inset-0 bg-f950/35 backdrop-blur-[2px]"
        variants={{ hidden: { opacity: 0 }, visible: { opacity: 1 } }}
        transition={{ duration: 0.5, ease: EASE }}
      />
      <motion.aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-plant-title"
        className="relative flex h-full w-[680px] max-w-full flex-col rounded-l-[32px] bg-[#e4ebe6] shadow-2xl shadow-black/25"
        variants={{ hidden: { x: "100%" }, visible: { x: 0 } }}
        transition={{ duration: 0.65, ease: EASE }}
      >
        <header className="flex items-start justify-between gap-4 px-8 pt-7 pb-4">
          <div>
            <h2 id="add-plant-title" className="text-xl font-bold text-f900">Add plant</h2>
            <p className="text-sm text-mute">Fields marked * are required. Stock is added later from Inventory.</p>
          </div>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Close" className={cx("grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full bg-[#e4ebe6] text-f900 transition-all hover:text-red-600 active:shadow-[inset_3px_3px_6px_#b8c4bc,inset_-3px_-3px_6px_#ffffff]", raisedSm)}>
            <X size={18} />
          </button>
        </header>

        <form id="add-plant-form" ref={bodyRef} onSubmit={submit} noValidate className="min-h-0 flex-1 overflow-y-auto px-8 pt-3 pb-6">
          <Section title="Basic info">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Plant name *" error={e("name")}><input {...text("name", { autoFocus: true, placeholder: "Money Plant", maxLength: 120 })} /></Field>
              <Field label="Urdu name"><input {...text("urduName", { dir: "rtl", placeholder: "منی پلانٹ", maxLength: 120 })} /></Field>
              <Field label="Scientific name"><input {...text("scientificName", { placeholder: "Epipremnum aureum", maxLength: 160 })} /></Field>
              <Field label="Family"><input {...text("family", { placeholder: "Araceae", maxLength: 120 })} /></Field>
              <Field label="Category *">
                <Select value={f.category} onChange={(v) => set("category", v)} options={CATEGORIES} />
              </Field>
              <Group label="Local names"><Chips value={f.localNames} onChange={(v) => set("localNames", v)} placeholder="Pothos, then Enter" /></Group>
              <Field label="Description" className="col-span-2">
                <textarea {...text("description", { maxLength: 2000, placeholder: "A hardy trailing vine that grows well in water or soil…", className: area })} />
              </Field>
              <Group label="Tags" className="col-span-2"><Chips value={f.tags} onChange={(v) => set("tags", v)} placeholder="indoor, low-light, beginner…" /></Group>
            </div>
          </Section>

          <Section title="Images" hint="Upload a JPG, PNG or WebP (up to 5 MB), or paste an https:// link and press Enter.">
            <Chips value={f.images} onChange={(v) => set("images", v)} placeholder="https://…/money-plant.jpg" />
            {f.images.map((u, i) => e(`images.${i}`) && <Err key={u} msg={`${u.slice(0, 40)}: ${e(`images.${i}`)}`} />)}
            {f.images.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {f.images.filter((u) => SAFE_URL.test(u)).map((u) => (
                  <img key={u} src={u} alt="" referrerPolicy="no-referrer" onError={(ev) => (ev.currentTarget.style.visibility = "hidden")} className={cx("h-14 w-14 rounded-xl object-cover", raisedXs)} />
                ))}
              </div>
            )}
            <div className="mt-3">
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(ev) => { void pickImage(ev.target.files?.[0]); ev.target.value = ""; }} />
              <AddButton onClick={() => fileRef.current?.click()} disabled={uploading} icon={<Upload size={15} className="text-f600" />}>
                {uploading ? "Uploading…" : "Upload image"}
              </AddButton>
              <Err msg={imgErr} />
            </div>
          </Section>

          <Section title="Selling">
            <div className="grid grid-cols-2 gap-4">
              <Field label={`Price (Rs.)${f.isSellable ? " *" : ""}`} error={e("price")}>
                <input {...text("price", { type: "number", inputMode: "decimal", min: 0, step: "any", placeholder: "350" })} />
              </Field>
              <div className="flex flex-col justify-end gap-3 pb-2">
                <ToggleRow label="Available for sale" on={f.isSellable} onChange={(v) => set("isSellable", v)} />
                <ToggleRow label="Active in catalog" on={f.isActive} onChange={(v) => set("isActive", v)} />
              </div>
            </div>
          </Section>

          <Section title="Care guide">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Difficulty"><Select value={f.difficulty} onChange={(v) => set("difficulty", v)} options={DIFFICULTY} /></Field>
              <Field label="Placement"><Select value={f.placement} onChange={(v) => set("placement", v)} options={PLACEMENT} /></Field>
              <Field label="Sunlight level"><Select value={f.sunlightLevel} onChange={(v) => set("sunlightLevel", v)} options={SUNLIGHT} /></Field>
              <Field label="Soil"><input {...text("soil", { placeholder: "Light, well-draining potting mix", maxLength: 300 })} /></Field>
              <Field label="Sunlight note" className="col-span-2"><input {...text("sunlightNote", { placeholder: "Bright indirect light; tolerates low light.", maxLength: 300 })} /></Field>

              <Field label="Water every (min days)" error={e("waterMin")}><input {...text("waterMin", { type: "number", inputMode: "numeric", min: 0, placeholder: "3" })} /></Field>
              <Field label="Water every (max days)" error={e("waterMax")}><input {...text("waterMax", { type: "number", inputMode: "numeric", min: 0, placeholder: "7" })} /></Field>
              <Field label="Overwatering risk"><Select value={f.overwateringRisk} onChange={(v) => set("overwateringRisk", v)} options={LEVELS} /></Field>
              <Field label="Humidity"><Select value={f.humidity} onChange={(v) => set("humidity", v)} options={["", ...LEVELS]} /></Field>
              <Field label="Watering note" className="col-span-2"><input {...text("waterNote", { placeholder: "Water when the top 2-3 cm of soil is dry.", maxLength: 500 })} /></Field>

              <Field label="Min temperature (°C)" error={e("minC")}><input {...text("minC", { type: "number", inputMode: "decimal", step: "any", placeholder: "15" })} /></Field>
              <Field label="Max temperature (°C)" error={e("maxC")}><input {...text("maxC", { type: "number", inputMode: "decimal", step: "any", placeholder: "35" })} /></Field>

              <Field label="Fertilizer every (days)" error={e("fertDays")}><input {...text("fertDays", { type: "number", inputMode: "numeric", min: 1, placeholder: "30" })} /></Field>
              <Field label="Fertilizer note"><input {...text("fertNote", { placeholder: "Half strength in spring and summer.", maxLength: 300 })} /></Field>

              <Field label="Toxic to pets">
                <Select value={f.toxic} onChange={(v) => set("toxic", v as Form["toxic"])} options={[{ value: "", label: "Not set" }, { value: "yes", label: "Yes, toxic" }, { value: "no", label: "No, safe" }]} />
              </Field>
              <Group label="Best season"><PillToggles options={SEASONS} value={f.bestSeason} onChange={(v) => set("bestSeason", v)} /></Group>
            </div>
          </Section>

          <Section title="Care routine" hint="Repeating tasks shown to the customer, e.g. water every 5 days.">
            {f.careRoutine.map((r, i) => (
              <RepeatRow key={i} index={i} onRemove={() => drop("careRoutine", i)}>
                <div className="grid grid-cols-[1fr_120px_140px] gap-3">
                  <Field label="Task *" error={e(`careRoutine.${i}.task`)}>
                    <input value={r.task} maxLength={200} aria-invalid={e(`careRoutine.${i}.task`) ? true : undefined} onChange={(ev) => patch<Routine>("careRoutine", i, { task: ev.target.value })} placeholder="Wipe leaves with a damp cloth" className={input} />
                  </Field>
                  <Field label="Every (days) *" error={e(`careRoutine.${i}.frequencyDays`)}>
                    <input type="number" inputMode="numeric" min={1} value={r.frequencyDays} aria-invalid={e(`careRoutine.${i}.frequencyDays`) ? true : undefined} onChange={(ev) => patch<Routine>("careRoutine", i, { frequencyDays: ev.target.value })} placeholder="14" className={input} />
                  </Field>
                  <Field label="Season">
                    <Select value={r.season} onChange={(v) => patch<Routine>("careRoutine", i, { season: v })} options={["all", ...SEASONS]} />
                  </Field>
                  <Field label="Note" className="col-span-3">
                    <input value={r.note} maxLength={500} onChange={(ev) => patch<Routine>("careRoutine", i, { note: ev.target.value })} placeholder="Optional" className={input} />
                  </Field>
                </div>
              </RepeatRow>
            ))}
            <AddButton onClick={() => set("careRoutine", [...f.careRoutine, { task: "", frequencyDays: "", season: "all", note: "" }])}>Add routine task</AddButton>
          </Section>

          <Section title="Common conditions" hint={condHint || "Problems this plant often gets."}>
            {f.commonConditions.map((c, i) => (
              <RepeatRow key={i} index={i} onRemove={() => drop("commonConditions", i)}>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Condition *" error={e(`commonConditions.${i}.condition`)}>
                    <Select value={c.condition} invalid={!!e(`commonConditions.${i}.condition`)} onChange={(v) => patch<Condition>("commonConditions", i, { condition: v })} options={condOptions("Select a condition…")} />
                  </Field>
                  <Field label="Notes">
                    <input value={c.notes} maxLength={500} onChange={(ev) => patch<Condition>("commonConditions", i, { notes: ev.target.value })} placeholder="Usually overwatering" className={input} />
                  </Field>
                </div>
              </RepeatRow>
            ))}
            <AddButton onClick={() => set("commonConditions", [...f.commonConditions, { condition: "", notes: "" }])}>Add condition</AddButton>
          </Section>

          <Section title="AI detection classes" hint="Labels your ML model can return for this plant. Choose “None” for a healthy plant. A label can belong to one plant only.">
            {f.mlClasses.map((m, i) => (
              <RepeatRow key={i} index={i} onRemove={() => drop("mlClasses", i)}>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Label *" error={e(`mlClasses.${i}.label`)}>
                    <input value={m.label} aria-invalid={e(`mlClasses.${i}.label`) ? true : undefined} onChange={(ev) => patch<MlClass>("mlClasses", i, { label: ev.target.value })} placeholder="money_plant_yellowing" className={cx(input, "font-mono text-xs")} />
                  </Field>
                  <Field label="Condition">
                    <Select value={m.condition} onChange={(v) => patch<MlClass>("mlClasses", i, { condition: v })} options={condOptions("None (healthy plant)")} />
                  </Field>
                </div>
              </RepeatRow>
            ))}
            <AddButton onClick={() => set("mlClasses", [...f.mlClasses, { label: "", condition: "" }])}>Add class</AddButton>
          </Section>
        </form>

        <footer className="flex items-center justify-between gap-4 border-t border-white/60 px-8 py-4">
          <p role={serverErr ? "alert" : "status"} className={cx("text-sm", serverErr || errCount ? "font-medium text-red-700" : "text-mute")}>
            {serverErr || (errCount ? `Fix ${errCount} field${errCount > 1 ? "s" : ""} to save.` : "Ready when you are.")}
          </p>
          <div className="flex gap-3">
            <button type="button" onClick={onClose} disabled={busy} className={cx("min-h-11 cursor-pointer rounded-2xl bg-[#e4ebe6] px-5 text-sm font-semibold text-f900 transition-all active:scale-[.98] active:shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff] disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50", raisedSm)}>
              Cancel
            </button>
            <button type="submit" form="add-plant-form" disabled={busy} className="min-h-11 cursor-pointer rounded-2xl bg-gradient-to-br from-[#2fb96d] to-[#1e9a56] px-6 text-sm font-semibold text-white shadow-[5px_5px_11px_#b8c4bc,-5px_-5px_11px_#ffffff] transition-all hover:brightness-105 active:scale-[.98] disabled:cursor-wait disabled:opacity-70 focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50">
              {busy ? "Saving…" : "Save plant"}
            </button>
          </div>
        </footer>
      </motion.aside>
    </motion.div>
  );
}
export default function AddPlantForm({ open, onClose, onSubmit }: { open: boolean; onClose: () => void; onSubmit: (p: NewPlant) => Promise<void> }) {
  // Mounted only while open, so every opening starts with a clean form.
  // Rendered into <body> so a transformed parent can't break `position: fixed`.
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>{open && <FormDrawer onClose={onClose} onSubmit={onSubmit} />}</AnimatePresence>,
    document.body,
  );
}