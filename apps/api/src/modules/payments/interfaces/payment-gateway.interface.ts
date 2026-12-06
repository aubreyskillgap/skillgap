/**
 * Phase 2: Payment Gateway Abstraction Interface
 * 
 * Unified interface for both Paystack and Bachs payment gateways.
 * Allows seamless switching between providers via feature flag.
 */

export interface InitializeDepositParams {
  userId: string;
  email: string;
  name?: string;
  amount: number;
  successUrl: string;
  cancelUrl?: string;
  metadata?: Record<string, any>;
}

export interface DepositResponse {
  reference: string;
  authorizationUrl: string;
  accessCode: string;
}

export interface DepositVerification {
  status: 'success' | 'failed' | 'pending';
  amount: number;
  currency: string;
  paidAt?: Date | string;
  gatewayResponse?: any;
}

export interface CreatePayoutParams {
  userId: string;
  amount: number;
  recipientCode?: string; // Paystack-specific
  accountNumber: string;
  accountName: string;
  bankCode: string;
  bankName: string;
  reason?: string;
  reference: string;
  currency?: string;
}

export interface PayoutResponse {
  reference: string;
  transferCode?: string; // Paystack uses transfer code
  payoutId?: string; // Bachs uses payout ID
  status: 'pending' | 'success' | 'failed';
  gatewayResponse?: any;
}

export interface PayoutVerification {
  status: 'pending' | 'success' | 'failed' | 'reversed';
  amount: number;
  currency: string;
  recipientAccountNumber: string;
  recipientAccountName: string;
  recipientBankCode: string;
  completedAt?: Date | string;
  failureReason?: string;
  gatewayResponse?: any;
}

export interface Bank {
  code: string;
  name: string;
  currency?: string;
  country?: string;
}

export interface AccountDetails {
  accountNumber: string;
  accountName: string;
  bankCode: string;
  bankName: string;
  resolutionStatus?: 'resolved' | 'unsupported';
}

export interface TransferRecipient {
  recipientCode: string;
  accountNumber: string;
  accountName: string;
  bankCode: string;
  bankName: string;
  currency: string;
}

/**
 * PaymentGateway Interface
 * 
 * All payment gateway implementations (Paystack, Bachs) must implement this interface.
 * This ensures consistent behavior and easy switching between providers.
 */
export interface PaymentGateway {
  /**
   * Gateway identifier
   */
  readonly name: 'paystack' | 'bachs';

  /**
   * DEPOSITS
   */

  /**
   * Initialize a new deposit transaction
   * Creates a checkout session or payment initialization
   */
  initializeDeposit(params: InitializeDepositParams): Promise<DepositResponse>;

  /**
   * Verify a deposit transaction by reference
   * Checks if payment was completed successfully
   */
  verifyDeposit(reference: string): Promise<DepositVerification>;

  /**
   * WITHDRAWALS/PAYOUTS
   */

  /**
   * Create a payout/withdrawal to a bank account
   */
  createPayout(params: CreatePayoutParams): Promise<PayoutResponse>;

  /**
   * Verify a payout transaction by reference
   */
  verifyPayout(reference: string): Promise<PayoutVerification>;

  /**
   * UTILITIES
   */

  /**
   * Verify webhook signature
   * @param payload - Raw webhook payload (as string or object)
   * @param signature - Signature from webhook header
   * @returns true if signature is valid
   */
  verifyWebhook(payload: any, signature: string): Promise<boolean>;

  /**
   * List all supported banks
   */
  listBanks(): Promise<Bank[]>;

  /**
   * Resolve bank account details
   * Verifies account number and returns account name
   */
  resolveAccount(accountNumber: string, bankCode: string): Promise<AccountDetails>;

  /**
   * Create a transfer recipient (Paystack-specific, optional for Bachs)
   * @returns recipient code or ID
   */
  createTransferRecipient?(params: {
    accountNumber: string;
    accountName: string;
    bankCode: string;
    currency?: string;
  }): Promise<TransferRecipient>;
}

/**
 * Gateway-specific error types
 */
export class GatewayError extends Error {
  constructor(
    message: string,
    public readonly gateway: 'paystack' | 'bachs',
    public readonly statusCode?: number,
    public readonly gatewayResponse?: any,
  ) {
    super(message);
    this.name = 'GatewayError';
  }
}

export class GatewayVerificationError extends GatewayError {
  constructor(
    message: string,
    gateway: 'paystack' | 'bachs',
    statusCode?: number,
    gatewayResponse?: any,
  ) {
    super(message, gateway, statusCode, gatewayResponse);
    this.name = 'GatewayVerificationError';
  }
}
