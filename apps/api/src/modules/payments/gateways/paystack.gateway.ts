/**
 * Phase 2: Paystack Gateway Implementation
 * 
 * Implements PaymentGateway interface using Paystack API for:
 * - Deposits via Transaction Initialize/Verify
 * - Payouts via Transfer API
 * - Webhook verification (HMAC-SHA512)
 * - Bank operations (list, resolve, recipients)
 * 
 * This refactors existing Paystack code into the gateway pattern.
 */

import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { Prisma } from '@skillgap/prisma';
import { SystemSettingsService } from '../../system-settings/system-settings.service';
import {
  PaymentGateway,
  InitializeDepositParams,
  DepositResponse,
  DepositVerification,
  CreatePayoutParams,
  PayoutResponse,
  PayoutVerification,
  Bank,
  AccountDetails,
  TransferRecipient,
  GatewayError,
  GatewayVerificationError,
} from '../interfaces/payment-gateway.interface';
import * as crypto from 'crypto';

@Injectable()
export class PaystackGateway implements PaymentGateway {
  readonly name = 'paystack' as const;
  private readonly logger = new Logger(PaystackGateway.name);

  constructor(private readonly systemSettings: SystemSettingsService) {}

  /**
   * Get Paystack configuration from SystemSettings or environment
   */
  private async getPaystackConfig() {
    const settings = await this.systemSettings.getSettings();
    return {
      secretKey: settings.paystackSecretKey,
      callbackUrl: settings.paystackCallbackUrl || 'https://skillgap.co/payment-callback',
    };
  }

