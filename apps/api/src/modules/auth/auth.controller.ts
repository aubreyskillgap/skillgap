import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Req, HttpCode, HttpStatus, Query, UseInterceptors, UploadedFiles } from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { AuthService } from './auth.service';
import { CreatePinDto, LoginDto, RegisterDto } from './dto';
import { AuthResponse } from './types';
import { RefreshTokenGuard } from './guards';
import { PaginationDto } from 'src/common/dto/pagination.dto';
import type { PaginatedResult } from "@skillgap/interfaces";
import { SessionEntity } from '../users/entities/session.entity';
import { Public } from 'src/common/decorators/public.decorator';
import { MaintenanceExempt } from 'src/common/decorators/maintenance-exempt.decorator';

@MaintenanceExempt()
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // @UseGuards(JwtAuthGuard)
  @Public()
  @Post('register')
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: 'profilePhoto', maxCount: 1 },
      { name: 'backgroundPhoto', maxCount: 1 },
    ]),
  )
  register(
    @Body() dto: RegisterDto,
    @UploadedFiles()
    files: {
      profilePhoto?: Express.Multer.File[];
      backgroundPhoto?: Express.Multer.File[];
    },
    @Req() req,
  ): Promise<AuthResponse> {
    const ip = req.ip;
    const device = req.headers['user-agent'];
    return this.authService.register(dto, files, device, ip);
  }

  @Post('login')
  @Public()
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto, @Req() req) {
    const ip = req.ip;
    const device = req.headers['user-agent'];
    return this.authService.login(dto, device, ip);
  }

  @Get('check-email')
  @Public()
  checkEmail(@Query('email') email: string) {
    return this.authService.checkEmailAvailability(email);
  }

  @Get('check-username')
  @Public()
  checkUsername(@Query('username') username: string) {
    return this.authService.checkUsernameAvailability(username);
  }

  @Get('check-phone')
  @Public()
  checkPhone(@Query('phone') phone: string) {
    return this.authService.checkPhoneAvailability(phone);
  }

  @Post('create-pin')
  @HttpCode(HttpStatus.OK)
  createPin(@Body() dto: CreatePinDto, @Req() req) {
    const userId = req.user.sub;
    const ip = req.ip;
    const device = req.headers['user-agent'];
    return this.authService.createPin(userId, dto.pin, ip, device);
  }

  // @UseGuards(JwtAuthGuard)
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@Req() req) {
    const { sub: userId, sid: sessionId } = req.user;
    const ip = req.ip;
    const device = req.headers['user-agent'];
    await this.authService.logout(userId, sessionId, ip, device);
    return { message: 'Logged out successfully' };
  }

  // @UseGuards(JwtAuthGuard)
  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  async logoutAll(@Req() req) {
    const ip = req.ip;
    const device = req.headers['user-agent'];
    await this.authService.logout(req.user.sub, undefined, ip, device);
    return { message: 'Logged out successfully' };
  }

  @Public()
  @UseGuards(RefreshTokenGuard)
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Req() req) {
    const userId = req.user.sub;
    const refreshToken = req.user.refreshToken;
    return this.authService.refreshTokens(userId, refreshToken);
  }

  // @UseGuards(JwtAuthGuard)
  @Get('sessions')
  @HttpCode(HttpStatus.OK)
  async sessions(@Req() req, @Query() pagination: PaginationDto): Promise<PaginatedResult<SessionEntity>> {
    return this.authService.listSessions(req.user.sub, pagination);
  }
}
