import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { useMutation } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Check, Eye, EyeOff, KeyRound, Lock, ShieldCheck, X } from "lucide-react";
import { cx } from "../ui";
import { changePassword } from "../types/Api";

const raisedSm = "shadow-[5px_5px_11px_#b8c4bc,-5px_-5px_11px_#ffffff]";
const insetSm = "shadow-[inset_4px_4px_8px_#b8c4bc,inset_-4px_-4px_8px_#ffffff]";
const focusRing = "focus:outline-none focus-visible:ring-2 focus-visible:ring-f600/50";
const primary = cx(
  "h-11 flex-1 cursor-pointer rounded-full bg-gradient-to-b from-green-500 to-green-600 text-sm font-semibold text-white shadow-[0_4px_20px_rgba(34,197,94,.45)] disabled:cursor-wait disabled:opacity-60",
  focusRing,
);

const fields = [
  ["currentPassword", "Current password", "current-password"],
  ["newPassword", "New password", "new-password"],
  ["confirm", "Confirm new password", "new-password"],
] as const;

export default function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [show, setShow] = useState(false);
  const save = useMutation({ mutationFn: changePassword });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const rules = [
    ["At least 12 characters", form.newPassword.length >= 12],
    ["Different from current password", !!form.newPassword && form.newPassword !== form.currentPassword],
    ["Both new passwords match", !!form.confirm && form.newPassword === form.confirm],
  ] as const;
  const valid = !!form.currentPassword && rules.every(([, ok]) => ok);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid) return;
    save.mutate({ currentPassword: form.currentPassword, newPassword: form.newPassword });
  }

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      className="fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-f900/40 p-4 backdrop-blur-sm"
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cp-title"
        initial={{ opacity: 0, y: 16, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 420, damping: 34 }}
        className="w-full max-w-sm rounded-3xl bg-[#e4ebe6] p-6 text-f900 shadow-2xl"
      >
        <div className="mb-5 flex items-center gap-3">
          <span className={cx("grid h-12 w-12 place-items-center rounded-full text-f600", raisedSm)}>
            <KeyRound size={20} />
          </span>
          <h2 id="cp-title" className="flex-1 text-lg font-bold">Change password</h2>
          <button type="button" onClick={onClose} aria-label="Close" className={cx("grid h-9 w-9 cursor-pointer place-items-center rounded-full text-mute hover:text-f900", raisedSm, focusRing)}>
            <X size={16} />
          </button>
        </div>

        {save.isSuccess ? (
          <div className="flex flex-col items-center gap-4 text-center">
            <ShieldCheck size={44} className="text-f600" />
            <p role="status" className="text-sm font-medium">Password changed.</p>
            <button type="button" onClick={onClose} className={cx(primary, "w-full flex-none")}>Done</button>
          </div>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-3">
            {fields.map(([name, label, autoComplete], i) => (
              <label key={name} className="text-xs font-semibold text-mute">
                {label}
                <span className="relative mt-1.5 block">
                  <Lock size={15} className="absolute top-1/2 left-4 -translate-y-1/2" />
                  <input
                    type={show ? "text" : "password"}
                    autoComplete={autoComplete}
                    autoFocus={i === 0}
                    required
                    value={form[name]}
                    onChange={(e) => {
                      setForm({ ...form, [name]: e.target.value });
                      save.reset();
                    }}
                    className={cx("h-11 w-full rounded-2xl bg-[#e4ebe6] pr-4 pl-11 text-sm font-normal text-f900", insetSm, focusRing)}
                  />
                </span>
              </label>
            ))}

            <button type="button" onClick={() => setShow((s) => !s)} className={cx("flex cursor-pointer items-center gap-2 self-end rounded-lg text-xs font-medium text-mute hover:text-f600", focusRing)}>
              {show ? <EyeOff size={14} /> : <Eye size={14} />}
              {show ? "Hide passwords" : "Show passwords"}
            </button>

            <ul className="space-y-1 text-xs">
              {rules.map(([text, ok]) => (
                <li key={text} className={cx("flex items-center gap-2", ok ? "text-f700" : "text-mute")}>
                  <Check size={13} className={ok ? "opacity-100" : "opacity-25"} />
                  {text}
                </li>
              ))}
            </ul>

            {save.error && (
              <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-600">{save.error.message}</p>
            )}

            <div className="mt-2 flex gap-3">
              <button type="button" onClick={onClose} className={cx("h-11 flex-1 cursor-pointer rounded-full text-sm font-semibold", raisedSm, focusRing)}>
                Cancel
              </button>
              <button type="submit" disabled={!valid || save.isPending} className={cx(primary, !valid && "!cursor-not-allowed")}>
                {save.isPending ? "Saving…" : "Update password"}
              </button>
            </div>
          </form>
        )}
      </motion.div>
    </motion.div>,
    document.body,
  );
}