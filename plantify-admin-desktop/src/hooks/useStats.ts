import { useQuery } from "@tanstack/react-query";
// Use the same fetch helper your getPlants uses; adjust the import to match ../types/Api
import { api } from "../types/Api";

export type DashboardStats = {
  generatedAt: string;
  sales: {
    today: { revenue: number; bills: number };
    month: { revenue: number; bills: number };
    allTime: { revenue: number; bills: number };
    outstanding: number;
    last7: { date: string; revenue: number; bills: number }[];
  };
  orders: {
    total: number; today: number; open: number; needsAction: number;
    delivered: number; lost: number; deliveredRevenueMonth: number;
    byStatus: Record<string, number>;
  };
  catalog: {
    totalPlants: number; sellable: number; inStock: number; lowStock: number;
    outOfStock: number; totalUnits: number;
    lowStockList: { plant: string; qty: number; limit: number }[];
  };
  customers: { total: number; newThisMonth: number };
  engagement: { reviewsPending: number; subscribers: number };
  logistics: { activeCarriages: number };
  admin?: { purchasesMonth: number; supplierPaidMonth: number; activeEmployees: number };
};

export const getStats = async (): Promise<DashboardStats> => (await api.get("/stats")).data.data;

export function useStats() {
  return useQuery({
    queryKey: ["stats"],
    queryFn: getStats,
    staleTime: 30_000,        // matches the short server cache idea
    refetchInterval: 60_000,  // dashboard stays fresh while open
  });
}