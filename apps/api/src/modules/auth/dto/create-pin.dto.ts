import { IsNotEmpty, IsString, Length, Matches } from 'class-validator';

export class CreatePinDto {
  @IsNotEmpty()
  @IsString()
  @Length(4, 4)
  @Matches(/^\d+$/, { message: 'PIN must contain only digits' })
  pin: string;
}
