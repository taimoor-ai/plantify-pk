import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./assets/fonts/fonts.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Root from "./Root";
import ConnectionBanner from "./components/ConnectionBanner";
import './index.css';
// Cached data counts as fresh for 60s; after that it refetches in the background (on mount and on window focus).
const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, retry: 1 } } });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Root />
    </QueryClientProvider>
    <ConnectionBanner />
  </StrictMode>
);