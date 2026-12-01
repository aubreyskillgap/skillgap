import { IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class TestBachsConnectionDto {
  @ApiProperty({
    description: 'Bachs API secret key to test (sk_sandbox_... or sk_live_...)',
    example: 'sk_sandbox_...',
  })
  @IsString()
  @IsNotEmpty()
  secretKey: string;
}
