import { call } from "../types/employeeApi";

// MATCH THESE to models/Order.js and models/Bill.js
export const ORDER_STATUSES = ["placed", "confirmed", "packed", "dispatched", "delivered", "cancelled", "returned"] as const;
export const PAYMENT_METHODS = ["cash", "bank", "easypaisa", "jazzcash"];
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type OrderAction = "confirm" | "pack" | "dispatch" | "deliver" | "cancel" | "return" | "payments";

export const orderApi = {
  list: (params: Record<string, string>) => call<any>("get", "/orders", params),
  get: (id: string) => call<any>("get", `/orders/${id}`),
  act: (id: string, action: OrderAction, body: object = {}) => call<any>("post", `/orders/${id}/${action}`, body),
};