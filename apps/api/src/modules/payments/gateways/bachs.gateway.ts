/**
 * Phase 2: Bachs Gateway Implementation
 * 
 * Implements PaymentGateway interface using Bachs SDK for:
 * - Deposits via Checkout Sessions
 * - Payouts via Payout API
 * - Webhook verification (HMAC-SHA256)
 * - Bank operations (list, resolve)
 */

import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { Bachs } from '@bachs/sdk';
import { BachsService } from '../bachs.service';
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
  GatewayError,
  GatewayVerificationError,
} from '../interfaces/payment-gateway.interface';
import * as crypto from 'crypto';

@Injectable()
export class BachsGateway implements PaymentGateway {
  readonly name = 'bachs' as const;
  private readonly logger = new Logger(BachsGateway.name);

  constructor(private readonly bachsService: BachsService) {}

  /**
   * Initialize deposit via Bachs Checkout Session
   * 
   * Creates a hosted checkout page where the customer completes payment.
   * Unlike Paystack's initialize endpoint, Bachs uses checkout sessions
   * that support multiple payment methods and currencies.
   * 
   * @see https://docs.bachs.io/api-reference/checkout-sessions/create
   */
  async initializeDeposit(params: InitializeDepositParams): Promise<DepositResponse> {
    try {
      const client = await this.bachsService.getClient();
      const config = await this.bachsService.getConfig();

      this.logger.log(
        `Initializing Bachs deposit: userId=${params.userId} amount=${params.amount}`,
      );

      // Convert amount to kobo/cents (Bachs expects integer currency units)
      const amountInKobo = Math.round(params.amount * 100);

      // Create checkout session
      const session = await client.checkoutSessions.create({
        // Product cart with single deposit item
        product_cart: [
          {
            product_id: `deposit_${params.userId}_${Date.now()}`,
            name: 'Wallet Deposit',
            price: amountInKobo,
            quantity: 1,
            currency: config.supportedCurrencies[0] || 'NGN',
          },
        ],
        // Customer information
        customer: {
          email: params.email,
          name: params.name || params.email.split('@')[0],
          // Optional: add phone, address if available in params.metadata
        },
        // Redirect URLs
        success_url: params.successUrl,
        cancel_url: params.cancelUrl || params.successUrl,
        // Metadata for tracking
        metadata: {
          user_id: params.userId,
          deposit_type: 'wallet',
          ...params.metadata,
        },
      });

      this.logger.log(
        `Bachs checkout session created: session_id=${session.id} url=${session.url}`,
      );

      return {
        reference: session.id, // Session ID is our reference
        authorizationUrl: session.url, // Hosted checkout URL
        accessCode: session.id, // Compatible with Paystack's accessCode pattern
      };
    } catch (error) {
      this.logger.error('Bachs deposit initialization failed', error);
      throw new GatewayError(
        error.message || 'Failed to initialize Bachs deposit',
        'bachs',
        error.status,
        error,
      );
    }
  }

  /**
   * Verify deposit by retrieving checkout session status
   * 
   * @param reference - Checkout session ID returned from initializeDeposit
   * @see https://docs.bachs.io/api-reference/checkout-sessions/retrieve
   */
  async verifyDeposit(reference: string): Promise<DepositVerification> {
    try {
      const client = await this.bachsService.getClient();

      this.logger.log(`Verifying Bachs deposit: session_id=${reference}`);

      const session = await client.checkoutSessions.retrieve(reference);

      // Map Bachs session status to our verification status
      let status: 'success' | 'failed' | 'pending';
      if (session.status === 'completed') {
        status = 'success';
      } else if (session.status === 'expired' || session.status === 'cancelled') {
        status = 'failed';
      } else {
        status = 'pending'; // open, processing
      }

      // Extract amount from session (convert from kobo back to naira)
      const amount = session.amount_total ? session.amount_total / 100 : 0;

      this.logger.log(
        `Bachs deposit verified: session_id=${reference} status=${status} amount=${amount}`,
      );

      return {
        status,
        amount,
        currency: session.currency || 'NGN',
        paidAt: session.paid_at ? new Date(session.paid_at) : undefined,
        gatewayResponse: session,
      };
    } catch (error) {
      this.logger.error(`Bachs deposit verification failed: ${reference}`, error);
      throw new GatewayVerificationError(
        error.message || 'Failed to verify Bachs deposit',
        'bachs',
        error.status,
        error,
      );
    }
  }

  /**
   * Create payout to bank account
   * 
   * @see https://docs.bachs.io/api-reference/payouts/create
   */
  async createPayout(params: CreatePayoutParams): Promise<PayoutResponse> {
    try {
      const client = await this.bachsService.getClient();

      this.logger.log(
        `Creating Bachs payout: userId=${params.userId} amount=${params.amount} account=${params.accountNumber}`,
      );

      // Convert amount to kobo
      const amountInKobo = Math.round(params.amount * 100);

      const payout = await client.payouts.create({
        amount: amountInKobo,
        currency: params.currency || 'NGN',
        destination: {
          account_number: params.accountNumber,
          account_name: params.accountName,
          bank_code: params.bankCode,
        },
        reason: params.reason || 'Wallet withdrawal',
        reference: params.reference,
        metadata: {
          user_id: params.userId,
          bank_name: params.bankName,
        },
      });

      this.logger.log(
        `Bachs payout created: payout_id=${payout.id} status=${payout.status}`,
      );

      return {
        reference: payout.id,
        payoutId: payout.id,
        status: payout.status === 'completed' ? 'success' : 'pending',
        gatewayResponse: payout,
      };
    } catch (error) {
      this.logger.error('Bachs payout creation failed', error);
      throw new GatewayError(
        error.message || 'Failed to create Bachs payout',
        'bachs',
        error.status,
        error,
      );
    }
  }

