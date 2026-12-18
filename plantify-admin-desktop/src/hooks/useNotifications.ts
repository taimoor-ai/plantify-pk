import { useQuery } from "@tanstack/react-query";
import { api } from "../types/Api";

export type Notice = {
  id: string;
  type: "order" | "stock-out" | "stock-low" | "bill" | "review";
  tone: "amber" | "red" | "blue";
  page: string | null; // page id in App.tsx, or null if there is nowhere to go
  count: number;
  at: string | null;
  title: string;
  body: string;
};

export const useNotifications = () =>
  useQuery({
    queryKey: ["notifications"],
    queryFn: async (): Promise<{ items: Notice[] }> => (await api.get("/notifications")).data.data,
    refetchInterval: 45_000,
    refetchOnWindowFocus: true,
  });