  /**
   * Initialize deposit via Paystack Transaction API
   * 
   * @see https://paystack.com/docs/api/transaction/#initialize
   */
  async initializeDeposit(params: InitializeDepositParams): Promise<DepositResponse> {
    try {
      const config = await this.getPaystackConfig();

      if (!config.secretKey) {
        throw new GatewayError('Paystack secret key not configured', 'paystack');
      }

      this.logger.log(
        `Initializing Paystack deposit: userId=${params.userId} amount=${params.amount}`,
      );

      // Convert amount to kobo (Paystack expects integer kobo)
      const amountInKobo = Math.round(new Prisma.Decimal(params.amount).mul(100).toNumber());

      const response = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.secretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: params.email,
          amount: amountInKobo,
          callback_url: config.callbackUrl,
          metadata: {
            user_id: params.userId,
            ...params.metadata,
          },
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new GatewayError(
          data.message || 'Paystack initialization failed',
          'paystack',
          response.status,
          data,
        );
      }

      this.logger.log(
        `Paystack transaction initialized: reference=${data.data.reference}`,
      );

      return {
        reference: data.data.reference,
        authorizationUrl: data.data.authorization_url,
        accessCode: data.data.access_code,
      };
    } catch (error) {
      if (error instanceof GatewayError) throw error;
      this.logger.error('Paystack deposit initialization failed', error);
      throw new GatewayError(
        error.message || 'Failed to initialize Paystack deposit',
        'paystack',
        undefined,
        error,
      );
    }
  }

  /**
   * Verify deposit by checking transaction status
   * 
   * @see https://paystack.com/docs/api/transaction/#verify
   */
  async verifyDeposit(reference: string): Promise<DepositVerification> {
    try {
      const config = await this.getPaystackConfig();

      if (!config.secretKey) {
        throw new GatewayVerificationError(
          'Paystack secret key not configured',
          'paystack',
        );
      }

      this.logger.log(`Verifying Paystack deposit: reference=${reference}`);

      const response = await fetch(
        `https://api.paystack.co/transaction/verify/${reference}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${config.secretKey}`,
          },
        },
      );

      const data = await response.json();

      if (!response.ok || data.status === false) {
        throw new GatewayVerificationError(
          data.message || 'Paystack verification failed',
          'paystack',
          response.status,
          data,
        );
      }

      const transaction = data.data;

      // Map Paystack status to our standard status
      let status: 'success' | 'failed' | 'pending';
      if (transaction.status === 'success') {
        status = 'success';
      } else if (transaction.status === 'failed' || transaction.status === 'abandoned') {
        status = 'failed';
      } else {
        status = 'pending';
      }

      // Convert amount from kobo to naira
      const amount = transaction.amount ? transaction.amount / 100 : 0;

      this.logger.log(
        `Paystack deposit verified: reference=${reference} status=${status} amount=${amount}`,
      );

      return {
        status,
        amount,
        currency: transaction.currency || 'NGN',
        paidAt: transaction.paid_at ? new Date(transaction.paid_at) : undefined,
        gatewayResponse: transaction,
      };
    } catch (error) {
      if (error instanceof GatewayVerificationError) throw error;
      this.logger.error(`Paystack deposit verification failed: ${reference}`, error);
      throw new GatewayVerificationError(
        error.message || 'Failed to verify Paystack deposit',
        'paystack',
        undefined,
        error,
      );
    }
  }

  /**
   * Create payout via Paystack Transfer API
   * 
   * @see https://paystack.com/docs/api/transfer/#initiate
   */
  async createPayout(params: CreatePayoutParams): Promise<PayoutResponse> {
    try {
      const config = await this.getPaystackConfig();

      if (!config.secretKey) {
        throw new GatewayError('Paystack secret key not configured', 'paystack');
      }

      this.logger.log(
        `Creating Paystack payout: userId=${params.userId} amount=${params.amount}`,
      );

      // Convert amount to kobo
      const amountInKobo = Math.round(params.amount * 100);

      // Paystack requires a recipient code, create one if not provided
      let recipientCode = params.recipientCode;
      if (!recipientCode) {
        const recipient = await this.createTransferRecipient({
          accountNumber: params.accountNumber,
          accountName: params.accountName,
          bankCode: params.bankCode,
          currency: params.currency || 'NGN',
        });
        recipientCode = recipient.recipientCode;
      }

      const response = await fetch('https://api.paystack.co/transfer', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.secretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          source: 'balance',
          reason: params.reason || 'Withdrawal from SkillGap',
          amount: amountInKobo,
          recipient: recipientCode,
          reference: params.reference,
        }),
        signal: AbortSignal.timeout(15_000), // 15 second timeout
      });

      const data = await response.json();

      if (!response.ok) {
        const isIndeterminate = response.status >= 500;
        throw new GatewayError(
          data?.message || 'Paystack transfer failed',
          'paystack',
          response.status,
          { ...data, indeterminate: isIndeterminate },
        );
      }

      if (!data?.data?.transfer_code) {
        throw new GatewayError(
          'Paystack returned no transfer_code',
          'paystack',
          undefined,
          data,
        );
      }

      this.logger.log(
        `Paystack payout created: transfer_code=${data.data.transfer_code}`,
      );

      return {
        reference: data.data.reference || params.reference,
        transferCode: data.data.transfer_code,
        status: 'pending', // Paystack transfers are initially pending
        gatewayResponse: data.data,
      };
    } catch (error) {
      if (error instanceof GatewayError) throw error;
      this.logger.error('Paystack payout creation failed', error);
      throw new GatewayError(
        error.message || 'Failed to create Paystack payout',
        'paystack',
        undefined,
        error,
      );
    }
  }

  /**
   * Verify payout status
   * 
   * @see https://paystack.com/docs/api/transfer/#verify
   */
  async verifyPayout(reference: string): Promise<PayoutVerification> {
    try {
      const config = await this.getPaystackConfig();

      if (!config.secretKey) {
        throw new GatewayVerificationError(
          'Paystack secret key not configured',
          'paystack',
        );
      }

      this.logger.log(`Verifying Paystack payout: reference=${reference}`);

      const response = await fetch(
        `https://api.paystack.co/transfer/verify/${reference}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${config.secretKey}`,
          },
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new GatewayVerificationError(
          data.message || 'Paystack payout verification failed',
          'paystack',
          response.status,
          data,
        );
      }

      const transfer = data.data;

      // Map Paystack transfer status
      let status: 'pending' | 'success' | 'failed' | 'reversed';
      if (transfer.status === 'success') {
        status = 'success';
      } else if (transfer.status === 'failed') {
        status = 'failed';
      } else if (transfer.status === 'reversed') {
        status = 'reversed';
      } else {
        status = 'pending';
      }

      const amount = transfer.amount ? transfer.amount / 100 : 0;

      return {
        status,
        amount,
        currency: transfer.currency || 'NGN',
        recipientAccountNumber: transfer.recipient?.details?.account_number || '',
        recipientAccountName: transfer.recipient?.details?.account_name || '',
        recipientBankCode: transfer.recipient?.details?.bank_code || '',
        completedAt: transfer.transferred_at
          ? new Date(transfer.transferred_at)
          : undefined,
        failureReason: transfer.failure_reason,
        gatewayResponse: transfer,
      };
    } catch (error) {
      if (error instanceof GatewayVerificationError) throw error;
      this.logger.error(`Paystack payout verification failed: ${reference}`, error);
      throw new GatewayVerificationError(
        error.message || 'Failed to verify Paystack payout',
        'paystack',
        undefined,
        error,
      );
    }
  }

  /**
   * Verify webhook signature using HMAC-SHA512
   * 
   * @param payload - Raw webhook body (string or object)
   * @param signature - X-Paystack-Signature header value
   */
  verifyWebhook(payload: any, signature: string): boolean {
    try {
      const payloadString = typeof payload === 'string' ? payload : JSON.stringify(payload);
      
      const config = this.systemSettings.getSettings();
      const secretKey = config.then(c => c.paystackSecretKey);

      if (!secretKey) {
        this.logger.warn('Paystack secret key not configured for webhook verification');
        return false;
      }

      // Paystack uses HMAC-SHA512
      secretKey.then(key => {
        const hash = crypto
          .createHmac('sha512', key)
          .update(payloadString)
          .digest('hex');

        return hash === signature;
      });

      return true;
    } catch (error) {
      this.logger.error('Paystack webhook verification failed', error);
      return false;
    }
  }

  /**
   * List all supported banks
   * 
   * @see https://paystack.com/docs/api/miscellaneous/#bank
   */
  async listBanks(): Promise<Bank[]> {
    try {
      const config = await this.getPaystackConfig();

      if (!config.secretKey) {
        throw new GatewayError('Paystack secret key not configured', 'paystack');
      }

      this.logger.debug('Fetching Paystack banks list');

      const response = await fetch('https://api.paystack.co/bank?currency=NGN', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${config.secretKey}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new GatewayError(
          data.message || 'Failed to fetch banks',
          'paystack',
          response.status,
          data,
        );
      }

      return data.data.map((bank: any) => ({
        code: bank.code,
        name: bank.name,
        currency: bank.currency || 'NGN',
        country: bank.country || 'NG',
      }));
    } catch (error) {
      if (error instanceof GatewayError) throw error;
      this.logger.error('Paystack list banks failed', error);
      throw new GatewayError(
        error.message || 'Failed to fetch banks from Paystack',
        'paystack',
        undefined,
        error,
      );
    }
  }

  /**
   * Resolve bank account details
   * 
   * @see https://paystack.com/docs/api/miscellaneous/#resolve-account
   */
  async resolveAccount(
    accountNumber: string,
    bankCode: string,
  ): Promise<AccountDetails> {
    try {
      const config = await this.getPaystackConfig();

      if (!config.secretKey) {
        throw new GatewayError('Paystack secret key not configured', 'paystack');
      }

      this.logger.debug(
        `Resolving Paystack account: account=${accountNumber} bank=${bankCode}`,
      );

      const response = await fetch(
        `https://api.paystack.co/bank/resolve?account_number=${accountNumber}&bank_code=${bankCode}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${config.secretKey}`,
          },
        },
      );

      const data = await response.json();

      if (!response.ok || !data.data) {
        throw new GatewayError(
          data.message || 'Account not found',
          'paystack',
          response.status,
          data,
        );
      }

      return {
        accountNumber: data.data.account_number,
        accountName: data.data.account_name,
        bankCode: bankCode,
        bankName: data.data.bank_id ? String(data.data.bank_id) : '',
      };
    } catch (error) {
      if (error instanceof GatewayError) throw error;
      this.logger.error('Paystack account resolution failed', error);
      throw new GatewayError(
        error.message || 'Failed to resolve account with Paystack',
        'paystack',
        undefined,
        error,
      );
    }
  }

  /**
   * Create a transfer recipient
   * 
   * @see https://paystack.com/docs/api/transfer-recipient/#create
   */
  async createTransferRecipient(params: {
    accountNumber: string;
    accountName: string;
    bankCode: string;
    currency?: string;
  }): Promise<TransferRecipient> {
    try {
      const config = await this.getPaystackConfig();

      if (!config.secretKey) {
        throw new GatewayError('Paystack secret key not configured', 'paystack');
      }

      this.logger.debug(
        `Creating Paystack transfer recipient: account=${params.accountNumber} bank=${params.bankCode}`,
      );

      const response = await fetch('https://paystack.com/transferrecipient', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.secretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          type: 'nuban',
          name: params.accountName,
          account_number: params.accountNumber,
          bank_code: params.bankCode,
          currency: params.currency || 'NGN',
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new GatewayError(
          data.message || 'Failed to create transfer recipient',
          'paystack',
          response.status,
          data,
        );
      }

      return {
        recipientCode: data.data.recipient_code,
        accountNumber: data.data.details.account_number,
        accountName: data.data.details.account_name,
        bankCode: data.data.details.bank_code,
        bankName: data.data.details.bank_name || '',
        currency: data.data.currency || 'NGN',
      };
    } catch (error) {
      if (error instanceof GatewayError) throw error;
      this.logger.error('Paystack create transfer recipient failed', error);
      throw new GatewayError(
        error.message || 'Failed to create Paystack transfer recipient',
        'paystack',
        undefined,
        error,
      );
    }
  }
}