  /**
   * Verify payout status
   * 
   * @see https://docs.bachs.io/api-reference/payouts/retrieve
   */
  async verifyPayout(reference: string): Promise<PayoutVerification> {
    try {
      const client = await this.bachsService.getClient();

      this.logger.log(`Verifying Bachs payout: payout_id=${reference}`);

      const payout = await client.payouts.retrieve(reference);

      // Map Bachs payout status
      let status: 'pending' | 'success' | 'failed' | 'reversed';
      if (payout.status === 'completed') {
        status = 'success';
      } else if (payout.status === 'failed' || payout.status === 'cancelled') {
        status = 'failed';
      } else if (payout.status === 'reversed') {
        status = 'reversed';
      } else {
        status = 'pending'; // created, processing
      }

      const amount = payout.amount ? payout.amount / 100 : 0;

      return {
        status,
        amount,
        currency: payout.currency || 'NGN',
        recipientAccountNumber: payout.destination?.account_number || '',
        recipientAccountName: payout.destination?.account_name || '',
        recipientBankCode: payout.destination?.bank_code || '',
        completedAt: payout.completed_at ? new Date(payout.completed_at) : undefined,
        failureReason: payout.failure_reason,
        gatewayResponse: payout,
      };
    } catch (error) {
      this.logger.error(`Bachs payout verification failed: ${reference}`, error);
      throw new GatewayVerificationError(
        error.message || 'Failed to verify Bachs payout',
        'bachs',
        error.status,
        error,
      );
    }
  }

  /**
   * Verify webhook signature using HMAC-SHA256
   * 
   * Bachs uses X-Bachs-Signature-V2 header with HMAC-SHA256 signing.
   * This method provides cryptographic verification of webhook authenticity.
   * 
   * SECURITY: This is a defense-in-depth check. Controller-level verification
   * (payments.controller.ts) is the primary gate, but this method ensures
   * gateway-level verification is not bypassed if controller logic changes.
   * 
   * @param payload - Raw webhook body (string or Buffer)
   * @param signature - X-Bachs-Signature-V2 header value (hex-encoded)
   * @returns true if signature is valid, false otherwise
   */
  async verifyWebhook(payload: any, signature: string): Promise<boolean> {
    try {
      // Get webhook secret from configuration
      const config = await this.bachsService.getConfig();
      
      if (!config.webhookSecret) {
        this.logger.error('Bachs webhook secret not configured - failing closed');
        return false;
      }

      // Normalize payload to string for HMAC computation
      let payloadString: string;
      if (typeof payload === 'string') {
        payloadString = payload;
      } else if (Buffer.isBuffer(payload)) {
        payloadString = payload.toString('utf8');
      } else {
        // If payload is object, stringify (but webhook should provide raw body)
        this.logger.warn('Webhook payload is not raw string/Buffer - verification may fail');
        payloadString = JSON.stringify(payload);
      }

      // Compute expected HMAC-SHA256 signature
      const expected = crypto
        .createHmac('sha256', config.webhookSecret)
        .update(payloadString)
        .digest('hex');

      // Normalize signature (remove any whitespace)
      const providedSignature = (signature || '').trim();

      // Validate signature exists and has reasonable length
      if (!providedSignature || providedSignature.length < 32) {
        this.logger.warn('Bachs webhook signature missing or too short');
        return false;
      }

      // Constant-time comparison to prevent timing attacks
      // Both signatures must be same length for timingSafeEqual
      if (expected.length !== providedSignature.length) {
        return false;
      }

      const isValid = crypto.timingSafeEqual(
        Buffer.from(expected, 'hex'),
        Buffer.from(providedSignature, 'hex'),
      );

      if (!isValid) {
        this.logger.warn('Bachs webhook signature verification failed');
      }

      return isValid;
    } catch (error) {
      this.logger.error('Bachs webhook verification exception', error);
      return false; // Fail closed on any error
    }
  }

  /**
   * List all supported banks
   * 
   * @see https://docs.bachs.io/api-reference/banks/list
   */
  async listBanks(): Promise<Bank[]> {
    try {
      const client = await this.bachsService.getClient();

      this.logger.debug('Fetching Bachs banks list');

      const response = await client.banks.list({
        limit: 200, // Get all banks
        country: 'NG', // Nigeria banks (default)
      });

      return response.data.map((bank) => ({
        code: bank.code,
        name: bank.name,
        currency: bank.currency || 'NGN',
        country: bank.country || 'NG',
      }));
    } catch (error) {
      this.logger.error('Bachs list banks failed', error);
      throw new GatewayError(
        error.message || 'Failed to fetch banks from Bachs',
        'bachs',
        error.status,
        error,
      );
    }
  }

  /**
   * Resolve bank account details
   * 
   * @see https://docs.bachs.io/api-reference/accounts/resolve
   */
  async resolveAccount(
    accountNumber: string,
    bankCode: string,
  ): Promise<AccountDetails> {
    try {
      const client = await this.bachsService.getClient();

      this.logger.debug(
        `Resolving Bachs account: account=${accountNumber} bank=${bankCode}`,
      );

      const account = await client.accounts.resolve({
        account_number: accountNumber,
        bank_code: bankCode,
      });

      if (!account || !account.account_name) {
        throw new BadRequestException('Account not found or invalid');
      }

      return {
        accountNumber: account.account_number,
        accountName: account.account_name,
        bankCode: account.bank_code,
        bankName: account.bank_name || '',
      };
    } catch (error) {
      this.logger.error('Bachs account resolution failed', error);
      throw new GatewayError(
        error.message || 'Failed to resolve account with Bachs',
        'bachs',
        error.status,
        error,
      );
    }
  }
}
