import { IsString, IsNumber, IsEmail } from 'class-validator';

export * from './initialize-payment.dto';
export * from './create-recipient.dto';
export * from './initiate-withdrawal.dto';
export * from './finalize-withdrawal.dto';
export * from './resolve-account.dto';

export * from './internal-transfer.dto';

export class VerifyPaymentDto {
  @IsString()
  reference: string;
}
