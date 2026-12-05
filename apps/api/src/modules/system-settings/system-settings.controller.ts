import { Body, Controller, Get, Post, Put, Request } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { SystemSettingsService } from './system-settings.service';
import { Permissions } from '../permissions/decorators/permissions.decorator';
import { Public } from 'src/common/decorators/public.decorator';
import { UpdateSystemSettingsDto } from './dto/update-system-settings.dto';
import { UpdatePaymentGatewayDto } from './dto/update-payment-gateway.dto';
import { TestBachsConnectionDto } from './dto/test-bachs-connection.dto';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

@ApiTags('system-settings')
@Controller('system-settings')
export class SystemSettingsController {
  constructor(private readonly settingsService: SystemSettingsService) {}

  @Public()
  @Get('public')
  @ApiOperation({ summary: 'Get public system settings (maintenance, currency, etc.)' })
  getPublicSettings() {
    return this.settingsService.getPublicSettings();
  }

  @Get()
  @Permissions('manage settings')
  @ApiOperation({ summary: 'Get all system settings (admin only)' })
  getSettings() {
    return this.settingsService.getSettings();
  }

  @Put()
  @Permissions('manage settings')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Update system settings (admin only)' })
  updateSettings(@Body() dto: UpdateSystemSettingsDto) {
    return this.settingsService.updateSettings(dto);
  }

  @Post('payment-gateway')
  @Permissions('manage settings')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ 
    summary: 'Update payment gateway configuration (Phase 1A)',
    description: 'Switch between Paystack and Bachs, update API keys. Requires manage settings permission.'
  })
  @ApiResponse({ status: 200, description: 'Payment gateway updated successfully' })
  @ApiResponse({ status: 400, description: 'Invalid configuration or missing required keys' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async updatePaymentGateway(
    @Body() dto: UpdatePaymentGatewayDto,
    @Request() req: any,
  ) {
    // Extract user identifier for audit trail
    const changedBy = req.user?.email || req.user?.sub || 'unknown';
    return this.settingsService.updatePaymentGateway(dto, changedBy);
  }

  @Post('test-bachs-connection')
  @Permissions('manage settings')
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @ApiOperation({
    summary: 'Test Bachs API connection (Phase 1A)',
    description: 'Validates Bachs API key without saving it. Returns connection status and environment.'
  })
  @ApiResponse({ status: 200, description: 'Connection test completed' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async testBachsConnection(@Body() dto: TestBachsConnectionDto) {
    return this.settingsService.testBachsConnection(dto.secretKey);
  }

  @Get('active-payment-gateway')
  @ApiOperation({
    summary: 'Get active payment gateway (Phase 1A)',
    description: 'Returns which gateway is currently processing new transactions'
  })
  @ApiResponse({ status: 200, description: 'Returns paystack or bachs' })
  async getActivePaymentGateway() {
    const gateway = await this.settingsService.getActivePaymentGateway();
    return { gateway };
  }
}
