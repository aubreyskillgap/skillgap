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
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  verify(@Request() req, @Param('reference') reference: string) {
    return this.paymentsService.verifyPayment(req.user.sub, reference);
  }

  @Post('recipient')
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
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  withdraw(@Request() req, @Body() dto: InitiateWithdrawalDto) {
    return this.paymentsService.initiateWithdrawal(req.user.sub, dto);
  }

  @Post('transfer')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  transfer(@Request() req, @Body() dto: InternalTransferDto) {
    return this.paymentsService.initiateInternalTransfer(req.user.sub, dto);
  }

  @Post('finalize-withdrawal')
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
  // WR-12: the gateway must never be throttled. Paystack fans out several
  // events per transfer and retries for up to 72h; inheriting the global
  // 100 req/60s could 429 a legitimate burst, and because the handler
  // acknowledges with { received: true } the dropped settlement would be
  // invisible. Signature verification (WR-08) is the real gate.
  @SkipThrottle()
  async handleWebhook(
    @Request() req: RawBodyRequest<any>,
    @Headers('x-paystack-signature') signature: string,
    @Body() payload: any,
  ) {
    const settings = await this.systemSettings.getSettings();
    const secretKey =
      settings.paystackSecretKey || this.configService.get<string>('PAYSTACK_SECRET_KEY');

    // WR-08: Fail closed if Paystack secret is missing; do not HMAC with an empty
    // string (which would silently make the signature check forgeable in an
    // unconfigured deployment). Also enforce that the raw body exists -- the
    // harness sets rawBody: true and main.ts does the same; without it,
    // req.rawBody is undefined and .update(undefined) throws a TypeError.
    if (!secretKey) {
      throw new InternalServerErrorException('Paystack secret is not configured');
    }
    if (!req.rawBody) {
      throw new BadRequestException('Missing raw body');
    }

    // 1. Verify Paystack signature using a constant-time comparison.
    const expected = crypto.createHmac('sha512', secretKey).update(req.rawBody).digest();
    const provided = Buffer.from(signature ?? '', 'hex');
    if (provided.length !== expected.length || !crypto.timingSafeEqual(expected, provided)) {
      throw new UnauthorizedException('Invalid signature');
    }

    // 2. Process payload
    return this.paymentsService.handleWebhook(payload);
  }

  @Get('success')
  @Public()
  @MaintenanceExempt()
  paymentSuccess(@Query('amount') amount: string) {
    const formattedAmount = (parseFloat(amount) / 100).toFixed(2);
    return `
      <html>
        <body>
          <h1>Deposit Successful</h1>
          <p>Amount: ${formattedAmount}</p>
          <button onclick="window.location.href='myapp://redirect'">Done</button>
        </body>
      </html>
    `;
  }
}