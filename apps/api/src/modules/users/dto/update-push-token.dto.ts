import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class UpdatePushTokenDto {
  @ApiProperty({ description: 'Expo push token' })
  @IsString()
  @IsNotEmpty()
  token: string;

  @ApiProperty({
    required: false,
    enum: ['ios', 'android', 'web', 'unknown'],
    default: 'unknown',
  })
  @IsOptional()
  @IsIn(['ios', 'android', 'web', 'unknown'])
  platform?: string;
}
