// src/api.ts  (npm i axios)
import axios, { AxiosError } from "axios";

const TOKEN_KEY = "plantify-token";

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? "http://localhost:5000/api",
  timeout: 15000,
  headers: { "Content-Type": "application/json" },
});

// Attach the token to every request
api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Expired/invalid token on a protected call -> back to the login page
api.interceptors.response.use(
  (res) => res,
  (err: AxiosError) => {
    const isAuthCall = err.config?.url?.startsWith("/auth/");
    if (err.response?.status === 401 && !isAuthCall) {
      clearToken();
      window.location.reload();
    }
    return Promise.reject(err);
  },
);

/** Turns an axios error into a plain message for the toast */
function message(err: unknown, fallback: string) {
  if (axios.isAxiosError(err)) {
    if (!err.response) return "Cannot reach the server. Is the backend running?";
    return err.response.data?.message ?? fallback;
  }
  return fallback;
}

export async function login(body: { email: string; password: string }) {
  try {
    const { data } = await api.post("/auth/login", body); // shortcut: route guessed, match it to your backend
    console.log("data :" ,data);
    const token = data.token ?? data.accessToken;
    if (!token) throw new Error("Server did not return a token.");
    localStorage.setItem(TOKEN_KEY, token);
    return data;
  } catch (err) {
    throw new Error(message(err, "Sign in failed."));
  }
}

export async function register(body: {
  username: string;
  email: string;
  password: string;
}) {
  try {
    const { data } = await api.post("/auth/register", body); // shortcut: route and field names guessed
    return data;
  } catch (err) {
    throw new Error(message(err, "Sign up failed."));
  }
}