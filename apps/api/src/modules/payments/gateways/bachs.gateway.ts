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
import axios, { AxiosInstance } from 'axios';
import axiosRetry from 'axios-retry';

@Injectable()
export class BachsGateway implements PaymentGateway {
  readonly name = 'bachs' as const;
  private readonly logger = new Logger(BachsGateway.name);

  constructor(private readonly bachsService: BachsService) {}

  /**
   * Initialize deposit via Bachs Checkout Session
   * 
   * Uses raw pricing (no product required) as documented in Bachs guide:
   * https://docs.bachs.io/guides/checkout/checkout-sessions.md#charge-a-raw-amount
   * 
   * This is the standard pattern for wallet deposits where amounts are dynamic
   * and computed at order time.
   */
  async initializeDeposit(params: InitializeDepositParams): Promise<DepositResponse> {
    try {
      const client = await this.bachsService.getClient();

      // Bachs requires decimal strings at currency precision (e.g. "100.00")
      const amountDecimal = params.amount.toFixed(2);

      const session = await client.checkoutSessions.create({
        pricing: {
          currency: 'NGN',
          amount: amountDecimal,
        },
        customer: {
          email: params.email,
          name: params.name || params.email.split('@')[0],
        },
        success_url: params.successUrl,
        cancel_url: params.cancelUrl || params.successUrl,
        metadata: {
          user_id: params.userId,
          deposit_type: 'wallet',
          amount: params.amount.toString(),
        },
      });

      this.logger.log(`Bachs checkout session created: ${session.checkout_id}`);

      return {
        reference: session.reference || session.checkout_id || '',
        authorizationUrl: session.checkout_url || '',
        accessCode: session.reference || session.checkout_id || '',
      };
    } catch (error) {
      this.logger.error('Bachs deposit initialization failed', error);
      throw new GatewayError(error.message || 'Failed to initialize Bachs deposit', 'bachs', error.status, error);
    }
  }

  /**
   * Verify deposit by retrieving checkout session status
   */
  async verifyDeposit(reference: string): Promise<DepositVerification> {
    try {
      const client = await this.bachsService.getClient();
      const session = await client.checkoutSessions.get(reference);

      let status: 'success' | 'failed' | 'pending';
      if (session.payment_status === 'succeeded' || session.status === 'completed') {
        status = 'success';
      } else if (session.payment_status === 'failed' || session.payment_status === 'expired' || session.payment_status === 'cancelled' || session.status === 'cancelled') {
        status = 'failed';
      } else {
        status = 'pending';
      }

      const amount = session.amount ? parseFloat(session.amount) : 0;

      return {
        status,
        amount,
        currency: session.currency || 'NGN',
        paidAt: session.completed_at ? new Date(session.completed_at) : undefined,
        gatewayResponse: session,
      };
    } catch (error) {
      this.logger.error(`Bachs deposit verification failed: ${reference}`, error);
      throw new GatewayVerificationError(error.message || 'Failed to verify Bachs deposit', 'bachs', error.status, error);
    }
  }

