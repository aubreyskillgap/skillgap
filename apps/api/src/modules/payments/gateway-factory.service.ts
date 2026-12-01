/**
 * Phase 2: Gateway Factory Service
 * 
 * Selects the active payment gateway based on SystemSettings.paymentGateway feature flag.
 * Routes all payment operations through the correct gateway implementation.
 * 
 * This is the central routing mechanism for the Paystack → Bachs migration.
 */

import { Injectable, Logger, InternalServerErrorException } from '@nestjs/common';
import { SystemSettingsService } from '../system-settings/system-settings.service';
import { PaymentGateway } from './interfaces/payment-gateway.interface';
import { BachsGateway } from './gateways/bachs.gateway';
import { PaystackGateway } from './gateways/paystack.gateway';

export type GatewayName = 'paystack' | 'bachs';

@Injectable()
export class GatewayFactoryService {
  private readonly logger = new Logger(GatewayFactoryService.name);

  constructor(
    private readonly systemSettings: SystemSettingsService,
    private readonly bachsGateway: BachsGateway,
    private readonly paystackGateway: PaystackGateway,
  ) {}

  /**
   * Get the currently active payment gateway based on feature flag.
   * 
   * Reads SystemSettings.paymentGateway and returns the corresponding gateway instance.
   * Falls back to Paystack if the flag is not set (default for safety).
   * 
   * @returns Active gateway implementation (Bachs or Paystack)
   */
  async getActiveGateway(): Promise<PaymentGateway> {
    const settings = await this.systemSettings.getSettings();
    const gatewayName = settings.paymentGateway || 'paystack';

    return this.getGateway(gatewayName as GatewayName);
  }

  /**
   * Get a specific gateway by name.
   * 
   * Useful for:
   * - Testing specific gateway implementations
   * - Admin endpoints that need to test Bachs before switching
   * - Webhook handlers that know which gateway sent the event
   * 
   * @param name - Gateway name ('paystack' or 'bachs')
   * @returns Gateway implementation
   */
  getGateway(name: GatewayName): PaymentGateway {
    this.logger.log(`Using payment gateway: ${name}`);

    if (name === 'bachs') {
      return this.bachsGateway;
    }

    if (name === 'paystack') {
      return this.paystackGateway;
    }

    throw new InternalServerErrorException(`Unknown payment gateway: ${name}`);
  }

  /**
   * Get the current active gateway name from settings.
   * 
   * Useful for logging, analytics, and conditional logic.
   * 
   * @returns 'paystack' or 'bachs'
   */
  async getActiveGatewayName(): Promise<GatewayName> {
    const settings = await this.systemSettings.getSettings();
    return (settings.paymentGateway as GatewayName) || 'paystack';
  }

  /**
   * Check if a specific gateway is currently active.
   * 
   * @param name - Gateway name to check
   * @returns true if the gateway is active
   */
  async isGatewayActive(name: GatewayName): Promise<boolean> {
    const activeGateway = await this.getActiveGatewayName();
    return activeGateway === name;
  }

  /**
   * Log gateway usage for analytics and debugging.
   * 
   * Call this at the start of each payment operation to track
   * which gateway is being used.
   */
  async logGatewayUsage(operation: string): Promise<void> {
    const gatewayName = await this.getActiveGatewayName();
    this.logger.log(`Payment operation: ${operation} via ${gatewayName}`);
  }
}
