import { ReactNode } from "react";

export const cx = (...a: (string | false | undefined | null)[]) => a.filter(Boolean).join(" ");
export const rs = (n: number) => "Rs. " + n.toLocaleString("en-PK");

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cx("rounded-2xl border border-line bg-white shadow-card", className)}>{children}</section>;
}

export function PageHeader(p: { crumb: string; title: string; sub: string; action?: ReactNode }) {
  return (
    <header className="mb-5 flex items-end justify-between gap-4">
      <div>
        <p className="mb-1 text-xs text-mute">{p.crumb}</p>
        <h1 className="text-[26px] font-bold leading-tight tracking-tight">{p.title}</h1>
        <p className="mt-0.5 text-mute">{p.sub}</p>
      </div>
      {p.action}
    </header>
  );
}

const tones = {
  green: "bg-f100 text-f800",
  amber: "bg-amber-100 text-amber-800",
  blue: "bg-sky-100 text-sky-800",
  violet: "bg-violet-100 text-violet-800",
  red: "bg-red-100 text-red-800",
  gray: "bg-stone-100 text-stone-600",
};
export type Tone = keyof typeof tones;

export function Badge({ tone = "green", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={cx("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold", tones[tone])}>{children}</span>;
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cx("relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200", on ? "bg-f600" : "bg-stone-300")}
    >
      <span className={cx("absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-200", on && "translate-x-5")} />
    </button>
  );
}

export function Btn({ variant = "primary", className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" }) {
  const v = {
    primary: "bg-f700 text-white hover:bg-f800",
    ghost: "border border-line bg-white text-ink hover:bg-f50",
    danger: "bg-red-600 text-white hover:bg-red-700",
  }[variant];
  return (
    <button
      {...p}
      className={cx("inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50", v, className)}
    />
  );
}

export function IconTile({ tone = "green", children }: { tone?: "green" | "amber" | "blue" | "red"; children: ReactNode }) {
  const t = { green: "bg-f100 text-f700", amber: "bg-amber-100 text-amber-700", blue: "bg-sky-100 text-sky-700", red: "bg-red-100 text-red-700" }[tone];
  return <span className={cx("grid h-11 w-11 shrink-0 place-items-center rounded-xl", t)}>{children}</span>;
}

/** Authored plant illustration (no stock photos needed). */
export function PlantArt({ kind = "fan", hue = 0, className }: { kind?: "fan" | "round" | "spike" | "tree" | "lily"; hue?: number; className?: string }) {
  const a = `hsl(${140 + hue} 45% 32%)`;
  const b = `hsl(${130 + hue} 50% 42%)`;
  const pot = (
    <>
      <path d="M40 88h40l-5 24a4 4 0 0 1-4 3H49a4 4 0 0 1-4-3z" fill="#c9784a" />
      <rect x="37" y="84" width="46" height="7" rx="3" fill="#d98b5c" />
    </>
  );
  let leaves;
  if (kind === "fan")
    leaves = [-58, -34, -12, 12, 34, 58].map((r, i) => <ellipse key={r} cx="60" cy="52" rx="6.5" ry="30" fill={i % 2 ? a : b} transform={`rotate(${r} 60 86)`} />);
  else if (kind === "round")
    leaves = [[44, 66, 15], [76, 66, 15], [60, 50, 17], [48, 42, 13], [72, 40, 13], [60, 28, 12]].map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill={i % 2 ? a : b} />);
  else if (kind === "spike")
    leaves = [-16, 0, 16, -7, 8].map((r, i) => <path key={i} d="M60 86C52 60 54 30 60 14c6 16 8 46 0 72z" fill={i % 2 ? a : b} transform={`rotate(${r} 60 86)`} />);
  else if (kind === "tree")
    leaves = (
      <>
        <rect x="58" y="56" width="4" height="32" rx="2" fill="#7a5a3a" />
        <circle cx="60" cy="40" r="26" fill={a} />
        <circle cx="48" cy="46" r="14" fill={b} />
        <circle cx="72" cy="34" r="12" fill={b} />
      </>
    );
  else
    leaves = [-35, -15, 15, 35].map((r, i) => <ellipse key={i} cx="60" cy="58" rx="13" ry="26" fill={i % 2 ? a : b} transform={`rotate(${r} 60 86)`} />);
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label="Plant illustration">
      {leaves}
      {pot}
    </svg>
  );
}
