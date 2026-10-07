import {
  Controller,
  Get,
  Put,
  Post,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  UseInterceptors,
  UploadedFiles,
  Req,
  Patch,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/guards';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdatePreferencesDto } from './dto/update-preferences.dto';
import { SavePreferredCategoriesDto } from './dto/save-preferred-categories.dto';
import { UpdatePushTokenDto } from './dto/update-push-token.dto';
import { DirectoryQueryDto } from './dto/directory-query.dto';
import { PaginationDto } from 'src/common/dto/pagination.dto';
import { memoryStorage } from 'multer';
import { PresenceService } from '../events/presence.service';
import { Permissions } from '../permissions/decorators/permissions.decorator';

const upload = memoryStorage();

@UseGuards(JwtAuthGuard)
@Controller('users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly presenceService: PresenceService,
  ) {}

  @Get('presence')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  async getPresence(@Query('ids') ids: string | string[]) {
    // WR-03: cap the fan-out. Each id costs 4 Redis round-trips, so an
    // unbounded list is an authenticated amplification vector. Combined with
    // the route throttle this bounds Redis load per client.
    const userIds = (Array.isArray(ids) ? ids : ids ? [ids] : []).slice(0, 100);
    return this.presenceService.getOnlineStatus(userIds);
  }

  @Get()
  @Permissions('manage admins', 'manage permissions')
  async getAllUsers(@Req() req: any, @Query() pagination: PaginationDto) {
    return this.usersService.getAllUsers(pagination, req.user.sub);
  }

  @Get('me')
  async getMe(@Req() req: any) {
    return this.usersService.getUserById(req.user.sub);
  }

  @Get('leaderboard')
  async getLeaderboard(@Query() pagination: PaginationDto) {
    return this.usersService.getLeaderboard(pagination);
  }

  /**
   * GET /users/directory
   * Keyset-paginated player directory ordered online-first, then
   * Open-to-Contest-first. Must be declared BEFORE `@Get(':id')` so
   * "directory" is not matched as a user id (RESEARCH Pitfall 1).
   * Class-level `JwtAuthGuard` gates the route; never `@Public()` (T-03-01).
   */
  @Get('directory')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  async getDirectory(@Req() req: any, @Query() query: DirectoryQueryDto) {
    return this.usersService.getDirectory(req.user.sub, query);
  }

  @Get('username/:username')
  async getUserByUsername(
    @Req() req: any,
    @Param('username') username: string,
  ) {
    return this.usersService.getUserByUsername(username, req.user.sub);
  }

  @Get('search')
  async searchUsers(
    @Req() req: any,
    @Query('q') q: string,
    @Query('limit') limit: number = 5,
  ) {
    return this.usersService.searchUsers(q, limit, req.user.sub);
  }

  @Get(':id')
  async getUserById(@Req() req: any, @Param('id') id: string) {
    return this.usersService.getUserById(id, req.user.sub);
  }

  @Put(':userId')
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'profilePhoto', maxCount: 1 },
        { name: 'backgroundPhoto', maxCount: 1 },
      ],
      { storage: upload, limits: { fileSize: 150 * 1024 * 1024 } },
    ),
  )
  async updateProfile(
    @Param('userId') userId: string,
    @Body() dto: UpdateProfileDto,
    @UploadedFiles()
    files: {
      profilePhoto?: Express.Multer.File[];
      backgroundPhoto?: Express.Multer.File[];
    },
  ) {
    return this.usersService.updateProfile(userId, dto, files);
  }

  /**
   * DELETE /users/me
   * Allows an authenticated user to soft-delete their own account.
   * Must be defined BEFORE :userId so NestJS doesn't match "me" as a param.
   */
  @Delete('me')
  async deleteSelf(@Req() req: any) {
    return this.usersService.softDeleteSelf(req.user.sub);
  }

  @Delete(':userId')
  @Permissions('manage admins', 'manage players')
  async deleteUser(@Param('userId') userId: string) {
    return this.usersService.deleteUser(userId);
  }

  /**
   * POST /users/preferred-categories
   * Save user's preferred categories/games
   */
  @Post('preferred-categories')
  async savePreferredCategories(
    @Req() req: any,
    @Body() dto: SavePreferredCategoriesDto,
  ) {
    const userId = req.user.sub;
    return this.usersService.savePreferredCategories(userId, dto.categoryIds);
  }

  /**
   * GET /users/preferred-categories
   * Get current user's preferred categories
   */
  @Get('me/preferred-categories')
  async getMyPreferredCategories(@Req() req: any) {
    const userId = req.user.sub;
    return this.usersService.getPreferredCategories(userId);
  }

  /**
   * POST /users/preferences
   * Update user preferences (e.g., darkMode, openToContest)
   */
  @Post('preferences')
  async updatePreferences(@Req() req: any, @Body() dto: UpdatePreferencesDto) {
    const userId = req.user.sub;
    return this.usersService.updatePreferences(userId, dto);
  }

  /**
   * PATCH /users/push-token
   * Update the user's Expo push token for notifications
   */
  @Patch('push-token')
  async updatePushToken(@Req() req: any, @Body() dto: UpdatePushTokenDto) {
    const userId = req.user.sub;
    return this.usersService.updatePushToken(userId, dto.token);
  }
}
