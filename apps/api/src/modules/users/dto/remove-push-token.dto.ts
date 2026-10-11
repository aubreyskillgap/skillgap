import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class RemovePushTokenDto {
  @ApiProperty({
    description: 'Expo push token to remove for the current device',
  })
  @IsString()
  @IsNotEmpty()
  token: string;
}
