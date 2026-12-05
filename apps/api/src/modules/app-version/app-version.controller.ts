import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MaintenanceExempt } from 'src/common/decorators/maintenance-exempt.decorator';
import { Public } from 'src/common/decorators/public.decorator';
import { AppVersionService } from './app-version.service';

@ApiTags('app')
@Controller('app')
export class AppVersionController {
  constructor(private readonly appVersionService: AppVersionService) {}

  @Public()
  @MaintenanceExempt()
  @Get('version')
  @ApiOperation({ summary: 'Get the public mobile release policy' })
  @ApiOkResponse({
    description: 'Latest/minimum supported versions and per-platform URLs',
  })
  getVersion() {
    // Raw data — TransformInterceptor wraps it as { success, message, data }.
    return this.appVersionService.getVersion();
  }
}
