import { useEffect, useState } from "react";
import App from "./App";
import Auth from "./pages/Auth";
import { clearToken, getToken, login, sendOtp, verifyOtp } from "./types/Api";
import "../src/components/transitions.css";

type View = "auth" | "welcome" | "app";

export default function Root() {
  const [view, setView] = useState<View>(() => (getToken() ? "app" : "auth"));

  // Welcome splash ke baad app dikhao
  useEffect(() => {
    if (view !== "welcome") return;
    const t = setTimeout(() => setView("app"), 1400);
    return () => clearTimeout(t);
  }, [view]);

  if (view === "auth")
    return (
      <div className="view-fade">
        <Auth
          onLogin={async ({ email, password }) => {
            await login({ email, password });
            setView("welcome");
          }}
          onSendOtp={sendOtp}
          onVerifyOtp={verifyOtp}
        />
      </div>
    );

  if (view === "welcome")
    return (
      <div className="welcome">
        <svg className="welcome__check" viewBox="0 0 52 52" aria-hidden>
          <circle className="welcome__circle" cx="26" cy="26" r="23" />
          <path className="welcome__tick" d="M15 27l8 8 14-16" />
        </svg>
        <h2 className="welcome__title">Welcome back</h2>
        <p className="welcome__sub">Preparing your dashboard…</p>
        <div className="welcome__bar">
          <span />
        </div>
      </div>
    );

  return (
    <div className="app-enter">
      <App
        onLogout={() => {
          clearToken();
          setView("auth");
        }}
      />
    </div>
  );
}
