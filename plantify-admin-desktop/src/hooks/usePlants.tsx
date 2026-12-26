import { useQuery } from "@tanstack/react-query";
import { getInventory } from "../types/Api";

export const inventoryKey = ["inventory"] as const;
export const plantsKey = inventoryKey; // alias so POS.tsx keeps working

/** Item shape the POS screen works with. */
export type PosPlant = {
  id: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  image?: string;
  plantId?: string; // Plant id: the server needs this to reduce stock (`id` is the inventory record)
  sectionId?: string;
};

const obj = (v: unknown) => (v && typeof v === "object" ? (v as any) : null);
// works whether the server sends a populated object or just the id string
const refId = (v: any): string | undefined => (typeof v === "string" ? v : v?._id);

/**
 * Maps one /inventory record to the POS shape.
 * shortcut: field names are guessed. It handles both a flat record
 * ({ name, price, quantity }) and one that nests the plant ({ plant: { name, images }, quantity }).
 * Adjust the fallbacks below to match what /inventory really returns.
 */
function toPos(item: any): PosPlant {
  const plant = obj(item.plant) ?? obj(item.product) ?? {};
  const first = [item.images, plant.images].find(Array.isArray)?.[0] ?? item.image ?? item.imageUrl ?? plant.image;
  const image = typeof first === "string" ? first : first?.url;
  const cat = item.category ?? plant.category;
  return {
    id: String(item._id ?? item.id),
    name: item.name ?? plant.name ?? plant.commonName ?? "Unnamed item",
    category: (typeof cat === "string" ? cat : cat?.name) || "Other",
    price: Number(item.price ?? item.sellingPrice ?? item.salePrice ?? plant.price ?? 0),
    stock: Number(item.quantity ?? item.stock ?? item.qty ?? item.available ?? 0),
    image,
    plantId: refId(item.plant),
    sectionId: refId(item.section),
  };
}

/** Hits GET /inventory on every mount, every window focus, and on manual refetch. */
export function usePlants() {
  return useQuery({
    queryKey: inventoryKey,
    queryFn: getInventory,
    select: (data) => data.map(toPos),
    staleTime: 0, // always considered stale -> always refetched
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
}