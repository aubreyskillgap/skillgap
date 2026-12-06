import { API } from "./api";
import { Logger } from "./logger";
import { IUserRecord } from "./user";

export type TransactionType = "contest" | "deposit" | "withdrawal";
type TransactionState = "pending" | "successful" | "failed";
type TransactionInitiator = "user" | "system";

export interface ITransaction {
  id: string;
  amount: number;
  initiator?: TransactionInitiator;
  failureReason?: string | null;
  timestamp?: string;
  status?: string;
  type: string;
  paymentReference?: string | null;
  fee?: number | null;
  netAmount?: number | null;
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
  senderId?: string;
  receiverId?: string;
  sender?: IUserRecord;
  receiver?: IUserRecord;
  metadata?: any;
}

export interface ITransactionInfo {
  minAmount: number;
  minStake: number;
  minDepositAmount: number;
  maxDepositAmount: number;
  currency: string;
  currencyCode: string;
  feePercentage: number;
  transferFeePercentage: number;
  refereePercentage: number;
  minWithdrawalAmount: number;
  maxWithdrawalAmount: number;
  minTransfer: number;
  maxTransfer: number;
  withdrawFeePercentage: number;
  withdrawFeeType: "percentage" | "fixed";
  maintenanceMessage?: string;
}

export interface IBank {
  id: number;
  name: string;
  slug: string;
  code: string;
  active: boolean;
}

export interface IAccountResolve {
  account_number: string;
  account_name: string;
  bank_code?: string;
  bank_name?: string;
  // Extended fields used in frontend
  amount?: number;
  bankId?: number;
  bankName?: string;
  bankCode?: string;
  accountName?: string;
  accountNumber?: string;
  resolution_status?: string;
  message?: string;
}

export interface IBankAccount {
  id: string;
  userId: string;
  accountNumber: string;
  accountName: string;
  bankCode: string;
  bankName: string;
  recipientCode: string;
  isDefault: boolean;
  createdAt: string;
}

export class Transaction {
  static initiateDeposit = (amount: number) => {
    return API.POST("/payments/initialize", {
      amount,
      callback_url: "https://skillgap.co/payments/callback",
    });
  };

  /**
   * Throws the gateway/API message instead of resolving `null` so callers can
   * show the real reason (e.g. Paystack's "Integration has been deactivated")
   * instead of a generic failure. `API.POST` already throws an `ApiError` for
   * non-2xx responses; this keeps the 2xx-but-`status: false` case consistent.
   */
  static initializeDeposit = async (email: string, amount: number) => {
    const url = `/payments/initialize`;
    const response = await API.POST(url, { email, amount });

    if (!response.success || !response.data?.status) {
      throw new Error(response.message || "Failed to initialize deposit");
    }

    return response.data.data as {
      authorization_url: string;
      reference: string;
      access_code: string;
    };
  };

  static verifyDeposit = (reference: string) => {
    const url = `/payments/verify/${reference}`;
    return API.GET(url)
      .then(async (response) => {
        return {
          success: response.success && response.data?.status === 'success',
          status: response.data?.status || 'failed',
          data: response.data
        };
      })
      .catch((err) => {
        Logger.error(err);
        return { success: false, status: 'error' };
      });
  };

  static getTransactions = (page: number, type?: TransactionType | null, month?: string, category?: string, startDate?: string, endDate?: string) => {
    let url = `/transactions/me?page=${page}`;
    if (type) url += `&type=${type}`;
    if (month) url += `&month=${month}`;
    if (category) url += `&category=${category}`;
    if (startDate) url += `&startDate=${startDate}`;
    if (endDate) url += `&endDate=${endDate}`;

    return API.GET(url)
      .then(async (response) => {
        if (response.success && response.data) {
          if (Array.isArray(response.data)) {
            return response.data as ITransaction[];
          }
          if (response.data.data && Array.isArray(response.data.data)) {
            return response.data.data as ITransaction[];
          }
        }
        return [] as ITransaction[];
      })
      .catch((err) => {
        Logger.error(err);
        return [] as ITransaction[];
      });
  };

  static getTransactionStats = (month?: string, startDate?: string, endDate?: string) => {
    let url = `/transactions/me/stats?`;
    if (month) url += `month=${month}&`;
    if (startDate) url += `startDate=${startDate}&`;
    if (endDate) url += `endDate=${endDate}&`;

    return API.GET(url)
      .then((response) => {
        if (response.success && response.data) {
          return response.data as { inflow: number; outflow: number };
        }
        return { inflow: 0, outflow: 0 };
      })
      .catch((err) => {
        Logger.error(err);
        return { inflow: 0, outflow: 0 };
      });
  };