  /**
   * Create payout to bank account
   */
  async createPayout(params: CreatePayoutParams): Promise<PayoutResponse> {
    // 🔍 BACHS PAYOUT DEBUG LOG #1: Method called
    console.log('🔍 BACHS PAYOUT DEBUG #1 - createPayout called');
    console.log('├─ User ID:', params.userId);
    console.log('├─ Amount:', params.amount);
    console.log('├─ Account Number:', params.accountNumber);
    console.log('├─ Account Name:', params.accountName);
    console.log('├─ Bank Code:', params.bankCode);
    console.log('├─ Bank Name:', params.bankName);
    console.log('├─ Reference:', params.reference);
    console.log('├─ Currency:', params.currency);
    console.log('└─ Timestamp:', new Date().toISOString());
    
    try {
      const client = await this.bachsService.getClient();
      
      // 🔍 BACHS PAYOUT DEBUG LOG #2: Client initialized
      console.log('🔍 BACHS PAYOUT DEBUG #2 - Bachs client obtained');
      
      // Bachs expects decimal strings (e.g. "100.00"), not kobo
      const amountDecimal = params.amount.toFixed(2);

      // 🔍 BACHS PAYOUT DEBUG LOG #3: Creating destination
      console.log('🔍 BACHS PAYOUT DEBUG #3 - Creating payout destination');
      console.log('├─ Amount (decimal):', amountDecimal);
      console.log('├─ Label:', `${params.accountName} - ${params.bankName}`);
      console.log('├─ Type:', 'bank_account');
      console.log('├─ Bank code:', params.bankCode);
      console.log('├─ Account number:', params.accountNumber);
      console.log('└─ Account name:', params.accountName);

      this.logger.log(`Creating Bachs payout: amount=${amountDecimal}, account=${params.accountNumber}, bank=${params.bankCode}`);

      // Create payout destination (Bachs requires this for every payout)
      const destination = await client.payoutDestinations.create({
        currency: params.currency || 'NGN',
        label: `${params.accountName} - ${params.bankName}`,
        type: 'bank_account',
        bank_code: params.bankCode,
        account_number: params.accountNumber,
        account_name: params.accountName,
      });

      // 🔍 BACHS PAYOUT DEBUG LOG #4: Destination created
      console.log('🔍 BACHS PAYOUT DEBUG #4 - Destination created successfully');
      console.log('├─ Destination ID:', destination.id);
      console.log('└─ Full destination:', JSON.stringify(destination, null, 2));

      this.logger.log(`Bachs payout destination created: ${destination.id}`);

      // 🔍 BACHS PAYOUT DEBUG LOG #5: Creating payout
      console.log('🔍 BACHS PAYOUT DEBUG #5 - Creating payout');
      console.log('├─ Destination:', destination.id);
      console.log('├─ Amount:', amountDecimal);
      console.log('├─ Reference:', params.reference);
      console.log('└─ Metadata:', JSON.stringify({ 
          user_id: params.userId, 
          bank_name: params.bankName,
          account_name: params.accountName,
        }));

      // Create the payout
      const payout = await client.payouts.create({
        destination: destination.id,
        amount: amountDecimal,
        reference: params.reference,
        metadata: { 
          user_id: params.userId, 
          bank_name: params.bankName,
          account_name: params.accountName,
        },
      });

      // 🔍 BACHS PAYOUT DEBUG LOG #6: Payout created
      console.log('🔍 BACHS PAYOUT DEBUG #6 - Payout created successfully');
      console.log('├─ Payout ID:', payout.id);
      console.log('├─ Status:', payout.status);
      console.log('└─ Full payout:', JSON.stringify(payout, null, 2));

      this.logger.log(`Bachs payout created: ${payout.id}, status=${payout.status}`);

      return {
        reference: payout.id,
        payoutId: payout.id,
        transferCode: payout.id, // For compatibility with Paystack flow
        status: payout.status === 'completed' ? 'success' : 'pending',
        gatewayResponse: payout,
      };
    } catch (error) {
      // 🔍 BACHS PAYOUT DEBUG LOG #7: Error caught
      console.error('🔍 BACHS PAYOUT DEBUG #7 - Bachs payout FAILED');
      console.error('├─ Error name:', error?.name);
      console.error('├─ Error message:', error?.message);
      console.error('├─ Error code:', error?.code || error?.errorCode);
      console.error('├─ Error status:', error?.status || error?.statusCode);
      console.error('├─ Error body:', error?.body);
      console.error('├─ Error response:', error?.response);
      console.error('├─ Error data:', error?.response?.data);
      console.error('└─ Full error object:', JSON.stringify(error, Object.getOwnPropertyNames(error), 2));
      
      this.logger.error('Bachs payout creation failed', error);
      
      // Log detailed error for troubleshooting
      if (error.body) {
        this.logger.error(`Bachs error details: code=${error.errorCode}, message=${error.message}`, error.body);
      }
      
      // Extract meaningful error message
      const errorMessage = error.message || error.body?.message || 'Failed to create Bachs payout';
      
      throw new GatewayError(
        errorMessage, 
        'bachs', 
        error.status || error.statusCode || 500, 
        error
      );
    }
  }

