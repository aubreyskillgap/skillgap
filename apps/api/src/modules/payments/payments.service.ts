import {
  Injectable,
  InternalServerErrorException,
  BadRequestException,
  ConflictException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@skillgap/prisma';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { MailService } from '../mail/mail.service';
import { formatCurrency } from '../../common/utils/currency';
import { InitializePaymentDto, InternalTransferDto } from './dto';
import { SystemSettingsService } from '../system-settings/system-settings.service';
import { Cron, CronExpression } from '@nestjs/schedule';
import * as crypto from 'crypto';
// Phase 2: Gateway abstraction
import { GatewayFactoryService } from './gateway-factory.service';
import { GatewayError } from './interfaces/payment-gateway.interface';

/**
 * WR-02: a Paystack transfer response that is not 2xx. Only a 4xx is a *confirmed*
 * rejection (the transfer was refused and did not happen). A 5xx is
 * INDETERMINATE — Paystack may have accepted and queued the transfer before its
 * own failure — so the debit must not be refunded, or a later `transfer.success`
 * becomes an unbacked credit.
 */
class GatewayRejectionError extends BadRequestException {
  constructor(
    message: string,
    readonly indeterminate: boolean,
  ) {
    super(message);
  }
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private config: ConfigService,
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
    private mailService: MailService,
    private systemSettings: SystemSettingsService,
    // Phase 2: Gateway routing
    private gatewayFactory: GatewayFactoryService,
  ) {}

  private async getPaystack() {
    const settings = await this.systemSettings.getSettings();
    return {
      secretKey:
        settings.paystackSecretKey ||
        this.config.get<string>('PAYSTACK_SECRET_KEY'),
      callbackUrl:
        settings.paystackCallbackUrl ||
        this.config.get<string>('PAYSTACK_CALLBACK_URL') ||
        'https://skillgap.co/payment-callback',
    };
  }

  async initializePayment(userId: string, dto: InitializePaymentDto) {
    const { email, amount } = dto;

    // Check deposit limits
    const settings = await this.systemSettings.getSettings();
    if (amount < settings.minDeposit) {
      throw new BadRequestException(
        `Minimum deposit amount is ${formatCurrency(settings.minDeposit)}`,
      );
    }
    if (amount > settings.maxDeposit) {
      throw new BadRequestException(
        `Maximum deposit amount is ${formatCurrency(settings.maxDeposit)}`,
      );
    }

    try {
      // Phase 2: Route through active gateway (Bachs or Paystack)
      const gateway = await this.gatewayFactory.getActiveGateway();
      await this.gatewayFactory.logGatewayUsage('initializePayment');

      // Get callback URL (from SystemSettings or fallback)
      const callbackUrl =
        settings.paystackCallbackUrl ||
        this.config.get<string>('PAYSTACK_CALLBACK_URL') ||
        'https://skillgap.co/payment-callback';

      // Initialize deposit via selected gateway
      const result = await gateway.initializeDeposit({
        userId,
        email,
        amount,
        successUrl: callbackUrl,
        cancelUrl: callbackUrl,
        metadata: {
          user_id: userId,
          deposit_type: 'wallet',
        },
      });

      this.logger.log(
        `Payment initialized via ${gateway.name}: reference=${result.reference}`,
      );

      // Record the initialized transaction in the DB
      await this.prisma.transaction.create({
        data: {
          senderId: userId,
          receiverId: userId, // For a deposit, sender and receiver is the same user
          amount,
          type: 'deposit',
          status: 'pending',
          reference: result.reference,
          paymentReference: result.reference, // idempotency key (D-07 revised, C3-01)
        },
      });

      // Return gateway response in Paystack-compatible format
      return {
        status: true,
        message: 'Payment initialized',
        data: {
          authorization_url: result.authorizationUrl,
          access_code: result.accessCode,
          reference: result.reference,
        },
      };
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      if (error instanceof GatewayError) {
        this.logger.error(`Gateway error (${error.gateway}): ${error.message}`);
        throw new BadRequestException(error.message);
      }
      throw new InternalServerErrorException(
        'An error occurred during payment initialization',
      );
    }
  }

  async verifyPayment(userId: string, reference: string) {
    try {
      return await this.settleDeposit(userId, reference);
    } catch (error) {
      // WR-02: an amount mismatch is a deliberate, informative 409 -- it must
      // reach the caller rather than be flattened into a generic 500, or the
      // ledger/gateway desync becomes invisible and unreportable.
      if (
        error instanceof BadRequestException ||
        error instanceof NotFoundException ||
        error instanceof ConflictException
      ) {
        throw error;
      }
      throw new InternalServerErrorException(
        'An error occurred during payment verification',
      );
    }
  }

  /**
   * Owner-resolved, atomic, idempotent deposit settlement (FIX-02, D-06/D-09/D-11, C3-01).
   *
   * `paymentReference` is the primary idempotency key; `reference` is consulted only as a
   * backward-compatible fallback for rows written before the 01-04 backfill. The settled row
   * is always resolved first with a deterministic order so a duplicate `reference` whose
   * `paymentReference` was repaired to NULL can never be re-claimed while a settled sibling
   * exists. The credited owner is always the matched transaction's senderId — never the caller.
   *
   * WR-01: ownership is part of BOTH queries, not a check applied to the chosen row afterwards.
   * `paymentReference` is globally unique while `reference` is not, so a foreign row can own
   * `paymentReference = reference` while the caller's own legitimate row matches only on
   * `reference` (its key nulled by the backfill repair, or it predates the backfill). Sorting
   * by [timestamp asc, id asc] then let the foreign row win the findFirst, and the
   * after-the-fact ownership check turned that into a permanent 404 — the caller's money stayed
   * pending and settleDeposit could never be reached again. Fails closed, so not a theft
   * vector, but a permanent denial of settlement.
   */
  async settleDeposit(userId: string, reference: string) {
    // 1. ONE atomic read of every candidate row, then settled-wins priority applied
    //    in-process.
    //
    //    This used to be two queries -- "find the settled row", then "find the
    //    pending row" -- and that pair had a window between them. A concurrent
    //    verifier could settle the row after our settled-read missed and before our
    //    pending-read ran, so we observed "not settled" and then "not pending" and
    //    answered 404 Transaction not found for a deposit that was, at that very
    //    moment, sitting credited in the user's balance. The caller retried through
    //    a real 404 while the money was already banked.
    //
    //    A single read closes the window: any interleaving is either fully before
    //    the read (we see the settled row) or fully after it (we see the pending row
    //    and lose the guarded updateMany below, which is the intended serialization
    //    point). Selection stays deterministic -- oldest row first, settled preferred
    //    over pending -- so the duplicate-row repair scenarios (C3-01) keep resolving
    //    to the same winner instead of depending on statement ordering.
    const candidates = await this.prisma.transaction.findMany({
      where: {
        type: 'deposit',
        senderId: userId, // WR-01: a foreign row must never be selected at all.
        OR: [{ paymentReference: reference }, { reference }],
      },
      orderBy: [{ timestamp: 'asc' }, { id: 'asc' }],
    });

    // Idempotent repeat of an already-successful deposit: 200, original amount, no re-credit (D-09).
    const settled = candidates.find(
      (row) => row.status === 'success' || row.status === 'successful',
    );
    if (settled) {
      return {
        status: 'success',
        message: 'Payment already verified',
        amount: settled.amount,
      };
    }

    // 2. Claimable pending row. The fixed orderBy guarantees concurrent callers resolve
    //    to the SAME row id, so the guarded transition below is the single serialization point.
    const txn = candidates.find((row) => row.status === 'pending');

    if (!txn) throw new NotFoundException('Transaction not found');

    // 3. External verification OUTSIDE any DB transaction.
    // Phase 2: Route through active gateway (Bachs or Paystack)
    const gateway = await this.gatewayFactory.getActiveGateway();

    let verificationResult;
    try {
      verificationResult = await gateway.verifyDeposit(reference);
    } catch (error) {
      if (error instanceof GatewayError) {
        this.logger.error(
          `Gateway verification failed (${error.gateway}): ${error.message}`,
        );
        throw new BadRequestException(
          error.message || 'Error verifying payment',
        );
      }
      throw new BadRequestException('Error verifying payment');
    }

    if (verificationResult.status !== 'success') {
      // Non-success gateway status → nothing credited.
      return {
        status: verificationResult.status,
        message: 'Payment not successful',
        amount: verificationResult.amount,
      };
    }

    // WR-02: the gateway figure and the recorded figure must agree before any
    // balance moves. `txn.amount` is what the ledger records, what history
    // displays, and what a later refund would reverse; crediting the gateway's
    // number instead left User.balance permanently desynchronised from the
    // transaction ledger with no reconciliation job to repair it.
    //
    // The comparison runs in Decimal to avoid float rounding issues.
    const ledgerAmount = new Prisma.Decimal(txn.amount);
    const gatewayAmount = new Prisma.Decimal(verificationResult.amount);

    if (!gatewayAmount.equals(ledgerAmount)) {
      throw new ConflictException(
        `Amount mismatch for ${reference}: ledger ${txn.amount}, gateway ${verificationResult.amount}`,
      );
    }

    const creditedAmount = ledgerAmount.toNumber();

    // 4. Atomic guarded transition + owner credit in ONE transaction (D-06).
    const credited = await this.prisma.$transaction(
      async (tx) => {
        const { count } = await tx.transaction.updateMany({
          where: { id: txn.id, status: 'pending' },
          data: { status: 'success' },
        });

        if (count !== 1) return false; // someone else already claimed it

        await tx.user.update({
          where: { id: txn.senderId }, // OWNER (from the matched txn), never the caller
          data: { balance: { increment: creditedAmount } },
        });

        return true;
      },
      { timeout: 15000 },
    );

    if (!credited) {
      return {
        status: 'success',
        message: 'Payment already verified',
        amount: txn.amount,
      };
    }

    // 5. Side effects AFTER commit (never inside $transaction).
    await this.notificationsService.create(txn.senderId, {
      header: 'Deposit credited',
      info: `Your deposit of ${formatCurrency(creditedAmount)} has been credited.`,
      type: 'transactiondeposit',
      transactionId: txn.id,
    });

    return {
      status: 'success',
      message: 'Payment verified and balance updated',
      amount: creditedAmount,
    };
  }

  async createTransferRecipient(dto: any) {
    try {
      const paystack = await this.getPaystack();
      const response = await fetch(
        'https://api.paystack.co/transferrecipient',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${paystack.secretKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            type: 'nuban',
            name: dto.name,
            account_number: dto.account_number,
            bank_code: dto.bank_code,
            currency: 'NGN',
          }),
        },
      );
      const data = await response.json();
      // CR-06: log the gateway status and the returned recipient code only —
      // never the recipient's account_number / account_name / bank_name.
      this.logger.log(
        `Paystack create recipient: status=${data?.status} code=${data?.data?.recipient_code ?? 'n/a'}`,
      );
      if (!response.ok) throw new BadRequestException(data.message);
      return data;
    } catch (error) {
      throw error instanceof BadRequestException
        ? error
        : new InternalServerErrorException('Error creating recipient');
    }
  }

  async getTransferRecipients(userId: string, canManage: boolean) {
    try {
      const paystack = await this.getPaystack();
      const response = await fetch(
        'https://api.paystack.co/transferrecipient',
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${paystack.secretKey}` },
        },
      );
      const data = await response.json();
      this.logger.log(`Paystack list recipients: status=${data?.status}`);
      if (!response.ok) throw new BadRequestException(data.message);

      // D-13: a caller without `manage payments` sees only recipients tied to their own
      // saved BankAccount rows. The response shape is unchanged — only `data` is filtered.
      if (canManage) return data;
      const mine = await this.prisma.bankAccount.findMany({
        where: { userId },
        select: { recipientCode: true },
      });
      const codes = new Set(mine.map((account) => account.recipientCode));
      return {
        ...data,
        data: (data.data ?? []).filter((r: any) => codes.has(r.recipient_code)),
      };
    } catch (error) {
      throw error instanceof BadRequestException
        ? error
        : new InternalServerErrorException('Error fetching recipients');
    }
  }

  async listBanks() {
    try {
      // Phase 2: Route through active gateway
      const gateway = await this.gatewayFactory.getActiveGateway();
      const banks = await gateway.listBanks();

      return banks;
    } catch (error) {
      if (error instanceof GatewayError) {
        throw new BadRequestException(error.message);
      }
      throw error instanceof BadRequestException
        ? error
        : new InternalServerErrorException('Error fetching banks');
    }
  }

  async resolveAccount(dto: any) {
    try {
      // Phase 2: Route through active gateway
      const gateway = await this.gatewayFactory.getActiveGateway();
      const account = await gateway.resolveAccount(
        dto.accountNumber,
        dto.bankCode,
      );

      // If account name is empty, it means resolution was unsupported or unavailable
      if (!account.accountName) {
        this.logger.warn(
          `Account resolution unavailable for ${dto.accountNumber} at bank ${dto.bankCode}. ` +
            'User should provide account name manually.',
        );

        return {
          account_number: account.accountNumber || '',
          account_name: '', // Empty indicates "not resolved"
          bank_code: account.bankCode || '',
          bank_name: account.bankName || '',
          message:
            'Account resolution is not supported for this bank. Please enter the account name as it appears on your bank statement.',
          resolution_status: 'unsupported', // For client to handle appropriately
        };
      }

      return {
        account_number: account.accountNumber || '',
        account_name: account.accountName,
        bank_code: account.bankCode || '',
        bank_name: account.bankName || '',
        message: 'Account verified successfully',
        resolution_status: 'resolved',
      };
    } catch (error) {
      if (error instanceof GatewayError) {
        // This is a real validation failure (account not found, invalid details, etc.)
        throw new BadRequestException(error.message);
      }
      throw error instanceof BadRequestException
        ? error
        : new InternalServerErrorException('Error resolving account');
    }
  }

  async getSavedAccounts(userId: string) {
    return this.prisma.bankAccount.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async deleteSavedAccount(userId: string, id: string) {
    const account = await this.prisma.bankAccount.findFirst({
      where: { id, userId },
    });

    if (!account) throw new BadRequestException('Account not found');

    await this.prisma.bankAccount.delete({ where: { id } });
    return { message: 'Account deleted successfully' };
  }

  /**
   * CR-02: durable per-request key for a withdrawal. Written to
   * `Transaction.paymentReference` BEFORE the gateway call so the debit always has a
   * findable ledger row, even if the process dies mid-request.
   */
  private buildWithdrawalIdempotencyKey(): string {
    return `WD_${crypto.randomBytes(12).toString('hex').toUpperCase()}`;
  }

  /** WR-05: a client-supplied key is preferred; older clients get a minted one. */
  private resolveWithdrawalIdempotencyKey(clientKey?: string): string {
    const key = (clientKey ?? '').trim();
    if (!key) return this.buildWithdrawalIdempotencyKey();
    // Keep the stored key in our namespace so a client value can never collide
    // with an internally-minted `WD_...` key.
    return `WD_${crypto.createHash('sha256').update(key).digest('hex').slice(0, 32).toUpperCase()}`;
  }

  /**
   * WR-05: normalize a persisted withdrawal into the client response shape so a
   * replayed request returns exactly what the original call returned.
   */
  private withdrawalResponse(row: {
    id: string;
    reference: string | null;
    amount: unknown;
    fee: unknown;
    netAmount: unknown;
  }) {
    return {
      status: 'success',
      message: 'Withdrawal initiated',
      transactionId: row.id,
      transferCode: row.reference ?? '',
      amount: Number(row.amount),
      fee: row.fee === null || row.fee === undefined ? 0 : Number(row.fee),
      netAmount:
        row.netAmount === null || row.netAmount === undefined
          ? 0
          : Number(row.netAmount),
    };
  }

  /**
   * WR-04: resolve an idempotency key to a replayable withdrawal.
   *
   * Only a `pending` or `success` row is a genuine "already initiated" replay
   * that may be returned as success. A compensated `failed` (or `reversed`) row
   * must NEVER be reported as success, or a refunded withdrawal reads as a
   * completed one. When the key owns a terminal row — this caller's or another
   * account's — surface a conflict instead of fabricating success or minting a
   * second transfer under the same key.
   */
  private async resolveIdempotentWithdrawalReplay(
    idempotencyKey: string,
    userId: string,
  ) {
    const replay = await this.prisma.transaction.findFirst({
      where: {
        paymentReference: idempotencyKey,
        senderId: userId,
        status: { in: ['pending', 'success'] },
      },
      select: {
        id: true,
        reference: true,
        amount: true,
        fee: true,
        netAmount: true,
      },
    });
    if (replay) {
      this.logger.log(
        `WR-05 withdrawal replay for key ${idempotencyKey}: txn ${replay.id}`,
      );
      return this.withdrawalResponse(replay);
    }

    // The scoped lookup above cannot see a terminal row (failed/reversed) or
    // another account's row. Probe the global namespace explicitly so neither is
    // silently re-created under the same key.
    const existing = await this.prisma.transaction.findUnique({
      where: { paymentReference: idempotencyKey },
      select: { id: true, senderId: true },
    });
    if (existing) {
      throw new ConflictException(
        existing.senderId === userId
          ? 'This withdrawal attempt was already finalised and did not succeed. Please start a new withdrawal.'
          : 'Idempotency key is already in use',
      );
    }
    return null;
  }

  /**
   * CR-02: the single Paystack transfer call for a withdrawal. Extracted so the
   * gateway is called exactly once, always outside a DB transaction, and never
   * with its response logged (CR-06).
   */
  private async initiatePaystackTransfer(params: {
    recipientCode: string;
    reason?: string;
    netKobo: number;
    secretKey?: string;
    reference?: string;
  }): Promise<{ transfer_code: string }> {
    const { recipientCode, reason, netKobo, secretKey, reference } = params;

    const response = await fetch('https://api.paystack.co/transfer', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        source: 'balance',
        reason: reason || 'Withdrawal from SkillGap',
        amount: netKobo, // Paystack expects integer kobo (the NET, D-01/D-03)
        recipient: recipientCode,
        // WR-03: persist a stable, caller-controlled reference so an
        // indeterminate outcome (lost response / timeout / no transfer_code) is
        // still resolvable -- Paystack echoes it back on the `transfer.*`
        // webhook and accepts it on `/transfer/verify`. Without it the row stays
        // `pending` with `reference = NULL` and no webhook can ever find it.
        ...(reference ? { reference } : {}),
      }),
      // WR-02: bound the call. Without a timeout a hung socket holds the request
      // -- and the already-debited funds -- for as long as the OS keeps the
      // connection open.
      signal: AbortSignal.timeout(15_000),
    });

    const data = await response.json();
    // WR-02: classify by status. A 4xx is a confirmed rejection; a 5xx is
    // indeterminate (the transfer may already be queued), so the caller must not
    // refund it.
    if (!response.ok) {
      throw new GatewayRejectionError(
        data?.message || 'Paystack rejected the transfer',
        response.status >= 500,
      );
    }

    // WR-09: a 200 with a null/empty `data` would make the bind write
    // `reference: undefined` -- a Prisma no-op -- so `reference` stays NULL and
    // the client receives `transferCode: undefined`. That is the same unbound
    // state as CR-01, reached without any error while the money is live. Refuse
    // to proceed; the outcome is indeterminate, so no refund is attempted.
    if (!data?.data?.transfer_code) {
      throw new InternalServerErrorException(
        'Paystack returned no transfer_code',
      );
    }

    // CR-06: log the transfer reference only — never the gateway payload (it
    // embeds the recipient's account_number / account_name / bank_name).
    this.logger.log(
      `Paystack transfer initiated: code=${data.data.transfer_code} net=${netKobo / 100}`,
    );

    return data.data;
  }

  /**
   * The single guarded refund transition shared by the webhook, the failed
   * gateway compensation, and the WR-03 reconciler.
   *
   * The conditional UPDATE is the serialization point: it can neither
   * double-credit the gross nor race a late `transfer.failed` / `transfer.reversed`
   * webhook (which matches 0 rows once the row is terminal). `failed` is only
   * claimable from `pending`; a `reversed` clawback may also refund a `success`
   * row (CR-03).
   */
  private async applyGuardedRefund(
    transactionId: string,
    userId: string,
    gross: number,
    terminalStatus: 'failed' | 'reversed',
  ): Promise<boolean> {
    return this.prisma.$transaction(
      async (tx) => {
        const { count } = await tx.transaction.updateMany({
          where: {
            id: transactionId,
            status:
              terminalStatus === 'reversed'
                ? { in: ['pending', 'success'] }
                : 'pending',
          },
          data: { status: terminalStatus },
        });
        if (count !== 1) return false;
        await tx.user.update({
          where: { id: userId },
          data: { balance: { increment: gross } }, // full gross (D-05/D-17)
        });
        return true;
      },
      { timeout: 15000 },
    );
  }

  /**
   * CR-02: compensate a withdrawal whose gateway leg never completed.
   */
  private async compensateWithdrawal(
    transactionId: string,
    userId: string,
    gross: number,
    reason: string,
  ) {
    const refunded = await this.applyGuardedRefund(
      transactionId,
      userId,
      gross,
      'failed',
    );

    if (!refunded) {
      this.logger.warn(
        `CR-02 compensation skipped for ${transactionId} (${reason}): already settled`,
      );
      return;
    }
    this.logger.warn(
      `CR-02 compensated ${transactionId} (${reason}): gross ${gross} refunded`,
    );
  }

  async initiateWithdrawal(userId: string, dto: any) {
    // 🔍 WITHDRAWAL DEBUG LOG #4: Service method called
    console.log(
      '🔍 WITHDRAWAL DEBUG #4 - PaymentsService.initiateWithdrawal called',
    );
    console.log('├─ User ID:', userId);
    console.log('├─ DTO received:', JSON.stringify(dto, null, 2));
    console.log('└─ Timestamp:', new Date().toISOString());

    const settings = await this.systemSettings.getSettings();

    // 🔍 WITHDRAWAL DEBUG LOG #5: Settings loaded
    console.log('🔍 WITHDRAWAL DEBUG #5 - System settings loaded');
    console.log('├─ Min withdrawal:', settings.minWithdrawal);
    console.log('├─ Max withdrawal:', settings.maxWithdrawal);
    console.log('├─ Withdraw commission:', settings.withdrawCommission);
    console.log('├─ Commission type:', settings.withdrawCommissionType);
    console.log(
      '└─ Active gateway:',
      settings.paymentGateway || 'paystack (default)',
    );

    // Min/max limits are enforced on the GROSS requested amount (D-17/D-18).
    const gross = dto.amount;

    // 🔍 WITHDRAWAL DEBUG LOG #6: Validating amount
    console.log('🔍 WITHDRAWAL DEBUG #6 - Validating withdrawal amount');
    console.log('├─ Requested gross:', gross);
    console.log('├─ Min allowed:', settings.minWithdrawal);
    console.log('└─ Max allowed:', settings.maxWithdrawal);

    if (gross < settings.minWithdrawal)
      throw new BadRequestException(
        `Minimum withdrawal amount is ${formatCurrency(settings.minWithdrawal)}`,
      );
    if (gross > settings.maxWithdrawal)
      throw new BadRequestException(
        `Maximum withdrawal amount is ${formatCurrency(settings.maxWithdrawal)}`,
      );

    // Deduct-from-amount fee (D-01/D-02/D-03): the server debits the gross and
    // transfers net = gross - fee.
    //
    // WR-06: this arithmetic runs in Decimal, not binary float.
    // `withdrawCommission` is a Float and `amount * (rate / 100)` is a float
    // product, so `Math.round(rawFee * 100) / 100` rounds DOWN any product whose
    // exact expansion lands on a half-way value (`0.145 * 100 ===
    // 14.499999999999998` -> `0.14`, not `0.15`), and that error is then converted
    // into the kobo actually sent to Paystack. Decimal + ROUND_HALF_UP is exact
    // and half-up, matching the disclosure the client is shown.
    const grossDecimal = new Prisma.Decimal(dto.amount);
    const rateDecimal = new Prisma.Decimal(settings.withdrawCommission);
    const rawFeeDecimal =
      settings.withdrawCommissionType === 'percentage'
        ? grossDecimal.mul(rateDecimal).div(100)
        : rateDecimal;
    const feeDecimal = rawFeeDecimal.toDecimalPlaces(
      2,
      Prisma.Decimal.ROUND_HALF_UP,
    );
    const netDecimal = grossDecimal.minus(feeDecimal);

    // 🔍 WITHDRAWAL DEBUG LOG #7: Fee calculation complete
    console.log('🔍 WITHDRAWAL DEBUG #7 - Fee calculation complete');
    console.log('├─ Gross (Decimal):', grossDecimal.toString());
    console.log('├─ Fee rate:', rateDecimal.toString());
    console.log('├─ Fee (Decimal):', feeDecimal.toString());
    console.log('└─ Net (Decimal):', netDecimal.toString());

    // Reject a zero/negative transfer BEFORE any Paystack call.
    if (feeDecimal.greaterThanOrEqualTo(grossDecimal)) {
      throw new BadRequestException(
        'Withdrawal amount is too small after fees',
      );
    }
    if (netDecimal.lessThan(new Prisma.Decimal(settings.minWithdrawal))) {
      throw new BadRequestException(
        `Net amount must be at least ${formatCurrency(settings.minWithdrawal)}`,
      );
    }

    // JSON numbers at the API edge (D-20); the Decimal columns keep the exact value.
    const fee = feeDecimal.toNumber();
    const net = netDecimal.toNumber();
    // Exact integer kobo, derived from the Decimal rather than `Math.round(net * 100)`.
    const netKobo = netDecimal.mul(100).toNumber();

    // Pre-flight read (CR-04). This is ONLY for a fast, friendly error message —
    // it is NOT the authorization to spend. The authoritative guard is the
    // conditional `balance: { gte: gross }` UPDATE inside the transaction below.
    const user = await this.prisma.user.findUnique({ where: { id: userId } });

    // 🔍 WITHDRAWAL DEBUG LOG #8: User balance check
    console.log('🔍 WITHDRAWAL DEBUG #8 - Checking user balance');
    console.log('├─ User found:', !!user);
    console.log('├─ User balance:', user?.balance);
    console.log('├─ Required gross:', gross);
    console.log('└─ Sufficient:', user ? user.balance >= gross : false);

    if (!user) throw new BadRequestException('User not found');
    if (user.balance < gross)
      throw new BadRequestException('Insufficient balance');

    try {
      // WR-05/WR-03: resolve the client key and detect a replay BEFORE any
      // gateway effect. This check used to run after createTransferRecipient, so
      // a replay carrying a new bank account provisioned a duplicate Paystack
      // recipient first. It was also unscoped: `paymentReference` is globally
      // unique, so when a second user submitted a client key the first user had
      // already used, the lookup resolved to the FIRST user's withdrawal and
      // returned their transactionId, transferCode, amount, fee and netAmount --
      // while no debit or transfer was ever created for the caller (a reported
      // success for a withdrawal that did not happen).
      const idempotencyKey = this.resolveWithdrawalIdempotencyKey(
        dto.idempotencyKey,
      );
      if (dto.idempotencyKey) {
        // WR-04: only a pending/success row is a genuine in-flight replay; a
        // terminal row (or a foreign key) is surfaced as a conflict rather than
        // returned as success.
        const replay = await this.resolveIdempotentWithdrawalReplay(
          idempotencyKey,
          userId,
        );
        if (replay) return replay;
      }

      // 1. Validate account first (unless it's already saved)
      let recipientCode = '';
      let accountName = dto.accountName;

      // Check if we already have this account saved
      const existingAccount = await this.prisma.bankAccount.findFirst({
        where: {
          userId,
          accountNumber: dto.accountNumber,
          bankCode: dto.bankCode,
        },
      });

      if (existingAccount) {
        // Saved account - trust it
        recipientCode = existingAccount.recipientCode;
        accountName = existingAccount.accountName;

        console.log('🔍 WITHDRAWAL - Using saved account');
        console.log('├─ Recipient code:', recipientCode);
        console.log('└─ Account name:', accountName);
      } else {
        // New account - MUST validate it first
        console.log(
          '🔍 WITHDRAWAL - Validating new account before creating recipient',
        );
        console.log('├─ Account number:', dto.accountNumber);
        console.log('└─ Bank code:', dto.bankCode);

        try {
          const resolution = await this.resolveAccount({
            accountNumber: dto.accountNumber,
            bankCode: dto.bankCode,
          });

          console.log('🔍 WITHDRAWAL - Account resolution result');
          console.log('├─ Resolution status:', resolution.resolution_status);
          console.log('├─ Account name:', resolution.account_name);
          console.log('└─ Message:', resolution.message);

          // If resolution failed (invalid account), resolveAccount() already threw BadRequestException
          // If we reach here, either account was resolved OR resolution is unsupported

          if (resolution.resolution_status === 'resolved') {
            // Account was successfully validated
            accountName = resolution.account_name;
            console.log(
              '✅ WITHDRAWAL - Account validated successfully:',
              accountName,
            );
          } else if (resolution.resolution_status === 'unsupported') {
            // Bank doesn't support resolution - use provided name
            accountName =
              dto.accountName || `${user.firstname} ${user.lastname}`.trim();
            console.log(
              '⚠️ WITHDRAWAL - Resolution unsupported, using provided name:',
              accountName,
            );

            if (!accountName || accountName.trim() === '') {
              throw new BadRequestException(
                'Account name is required for this bank. Please enter the account name as it appears on your bank statement.',
              );
            }
          }
        } catch (error) {
          // resolveAccount() already threw BadRequestException for invalid accounts
          // Re-throw to block the withdrawal
          console.error(
            '❌ WITHDRAWAL - Account validation failed:',
            error.message,
          );
          throw error;
        }

        // Now create recipient on gateway
        const recipientResponse = await this.createTransferRecipient({
          name: accountName,
          account_number: dto.accountNumber,
          bank_code: dto.bankCode,
        });
        recipientCode = recipientResponse.data.recipient_code;

        console.log('✅ WITHDRAWAL - Recipient created on gateway');
        console.log('├─ Recipient code:', recipientCode);
        console.log('└─ Account name:', accountName);
      }

      console.log(
        '🔍 WITHDRAWAL - Final account name determined:',
        accountName,
      );

      // 2. CR-02: THE LEDGER WRITE IS THE FIRST EFFECT.
      //
      // The durable `pending` row + the guarded gross debit are committed BEFORE
      // Paystack is called. Previously the gateway call came first, so any
      // post-transfer DB failure (e.g. the `@@unique([userId, accountNumber,
      // bankCode])` P2002 race on a newly saved account) returned a 500 with real
      // money already gone and NO Transaction row for `handleWebhook` to find —
      // unrecoverable through the application.

      let pending;
      try {
        pending = await this.prisma.$transaction(
          async (tx) => {
            // Save account if requested
            if (dto.saveAccount && !existingAccount) {
              await tx.bankAccount.create({
                data: {
                  userId,
                  accountNumber: dto.accountNumber,
                  accountName: accountName,
                  bankCode: dto.bankCode,
                  bankName: dto.bankName || 'Unknown Bank',
                  recipientCode: recipientCode,
                },
              });
            }

            // Deduct balance by the GROSS (D-17).
            //
            // CR-04: the conditional UPDATE is the authoritative balance guard. The
            // pre-flight read above is a read outside the transaction, so two parallel
            // withdrawals could both observe `balance >= gross` and both decrement,
            // driving the balance negative while two live Paystack transfers went out.
            // `updateMany` + `count === 1` makes the guard atomic and lets the loser
            // fail the whole transaction instead of overspending.
            const debited = await tx.user.updateMany({
              where: { id: userId, balance: { gte: gross } },
              data: { balance: { decrement: gross } },
            });

            if (debited.count !== 1) {
              throw new BadRequestException('Insufficient balance');
            }

            // Record transaction. `reference` stays NULL until the gateway hands back
            // a transfer_code; `paymentReference` is the durable key that survives a
            // crash mid-call so the row is never an orphan.
            return tx.transaction.create({
              data: {
                senderId: userId,
                receiverId: userId,
                amount: gross,
                fee,
                netAmount: net,
                type: 'withdrawal',
                status: 'pending',
                reference: null,
                paymentReference: idempotencyKey,
                bankName: dto.bankName,
                metadata: {
                  accountNumber: dto.accountNumber,
                  accountName: accountName,
                  recipientCode: recipientCode,
                },
              },
            });
          },
          { timeout: 15000 },
        );
      } catch (error) {
        // WR-05: two concurrent requests carrying the same idempotency key both
        // pass the pre-check above; the unique index on `paymentReference` is the
        // real serialization point. The loser resolves to the winner's row and
        // returns it without ever calling the gateway.
        if (
          dto.idempotencyKey &&
          (error as { code?: string })?.code === 'P2002'
        ) {
          // WR-03/WR-04: resolve the winner through the same status-aware helper
          // -- a terminal row is a conflict, never a fabricated success.
          const replay = await this.resolveIdempotentWithdrawalReplay(
            idempotencyKey,
            userId,
          );
          if (replay) return replay;
        }
        throw error;
      }

      // 3. Gateway call, OUTSIDE any transaction (invariant #4/#6). On failure the
      //    durable row above is compensated and the balance is credited back, so
      //    the debit is never stranded.
      //
      // Phase 3: Route through active gateway (Bachs or Paystack)
      const gateway = await this.gatewayFactory.getActiveGateway();
      await this.gatewayFactory.logGatewayUsage('initiateWithdrawal');

      // 🔍 WITHDRAWAL DEBUG LOG #9: Calling gateway
      console.log('🔍 WITHDRAWAL DEBUG #9 - Calling gateway for payout');
      console.log('├─ Gateway name:', gateway.name);
      console.log('├─ Net amount (after fees):', net);
      console.log('├─ Net amount in kobo:', netKobo);
      console.log('├─ Account number:', dto.accountNumber);
      console.log('├─ Bank code:', dto.bankCode);
      console.log('├─ Bank name:', dto.bankName);
      console.log('├─ Account name:', accountName);
      console.log('├─ Recipient code:', recipientCode);
      console.log('├─ Idempotency key:', idempotencyKey);
      console.log('└─ Timestamp:', new Date().toISOString());

      let transferData: {
        transfer_code?: string;
        payout_id?: string;
        reference: string;
      };
      try {
        // 🔍 WITHDRAWAL DEBUG LOG #10: Before gateway.createPayout call
        console.log(
          '🔍 WITHDRAWAL DEBUG #10 - About to call gateway.createPayout()',
        );

        const payoutResult = await gateway.createPayout({
          userId,
          amount: net, // Net amount after fees
          accountNumber: dto.accountNumber,
          accountName: accountName,
          bankCode: dto.bankCode,
          bankName: dto.bankName || 'Unknown Bank',
          recipientCode: recipientCode, // Paystack-specific, Bachs ignores
          reason: dto.reason,
          reference: idempotencyKey,
          currency: 'NGN',
        });

        // 🔍 WITHDRAWAL DEBUG LOG #11: Gateway call successful
        console.log(
          '🔍 WITHDRAWAL DEBUG #11 - Gateway payout created successfully',
        );
        console.log('├─ Payout ID:', payoutResult.payoutId);
        console.log('├─ Transfer code:', payoutResult.transferCode);
        console.log('├─ Reference:', payoutResult.reference);
        console.log('├─ Status:', payoutResult.status);
        console.log(
          '└─ Gateway response:',
          JSON.stringify(payoutResult.gatewayResponse, null, 2),
        );

        // Map gateway response to expected format
        transferData = {
          transfer_code:
            payoutResult.transferCode ||
            payoutResult.payoutId ||
            payoutResult.reference,
          payout_id: payoutResult.payoutId,
          reference: payoutResult.reference,
        };

        this.logger.log(
          `Payout initiated via ${gateway.name}: reference=${transferData.reference}`,
        );
      } catch (error) {
        // 🔍 WITHDRAWAL DEBUG LOG #12: Gateway error
        console.error('🔍 WITHDRAWAL DEBUG #12 - Gateway payout FAILED');
        console.error('├─ Error name:', error?.name);
        console.error('├─ Error message:', error?.message);
        console.error('├─ Error status:', error?.statusCode || error?.status);
        console.error('├─ Gateway:', error?.gateway);
        console.error('├─ Gateway response:', error?.gatewayResponse);
        console.error('├─ Is GatewayError:', error instanceof GatewayError);
        console.error(
          '├─ Is GatewayRejectionError:',
          error instanceof GatewayRejectionError,
        );
        console.error('└─ Full error:', error);

        // WR-02: only a CONFIRMED rejection (a 4xx from gateway) proves the
        // transfer did not happen, and only then is refunding safe. A 5xx is
        // indeterminate, and a transport error is likewise indeterminate.
        const isConfirmedRejection =
          error instanceof GatewayRejectionError
            ? !error.indeterminate
            : error instanceof GatewayError &&
              error.statusCode &&
              error.statusCode < 500;

        // 🔍 WITHDRAWAL DEBUG LOG #13: Error classification
        console.log('🔍 WITHDRAWAL DEBUG #13 - Error classification');
        console.log('├─ Is confirmed rejection:', isConfirmedRejection);
        console.log('└─ Will refund:', isConfirmedRejection);

        if (isConfirmedRejection) {
          await this.compensateWithdrawal(
            pending.id,
            userId,
            gross,
            'gateway_rejected',
          );
        } else {
          this.logger.error(
            `WR-02 indeterminate transfer outcome for txn ${pending.id}: ${error.message}`,
          );
        }
        throw error;
      }

      // 4. Bind the durable row to the gateway transfer code. Until this write
      //    lands the row is still findable by `paymentReference`, so an operator
      //    can reconcile; after it, `handleWebhook` resolves it by `reference`.
      const transferCode = transferData.transfer_code || transferData.reference;
      try {
        await this.prisma.transaction.update({
          where: { id: pending.id },
          data: {
            reference: transferCode,
            metadata: {
              accountNumber: dto.accountNumber,
              accountName: accountName,
              recipientCode: recipientCode,
              transferCode: transferCode,
              payoutId: transferData.payout_id,
              gateway: gateway.name, // Track which gateway was used
            },
          },
        });
      } catch (error) {
        // CR-01: the transfer is LIVE at the gateway -- the ONLY thing that failed is
        // the local write that copies the transfer_code into `reference`. Refunding
        // here pays the user twice (their remaining balance AND the bank transfer)
        // and, because the bind is what populates `reference`, leaves the payout
        // unresolvable by the inevitable webhook. Persist the code so the webhook
        // can still find the row, and leave the row pending (claimable/reconcilable)
        // instead of flipping it to a terminal `failed`.
        await this.prisma.transaction
          .update({
            where: { id: pending.id },
            data: { reference: transferCode, status: 'pending' },
          })
          .catch((bindErr) =>
            this.logger.error(
              `CR-01 UNRECONCILED live transfer ${transferCode} ` +
                `(txn ${pending.id}) - operator MUST reverse manually: ${bindErr.message}`,
            ),
          );
        this.logger.error(
          `CR-01 orphan transfer ${transferCode} (txn ${pending.id}): ${error.message}`,
        );
        throw error;
      }

      const result = {
        status: 'success',
        message: 'Withdrawal initiated',
        transactionId: pending.id,
        transferCode: transferCode,
        amount: gross, // NEW: gross (number) — additive (D-04/D-17/D-20)
        fee, // NEW: 2dp number
        netAmount: net, // NEW: 2dp number
      };

      // 6. Send Notifications (Outside transaction to avoid FK constraint issues)
      const dateStr = new Date().toLocaleDateString();

      await this.notificationsService.create(userId, {
        header: 'Withdrawal initiated',
        info: `Your withdrawal of ${formatCurrency(dto.amount)} is processing.`,
        type: 'transactionwithdraw',
        transactionId: result.transactionId,
      });

      await this.mailService.queueMail({
        to: user.email,
        subject: 'Withdrawal Alert: Pending',
        templateName: 'transaction-alert',
        context: {
          type: 'WITHDRAWAL PENDING',
          header: 'Withdrawal Initiated',
          info: `Your withdrawal of ${formatCurrency(dto.amount)} to ${dto.bankName} (${dto.accountNumber}) has been initiated and is currently processing.`,
          formattedAmount: formatCurrency(dto.amount),
          date: dateStr,
          reference: transferCode,
          accountNumber: dto.accountNumber,
          accountName: accountName,
          bankName: dto.bankName,
        },
      });

      return result;
    } catch (error) {
      this.logger.error(`Withdrawal error: ${error.message}`, error.stack);
      throw error instanceof BadRequestException ||
        error instanceof ConflictException
        ? error
        : new InternalServerErrorException('Error initiating withdrawal');
    }
  }

  async initiateInternalTransfer(senderId: string, dto: InternalTransferDto) {
    // WR-05: money is never Float. The DTO enforces 2dp for HTTP callers; this
    // service-level guard (exact, via Decimal) also stops a direct caller from
    // writing a fractional-kobo ledger row. The normalized number is what the
    // balance updates and the ledger row use.
    const amountDecimal = new Prisma.Decimal(dto.amount);
    if (!amountDecimal.mul(100).isInteger()) {
      throw new BadRequestException(
        'Transfer amount must be at most 2 decimal places',
      );
    }
    const amount = amountDecimal.toNumber();

    const settings = await this.systemSettings.getSettings();
    if (amount < settings.minTransfer)
      throw new BadRequestException(
        `Minimum transfer amount is ${formatCurrency(settings.minTransfer)}`,
      );
    if (amount > settings.maxTransfer)
      throw new BadRequestException(
        `Maximum transfer amount is ${formatCurrency(settings.maxTransfer)}`,
      );

    const { recipientId, note } = dto;

    if (senderId === recipientId) {
      throw new BadRequestException('You cannot transfer money to yourself');
    }

    // Pre-check balance explicitly
    const senderData = await this.prisma.user.findUnique({
      where: { id: senderId },
    });
    if (!senderData) throw new NotFoundException('Sender not found');
    if (senderData.balance < amount) {
      throw new BadRequestException(
        `Insufficient balance. Available: ${formatCurrency(senderData.balance)}, Required: ${formatCurrency(amount)}`,
      );
    }

    try {
      const result = await this.prisma.$transaction(
        async (tx) => {
          // 1. Get receiver details (sender checked above, but let's re-verify in tx)
          const receiver = await tx.user.findUnique({
            where: { id: recipientId },
          });
          if (!receiver) throw new NotFoundException('Recipient not found');

          // 2. Atomic Balance Update for Sender (conditional update)
          try {
            await tx.user.update({
              where: {
                id: senderId,
                balance: { gte: amount },
              },
              data: {
                balance: { decrement: amount },
              },
            });
          } catch (e) {
            throw new BadRequestException(
              'Insufficient balance for this transfer',
            );
          }

          // 3. Increment Balance for Receiver
          await tx.user.update({
            where: { id: recipientId },
            data: { balance: { increment: amount } },
          });

          // 4. Generate Internal Reference
          const reference = `TRF_INT_${crypto.randomBytes(8).toString('hex').toUpperCase()}`;

          // 5. Create Transaction Record
          const transaction = await tx.transaction.create({
            data: {
              amount,
              senderId,
              receiverId: recipientId,
              type: 'transfer',
              status: 'success',
              reference,
              metadata: {
                initiator: 'user',
                note: note || '',
              },
            },
          });

          // 7. Get final balance
          const updatedSender = await tx.user.findUnique({
            where: { id: senderId },
          });

          return {
            status: 'success',
            message: 'Transfer successful',
            transactionId: transaction.id,
            reference,
            newBalance: updatedSender?.balance || 0,
            receiver, // Pass receiver info for notifications outside
          };
        },
        { timeout: 15000 },
      );

      // 6. Send Notifications (Outside transaction to avoid FK constraint issues)
      const dateStr = new Date().toLocaleDateString();
      const { transactionId, reference, receiver } = result;

      // Notify Sender (In-app & Email)
      await this.notificationsService.create(senderId, {
        header: 'Transfer Sent',
        info: `You sent ${formatCurrency(amount)} to @${receiver.username || receiver.firstname}`,
        type: 'transactiontransfer',
        transactionId: transactionId,
      });

      await this.mailService.queueMail({
        to: senderData.email,
        subject: 'Debit Alert: Transfer Sent',
        templateName: 'transaction-alert',
        context: {
          type: 'MONEY SENT',
          header: 'Transfer Successful',
          info: `You have successfully transferred ${formatCurrency(amount)} to @${receiver.username}.`,
          formattedAmount: formatCurrency(amount),
          date: dateStr,
          reference,
          recipient: receiver.username,
        },
      });

      // Notify Receiver (In-app & Email)
      await this.notificationsService.create(recipientId, {
        header: 'Transfer Received',
        info: `@${senderData.username || senderData.firstname} sent you ${formatCurrency(amount)}`,
        type: 'transactiontransfer',
        transactionId: transactionId,
      });

      await this.mailService.queueMail({
        to: receiver.email,
        subject: 'Credit Alert: Transfer Received',
        templateName: 'transaction-alert',
        context: {
          type: 'MONEY RECEIVED',
          header: 'Transfer Received',
          info: `@${senderData.username} has sent you ${formatCurrency(amount)} via internal transfer.`,
          formattedAmount: formatCurrency(amount),
          date: dateStr,
          reference,
          sender: senderData.username,
        },
      });

      return {
        status: result.status,
        message: result.message,
        transactionId: result.transactionId,
        reference: result.reference,
        newBalance: result.newBalance,
      };
    } catch (error) {
      this.logger.error(
        `Internal transfer error: ${error.message}`,
        error.stack,
      );
      if (
        error instanceof BadRequestException ||
        error instanceof NotFoundException
      ) {
        throw error;
      }
      throw new InternalServerErrorException(
        'Error processing internal transfer',
      );
    }
  }

  /**
   * WR-03: resolve the withdrawal a Paystack transfer event refers to.
   *
   * Paystack reports the gateway `transfer_code`, which is bound to the row as
   * `reference` on the normal path. When initiation was indeterminate the row was
   * left `pending` with no `transfer_code` captured, but the stable idempotency
   * key was sent to Paystack as the transfer `reference` and persisted as
   * `paymentReference`; Paystack echoes it back, so resolving on it keeps the row
   * reachable instead of stranding the funds. `type: 'withdrawal'` is applied to
   * every candidate (C2-02: a deposit must never be resolved as a withdrawal).
   */
  private async resolveTransferWebhookTransaction(data: any) {
    const transferCode = data?.transfer_code;
    const gatewayReference = data?.reference;
    const or: Prisma.TransactionWhereInput[] = [];
    if (transferCode) or.push({ reference: transferCode });
    if (gatewayReference) or.push({ paymentReference: gatewayReference });
    if (or.length === 0) return null;
    return this.prisma.transaction.findFirst({
      where: { type: 'withdrawal', OR: or },
    });
  }

  async handleWebhook(
    payload: any,
    gateway: 'paystack' | 'bachs' = 'paystack',
  ) {
    // Phase 2: Support webhooks from both Paystack and Bachs

    if (gateway === 'bachs') {
      return this.handleBachsWebhook(payload);
    }

    // Paystack webhook handling (existing logic)
    const event = payload.event;
    const data = payload.data;

    this.logger.log(`Received Paystack webhook: ${event}`);

    if (event === 'transfer.success') {
      const transferCode = data.transfer_code;
      const transaction = await this.resolveTransferWebhookTransaction(data);

      if (transaction && transaction.status === 'pending') {
        const user = await this.prisma.user.findUnique({
          where: { id: transaction.senderId },
        });

        // WR-04: the conditional UPDATE is the serialization point, not the
        // status read above it. Paystack retries webhooks for up to 72h and two
        // deliveries can interleave: both read 'pending', both wrote, and both
        // sent the in-app notification and the transaction-alert email, so the
        // user got duplicate "Withdrawal successful" emails. No money moved
        // twice (the gross was debited at initiation), but this is exactly the
        // "never check a flag outside the transaction that mutates it" defect,
        // and its inconsistency with the hardened transfer.failed branch below
        // is what would make the next reader trust the unguarded path.
        const { count } = await this.prisma.transaction.updateMany({
          where: { id: transaction.id, status: 'pending' },
          data: { status: 'success' },
        });

        // Replay: another delivery already claimed this transition and already
        // fanned out the notification and mail. Acknowledge so Paystack stops
        // retrying, and send nothing.
        if (count !== 1) return { received: true };

        await this.notificationsService.create(transaction.senderId, {
          header: 'Withdrawal successful',
          info: `Your withdrawal of ${formatCurrency(transaction.amount)} has been processed successfully.`,
          type: 'transactionwithdraw',
          transactionId: transaction.id,
        });

        if (user) {
          // Extract bank details from transaction metadata
          const metadata = transaction.metadata as any;
          const accountNumber = metadata?.accountNumber || '';
          const accountName = metadata?.accountName || '';
          const bankName = transaction.bankName || '';

          await this.mailService.queueMail({
            to: user.email,
            subject: 'Withdrawal Alert: Successful',
            templateName: 'transaction-alert',
            context: {
              type: 'WITHDRAWAL SUCCESS',
              header: 'Withdrawal Successful',
              info: `Your withdrawal of ${formatCurrency(transaction.amount)} has been processed successfully.`,
              formattedAmount: formatCurrency(transaction.amount),
              date: new Date().toLocaleDateString(),
              reference: transferCode,
              accountNumber,
              accountName,
              bankName,
            },
          });
        }
      }
    } else if (event === 'transfer.failed' || event === 'transfer.reversed') {
      const transferCode = data.transfer_code;
      const transaction = await this.resolveTransferWebhookTransaction(data);

      if (transaction) {
        const user = await this.prisma.user.findUnique({
          where: { id: transaction.senderId },
        });

        const isReversal = event === 'transfer.reversed';
        const terminalStatus = isReversal ? 'reversed' : 'failed';

        // CR-03: a transfer already reported as `success` can still be clawed
        // back by Paystack, and `transfer.reversed` is the LAST event anyone
        // sees for that transfer. The old `status: 'pending'` guard matched 0
        // rows there, returned `{ received: true }` (so Paystack never retried)
        // and left the user permanently debited while the row read `success`
        // forever. Widen the guard to cover the success -> reversed edge and
        // refund the full gross, keeping this single conditional UPDATE as the
        // serialization point so a replay still cannot refund twice.
        //
        // WR-01: only a REVERSAL may refund a `success` row. A transfer that
        // reached `success` cannot subsequently *fail* -- it can only be
        // reversed. Widening both events to `['pending', 'success']` meant a
        // `transfer.failed` delivered after `transfer.success` (duplicate or
        // out-of-order delivery, which this function's own comment says is real
        // because Paystack retries for 72h) matched the guard, credited the full
        // gross back, and rewrote a settled payout as `failed` -- an unbacked
        // balance. Keep `failed` claimable only from `pending`.
        const refunded = await this.applyGuardedRefund(
          transaction.id,
          transaction.senderId,
          Number(transaction.amount),
          terminalStatus,
        );

        if (!refunded) return { received: true }; // replay: the refund already happened

        // CR-03: the copy distinguished only the failed path, so a reversal
        // was announced as a plain failure with no mention of the clawback.
        const amount = formatCurrency(transaction.amount);
        const header = isReversal ? 'Withdrawal reversed' : 'Withdrawal failed';
        const info = isReversal
          ? `Your withdrawal of ${amount} was reversed by the payment provider and has been refunded to your balance.`
          : `Your withdrawal of ${amount} failed and has been refunded to your balance.`;

        // Side effects strictly AFTER the commit.
        await this.notificationsService.create(transaction.senderId, {
          header,
          info,
          type: 'transactionwithdraw',
          transactionId: transaction.id,
        });

        if (user) {
          // Extract bank details from transaction metadata
          const metadata = transaction.metadata as any;
          const accountNumber = metadata?.accountNumber || '';
          const accountName = metadata?.accountName || '';
          const bankName = transaction.bankName || '';

          await this.mailService.queueMail({
            to: user.email,
            subject: isReversal
              ? 'Withdrawal Alert: Reversed'
              : 'Withdrawal Alert: Failed',
            templateName: 'transaction-alert',
            context: {
              type: isReversal ? 'WITHDRAWAL REVERSED' : 'WITHDRAWAL FAILED',
              header: isReversal ? 'Withdrawal Reversed' : 'Withdrawal Failed',
              info: isReversal
                ? `Your withdrawal of ${amount} was reversed by the payment provider and the funds have been refunded to your SkillGap balance.`
                : `Your withdrawal of ${amount} failed and the funds have been refunded to your SkillGap balance.`,
              formattedAmount: amount,
              date: new Date().toLocaleDateString(),
              reference: transferCode,
              accountNumber,
              accountName,
              bankName,
            },
          });
        }
      }
    }

    return { received: true };
  }

  /**
   * Phase 2: Handle Bachs webhooks
   *
   * Bachs webhook events:
   * - checkout.session.completed - Deposit successful
   * - checkout.session.expired - Deposit failed/abandoned
   * - payout.succeeded - Withdrawal successful
   * - payout.failed - Withdrawal failed
   * - payout.canceled - Withdrawal cancelled
   */
  private async handleBachsWebhook(payload: any) {
    const eventType = payload.type; // Bachs uses 'type' not 'event_type'
    const data = payload.data;

    this.logger.log(`Received Bachs webhook: ${eventType}`);

    // Deposit events - listen for collection.succeeded
    if (eventType === 'collection.succeeded') {
      const checkoutId = data.checkout_id;
      const transaction = await this.prisma.transaction.findFirst({
        where: {
          type: 'deposit',
          reference: checkoutId,
          status: 'pending',
        },
      });

      if (transaction) {
        // Verify amounts match (Bachs uses decimal strings, not kobo)
        const gatewayAmount = parseFloat(data.amount);
        const ledgerAmount = new Prisma.Decimal(transaction.amount).toNumber();

        if (Math.abs(gatewayAmount - ledgerAmount) > 0.01) {
          this.logger.error(
            `Bachs amount mismatch: checkout=${checkoutId} gateway=${gatewayAmount} ledger=${ledgerAmount}`,
          );
          return { received: true };
        }

        // Atomic guarded transition + credit
        const { count } = await this.prisma.$transaction(
          async (tx) => {
            const result = await tx.transaction.updateMany({
              where: { id: transaction.id, status: 'pending' },
              data: { status: 'success' },
            });

            if (result.count === 1) {
              await tx.user.update({
                where: { id: transaction.senderId },
                data: { balance: { increment: ledgerAmount } },
              });
            }

            return result;
          },
          { timeout: 15000 },
        );

        if (count === 1) {
          // Send notification after successful commit
          await this.notificationsService.create(transaction.senderId, {
            header: 'Deposit credited',
            info: `Your deposit of ${formatCurrency(ledgerAmount)} has been credited.`,
            type: 'transactiondeposit',
            transactionId: transaction.id,
          });
        }
      }
    }

    // Withdrawal events (payouts)
    else if (eventType === 'payout.succeeded' || eventType === 'payout.paid') {
      const payoutId = data.id;
      const transaction = await this.prisma.transaction.findFirst({
        where: {
          type: 'withdrawal',
          OR: [{ reference: payoutId }, { paymentReference: data.reference }],
        },
      });

      if (transaction && transaction.status === 'pending') {
        const user = await this.prisma.user.findUnique({
          where: { id: transaction.senderId },
        });

        const { count } = await this.prisma.transaction.updateMany({
          where: { id: transaction.id, status: 'pending' },
          data: { status: 'success' },
        });

        if (count === 1) {
          await this.notificationsService.create(transaction.senderId, {
            header: 'Withdrawal successful',
            info: `Your withdrawal of ${formatCurrency(transaction.amount)} has been processed successfully.`,
            type: 'transactionwithdraw',
            transactionId: transaction.id,
          });

          if (user) {
            await this.mailService.queueMail({
              to: user.email,
              subject: 'Withdrawal Alert: Successful',
              templateName: 'transaction-alert',
              context: {
                type: 'WITHDRAWAL SUCCESS',
                header: 'Withdrawal Successful',
                info: `Your withdrawal of ${formatCurrency(transaction.amount)} has been processed successfully.`,
                formattedAmount: formatCurrency(transaction.amount),
                date: new Date().toLocaleDateString(),
                reference: payoutId,
              },
            });
          }
        }
      }
    } else if (
      eventType === 'payout.failed' ||
      eventType === 'payout.canceled'
    ) {
      const payoutId = data.id;
      const transaction = await this.prisma.transaction.findFirst({
        where: {
          type: 'withdrawal',
          OR: [{ reference: payoutId }, { paymentReference: data.reference }],
        },
      });

      if (transaction) {
        const user = await this.prisma.user.findUnique({
          where: { id: transaction.senderId },
        });
        const isCanceled = eventType === 'payout.canceled';
        const terminalStatus = isCanceled ? 'reversed' : 'failed';

        // Refund the gross amount
        const refunded = await this.applyGuardedRefund(
          transaction.id,
          transaction.senderId,
          Number(transaction.amount),
          terminalStatus,
        );

        if (refunded) {
          const amount = formatCurrency(transaction.amount);
          const header = isCanceled
            ? 'Withdrawal cancelled'
            : 'Withdrawal failed';
          const info = isCanceled
            ? `Your withdrawal of ${amount} was cancelled and has been refunded to your balance.`
            : `Your withdrawal of ${amount} failed and has been refunded to your balance.`;

          await this.notificationsService.create(transaction.senderId, {
            header,
            info,
            type: 'transactionwithdraw',
            transactionId: transaction.id,
          });

          if (user) {
            // Extract bank details from transaction metadata
            const metadata = transaction.metadata as any;
            const accountNumber = metadata?.accountNumber || '';
            const accountName = metadata?.accountName || '';
            const bankName = transaction.bankName || '';

            await this.mailService.queueMail({
              to: user.email,
              subject: isCanceled
                ? 'Withdrawal Alert: Cancelled'
                : 'Withdrawal Alert: Failed',
              templateName: 'transaction-alert',
              context: {
                type: isCanceled ? 'WITHDRAWAL CANCELLED' : 'WITHDRAWAL FAILED',
                header: isCanceled
                  ? 'Withdrawal Cancelled'
                  : 'Withdrawal Failed',
                info: isCanceled
                  ? `Your withdrawal of ${amount} was cancelled and the funds have been refunded to your SkillGap balance.`
                  : `Your withdrawal of ${amount} failed and the funds have been refunded to your SkillGap balance.`,
                formattedAmount: amount,
                date: new Date().toLocaleDateString(),
                reference: payoutId,
                accountNumber,
                accountName,
                bankName,
              },
            });
          }
        }
      }
    }

    return { received: true };
  }

  /**
   * WR-03: reconcile withdrawals an indeterminate initiation left `pending` with
   * no `transfer_code` captured (`reference = NULL`). No `transfer.*` webhook may
   * ever arrive for such a row, so the debit would otherwise be stranded with no
   * application path to resolve it.
   *
   * For each old row we ask Paystack `GET /transfer/verify/<stableRef>` — the
   * stable reference is the idempotency key sent with the transfer (see
   * `initiatePaystackTransfer`). A confirmed success moves nothing (the gross was
   * debited at initiation); a failed/reversed transfer is refunded through the
   * same guarded transition the webhook uses; a 404 means Paystack has no transfer
   * for our reference, so the debit is safely refunded.
   *
   * Bounded (age cutoff) and per-row fault-isolated so one bad row cannot stall the
   * rest. Exposed for the scheduler and for an operator/runbook.
   */
  @Cron(CronExpression.EVERY_10_MINUTES)
  async reconcileStrandedWithdrawals(maxAgeMinutes = 15): Promise<number> {
    const cutoff = new Date(Date.now() - maxAgeMinutes * 60 * 1000);
    const stranded = await this.prisma.transaction.findMany({
      where: {
        type: 'withdrawal',
        status: 'pending',
        reference: null,
        paymentReference: { not: null },
        timestamp: { lt: cutoff },
      },
      select: {
        id: true,
        senderId: true,
        amount: true,
        paymentReference: true,
      },
    });

    if (stranded.length === 0) return 0;

    const paystack = await this.getPaystack();
    let resolved = 0;
    for (const row of stranded) {
      try {
        if (await this.reconcileStrandedWithdrawal(row, paystack.secretKey))
          resolved += 1;
      } catch (error) {
        this.logger.error(
          `WR-03 reconciliation failed for txn ${row.id}: ${error.message}`,
        );
      }
    }
    return resolved;
  }

  private async reconcileStrandedWithdrawal(
    row: {
      id: string;
      senderId: string;
      amount: unknown;
      paymentReference: string | null;
    },
    secretKey?: string,
  ): Promise<boolean> {
    const reference = row.paymentReference;
    if (!reference) return false;

    let response: Awaited<ReturnType<typeof fetch>>;
    try {
      response = await fetch(
        `https://api.paystack.co/transfer/verify/${reference}`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${secretKey}` },
          signal: AbortSignal.timeout(15_000),
        },
      );
    } catch (error) {
      // Transport failure: still indeterminate, try again on the next run.
      this.logger.error(
        `WR-03 verify ${reference} indeterminate: ${error.message}`,
      );
      return false;
    }

    let data: any = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }

    // 404: Paystack has no transfer for our stable reference, so the request never
    // created one. The debit is safe to refund.
    if (response.status === 404) {
      return this.applyGuardedRefund(
        row.id,
        row.senderId,
        Number(row.amount),
        'failed',
      );
    }
    if (!response.ok || !data) {
      this.logger.error(
        `WR-03 verify ${reference} indeterminate (status ${response.status})`,
      );
      return false;
    }

    const status = data?.data?.status;
    if (status === 'success') {
      const { count } = await this.prisma.transaction.updateMany({
        where: { id: row.id, status: 'pending' },
        data: { status: 'success' },
      });
      return count === 1;
    }
    if (status === 'failed' || status === 'reversed') {
      return this.applyGuardedRefund(
        row.id,
        row.senderId,
        Number(row.amount),
        status === 'reversed' ? 'reversed' : 'failed',
      );
    }
    // queued / pending / otp / processing -> still in flight, leave for next run.
    return false;
  }

  async finalizeWithdrawal(userId: string, dto: any) {
    try {
      // Owner scope (D-11/D-12): resolve the caller's own PENDING withdrawal BEFORE any
      // Paystack call. Unknown, foreign, and already-settled references are deliberately
      // indistinguishable → 404 (no enumeration, no admin bypass).
      const txn = await this.prisma.transaction.findFirst({
        where: {
          reference: dto.transfer_code,
          type: 'withdrawal',
          status: 'pending',
        },
      });
      if (!txn || txn.senderId !== userId)
        throw new NotFoundException('Transfer not found');

      const paystack = await this.getPaystack();
      const response = await fetch(
        'https://api.paystack.co/transfer/finalize_transfer',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${paystack.secretKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            transfer_code: dto.transfer_code,
            otp: dto.otp,
          }),
        },
      );
      const data = await response.json();
      this.logger.log(
        `Paystack finalize transfer ${dto.transfer_code}: status=${data?.data?.status}`,
      );
      if (!response.ok) throw new BadRequestException(data.message);

      if (data.status && data.data.status === 'success') {
        // Update transaction only (balance was deducted at initiation)
        const user = await this.prisma.user.findUnique({
          where: { id: txn.senderId },
        });

        // WR-04: identical check-then-act to the webhook success branch -- two
        // concurrent OTP confirmations both read 'pending', both wrote, and both
        // sent the completion notification and email. The conditional UPDATE is
        // the serialization point; the loser acknowledges without fanning out.
        const { count } = await this.prisma.transaction.updateMany({
          where: { id: txn.id, status: 'pending' },
          data: { status: 'success' },
        });

        if (count !== 1) return data; // replay: already finalized by the winner

        // Send Notifications outside of potential future transaction contexts
        await this.notificationsService.create(txn.senderId, {
          header: 'Withdrawal completed',
          info: `Your withdrawal of ${formatCurrency(txn.amount)} is complete.`,
          type: 'transactionwithdraw',
          transactionId: txn.id,
        });

        if (user) {
          // Extract bank details from transaction metadata
          const metadata = txn.metadata as any;
          const accountNumber = metadata?.accountNumber || '';
          const accountName = metadata?.accountName || '';
          const bankName = txn.bankName || '';

          await this.mailService.queueMail({
            to: user.email,
            subject: 'Withdrawal Alert: Completed',
            templateName: 'transaction-alert',
            context: {
              type: 'WITHDRAWAL COMPLETED',
              header: 'Withdrawal Successful',
              info: `Your withdrawal of ${formatCurrency(txn.amount)} has been completed successfully.`,
              formattedAmount: formatCurrency(txn.amount),
              date: new Date().toLocaleDateString(),
              reference: dto.transfer_code,
              accountNumber,
              accountName,
              bankName,
            },
          });
        }
      }

      return data;
    } catch (error) {
      throw error instanceof BadRequestException ||
        error instanceof NotFoundException
        ? error
        : new InternalServerErrorException('Error finalizing withdrawal');
    }
  }

  async verifyWithdrawal(userId: string, reference: string) {
    try {
      // Owner scope (D-11/D-12): resolve the caller's own withdrawal BEFORE any Paystack
      // call. `type: 'withdrawal'` (C1-07) ensures a deposit reference can never be resolved
      // as a withdrawal, mirroring `type: 'deposit'` on the settle path.
      const txn = await this.prisma.transaction.findFirst({
        where: { reference, type: 'withdrawal' },
      });
      if (!txn || txn.senderId !== userId)
        throw new NotFoundException('Transfer not found');

      const paystack = await this.getPaystack();
      const response = await fetch(
        `https://api.paystack.co/transfer/verify/${reference}`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${paystack.secretKey}` },
        },
      );
      const data = await response.json();
      this.logger.log(
        `Paystack transfer verify ${reference}: status=${data?.data?.status}`,
      );
      if (!response.ok) throw new BadRequestException(data.message);
      return data;
    } catch (error) {
      throw error instanceof BadRequestException ||
        error instanceof NotFoundException
        ? error
        : new InternalServerErrorException('Error verifying withdrawal');
    }
  }
}
