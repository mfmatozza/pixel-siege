"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";

type Ctx = {
  balance: number;
  setBalance: (n: number) => void;
  refresh: () => Promise<void>;
};

const BalanceCtx = createContext<Ctx>({
  balance: 0,
  setBalance: () => {},
  refresh: async () => {},
});

export function BalanceProvider({
  initial,
  children,
}: {
  initial: number;
  children: React.ReactNode;
}) {
  const [balance, setBalance] = useState(initial);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/me");
      const data = await res.json();
      if (data?.user) setBalance(data.user.goldBalance);
    } catch {
      // leave the last known balance in place
    }
  }, []);

  const value = useMemo(
    () => ({ balance, setBalance, refresh }),
    [balance, refresh],
  );

  return <BalanceCtx.Provider value={value}>{children}</BalanceCtx.Provider>;
}

export const useBalance = () => useContext(BalanceCtx);
