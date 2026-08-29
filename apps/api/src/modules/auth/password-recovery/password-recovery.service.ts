import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { randomInt } from 'crypto';
import * as argon from 'argon2';
import { ForgotPasswordDto } from '../dto/forgot-password.dto';
import { VerifyOtpDto } from '../dto/verify-otp.dto';
import { ResetPasswordDto } from '../dto/reset-password.dto';
import { MailService } from 'src/modules/mail/mail.service';

@Injectable()
export class PasswordRecoveryService {
  private otpStore = new Map<string, { otp: string; expiry: number }>();

  constructor(
    private prisma: PrismaService,
    private mailService: MailService,
  ) {}

  async sendOtp(dto: ForgotPasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user) {
      throw new NotFoundException('We could not find an account associated with this email');
    }

    const otp = randomInt(100000, 999999).toString();
    this.otpStore.set(dto.email, { otp, expiry: Date.now() + 10 * 60 * 1000 }); // 10 mins

    await this.mailService.queueMail({
      to: dto.email,
      subject: 'Reset your password',
      templateName: 'reset-password',
      context: {
        otp,
        user,
      },
    });

    return { message: 'OTP sent to email' };
  }

  async verifyOtp(dto: VerifyOtpDto) {
    const stored = this.otpStore.get(dto.email);
    if (!stored || stored.otp !== dto.otp || Date.now() > stored.expiry) {
      throw new BadRequestException('Invalid or expired OTP');
    }
    return { message: 'OTP verified successfully' };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const stored = this.otpStore.get(dto.email);
    if (!stored || stored.otp !== dto.otp || Date.now() > stored.expiry) {
      throw new BadRequestException('Invalid or expired OTP');
    }

    const hashedPassword = await argon.hash(dto.newPassword);
    
    await this.prisma.user.update({
      where: { email: dto.email },
      data: { password: hashedPassword },
    });
    
    this.otpStore.delete(dto.email);
    
    return { message: 'Password reset successfully' };
  }
}
