// src/employeeApi.ts
import axios from "axios";
import { api } from "./Api";

/** Returns the `data` field of the response, or throws a readable message */
export async function call<T = any>(method: "get" | "post" | "put" | "patch" | "delete", url: string, body?: object): Promise<T> {
  try {
    const res = await api.request({ method, url, [method === "get" ? "params" : "data"]: body });
    return res.data?.data ?? res.data;
  } catch (err) {
    const msg = axios.isAxiosError(err) ? err.response?.data?.message : undefined;
    throw new Error(msg ?? "Request failed. Please try again.");
  }
}