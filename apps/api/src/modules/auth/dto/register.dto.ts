import { IsEmail, IsNotEmpty, Matches, MaxLength, MinLength, IsOptional } from "class-validator";
import { Match } from "src/common/validators/match.decorator";

export class RegisterDto {
  @IsNotEmpty()
  @MaxLength(255)
  firstname: string;

  @IsNotEmpty()
  @MaxLength(255)
  lastname: string;

  @IsNotEmpty()
  @MaxLength(255)
  @IsNotEmpty()
  username: string;

  @IsEmail()
  @MaxLength(255)
  email: string;

  @IsNotEmpty()
  @MaxLength(255)
  country: string;

  @IsNotEmpty()
  @MaxLength(20)
  phone: string;

  @MinLength(8)
  @MaxLength(12)
  @IsNotEmpty()
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&.])[A-Za-z\d@$!%*?&.]{8,}$/, {
    message: 'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character',
  })
  password: string;

  @IsNotEmpty()
  @Match('password', { message: 'Passwords do not match' })
  confirmPassword: string;
}
