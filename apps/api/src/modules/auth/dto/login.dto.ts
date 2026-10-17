import { IsEmail, IsNotEmpty, IsOptional } from "class-validator";

export class LoginDto {
    @IsNotEmpty({ message: 'Please enter your email' })
    @IsEmail()
    email: string;

    @IsNotEmpty({ message: 'Please enter your password' })
    password: string;

    /**
     * Inert since SEC-05 (Phase 8). Retained only so the global
     * `forbidNonWhitelisted: true` ValidationPipe does not return 400 to
     * already-deployed clients that still post `pin`. It is NOT an
     * authorization factor — no code path reads, compares, or gates on it.
     */
    @IsOptional()
    pin?: string;

    @IsOptional()
    source?: string;
}