  /**
   * Verify payout status
   */
  async verifyPayout(reference: string): Promise<PayoutVerification> {
    try {
      const client = await this.bachsService.getClient();
      const payout = await client.payouts.get(reference);

      let status: 'pending' | 'success' | 'failed' | 'reversed';
      if (payout.status === 'completed') {
        status = 'success';
      } else if (payout.status === 'failed' || payout.status === 'cancelled' || payout.status === 'rejected') {
        status = 'failed';
      } else if (payout.status === 'reversed') {
        status = 'reversed';
      } else {
        status = 'pending';
      }

      const amount = payout.amount ? parseFloat(payout.amount) : 0;

      return {
        status,
        amount,
        currency: payout.currency || 'NGN',
        recipientAccountNumber: '', // Bachs SDK returns destination ID as string
        recipientAccountName: '',   // Must look up via payoutDestinations.get()
        recipientBankCode: '',
        completedAt: payout.completed_at ? new Date(payout.completed_at) : undefined,
        failureReason: payout.failure_reason,
        gatewayResponse: payout,
      };
    } catch (error) {
      this.logger.error(`Bachs payout verification failed: ${reference}`, error);
      throw new GatewayVerificationError(error.message || 'Failed to verify Bachs payout', 'bachs', error.status, error);
    }
  }

  /**
   * Verify webhook signature using HMAC-SHA256
   */
  verifyWebhook(payload: any, signature: string): boolean {
    try {
      const config = this.bachsService.getConfigSync();
      
      if (!config.webhookSecret) {
        this.logger.error('Bachs webhook secret not configured');
        return false;
      }

      let payloadString: string;
      if (typeof payload === 'string') {
        payloadString = payload;
      } else if (Buffer.isBuffer(payload)) {
        payloadString = payload.toString('utf8');
      } else {
        this.logger.warn('Webhook payload is not raw string/Buffer');
        payloadString = JSON.stringify(payload);
      }

      const expected = crypto.createHmac('sha256', config.webhookSecret).update(payloadString).digest('hex');
      const providedSignature = (signature || '').trim();

      if (!providedSignature || providedSignature.length < 32) {
        this.logger.warn('Bachs webhook signature missing or too short');
        return false;
      }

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
      return false;
    }
  }

  /**
   * List all supported banks
   */
  async listBanks(): Promise<Bank[]> {
    try {
      const client = await this.bachsService.getClient();
      const response = await client.banks.list({ country: 'NG' });
      return (response.banks || []).map((bank: any) => ({
        code: bank.code,
        name: bank.name,
        currency: 'NGN',
        country: 'NG',
      }));
    } catch (error) {
      this.logger.error('Bachs list banks failed', error);
      throw new GatewayError(error.message || 'Failed to fetch banks from Bachs', 'bachs', error.status, error);
    }
  }

