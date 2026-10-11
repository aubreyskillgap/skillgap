import { ApiProperty } from '@nestjs/swagger';
import { IsDateString } from 'class-validator';

export class RescheduleBroadcastDto {
  @ApiProperty({ description: 'New ISO date-time to send the broadcast' })
  @IsDateString()
  scheduledAt: string;
}
