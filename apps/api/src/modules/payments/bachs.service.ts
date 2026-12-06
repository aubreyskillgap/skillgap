import { Injectable, Logger, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Bachs, webhooks } from '@bachs/sdk';
import { SystemSettingsService } from '../system-settings/system-settings.service';

/**
 * Bachs Payment Gateway Service
 * 
 * Wraps the official Bachs SDK (@bachs/sdk v1.0.0) for Skillgap's payment operations.
 * Replaces the previous Paystack integration with Bachs' hosted checkout,
 * webhook-verified settlements, and payout capabilities.
 * 
 * Key differences from Paystack:
 * - Checkout Sessions (not initialize/verify)
 * - HMAC-SHA256 webhook signatures (not SHA512)
 * - Multi-currency support (NGN, USD, GBP, etc.)
 * - Payout destinations (not transfer recipients)
 * 
 * @see https://github.com/bachsdev/bachs-node
 */
@Injectable()
export class BachsService {
  private readonly logger = new Logger(BachsService.name);
  private client: Bachs | null = null;

  constructor(
    private readonly config: ConfigService,
    private readonly systemSettings: SystemSettingsService,
  ) {}

  /**
   * Get or create a Bachs client instance.
   * 
   * The client is lazy-initialized and cached. API key and environment come from:
   * 1. SystemSettings DB (bachsSecretKey) - takes precedence
   * 2. Environment variables (BACHS_SECRET_KEY) - fallback
   * 
   * sk_sandbox_ keys automatically use https://sandbox-api.bachs.io
   * sk_live_ keys automatically use https://api.bachs.io
   */
  private async getBachsClient(): Promise<Bachs> {
    if (this.client) return this.client;

    const settings = await this.systemSettings.getSettings();
    
    // Priority: DB settings > environment variables
    const apiKey = 
      settings.bachsSecretKey || 
      this.config.get<string>('BACHS_SECRET_KEY');

    if (!apiKey) {
      throw new InternalServerErrorException(
        'Bachs API key is not configured. Set BACHS_SECRET_KEY in environment or configure in System Settings.'
      );
    }

    // Environment auto-detected from key prefix (sk_sandbox_ or sk_live_)
    // Override available via bachsEnvironment DB field if needed
    const environment = settings.bachsEnvironment || this.config.get<string>('BACHS_ENVIRONMENT');

    this.client = new Bachs({ 
      apiKey,
      environment: (environment === 'live' ? 'production' : environment) as 'sandbox' | 'production',
    });

    this.logger.log(
      'Bachs client initialized',
    );

    return this.client;
  }

  /**
   * Get configuration values for Bachs operations.
   * Used by controllers and other services.
   * 
   * Note: Bachs only uses secret keys - no public keys exist.
   */
  async getConfig() {
    const settings = await this.systemSettings.getSettings();
    
    return {
      secretKey: settings.bachsSecretKey || this.config.get<string>('BACHS_SECRET_KEY'),
      webhookSecret: settings.bachsWebhookSecret || this.config.get<string>('BACHS_WEBHOOK_SECRET'),
      environment: settings.bachsEnvironment || this.config.get<string>('BACHS_ENVIRONMENT') || 'sandbox',
      supportedCurrencies: settings.supportedCurrencies?.length 
        ? settings.supportedCurrencies 
        : (this.config.get<string>('BACHS_SUPPORTED_CURRENCIES') || 'NGN').split(','),
    };
  }

  /**
   * Get configuration values synchronously (for webhook verification).
   * Reads from ConfigService only (no DB access) to avoid async calls.
   */
  getConfigSync() {
    return {
      secretKey: this.config.get<string>('BACHS_SECRET_KEY'),
      webhookSecret: this.config.get<string>('BACHS_WEBHOOK_SECRET'),
      environment: this.config.get<string>('BACHS_ENVIRONMENT') || 'sandbox',
    };
  }

  /**
   * Verify a webhook signature using HMAC-SHA256.
   * 
   * Bachs signs webhooks with X-Bachs-Signature-V2 (preferred) or legacy
   * X-Bachs-Timestamp + X-Bachs-Signature. The SDK handles both formats.
   * 
   * @param rawBody - Raw request body (Buffer or string) BEFORE JSON parsing
   * @param headers - Request headers object or Headers instance
   * @param webhookSecret - Signing secret (whsec_...) from Bachs dashboard
   * @returns Verified event envelope with event_type, data, etc.
   * @throws BachsWebhookError if signature is invalid or malformed
   */
  async verifyWebhook(
    rawBody: Buffer | string,
    headers: Record<string, string | string[] | undefined> | Headers,
    webhookSecret?: string,
  ) {
    const config = await this.getConfig();
    const secret = webhookSecret || config.webhookSecret;

    if (!secret) {
      throw new InternalServerErrorException(
        'Bachs webhook secret is not configured. Set BACHS_WEBHOOK_SECRET or configure in System Settings.'
      );
    }

    try {
      // webhooks.constructEvent validates signature and returns typed event
      const event = webhooks.constructEvent(rawBody, headers, secret, {
        toleranceSeconds: 300, // 5 minutes (default)
      });

      this.logger.debug(
        `Webhook verified: type=${event.event_type} id=${event.id}`,
      );

      return event;
    } catch (error) {
      this.logger.error('Webhook signature verification failed', error);
      throw error;
    }
  }

  /**
   * Access the underlying Bachs SDK client for custom operations.
   * 
   * Use this for operations not yet wrapped by this service, such as:
   * - Products: bachs.products.create(), get(), list()
   * - Subscriptions: bachs.subscriptions.get(), cancel()
   * - Customer Portal: bachs.customerPortal.createSession(customerId)
   * 
   * @example
   * const bachs = await bachsService.getClient();
   * const product = await bachs.products.create({ name: 'Pro', price: { currency: 'USD', amount: '29.00' } });
   */
  async getClient(): Promise<Bachs> {
    return this.getBachsClient();
  }
}