  /**
   * Resolve bank account details with retry logic
   * 
   * Bachs supports account resolution through their API.
   * This method implements:
   * 1. Automatic retry for network/timeout errors (3 attempts)
   * 2. Proper error differentiation (network vs validation vs service unavailable)
   * 3. Fail-closed design (blocks withdrawal on errors)
   * 
   * See: https://docs.bachs.io/api-reference/misc/resolve-a-bank-account
   */
  async resolveAccount(accountNumber: string, bankCode: string): Promise<AccountDetails> {
    try {
      console.log('🔍 Attempting Bachs account resolution');
      console.log('├─ Account number:', accountNumber);
      console.log('├─ Bank code:', bankCode);
      
      const config = await this.bachsService.getConfig();
      
      // Create axios instance with retry configuration
      const client: AxiosInstance = axios.create({
        timeout: 10000, // 10 second timeout per attempt
        headers: {
          'Authorization': `Bearer ${config.secretKey}`,
          'Content-Type': 'application/json',
        },
      });
      
      // Configure automatic retries for network/timeout errors
      axiosRetry(client, {
        retries: 3,
        retryDelay: axiosRetry.exponentialDelay, // 1s, 2s, 4s
        retryCondition: (error) => {
          // Retry on network errors, timeouts, or 5xx server errors
          return axiosRetry.isNetworkOrIdempotentRequestError(error) ||
                 (error.response?.status >= 500 && error.response?.status < 600);
        },
        onRetry: (retryCount, error, requestConfig) => {
          console.log(`🔄 Retry attempt ${retryCount} for account resolution`);
          this.logger.warn(`Account resolution retry ${retryCount}: ${error.message}`);
        },
      });

      const response = await client.post(
        'https://api.bachs.io/v1/misc/resolve-account',
        {
          account_number: accountNumber,
          bank_code: bankCode,
        }
      );

      const data = response.data;

      console.log('🔍 Bachs account resolution response');
      console.log('├─ Lookup supported:', data.lookup_supported);
      console.log('├─ Resolved:', data.resolved);
      console.log('├─ Account name:', data.account_name);

      // Case 1: Lookup not supported for this bank (allow withdrawal with warning)
      if (data.lookup_supported === false) {
        this.logger.warn(
          `Bachs account resolution not supported for bank ${bankCode}. ` +
          'Withdrawal will proceed without verification.'
        );

        return {
          accountNumber,
          accountName: '', // Empty = unverified (not an error)
          bankCode,
          bankName: '',
        };
      }

      // Case 2: Account resolution failed - INVALID ACCOUNT (block withdrawal)
      if (data.resolved === false) {
        this.logger.error(
          `Account verification failed: ${data.message || 'Account not found'}`
        );

        throw new BadRequestException({
          message: data.message || 'Bank account could not be verified. Please check your account number and bank.',
          code: 'ACCOUNT_VERIFICATION_FAILED',
          details: {
            accountNumber,
            bankCode,
            reason: data.message || 'Account not found',
          },
        });
      }

      // Case 3: Success - account resolved
      this.logger.log(`✅ Account resolved: ${data.account_name}`);

      return {
        accountNumber,
        accountName: data.account_name || '',
        bankCode,
        bankName: data.bank_name || '',
      };

    } catch (error) {
      // Re-throw BadRequestException (validation failure) to block withdrawal
      if (error instanceof BadRequestException) {
        throw error;
      }

      // Handle axios errors with meaningful messages
      if (axios.isAxiosError(error)) {
        const status = error.response?.status;
        const errorData = error.response?.data || {};

        console.error('🔍 Bachs API error (after retries)');
        console.error('├─ Status:', status);
        console.error('├─ Error:', JSON.stringify(errorData, null, 2));

        // 400 Bad Request = invalid input format (block withdrawal)
        if (status === 400) {
          throw new BadRequestException({
            message: errorData.message || 'Invalid account details format. Please check your input.',
            code: 'INVALID_ACCOUNT_FORMAT',
            details: errorData,
          });
        }

        // 401/403 = authentication/authorization error (block withdrawal)
        if (status === 401 || status === 403) {
          this.logger.error('Bachs authentication failed - blocking withdrawal for security');
          throw new GatewayError(
            'Account verification service authentication failed. Please contact support.',
            'bachs',
            status,
            error
          );
        }

        // 404 = endpoint not found (service configuration issue - block withdrawal)
        if (status === 404) {
          this.logger.error('Bachs account resolution endpoint not found');
          throw new GatewayError(
            'Account verification service is misconfigured. Please contact support.',
            'bachs',
            status,
            error
          );
        }

        // 429 = rate limit (block withdrawal - should not happen with retries)
        if (status === 429) {
          this.logger.error('Bachs rate limit exceeded');
          throw new GatewayError(
            'Too many verification requests. Please wait a moment and try again.',
            'bachs',
            status,
            error
          );
        }

        // 500+ = server error (already retried 3 times - block withdrawal)
        if (status >= 500) {
          this.logger.error(`Bachs server error after ${3} retries: ${status}`);
          throw new GatewayError(
            'Account verification service is temporarily unavailable. Please try again in a few minutes.',
            'bachs',
            status,
            error
          );
        }

        // Network error (no response after 3 retries - block withdrawal)
        if (error.request && !error.response) {
          this.logger.error('Bachs network error after retries - cannot reach service');
          throw new GatewayError(
            'Cannot connect to account verification service. Please check your internet connection and try again.',
            'bachs',
            503,
            error
          );
        }
      }

      // Unknown error (block withdrawal for safety)
      this.logger.error('Unexpected account resolution error', error);
      throw new GatewayError(
        'Account verification failed due to an unexpected error. Please try again.',
        'bachs',
        500,
        error
      );
    }
  }
}
