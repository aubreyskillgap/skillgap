import { ITransactionInfo } from "@/services/transaction";
import { IUserRecord, useSessionStore } from "@/services/user";
import { formatMoney } from "@/utitlity/string";
import {
  createContext,
  ReactElement,
  ReactNode,
  useContext,
} from "react";
import { useUser } from "./api/queries/useUser";
import { useTransactionInfo } from "./api/queries/useTransactionInfo";
import { maintenanceStore } from "@/services/maintenanceStore";
import { regionStore } from "@/services/regionStore";
import { useEffect, useState } from "react";

type AppContextType = {
  user: IUserRecord | null;
  setUser: (user: IUserRecord | null) => void;
  getUserBalance: () => { left: string; right: string; currency: string };
  transactionInfo: ITransactionInfo | null;
  isMaintenance: boolean;
  isRegionBlocked: boolean;
};

const AppContext = createContext<AppContextType | undefined>(undefined);

function useUserContext(): AppContextType {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error(
      "useUserContext must be used within the AppContextProvider"
    );
  }
  return context;
}
const AppContextProvider = (props: { children: ReactNode }): ReactElement => {
  const { setUser } = useSessionStore();
  const { data: user } = useUser();
  const { data: transactionInfo } = useTransactionInfo();
  const [isMaintenance, setIsMaintenance] = useState(maintenanceStore.getMaintenance());
  const [isRegionBlocked, setIsRegionBlocked] = useState(regionStore.getRegionBlocked());

  useEffect(() => {
    return maintenanceStore.subscribe((val) => setIsMaintenance(val));
  }, []);

  useEffect(() => {
    return regionStore.subscribe((val) => setIsRegionBlocked(val));
  }, []);

  const getBalance = (): { left: string; right: string; currency: string } => {
    const { left, right } = formatMoney(user?.balance ?? 0);
    const currency = "&#8358;";
    return { left, right, currency };
  };

  return (
    <AppContext.Provider
      value={{ 
        user: user ?? null,
        setUser, 
        getUserBalance: getBalance, 
        transactionInfo: transactionInfo ?? null,
        isMaintenance,
        isRegionBlocked
      }}
    >
      {props.children}
    </AppContext.Provider>
  );
};

export { AppContextProvider, useUserContext };

