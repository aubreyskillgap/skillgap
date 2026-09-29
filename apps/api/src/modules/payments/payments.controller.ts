import { Controller, Post, Get, Body, Param, UseGuards, Request, Query, Delete, Headers, RawBodyRequest } from '@nestjs/common';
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
  constructor(private readonly paymentsService: PaymentsService, private readonly systemSettings: SystemSettingsService) {}

  @Post('initialize')
  initialize(@Request() req, @Body() dto: InitializePaymentDto) {
    return this.paymentsService.initializePayment(req.user.sub, dto);
  }

  @Get('verify/:reference')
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
  withdraw(@Request() req, @Body() dto: InitiateWithdrawalDto) {
    return this.paymentsService.initiateWithdrawal(req.user.sub, dto);
  }

  @Post('transfer')
  transfer(@Request() req, @Body() dto: InternalTransferDto) {
    return this.paymentsService.initiateInternalTransfer(req.user.sub, dto);
  }

  @Post('finalize-withdrawal')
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
  async handleWebhook(
    @Request() req: RawBodyRequest<any>,
    @Headers('x-paystack-signature') signature: string,
    @Body() payload: any
  ) {
    const settings = await this.systemSettings.getSettings();
    const secretKey = settings.paystackSecretKey || process.env.PAYSTACK_SECRET_KEY || '';

    // 1. Verify Paystack signature
    const hash = crypto
      .createHmac('sha512', secretKey)
      .update(req.rawBody)
      .digest('hex');

    if (hash !== signature) {
      return { status: 'invalid signature' };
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
