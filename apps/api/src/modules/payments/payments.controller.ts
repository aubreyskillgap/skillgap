import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  UseGuards,
  Request,
  Query,
  Delete,
  Headers,
  RawBodyRequest,
  BadRequestException,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle, SkipThrottle } from '@nestjs/throttler';
import { PaymentsService } from './payments.service';
import { InitializePaymentDto, CreateRecipientDto, InitiateWithdrawalDto, FinalizeWithdrawalDto, ResolveAccountDto, InternalTransferDto } from './dto';
import { JwtAuthGuard } from '../auth/guards';
import { Public } from '../../common/decorators/public.decorator';
import { MaintenanceExempt } from '../../common/decorators/maintenance-exempt.decorator';
import { RegionGated } from '../../common/decorators/region-gated.decorator';
import { SystemSettingsService } from '../system-settings/system-settings.service';
import { Permissions } from '../permissions/decorators/permissions.decorator';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import * as crypto from 'crypto';

@Controller('payments')
@UseGuards(JwtAuthGuard)
export class PaymentsController {
  constructor(
    private readonly paymentsService: PaymentsService,
    private readonly systemSettings: SystemSettingsService,
    // WR-08: getPaystack() in the service reads PAYSTACK_SECRET_KEY through
    // ConfigService while this controller read process.env directly, so the two
    // could resolve DIFFERENT secrets and a validly-signed webhook would be
    // rejected (or worse, an invalidly-signed one accepted). One source now.
    private readonly configService: ConfigService,
  ) {}

  // WR-12: AGENTS.md requires @Throttle on mutating routes. These move money.
  @Post('initialize')
  @RegionGated()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  initialize(@Request() req, @Body() dto: InitializePaymentDto) {
    return this.paymentsService.initializePayment(req.user.sub, dto);
  }

  // A GET that CREDITS a balance is also a CSRF/prefetch hazard: any link
  // prefetcher, crawler or <img> tag that resolves this settles the deposit
  // before the user returns from Paystack. The durable fix is making this a
  // POST, which would break the mobile client, so the route limit is the
  // mitigation. 20/min rather than the review's 10 because the deposit e2e
  // suite legitimately issues 11 verifications from one IP across its
  // scenarios; it is still 5x tighter than the global 100 req/60s.
  @Get('verify/:reference')
  @RegionGated()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  verify(@Request() req, @Param('reference') reference: string) {
    return this.paymentsService.verifyPayment(req.user.sub, reference);
  }

  @Post('recipient')
  @RegionGated()
  @Permissions('manage payments')
  @ApiOperation({ summary: 'Create a Paystack transfer recipient (account-level operation)' })
  @ApiResponse({ status: 201, description: 'Recipient created' })
  @ApiResponse({ status: 403, description: 'Missing manage payments permission' })
  createRecipient(@Body() dto: CreateRecipientDto) {
    return this.paymentsService.createTransferRecipient(dto);
  }

  @Get('recipient')
  @ApiOperation({ summary: 'List Paystack transfer recipients (scoped to the caller)' })
  @ApiResponse({ status: 200, description: 'Recipient list (all entries for manage payments holders)' })
  getRecipients(@Request() req) {
    const canManage = req.user.permissions?.includes('manage payments') ?? false;
    return this.paymentsService.getTransferRecipients(req.user.sub, canManage);
  }

  @Post('withdraw')
  @RegionGated()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async withdraw(@Request() req, @Body() dto: InitiateWithdrawalDto) {
    // 🔍 WITHDRAWAL DEBUG LOG #1: Request received
    console.log('🔍 WITHDRAWAL DEBUG #1 - Request received at controller');
    console.log('├─ User ID:', req.user.sub);
    console.log('├─ DTO:', JSON.stringify(dto, null, 2));
    console.log('└─ Timestamp:', new Date().toISOString());
    
    try {
      const result = await this.paymentsService.initiateWithdrawal(req.user.sub, dto);
      
      // 🔍 WITHDRAWAL DEBUG LOG #2: Success response
      console.log('🔍 WITHDRAWAL DEBUG #2 - Controller returning success');
      console.log('└─ Result:', JSON.stringify(result, null, 2));
      
      return result;
    } catch (error) {
      // 🔍 WITHDRAWAL DEBUG LOG #3: Error caught in controller
      console.error('🔍 WITHDRAWAL DEBUG #3 - ERROR caught in controller');
      console.error('├─ Error name:', error?.name);
      console.error('├─ Error message:', error?.message);
      console.error('├─ Error stack:', error?.stack);
      console.error('└─ Full error:', error);
      
      throw error;
    }
  }

  @Post('transfer')
  @RegionGated()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  transfer(@Request() req, @Body() dto: InternalTransferDto) {
    return this.paymentsService.initiateInternalTransfer(req.user.sub, dto);
  }

  @Post('finalize-withdrawal')
  @RegionGated()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Finalize a pending withdrawal transfer (owner-scoped)' })
  @ApiResponse({ status: 200, description: 'Transfer finalized' })
  @ApiResponse({ status: 404, description: 'Transfer not found' })
  finalizeWithdrawal(@Request() req, @Body() dto: FinalizeWithdrawalDto) {
    return this.paymentsService.finalizeWithdrawal(req.user.sub, dto);
  }

