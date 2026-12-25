import { useMe, type Me } from "./useMe";

/** Which permissions open which page. "admin" = admins only, [] = every staff member. */
const pageAccess: Record<string, string[] | "admin"> = {
  dashboard: ["reports.view"],
  pos: ["bills.manage"],
  plants: ["products.manage", "inventory.manage"],
  orders: ["orders.view", "orders.update"],
  employees: "admin",
  irrigation: ["irrigation.manage"],
  ai: [],
  rentals: [],
  reports: ["reports.view"],
  settings: ["settings.update"],
};

export function useCan() {
  const { data: me } = useMe();
  const isAdmin = me?.role === "admin";
  /** true for admins, or staff holding at least one of the permissions */
  const can = (...needed: string[]) => isAdmin || Boolean(needed.some((p) => (me as Me | undefined)?.permissions?.includes(p)));
  const canOpen = (page: string) => {
    const rule = pageAccess[page];
    if (!me || !rule) return false;
    if (rule === "admin") return isAdmin;
    return rule.length === 0 || can(...rule);
  };
  return { me, isAdmin, can, canOpen };
}
