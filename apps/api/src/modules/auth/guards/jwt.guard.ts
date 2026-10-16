import { Injectable, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_PUBLIC_KEY } from '../../../common/decorators/public.decorator';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private reflector: Reflector, private prisma: PrismaService) {
    super();
  }

  async canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const can = await super.canActivate(context);
    if (!can) return false;

    const request = context.switchToHttp().getRequest();
    const payload = request.user;

    const user = await this.prisma.user.findUnique({
      where: { email: payload.email },
    });
    
    if (!user || user.deletedAt) {
      throw new ForbiddenException('Your account has been removed or does not exist.');
    }

    if (user.status === 'blocked') {
      throw new ForbiddenException('Your account has been suspended. Please contact support.');
    }

    // Phase 7 / D-01 — expose the region signal to RegionGuard (which runs after
    // this guard). The user row is already loaded, so this costs no extra query.
    request.user.country = user.country;

    return true;
  }
}
