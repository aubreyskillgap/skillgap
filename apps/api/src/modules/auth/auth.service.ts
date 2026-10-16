import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from 'src/prisma/prisma.service';
import { LoginDto, RegisterDto } from './dto';
import * as argon from 'argon2';
import { AuthResponse } from './types';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { UserSession } from '@skillgap/prisma';
import { ActivityService } from '../activity/activity.service';
import { UserEntity } from '../users/entities/user.entity';
import { SessionEntity } from '../users/entities/session.entity';
import { paginate, PaginatedResult } from 'src/common/utils/paginator';
import { PaginationDto } from 'src/common/dto/pagination.dto';
import { RolesService } from '../roles/roles.service';
import { requireConfig } from 'src/common/utils/require-config';
import { normalizeCountryToIso } from 'src/common/utils/country';

import { MediaService } from '../media/media.service';
import { MailService } from '../mail/mail.service';
import { PresenceService } from '../events/presence.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly activity: ActivityService,
    private readonly roles: RolesService,
    private readonly media: MediaService,
    private readonly mailService: MailService,
    private readonly presence: PresenceService,
    private eventEmitter: EventEmitter2,
  ) {}

  async register(
    registerDto: RegisterDto,
    files: {
      profilePhoto?: Express.Multer.File[];
      backgroundPhoto?: Express.Multer.File[];
    },
    device?: string,
    ip?: string,
  ): Promise<AuthResponse> {
    const existingEmail = await this.prisma.user.findUnique({
      where: { email: registerDto.email },
    });

    if (existingEmail) {
      throw new ConflictException('Email already in use');
    }

    const hashedPassword = await this.hashPassword(registerDto.password);

    // Fallback if name is not provided explicitly but firstname/lastname are
    const fullName = `${registerDto.firstname || ''} ${registerDto.lastname || ''}`.trim();


    // Handle Image Uploads
    let imageUrl = null;
    let backgroundImageUrl = null;
    let profilePublicId = null;
    let backgroundPublicId = null;

    try {
      if (files) {
        if (files.profilePhoto && files.profilePhoto[0]) {
          const uploaded = await this.media.uploadImage(files.profilePhoto[0].buffer, 'profile');
          imageUrl = uploaded.secure_url;
          profilePublicId = uploaded.public_id;
        }
        if (files.backgroundPhoto && files.backgroundPhoto[0]) {
          const uploaded = await this.media.uploadImage(files.backgroundPhoto[0].buffer, 'background');
          backgroundImageUrl = uploaded.secure_url;
          backgroundPublicId = uploaded.public_id;
        }
      }

      const user = await this.prisma.user.create({
        data: {
          name: fullName,
          email: registerDto.email,
          password: hashedPassword,
          firstname: registerDto.firstname,
          lastname: registerDto.lastname,
          username: registerDto.username,
          phone: registerDto.phone,
          // Phase 7 / D-09 — persist the region signal at signup. Normalize the
          // client-supplied display name / ISO code to a canonical upper-case
          // ISO-2 code. An unresolvable/unknown value stores the sentinel `''`
          // (NOT `undefined`): `undefined` would let Prisma apply the schema
          // default `"Nigeria"`, which is allow-listed, so a registrant from an
          // unmapped country would silently pass the money gate. `''` normalizes
          // to `null` at guard comparison and is DENIED (D-02: signup itself
          // stays open in every country; only money movement is gated).
          country: normalizeCountryToIso(registerDto.country) ?? '',
          image: imageUrl,
          backgroundImage: backgroundImageUrl,
          balance: 0,
          roles: {
            create: {
              role: {
                connectOrCreate: {
                  where: { name: 'user' },
                  create: { name: 'user' },
                },
              },
            },
          },
        },
        include: { roles: { include: { role: true } } },
      });

      // Claim pending referee invitations
      await this.prisma.contest.updateMany({
        where: { pendingRefereeEmail: user.email },
        data: {
          refereeId: user.id,
          pendingRefereeEmail: null,
        },
      });

      await this.activity.recordActivity(user.id, 'signup', 'Signed up', {
        ip,
        device,
      });

      // Send Welcome Email via Queue
      await this.mailService.queueMail({
        to: user.email,
        subject: 'Welcome to SkillGap!',
        templateName: 'welcome',
        context: {
          firstname: user.firstname,
        },
      });

      // Emit registration event for rewards
      this.eventEmitter.emit('user.registered', {
        userId: user.id,
      });

      return this.createSession(user.id, user.email, device, ip);
    } catch (error) {
      // Cleanup uploaded images if user creation fails
      if (profilePublicId) {
        await this.media.deleteImage(profilePublicId);
      }
      if (backgroundPublicId) {
        await this.media.deleteImage(backgroundPublicId);
      }
      throw error;
    }
  }

  async checkEmailAvailability(email: string): Promise<{ available: boolean }> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    return { available: !user };
  }

  async checkUsernameAvailability(username: string): Promise<{ available: boolean }> {
    const user = await this.prisma.user.findUnique({
      where: { username },
      select: { id: true },
    });
    return { available: !user };
  }

  async checkPhoneAvailability(phone: string): Promise<{ available: boolean }> {
    const user = await this.prisma.user.findUnique({
      where: { phone },
      select: { id: true },
    });
    return { available: !user };
  }

  async createPin(userId: string, pin: string, ip?: string, device?: string) {
    const hashedPin = await this.hashPassword(pin);
    await this.prisma.user.update({
      where: { id: userId },
      data: { pin: hashedPin },
    });

    await this.activity.recordActivity(userId, 'create_pin', 'Created transaction PIN', {
      ip,
      device,
    });

    return { message: 'PIN created successfully' };
  }

  async login(dto: LoginDto, device?: string, ip?: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      include: { 
        roles: { include: { role: { include: { permissions: true } } } },
        permissions: { include: { permission: true } },
        preferredCategories: true,
      },
    });
    if (!user || user.deletedAt) throw new ForbiddenException('Invalid credentials');

    const pwMatches = await argon.verify(user.password, dto.password);
    if (!pwMatches) throw new ForbiddenException('Invalid credentials');

    if (user.status?.toLowerCase() === 'blocked') {
      throw new ForbiddenException('Your account is restricted, contact support for more information');
    }

    // Explicitly reject 'user' role for dashboard login
    if (dto.source === 'dashboard') {
      const roles = user.roles.map((ur) => ur.role.name);
      const isUserRole = roles?.some((role) => role === 'user')
      if (isUserRole) {
        throw new ForbiddenException('Invalid credentials');
      }
    }

    // Strictly allow only 'user' role for mobile login
    if (dto.source === 'mobile') {
      const roles = user.roles.map((ur) => ur.role.name);
      if (roles.length !== 1 || roles[0] !== 'user') {
        throw new ForbiddenException('Mobile access is restricted to player accounts only');
      }
    }

    // Admin PIN Verification
    // const userRoleNames = user.roles.map(ur => ur.role.name);
    // if (userRoleNames.includes('admin') || userRoleNames.includes('super admin')) {
    //   if (!dto.pin) throw new ForbiddenException('PIN is required for admin login');
      
    //   let validPin = false;
    //   if (userRoleNames.includes('admin') && dto.pin === this.config.get<string>('ADMIN_PIN')) validPin = true;
    //   if (userRoleNames.includes('super admin') && dto.pin === this.config.get<string>('SUPERADMIN_PIN')) validPin = true;

    //   if (!validPin) throw new ForbiddenException('Invalid PIN');
    // }

    await this.activity.recordActivity(user.id, 'login', 'Logged in', {
      ip,
      device,
    });

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date(), lastActiveAt: new Date() },
    });

    return this.createSession(user.id, user.email, device, ip, user);
  }

  async createSession(
    userId: string,
    email: string,
    device?: string,
    ip?: string,
    userData?: any,
  ) {
    const session = await this.prisma.userSession.create({
      data: { userId, refreshToken: '', device, ipAddress: ip },
    });

    const user =
      userData ??
      (await this.prisma.user.findUnique({ 
        where: { id: userId } ,
        include: { 
          roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } },
          permissions: { include: { permission: true } },
        },
      }));

    const { roles, permissions } = this.extractUserAuthData(user);
    const tokens = await this.getTokens(userId, session.id, email, user.username, roles, permissions);

    const hashedRt = await argon.hash(tokens.refresh_token);
    await this.prisma.userSession.update({
      where: { id: session.id },
      data: { refreshToken: hashedRt },
    });

    return { user: new UserEntity(user), ...tokens };
  }

  async refreshTokens(userId: string, rt: string) {
    const sessions = await this.prisma.userSession.findMany({
      where: { userId },
    });
    if (!sessions.length) throw new ForbiddenException('Access Denied');

    let session: UserSession | null = null;
    for (const s of sessions) {
      const match = await argon.verify(s.refreshToken, rt);
      if (match) {
        session = s;
        break;
      }
    }

    if (!session) throw new ForbiddenException('Access Denied');

    const user = await this.prisma.user.findUnique({ 
      where: { id: userId },
      include: { 
        roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } },
        permissions: { include: { permission: true } },
      },
    });
    if (!user || user.deletedAt) throw new ForbiddenException('Access Denied');

    if (user.status?.toLowerCase() === 'blocked') {
      throw new ForbiddenException('Your account is restricted, contact support for more information');
    }

    const { roles, permissions } = this.extractUserAuthData(user);
    const tokens = await this.getTokens(user.id, session.id, user.email, user.username, roles, permissions);

    await this.prisma.userSession.update({
      where: { id: session.id },
      data: { refreshToken: await argon.hash(tokens.refresh_token) },
    });

    return tokens;
  }

  async logout(
    userId: string,
    sessionId?: string,
    ip?: string,
    device?: string,
  ) {
    // Proactively mark user as offline in presence system
    await this.presence.forceOffline(userId);

    if (sessionId) {
      const session = await this.prisma.userSession.findUnique({
        where: { id: sessionId },
      });
      if (!session || session.userId !== userId) {
        throw new UnauthorizedException();
      }

      await this.activity.recordActivity(userId, 'logout', 'Logged out', {
        ip,
        device,
      });

      await this.prisma.userSession.delete({ where: { id: sessionId } });
    } else {
      await this.activity.recordActivity(
        userId,
        'logout',
        'Logged out all sessions',
        { ip, device },
      );

      await this.prisma.userSession.deleteMany({ where: { userId } });
    }
  }

  async listSessions(userId: string, pagination: PaginationDto): Promise<PaginatedResult<SessionEntity>> {
    const sessions = await this.prisma.userSession.findMany({
      where: { userId },
    });

    const mappedSessions = sessions.map((session) => new SessionEntity(session));
    return paginate(null, mappedSessions, pagination);
    // return paginate(this.prisma, 'userSession', { where: { userId } }, pagination);
  }

  async hashPassword(password: string): Promise<string> {
    try {
      const hash = await argon.hash(password);
      return hash;
    } catch (err) {
      throw new Error('Failed to hash password');
    }
  }

  private extractUserAuthData(user: any) {
    const roles: string[] = user.roles?.map((ur: any) => ur.role.name) || [];
    
    // Combine direct permissions and role-based permissions
    const directPermissions = user.permissions?.map((up: any) => up.permission.name) || [];
    const rolePermissions = user.roles?.flatMap((ur: any) => ur.role.permissions.map((rp: any) => rp.permission?.name || rp.name)) || [];
    
    // Deduplicate permissions
    const permissions = [...new Set([...directPermissions, ...rolePermissions])].filter(Boolean);

    return { roles, permissions };
  }

  private async getTokens(userId: string, sessionId: string, email: string, username: string, roles: string[] = [], permissions: string[] = []) {
    const [at, rt] = await Promise.all([
      this.jwtService.signAsync(
        { sub: userId, sid: sessionId, email, username, roles, permissions },
        {
          // CR-03: no fallback. Signing with a repo-public literal is an
          // authentication bypass; fail closed if the secret is unset.
          secret: requireConfig(this.config, 'JWT_ACCESS_SECRET'),
          // expiresIn: '7d',
          expiresIn: '1d',
        },
      ),
      this.jwtService.signAsync(
        { sub: userId, sid: sessionId, email, username, roles, permissions },
        {
          // CR-03: no fallback. See above.
          secret: requireConfig(this.config, 'JWT_REFRESH_SECRET'),
          expiresIn: '7d',
        },
      ),
    ]);
    return { access_token: at, refresh_token: rt };
  }
}
