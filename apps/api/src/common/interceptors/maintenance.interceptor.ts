import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { SystemSettingsService } from '../../modules/system-settings/system-settings.service';
import { IS_MAINTENANCE_EXEMPT_KEY } from '../decorators/maintenance-exempt.decorator';

@Injectable()
export class MaintenanceInterceptor implements NestInterceptor {
  constructor(
    private readonly systemSettingsService: SystemSettingsService,
    private readonly reflector: Reflector,
  ) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<any>> {
    // 1. Check if the route is exempt from maintenance mode
    const isExempt = this.reflector.getAllAndOverride<boolean>(IS_MAINTENANCE_EXEMPT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isExempt) {
      return next.handle();
    }

    // 2. Access the request to check user roles (populated by JwtAuthGuard which runs before interceptors)
    const request = context.switchToHttp().getRequest();
    const userRoles: string[] = request.user?.roles || [];

    // 3. Bypass maintenance mode for admins and super admins
    const isAdmin = userRoles.some(
      (role) => role === 'admin' || role === 'super admin',
    );
    if (isAdmin) {
      return next.handle();
    }

    // 4. Check if maintenance mode is enabled
    const settings = await this.systemSettingsService.getSettings();
    if (settings.maintenanceMode) {
      throw new ServiceUnavailableException(
        settings.maintenanceMessage || 'The system is currently undergoing maintenance. Please check back later.',
      );
    }

    return next.handle();
  }
}
