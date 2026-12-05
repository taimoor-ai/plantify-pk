// src/Root.tsx  (render <Root /> in main.tsx instead of <App />)
import { useState } from "react";
import App from "./App";
import Auth from "./pages/Auth";
import { clearToken, getToken, login, register } from "./types/Api";

export default function Root() {
  const [authed, setAuthed] = useState(() => !!getToken());

  if (!authed)
    return (
      <Auth
        // The login form's first field is sent to the backend as email
        onLogin={async ({ email, password }) => {
          await login({ email: email, password });
          setAuthed(true);
        }}
        onRegister={async (data) => {
          await register(data);
        }}
      />
    );

  return (
    <App
      onLogout={() => {
        clearToken();
        setAuthed(false);
      }}
    />
  );
}