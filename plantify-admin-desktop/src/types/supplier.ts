// src/suppliers.ts
import { call } from "./employeeApi";

export type Row = Record<string, any>;

/** List response array ho ya object ke andar, dono chalenge */
const rows = (res: any, key: string): Row[] =>
  [res, res?.items, res?.[key]].find(Array.isArray) ?? [];

export const api = {
  // suppliers
  suppliers: async (q: string) =>
    rows(await call("get", "/suppliers", { limit: 100, ...(q && { q }) }), "suppliers"),
  saveSupplier: (body: Row, id?: string) =>
    call(id ? "patch" : "post", id ? `/suppliers/${id}` : "/suppliers", body),
  deactivate: (id: string) => call("delete", `/suppliers/${id}`),

  // purchases
  purchases: async (supplier: string) =>
    rows(await call("get", "/purchases", { supplier, limit: 100 }), "purchases"),
  addPurchase: (body: Row) => call("post", "/purchases", body),
  cancelPurchase: (id: string) => call("post", `/purchases/${id}/cancel`, {}),

  // payments
  payments: async (supplier: string) =>
    rows(await call("get", "/supplier-payments", { supplier, limit: 100 }), "payments"),
  addPayment: (body: Row) => call("post", "/supplier-payments", body),
  cancelPayment: (id: string) => call("post", `/supplier-payments/${id}/cancel`, {}),
};