  static getTransactionDetails = (id: string) => {
    return API.GET(`/transactions/${id}`).then((response) => {
      if (response.success && response.data) {
        if (response.data.data) {
          return response.data.data as ITransaction;
        }
        return response.data as ITransaction;
      }
      return null;
    });
  };

  static getBanks = () => {
    return API.GET("/payments/banks").then((response) => {
      if (response.success && response.data) {
        return (response.data.data || response.data) as IBank[];
      }
      return [] as IBank[];
    });
  };

  static resolveAccount = (accountNumber: string, bankCode: string) => {
    return API.POST("/payments/resolve-account", {
      accountNumber,
      bankCode,
    }).then((response) => {
      if (response.success && response.data) {
        return (response.data.data || response.data) as IAccountResolve;
      }
      return null;
    });
  };

  static initiateWithdrawal = (data: {
    amount: number;
    bankCode: string;
    accountNumber: string;
    accountName?: string;
    saveAccount?: boolean;
    bankName?: string;
    reason?: string;
    /**
     * WR-05: one key per confirmation attempt. A retried POST carrying the same
     * key resolves to the withdrawal that already exists instead of minting a
     * second live Paystack transfer for the same money.
     */
    idempotencyKey?: string;
  }) => {
    // 🔍 MOBILE DEBUG LOG: Initiating withdrawal
    console.log('🔍 MOBILE - Initiating withdrawal request');
    console.log('├─ Endpoint: /payments/withdraw');
    console.log('├─ Data:', JSON.stringify(data, null, 2));
    console.log('└─ Timestamp:', new Date().toISOString());
    
    return API.POST("/payments/withdraw", data)
      .then((response) => {
        console.log('🔍 MOBILE - Withdrawal response received');
        console.log('├─ Success:', response.success);
        console.log('├─ Data:', JSON.stringify(response.data, null, 2));
        console.log('└─ Message:', response.message);
        
        if (response.success && response.data) {
          return response.data.data || response.data;
        }
        return null;
      })
      .catch((error) => {
        console.error('🔍 MOBILE - Withdrawal request FAILED');
        console.error('├─ Error:', error);
        console.error('├─ Error message:', error?.message);
        console.error('├─ Error response:', error?.response);
        console.error('└─ Error data:', error?.response?.data);
        throw error;
      });
  };

  static initiateInternalTransfer = (data: {
    recipientId: string;
    amount: number;
    note?: string;
  }) => {
    return API.POST("/payments/transfer", data).then((response) => {
      if (response.success && response.data) {
        return response.data;
      }
      throw new Error(response.message || "Transfer failed");
    });
  };

  static getSavedAccounts = () => {
    return API.GET("/payments/saved-accounts").then((response) => {
      if (response.success && response.data) {
        return (response.data.data || response.data) as IBankAccount[];
      }
      return [] as IBankAccount[];
    });
  };

  static deleteSavedAccount = (id: string) => {
    return API.DELETE(`/payments/saved-accounts/${id}`);
  };

  static getTransactionInfo = () => {
    return API.GET("/transactions/info")
      .then((response) => {
        if (response.success && response.data) {
          return response.data as ITransactionInfo;
        }
        return {
          minAmount: 1000,
          minStake: 1000,
          minDepositAmount: 100,
          maxDepositAmount: 10000000,
          minTransfer: 100,
          maxTransfer: 500000,
          currency: "₦",
          currencyCode: "NGN",
          feePercentage: 3.0,
          transferFeePercentage: 2.0,
          refereePercentage: 2.0,
          minWithdrawalAmount: 1000,
          maxWithdrawalAmount: 500000,
          withdrawFeePercentage: 0,
          withdrawFeeType: "percentage",
        } as ITransactionInfo;
      })
      .catch((err) => {
        Logger.error(err);
        return {
          minAmount: 1000,
          minStake: 1000,
          minDepositAmount: 100,
          maxDepositAmount: 10000000,
          minTransfer: 100,
          maxTransfer: 500000,
          currency: "₦",
          currencyCode: "NGN",
          feePercentage: 3.0,
          transferFeePercentage: 2.0,
          refereePercentage: 2.0,
          minWithdrawalAmount: 1000,
          maxWithdrawalAmount: 500000,
          withdrawFeePercentage: 0,
          withdrawFeeType: "percentage",
        } as ITransactionInfo;
      });
  };
}
