import { Body, Controller, Get, Put } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { SystemSettingsService } from './system-settings.service';
import { Permissions } from '../permissions/decorators/permissions.decorator';
import { Public } from 'src/common/decorators/public.decorator';
import { UpdateSystemSettingsDto } from './dto/update-system-settings.dto';

@Controller('system-settings')
export class SystemSettingsController {
  constructor(private readonly settingsService: SystemSettingsService) {}

  @Public()
  @Get('public')
  getPublicSettings() {
    return this.settingsService.getPublicSettings();
  }

  @Get()
  @Permissions('manage settings')
  getSettings() {
    return this.settingsService.getSettings();
  }

  @Put()
  @Permissions('manage settings')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  updateSettings(@Body() dto: UpdateSystemSettingsDto) {
    return this.settingsService.updateSettings(dto);
  }
}
