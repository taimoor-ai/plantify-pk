// src/api.ts  (npm i axios)
import axios, { AxiosError } from "axios";
import type { Plant } from "./plants";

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
    const { data } = await api.post("/auth/admin/login", body); // shortcut: route guessed, match it to your backend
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

/** Plants for the admin form */
export async function createPlant(body: Record<string, unknown>) {
  try {
    const { data } = await api.post("/plants", body);
    return data.data; // the saved plant, with its real _id
  } catch (err) {
    throw new Error(message(err, "Could not save the plant."));
  }
}

export async function getConditions(): Promise<{ _id: string; name: string }[]> {
  try {
    const { data } = await api.get("/conditions"); // shortcut: assumes each condition has a `name` field
    return data.data;
  } catch (err) {
    throw new Error(message(err, "Could not load conditions."));
  }
}

const AUTH_URL = "http://localhost:5000/api/auth"; // wahi base URL jo login use karta hai

async function postAuth(path: string, body: object): Promise<void> {
  const res = await fetch(AUTH_URL + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.message ?? "Request failed");
  }
}

export function sendOtp(email: string) {
  return postAuth("/resend-verification", { email });
}

export function verifyOtp(data: { email: string; otp: string }) {
  return postAuth("/verify-email", data);
}
const MAX_SIDE = 1600;

/** Shrinks a photo in the browser (max 1600px, WebP) so the upload is a few hundred KB instead of several MB. */
export async function compressImage(file: File): Promise<File> {
  try {
    // from-image applies the EXIF rotation, so phone photos do not end up sideways
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/webp", 0.85));
    // keep the original if the browser cannot make WebP or the result is not smaller
    if (!blob || blob.type !== "image/webp" || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".webp", { type: "image/webp" });
  } catch {
    return file; // compression is an optimisation, never a reason to block the upload
  }
}

/** Compresses one image, sends it to the backend, which stores it on Cloudinary and returns its https url. */
export async function uploadPlantImage(file: File): Promise<string> {
  const body = new FormData();
  body.append("image", await compressImage(file));
  try {
    const { data } = await api.post("/plants/images", body, { headers: { "Content-Type": undefined } });
    return data.data.url;
  } catch (err) {
    throw new Error(message(err, "Image upload failed."));
  }
}

// shortcut: one big page, no pagination yet; add page/limit params once the catalog passes ~200 plants
export async function getPlants(): Promise<Plant[]> {
  try {
    const { data } = await api.get("/plants", { params: { limit: 200 } });
    return data.data;
  } catch (err) {
    throw new Error(message(err, "Could not load plants."));
  }
}

export async function deletePlant(id: string) {
  try {
    await api.delete(`/plants/${id}`);
  } catch (err) {
    throw new Error(message(err, "Could not delete the plant."));
  }
}
// shortcut: assumes /inventory returns { data: [...] } like /plants does
export async function getInventory(): Promise<any[]> {
  try {
    const { data } = await api.get("/inventory", { params: { limit: 200 } });
    return data.data;
  } catch (err) {
    throw new Error(message(err, "Could not load inventory."));
  }
}

export async function changePassword(body: {
  currentPassword: string;
  newPassword: string;
}) {
  try {
    const { data } = await api.post("/auth/change-password", body);
    // purana token ab invalid hai, is liye naya save karna zaroori hai
    const token = data.token ?? data.accessToken ?? data.data?.token;
    if (token) localStorage.setItem(TOKEN_KEY, token);
  } catch (err) {
    throw new Error(message(err, "Could not change password."));
  }
}