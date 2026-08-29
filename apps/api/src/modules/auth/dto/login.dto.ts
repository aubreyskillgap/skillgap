import { IsEmail, IsNotEmpty, IsOptional } from "class-validator";

export class LoginDto {
    @IsNotEmpty({ message: 'Please enter your email' })
    @IsEmail()
    email: string;

    @IsNotEmpty({ message: 'Please enter your password' })
    password: string;

    @IsOptional()
    pin?: string;

    @IsOptional()
    source?: string;
}
