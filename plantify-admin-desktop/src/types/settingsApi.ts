/* Settings page ki saari API calls yahan hain (src/types/settingsApi.ts) */
import { call } from "./employeeApi";

export type ApiUser = { _id: string; name: string; email: string; role: string; isActive: boolean; permissions?: string[] };
export type StaffInput = { name: string; email: string; password: string; role: string; permissions: string[] };

export const listStaff = async () => (await call<{ users: ApiUser[] }>("get", "/auth/staff")).users;

export const createStaff = (user: StaffInput) => call<{ user: ApiUser }>("post", "/auth/staff", user);

export const updatePermissions = (id: string, permissions: string[]) =>
  call("patch", `/auth/staff/${id}/permissions`, { permissions });

/* Settings abhi localStorage mein hain. Backend ban jaye to sirf in do functions ko badlein. */
const STORE = "plantify-settings";

export function readSettings(): Record<string, string | boolean> {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? "{}");
  } catch {
    return {};
  }
}

export function writeSettings(config: Record<string, string | boolean>) {
  localStorage.setItem(STORE, JSON.stringify(config));
}