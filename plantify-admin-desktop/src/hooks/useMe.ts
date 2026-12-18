import { useQuery } from "@tanstack/react-query";
import { api } from "../types/Api"; // same helper your getPlants uses

export type Me = {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  role: string; // "admin" | "staff"
};

// GET /auth/me (protected). Handles { data: user }, { data: { user } } or a bare user.
export const getMe = async (): Promise<Me> => {
  const res = await api.get("/auth/me");
  const d = res.data?.data ?? res.data;
  return d?.user ?? d;
};

export const useMe = () =>
  useQuery({ queryKey: ["me"], queryFn: getMe, staleTime: 5 * 60_000 });