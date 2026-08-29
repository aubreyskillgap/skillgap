import { Body, Controller, Get, Put } from '@nestjs/common';
import { SystemSettingsService } from './system-settings.service';
import { Permissions } from '../permissions/decorators/permissions.decorator';
import { UpdateSystemSettingsDto } from './dto/update-system-settings.dto';

@Controller('system-settings')
export class SystemSettingsController {
  constructor(private readonly settingsService: SystemSettingsService) {}

  @Get()
  @Permissions('manage settings')
  getSettings() {
    return this.settingsService.getSettings();
  }

  @Put()
  @Permissions('manage settings')
  updateSettings(@Body() dto: UpdateSystemSettingsDto) {
    return this.settingsService.updateSettings(dto);
  }
}