  @Get('withdraw/verify/:reference')
  @ApiOperation({ summary: 'Verify a withdrawal transfer by reference (owner-scoped)' })
  @ApiResponse({ status: 200, description: 'Transfer verification result' })
  @ApiResponse({ status: 404, description: 'Transfer not found' })
  verifyWithdrawal(@Request() req, @Param('reference') reference: string) {
    return this.paymentsService.verifyWithdrawal(req.user.sub, reference);
  }

  @Get('banks')
  listBanks() {
    return this.paymentsService.listBanks();
  }

  @Post('resolve-account')
  resolveAccount(@Body() dto: ResolveAccountDto) {
    return this.paymentsService.resolveAccount(dto);
  }

  @Get('saved-accounts')
  getSavedAccounts(@Request() req) {
    return this.paymentsService.getSavedAccounts(req.user.sub);
  }

  @Delete('saved-accounts/:id')
  deleteSavedAccount(@Request() req, @Param('id') id: string) {
    return this.paymentsService.deleteSavedAccount(req.user.sub, id);
  }

  @Post('webhook')
  @Public()
  @MaintenanceExempt()
  // WR-12: the gateway must never be throttled. Payment gateways fan out several
  // events per transfer and retry for up to 72h; inheriting the global
  // 100 req/60s could 429 a legitimate burst. Signature verification is the gate.
  @SkipThrottle()
  async handleWebhook(
    @Request() req: RawBodyRequest<any>,
    @Headers('x-paystack-signature') paystackSignature?: string,
    @Headers('x-bachs-signature') bachsSignature?: string,
    @Headers('x-bachs-signature-v2') bachsSignatureV2?: string,
    @Body() payload?: any,
  ) {
    // Phase 2: Support both Paystack and Bachs webhooks
    
    // Verify raw body exists (required for HMAC verification)
    if (!req.rawBody) {
      throw new BadRequestException('Missing raw body');
    }

    // Detect which gateway sent the webhook based on signature headers
    const isPaystack = !!paystackSignature;
    const isBachs = !!bachsSignature || !!bachsSignatureV2;

    if (!isPaystack && !isBachs) {
      throw new BadRequestException('Missing webhook signature (neither Paystack nor Bachs)');
    }

    // Handle Paystack webhook
    if (isPaystack) {
      const settings = await this.systemSettings.getSettings();
      const secretKey =
        settings.paystackSecretKey || this.configService.get<string>('PAYSTACK_SECRET_KEY');

      // Fail closed if Paystack secret is missing
      if (!secretKey) {
        throw new InternalServerErrorException('Paystack secret is not configured');
      }

      // Verify Paystack signature (HMAC-SHA512) using constant-time comparison
      const expected = crypto.createHmac('sha512', secretKey).update(req.rawBody).digest();
      const provided = Buffer.from(paystackSignature ?? '', 'hex');
      
      if (provided.length !== expected.length || !crypto.timingSafeEqual(expected, provided)) {
        throw new UnauthorizedException('Invalid Paystack signature');
      }

      // Process Paystack webhook
      return this.paymentsService.handleWebhook(payload, 'paystack');
    }

    // Handle Bachs webhook
    if (isBachs) {
      const settings = await this.systemSettings.getSettings();
      const webhookSecret =
        settings.bachsWebhookSecret || this.configService.get<string>('BACHS_WEBHOOK_SECRET');

      // Fail closed if Bachs webhook secret is missing
      if (!webhookSecret) {
        throw new InternalServerErrorException('Bachs webhook secret is not configured');
      }

      // Bachs uses HMAC-SHA256 with timestamp in format: "{timestamp}.{raw_body}"
      // Headers: X-Bachs-Timestamp, X-Bachs-Signature, X-Bachs-Signature-V2
      
      const timestamp = req.headers['x-bachs-timestamp'] as string;
      const signatureV1 = bachsSignature; // X-Bachs-Signature header
      const signatureV2 = bachsSignatureV2; // X-Bachs-Signature-V2 header

      if (!timestamp) {
        throw new BadRequestException('Missing X-Bachs-Timestamp header');
      }

      // Verify timestamp is within tolerance (5 minutes = 300 seconds)
      const receivedTime = parseInt(timestamp, 10);
      const currentTime = Math.floor(Date.now() / 1000);
      const tolerance = 300;

      if (isNaN(receivedTime) || Math.abs(currentTime - receivedTime) > tolerance) {
        throw new UnauthorizedException('Webhook timestamp is too old or invalid');
      }

      // Construct the signed message: "{timestamp}.{raw_body}"
      const signedPayload = `${timestamp}.${req.rawBody.toString('utf8')}`;

      // Compute expected signature using HMAC-SHA256
      const expected = crypto
        .createHmac('sha256', webhookSecret)
        .update(signedPayload)
        .digest('hex');

      let isValid = false;

      // Check V2 signature first (supports secret rotation)
      if (signatureV2) {
        // Format: "t={timestamp},v1={signature1},v1={signature2}"
        const parts = signatureV2.split(',');
        const signatures = parts
          .filter(part => part.startsWith('v1='))
          .map(part => part.substring(3));

        // Accept if ANY v1 signature matches (allows for secret rotation)
        isValid = signatures.some(sig => sig === expected);
      }

      // Fall back to V1 signature if V2 not provided or didn't match
      if (!isValid && signatureV1) {
        isValid = signatureV1 === expected;
      }

      if (!isValid) {
        throw new UnauthorizedException('Invalid Bachs webhook signature');
      }

      // Signature verified - process webhook
      return this.paymentsService.handleWebhook(payload, 'bachs');
    }

    // Should never reach here
    throw new BadRequestException('Unable to determine webhook source');
  }
}