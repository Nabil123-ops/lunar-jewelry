import { currentAccount } from "./studio.functions";
import { createContext, useContext, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
type Ctx = { user: { id: string; email: string } | null; isAdmin: boolean; ready: boolean };
const AuthCtx = createContext<Ctx>({ user: null, isAdmin: false, ready: false });
export function AuthProvider({ children }: { children: ReactNode }) {
  const { data, isPending } = useQuery({
    queryKey: ["session"],
    queryFn: () => currentAccount(),
    enabled: typeof window !== "undefined",
    retry: 1,
    refetchInterval: 60000,
  });
  return (
    <AuthCtx.Provider
      value={{ user: data ?? null, isAdmin: data?.role === "admin", ready: !isPending }}
    >
      {children}
    </AuthCtx.Provider>
  );
}
export const useAuth = () => useContext(AuthCtx);
