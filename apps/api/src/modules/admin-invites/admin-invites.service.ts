import { 
  ConflictException, 
  Injectable, 
  NotFoundException, 
  BadRequestException,
  InternalServerErrorException
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { AuthService } from '../auth/auth.service';
import { RolesService, ensureDefaultAdminPermission } from '../roles/roles.service';
import { PermissionsService } from '../permissions/permissions.service';
import { CreateAdminInviteDto, CompleteAdminInviteDto } from './dto';
import * as crypto from 'crypto';

@Injectable()
export class AdminInvitesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
    private readonly authService: AuthService,
    private readonly rolesService: RolesService,
    private readonly permissionsService: PermissionsService,
  ) {}

  async createInvite(dto: CreateAdminInviteDto) {
    // Check if user already exists
    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });
    if (existingUser) {
      throw new ConflictException('User with this email already exists');
    }

    // Check if active invite already exists
    const existingInvite = await this.prisma.adminInvite.findFirst({
      where: { 
        email: dto.email.toLowerCase(),
        status: 'pending',
        expiresAt: { gt: new Date() }
      },
    });

    // Generate secure token
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7); // 7 days expiry

    let invite;
    if (existingInvite) {
      // Update existing invite with new token and expiry
      invite = await this.prisma.adminInvite.update({
        where: { id: existingInvite.id },
        data: {
          firstName: dto.firstName,
          lastName: dto.lastName,
          roleName: dto.roleName,
          permissionNames: dto.permissionNames,
          token,
          expiresAt,
        }
      });
    } else {
      // Create new invite
      invite = await this.prisma.adminInvite.create({
        data: {
          email: dto.email.toLowerCase(),
          firstName: dto.firstName,
          lastName: dto.lastName,
          roleName: dto.roleName,
          permissionNames: dto.permissionNames,
          token,
          expiresAt,
        },
      });
    }

    // Send invite email
    const inviteLink = `${process.env.WEBSITE_URL}/auth/login?token=${token}`;
    await this.mailService.queueMail({
      to: dto.email,
      subject: 'Invitation to join Skillgap Admin',
      templateName: 'admin-invite',
      context: {
        firstName: dto.firstName,
        lastName: dto.lastName,
        roleName: dto.roleName,
        inviteLink,
      },
    });

    return { message: 'Invitation sent successfully', inviteId: invite.id };
  }

  async validateToken(token: string) {
    const invite = await this.prisma.adminInvite.findUnique({
      where: { token },
    });

    if (!invite || invite.status !== 'pending' || invite.expiresAt < new Date()) {
      throw new NotFoundException('Invalid or expired invitation token');
    }

    return {
      email: invite.email,
      firstName: invite.firstName,
      lastName: invite.lastName,
      roleName: invite.roleName,
      permissionNames: invite.permissionNames,
    };
  }

  async completeInvite(token: string, dto: CompleteAdminInviteDto) {
    const invite = await this.prisma.adminInvite.findUnique({
      where: { token },
    });

    if (!invite || invite.status !== 'pending' || invite.expiresAt < new Date()) {
      throw new BadRequestException('Invalid or expired invitation token');
    }

    // Hash password
    const hashedPassword = await this.authService.hashPassword(dto.password);

    try {
      const user = await this.prisma.$transaction(async (tx) => {
        // 1. Create User
        const user = await tx.user.create({
          data: {
            email: invite.email.toLowerCase(),
            firstname: dto.firstName,
            lastname: dto.lastName,
            username: dto.username.toLowerCase(),
            phone: dto.phone,
            password: hashedPassword,
            status: 'active',
          },
        });

        // 2. Assign Role
        const role = await tx.role.findUnique({ where: { name: invite.roleName.toLowerCase() } });
        if (!role) throw new NotFoundException(`Role ${invite.roleName} not found`);
        
        await tx.userRole.create({
          data: { userId: user.id, roleId: role.id }
        });

        // Phase 8 / plan 08-07: ensure the direct `view dashboard` grant for the
        // admin/super-admin invite role (role-scoped no-op otherwise) inside the
        // same transaction, so the website direct-only surface agrees with the
        // merged login JWT even when the invite omits the permission.
        await ensureDefaultAdminPermission(tx, user.id, invite.roleName);

        // 3. Assign Permissions
        if (invite.permissionNames.length > 0) {
          const permissions = await tx.permission.findMany({
            where: { name: { in: invite.permissionNames } }
          });
          
          // HI-01: the default `view dashboard` grant written above may already
          // be present in `invite.permissionNames` (the website admin dialog
          // populates the list from the selected role's permissions, which
          // includes `view dashboard`). `skipDuplicates` makes this insert
          // idempotent so the `(userId, permissionId)` composite-PK collision no
          // longer throws P2002 and permanently fails invite completion.
          await tx.userPermission.createMany({
            data: permissions.map(p => ({
              userId: user.id,
              permissionId: p.id
            })),
            skipDuplicates: true,
          });
        }

        // 4. Update Invite Status
        await tx.adminInvite.update({
          where: { id: invite.id },
          data: { status: 'accepted' }
        });

        return user;
      }, { timeout: 15000 });

      // 5. Create Session (outside transaction to ensure user is committed)
      return this.authService.createSession(user.id, user.email, 'Invite Signup', '0.0.0.0');
    } catch (error) {
      if (error.code === 'P2002') {
        throw new ConflictException('Username or phone number already in use');
      }
      console.error('Error completing invite:', error);
      throw new InternalServerErrorException('Failed to complete registration');
    }
  }
}
