import { IsString, IsOptional } from 'class-validator';

export class CreateNotificationDto {
  @IsString()
  header: string;

  @IsString()
  info: string;

  @IsString()
  type: string;

  @IsString()
  @IsOptional()
  contestId?: string;

  @IsString()
  @IsOptional()
  transactionId?: string;

  /**
   * Chat notifications only: the message sender's user id, used by the mobile
   * in-app row to open the conversation (the OS-push `data.url` target).
   */
  @IsString()
  @IsOptional()
  senderId?: string;
}
