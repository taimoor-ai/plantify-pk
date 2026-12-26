import { useEffect, useRef, useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import { Eye, EyeOff, KeyRound, Mail, User, type LucideIcon } from "lucide-react";
import plantifyLogo from "../assets/fonts/icons/logo2.png";
import "./Auth.css";
import "../index.css"
export interface LoginData {
  email: string;
  password: string;
}

export interface VerifyData {
  email: string;
  otp: string;
}

interface AuthProps {
  /** Call your API here. Throw an Error to show its message in the toast. */
  onLogin?: (data: LoginData) => void | Promise<void>;
  /** Ask the server to e-mail an OTP. Throw an Error on failure. */
  onSendOtp: (email: string) => void | Promise<void>;
  /** Check the OTP on the server. Throw an Error if it is wrong or expired. */
  onVerifyOtp: (data: VerifyData) => void | Promise<void>;
}

/** --D = exit delay step, --S = enter delay step (drives the staggered animation) */
const anim = (D: number, S: number) =>
  ({ "--D": D, "--S": S }) as CSSProperties;

/* ------------------------------------------------------------------ */
/* Floating-label input (with optional icon or password show/hide)     */
/* ------------------------------------------------------------------ */
function Field({
  id,
  label,
  type = "text",
  icon: Icon,
  value,
  onChange,
  autoComplete,
  delays,
  otp,
}: {
  id: string;
  label: string;
  type?: "text" | "email" | "password";
  icon?: LucideIcon;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
  delays: CSSProperties;
  otp?: boolean;
}) {
  const [show, setShow] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const isPassword = type === "password";

  return (
    <div className="input-box anim" style={delays}>
      <input
        ref={input}
        id={id}
        name={id}
        type={isPassword && show ? "text" : type}
        placeholder=" "
        required
        inputMode={otp ? "numeric" : undefined}
        pattern={otp ? "[0-9]{6}" : undefined}
        maxLength={otp ? 6 : undefined}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <label htmlFor={id}>{label}</label>
      {isPassword ? (
        <button
          type="button"
          className="toggle-pw"
          aria-label={show ? "Hide password" : "Show password"}
          aria-pressed={show}
          onClick={() => {
            setShow((s) => !s);
            input.current?.focus();
          }}
        >
          {show ? (
            <EyeOff size={18} strokeWidth={1.5} aria-hidden />
          ) : (
            <Eye size={18} strokeWidth={1.5} aria-hidden />
          )}
        </button>
      ) : (
        Icon && <Icon className="input-icon" strokeWidth={1.5} aria-hidden />
      )}
    </div>
  );
}

export default function Auth({ onLogin, onSendOtp, onVerifyOtp }: AuthProps) {
  const [isRegister, setIsRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [login, setLogin] = useState<LoginData>({ email: "", password: "" });
  const [confirm, setConfirm] = useState<VerifyData>({ email: "", otp: "" });
  const [otpSent, setOtpSent] = useState(false);
  const [toast, setToast] = useState({ show: false, text: "" });

  const loginBox = useRef<HTMLElement>(null);
  const registerBox = useRef<HTMLElement>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  // Hidden panel is inert so keyboard and screen readers skip it.
  // Set via ref because the `inert` prop isn't typed/supported in every React version.
  useEffect(() => {
    if (loginBox.current)
      (loginBox.current as HTMLElement & { inert: boolean }).inert = isRegister;
    if (registerBox.current)
      (registerBox.current as HTMLElement & { inert: boolean }).inert =
        !isRegister;
  }, [isRegister]);

  useEffect(
    () => () => {
      window.clearTimeout(toastTimer.current);
    },
    [],
  );

  function showToast(text: string) {
    setToast({ show: true, text });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(
      () => setToast((t) => ({ ...t, show: false })),
      3200,
    );
  }

  async function submitLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const email = login.email.trim();
    setBusy(true);
    try {
      await onLogin?.({ email, password: login.password });
      showToast(`Welcome back, ${email || "admin"}. Signed in to Plantify.`);
      setLogin({ email: "", password: "" });
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Sign in failed. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function sendOtp() {
    const email = confirm.email.trim();
    await onSendOtp(email);
    setOtpSent(true);
    setConfirm({ email, otp: "" });
    showToast("If this account needs verification, a code has been sent. Wait 1 minute before resending.");
  }

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Request failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function submitConfirm(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    run(async () => {
      if (!otpSent) return sendOtp();
      await onVerifyOtp({ email: confirm.email, otp: confirm.otp });
      showToast("E-mail verified. You can sign in now.");
      setLogin({ email: confirm.email, password: "" });
      setConfirm({ email: "", otp: "" });
      setOtpSent(false);
      setIsRegister(false);
    });
  }

  return (
    <div className="auth-page">
      <div className="border-shell">
        <main className={`auth-card${isRegister ? " active" : ""}`}>
          <div className="curved-shape" aria-hidden="true" />
          <div className="curved-shape2" aria-hidden="true" />

          {/* Sign in */}
          <section className="form-box login" aria-label="Sign in" ref={loginBox}>
            <span className="eyebrow anim" style={anim(0, 17)}>
              Admin Access
            </span>
            <h1 className="form-title anim" style={anim(1, 18)}>
              Sign In
            </h1>
            <form onSubmit={submitLogin}>
              <Field
                id="loginEmail"
                label="email"
                icon={User}
                autoComplete="email"
                value={login.email}
                onChange={(email) => setLogin((s) => ({ ...s, email }))}
                delays={anim(2, 19)}
              />
              <Field
                id="loginPassword"
                label="Password"
                type="password"
                autoComplete="current-password"
                value={login.password}
                onChange={(password) => setLogin((s) => ({ ...s, password }))}
                delays={anim(3, 20)}
              />

              <button
                type="submit"
                className="btn-submit anim"
                style={anim(4, 21)}
                disabled={busy}
              >
                Sign In
              </button>

              <p className="switch-row anim" style={anim(5, 22)}>
                Email not verified?
                <button
                  type="button"
                  className="switch-btn"
                  onClick={() => setIsRegister(true)}
                >
                  Confirm Email
                </button>
              </p>
            </form>
          </section>

          <aside className="info-content login" aria-hidden={isRegister}>
            <img src={plantifyLogo} alt="Plantify" className="brand-logo anim" style={anim(0, 17)} />
            <span className="brand-badge anim" style={anim(0, 17)}>
              Plantify Admin
            </span>
            <h2 className=" brand-heading  anim" style={anim(1, 18)}>
              Welcome
              <br />
              <em>Back!</em>
            </h2>
            <p className="info-copy anim" style={anim(2, 19)}>
              Sign in to manage your plants, orders, irrigation and customers, right where you left off.
            </p>
          </aside>

          {/* Confirm e-mail */}
          <section
            className="form-box register"
            aria-label="Confirm email"
            ref={registerBox}
          >
            <span className="eyebrow anim" style={anim(17, 0)}>
              Account Verification
            </span>
            <h1 className="form-title anim" style={anim(18, 1)}>
              Confirm Email
            </h1>
            <form onSubmit={submitConfirm}>
              <Field
                id="confirmEmail"
                label="Email"
                type="email"
                icon={Mail}
                autoComplete="email"
                value={confirm.email}
                onChange={(email) => {
                  setConfirm({ email, otp: "" });
                  setOtpSent(false);
                }}
                delays={anim(19, 2)}
              />
              {otpSent && (
                <Field
                  id="confirmOtp"
                  label="6-digit code"
                  icon={KeyRound}
                  autoComplete="one-time-code"
                  otp
                  value={confirm.otp}
                  onChange={(otp) => setConfirm((s) => ({ ...s, otp: otp.replace(/\D/g, "") }))}
                  delays={anim(20, 3)}
                />
              )}

              <button
                type="submit"
                className="btn-submit anim"
                style={anim(21, 4)}
                disabled={busy}
              >
                {otpSent ? "Verify" : "Send Code"}
              </button>

              {otpSent && (
                <p className="switch-row anim" style={anim(22, 5)}>
                  No code?
                  <button type="button" className="switch-btn" disabled={busy} onClick={() => run(sendOtp)}>
                    Resend
                  </button>
                </p>
              )}

              <p className="switch-row anim" style={anim(23, 6)}>
                Already verified?
                <button
                  type="button"
                  className="switch-btn"
                  onClick={() => setIsRegister(false)}
                >
                  Sign In
                </button>
              </p>
            </form>
          </section>

          <aside className="info-content register" aria-hidden={!isRegister}>
            <img src={plantifyLogo} alt="Plantify" className="brand-logo anim" style={anim(17, 0)} />
            <span className="brand-badge anim" style={anim(17, 0)}>
              Plantify Admin
            </span>
            <h2 className="brand-heading anim" style={anim(18, 1)}>
              <em>Almost there!</em>
            </h2>
            <p className="info-copy anim" style={anim(19, 2)}>
              Confirm your email with a one-time code, then sign in to your Plantify account.
            </p>
          </aside>
        </main>
      </div>

      <div
        className={`toast${toast.show ? " show" : ""}`}
        role="status"
        aria-live="polite"
      >
        <span className="toast-dot" aria-hidden="true" />
        <span>{toast.text}</span>
      </div>
    </div>
  );
}