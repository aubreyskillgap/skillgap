import { Module } from '@nestjs/common';
import { SystemSettingsModule } from 'src/modules/system-settings/system-settings.module';
import { AppVersionController } from './app-version.controller';
import { AppVersionService } from './app-version.service';

@Module({
  // The AppModule import is not transitive: AppVersionService now depends on
  // SystemSettingsService.getAppVersionPolicy(), so this module must import the
  // settings module directly. Do NOT import AppVersionModule into
  // SystemSettingsModule — that would create a cycle.
  imports: [SystemSettingsModule],
  controllers: [AppVersionController],
  providers: [AppVersionService],
})
export class AppVersionModule {}
