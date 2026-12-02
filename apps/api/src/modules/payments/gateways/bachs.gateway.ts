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
   * Get or create a reusable "Wallet Deposit" product for dynamic amounts.
   * Bachs requires products to be pre-created, so we create one generic product
   * with custom pricing that can handle any deposit amount.
   */
  private async getOrCreateWalletProduct(client: any): Promise<string> {
    try {
      // Try to list existing products to find our wallet deposit product
      const products = await client.products.list({ limit: 100 });
      const walletProduct = products.data?.find((p: any) => 
        p.name === 'Wallet Deposit' || p.metadata?.type === 'wallet_deposit'
      );

      if (walletProduct) {
        return walletProduct.id;
      }

      // Create a new generic wallet deposit product with custom pricing
      const product = await client.products.create({
        name: 'Wallet Deposit',
        price_type: 'custom', // Allows customer to set amount at checkout
        metadata: { type: 'wallet_deposit' },
      }, { idempotencyKey: 'wallet-deposit-product-creation' });

      this.logger.log(`Created reusable Wallet Deposit product: ${product.id}`);
      return product.id;
    } catch (error) {
      this.logger.error('Failed to get/create wallet product', error);
      throw error;
    }
  }

  /**
   * Initialize deposit via Bachs Checkout Session
   */
  async initializeDeposit(params: InitializeDepositParams): Promise<DepositResponse> {
    try {
      const client = await this.bachsService.getClient();

      // Get or create the reusable wallet deposit product
      const productId = await this.getOrCreateWalletProduct(client);

      const amountInKobo = Math.round(params.amount * 100).toString();

      const session = await client.checkoutSessions.create({
        product_cart: [
          {
            product_id: productId,
            quantity: 1,
            amount: amountInKobo, // Override with actual deposit amount
          },
        ],
        customer: {
          email: params.email,
          name: params.name || params.email.split('@')[0],
        },
        success_url: params.successUrl,
        cancel_url: params.cancelUrl || params.successUrl,
        metadata: {
          user_id: params.userId,
          deposit_type: 'wallet',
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

      const amount = session.amount ? parseFloat(session.amount) / 100 : 0;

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
    try {
      const client = await this.bachsService.getClient();
      const amountInKobo = Math.round(params.amount * 100).toString();

      const destination = await client.payoutDestinations.create({
        currency: params.currency || 'NGN',
        label: `Bank Account ${params.bankCode}`,
        type: 'bank_account',
        bank_code: params.bankCode,
        account_number: params.accountNumber,
        account_name: params.accountName,
      });

      const payout = await client.payouts.create({
        destination: destination.id,
        amount: amountInKobo,
        reference: params.reference,
        metadata: { user_id: params.userId, bank_name: params.bankName },
      });

      this.logger.log(`Bachs payout created: ${payout.id}`);

      return {
        reference: payout.id,
        payoutId: payout.id,
        status: payout.status === 'completed' ? 'success' : 'pending',
        gatewayResponse: payout,
      };
    } catch (error) {
      this.logger.error('Bachs payout creation failed', error);
      throw new GatewayError(error.message || 'Failed to create Bachs payout', 'bachs', error.status, error);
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

      const amount = payout.amount ? parseFloat(payout.amount) / 100 : 0;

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
   * Resolve bank account details
   * Note: Bachs SDK doesn't have account resolution - returns placeholder
   */
  async resolveAccount(accountNumber: string, bankCode: string): Promise<AccountDetails> {
    this.logger.warn('Bachs SDK does not support account resolution');
    return { accountNumber, accountName: '', bankCode, bankName: '' };
  }
}
