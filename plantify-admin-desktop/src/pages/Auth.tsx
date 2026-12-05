import { useEffect, useRef, useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import { Eye, EyeOff, Mail, User, type LucideIcon } from "lucide-react";
import plantifyLogo from "../assets/fonts/icons/logo2.png";
import "./Auth.css";
import "../index.css"
export interface LoginData {
  email: string;
  password: string;
}

export interface RegisterData {
  username: string;
  email: string;
  password: string;
}

interface AuthProps {
  /** Call your API here. Throw an Error to show its message in the toast. */
  onLogin?: (data: LoginData) => void | Promise<void>;
  /** Call your API here. Throw an Error to show its message in the toast. */
  onRegister?: (data: RegisterData) => void | Promise<void>;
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
}: {
  id: string;
  label: string;
  type?: "text" | "email" | "password";
  icon?: LucideIcon;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
  delays: CSSProperties;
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

export default function Auth({ onLogin, onRegister }: AuthProps) {
  const [isRegister, setIsRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [login, setLogin] = useState<LoginData>({ email: "", password: "" });
  const [reg, setReg] = useState<RegisterData>({
    username: "",
    email: "",
    password: "",
  });
  const [toast, setToast] = useState({ show: false, text: "" });

  const loginBox = useRef<HTMLElement>(null);
  const registerBox = useRef<HTMLElement>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const switchTimer = useRef<number | undefined>(undefined);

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
      window.clearTimeout(switchTimer.current);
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

  async function submitRegister(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const username = reg.username.trim();
    setBusy(true);
    try {
      await onRegister?.({
        username,
        email: reg.email.trim(),
        password: reg.password,
      });
      showToast(
        `Account created for ${username || "new admin"}. Switching to Sign In.`,
      );
      setReg({ username: "", email: "", password: "" });
      switchTimer.current = window.setTimeout(() => setIsRegister(false), 700);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Sign up failed. Please try again.",
      );
    } finally {
      setBusy(false);
    }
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
                Don&apos;t have an account?
                <button
                  type="button"
                  className="switch-btn"
                  onClick={() => setIsRegister(true)}
                >
                  Sign Up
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

          {/* Register */}
          <section
            className="form-box register"
            aria-label="Create account"
            ref={registerBox}
          >
            <span className="eyebrow anim" style={anim(17, 0)}>
              New Admin Account
            </span>
            <h1 className="form-title anim" style={anim(18, 1)}>
              Register
            </h1>
            <form onSubmit={submitRegister}>
              <Field
                id="regUsername"
                label="Username"
                icon={User}
                autoComplete="username"
                value={reg.username}
                onChange={(username) => setReg((s) => ({ ...s, username }))}
                delays={anim(19, 2)}
              />
              <Field
                id="regEmail"
                label="Email"
                type="email"
                icon={Mail}
                autoComplete="email"
                value={reg.email}
                onChange={(email) => setReg((s) => ({ ...s, email }))}
                delays={anim(20, 3)}
              />
              <Field
                id="regPassword"
                label="Password"
                type="password"
                autoComplete="new-password"
                value={reg.password}
                onChange={(password) => setReg((s) => ({ ...s, password }))}
                delays={anim(21, 4)}
              />

              <button
                type="submit"
                className="btn-submit anim"
                style={anim(22, 5)}
                disabled={busy}
              >
                Register
              </button>

              <p className="switch-row anim" style={anim(23, 6)}>
                Already have an account?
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
              <em>Welcome!</em>
            </h2>
            <p className="info-copy anim" style={anim(19, 2)}>
              Create your Plantify admin account in seconds and start growing your nursery business.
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