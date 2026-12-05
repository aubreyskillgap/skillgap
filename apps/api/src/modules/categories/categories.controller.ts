import { Controller, Get, Post, Body, Patch, Param, Delete, Query, UsePipes, ValidationPipe, UseInterceptors, UploadedFile, UploadedFiles, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiConsumes, ApiBody, ApiBearerAuth } from '@nestjs/swagger';
import { FileInterceptor, FilesInterceptor, AnyFilesInterceptor } from '@nestjs/platform-express';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { QueryCategoryDto } from './dto/query-category.dto';
import { CategoriesService } from './categories.service';
import { CategoryResponseDto, PaginatedCategoryResponseDto, CategoryStatsDto } from './dto/category-response.dto';
import { Public } from 'src/common/decorators/public.decorator';
import { FileValidationPipe } from 'src/common/pipes/file-validation.pipe';
import { CacheInterceptor, CacheKey, CacheTTL } from '@nestjs/cache-manager';
import { Throttle } from '@nestjs/throttler';
import { Permissions } from '../permissions/decorators/permissions.decorator';

@ApiTags('Categories')
@Controller('categories')
@UseInterceptors(CacheInterceptor)
export class CategoriesController {
  constructor(
    private readonly categoriesService: CategoriesService,
  ) {}

  /**
   * GET /categories
   * Query params:
   *   - parentId: 'root' | uuid - filter by parent
   */
  @Public()
  @Get()
  @ApiOperation({ summary: 'Get all categories with filtering and pagination' })
  @ApiResponse({ status: 200, type: PaginatedCategoryResponseDto })
  async findAll(@Query() query: QueryCategoryDto) {
    return this.categoriesService.findAll(query);
  }

  /**
   * GET /categories/trending
   * Returns top 10 trending categories based on active contests
   */
  @Public()
  @Get('trending')
  @ApiOperation({ summary: 'Get top 10 trending categories based on activity score' })
  @ApiResponse({ status: 200, type: [CategoryResponseDto] })
  async getTrending() {
    return this.categoriesService.getTrendingCategories();
  }

  /**
   * GET /categories/tree
   * Returns categories as a nested tree structure
   */
  @Public()
  @Get('tree')
  @ApiOperation({ summary: 'Get all categories as a nested tree structure' })
  @ApiResponse({ status: 200, type: [CategoryResponseDto] })
  async getTree() {
    return this.categoriesService.getTree();
  }

  /**
   * GET /categories/subcategories
   * Returns all subcategories (for "Preferred Games" screen)
   */
  @Public()
  @Get('subcategories')
  @ApiOperation({ summary: 'Get all leaf-level subcategories' })
  @ApiResponse({ status: 200, type: [CategoryResponseDto] })
  async getSubcategories() {
    return this.categoriesService.getSubcategories();
  }

  /**
   * GET /categories/stats
   * Returns category statistics for executive dashboard
   */
  @Get('stats')
  @Permissions('manage categories')
  @ApiOperation({ summary: 'Get category distribution statistics for analytics dashboard' })
  @ApiResponse({ status: 200, type: CategoryStatsDto })
  async getStats() {
    return this.categoriesService.getStats();
  }

  /**
   * GET /categories/:id
   */
  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get a single category by ID' })
  @ApiResponse({ status: 200, type: CategoryResponseDto })
  @ApiResponse({ status: 404, description: 'Category not found' })
  async findOne(@Param('id') id: string) {
    return this.categoriesService.findOne(id);
  }

  /**
   * POST /categories
   */
  @ApiBearerAuth()
  @Post()
  @Permissions('manage categories')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @UseInterceptors(FileInterceptor('image'))
  @UsePipes(new ValidationPipe({ whitelist: true }))
  @ApiOperation({ summary: 'Create a new category with an optional image' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        description: { type: 'string' },
        parentId: { type: 'string' },
        mode: { type: 'string', enum: ['online', 'offline', 'both'] },
        isTeamBased: { type: 'boolean' },
        image: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiResponse({ status: 201, type: CategoryResponseDto })
  async create(
    @Body() createCategoryDto: CreateCategoryDto,
    @Req() req: any,
    @UploadedFile(new FileValidationPipe()) file?: Express.Multer.File,
  ): Promise<CategoryResponseDto> {
    return this.categoriesService.create(createCategoryDto, req.user.sub, file);
  }

  /**
   * POST /categories/batch-update
   * Accepts multiple files for batch updating category images
   */
  @ApiBearerAuth()
  @Post('batch-update-images')
  @Permissions('manage categories')
  @Throttle({ default: { limit: 2, ttl: 60000 } })
  @UseInterceptors(FilesInterceptor('files'))
  @ApiOperation({ summary: 'Batch update category images' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        files: {
          type: 'array',
          items: { type: 'string', format: 'binary' },
        },
      },
    },
  })
  @ApiResponse({ status: 200, type: [CategoryResponseDto] })
  async batchUpdate(@UploadedFiles() files: Express.Multer.File[]) {
    return this.categoriesService.batchUpdateImages(files);
  }

  /**
   * PATCH /categories/:id
   */
  @ApiBearerAuth()
  @Patch(':id')
  @Permissions('manage categories')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @UseInterceptors(FileInterceptor('image'))
  @UsePipes(new ValidationPipe({ whitelist: true }))
  @ApiOperation({ summary: 'Update an existing category' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        description: { type: 'string' },
        parentId: { type: 'string' },
        mode: { type: 'string', enum: ['online', 'offline', 'both'] },
        isTeamBased: { type: 'boolean' },
        image: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiResponse({ status: 200, type: CategoryResponseDto })
  async update(
    @Param('id') id: string,
    @Body() updateCategoryDto: UpdateCategoryDto,
    @Req() req: any,
    @UploadedFile(new FileValidationPipe()) file?: Express.Multer.File,
  ): Promise<CategoryResponseDto> {
    return this.categoriesService.update(id, updateCategoryDto, req.user.sub, file);
  }

  /**
   * DELETE /categories/:id
   */
  @ApiBearerAuth()
  @Delete(':id')
  @Permissions('manage categories')
  @ApiOperation({ summary: 'Delete a category' })
  @ApiResponse({ status: 200, type: CategoryResponseDto })
  @ApiResponse({ status: 400, description: 'Cannot delete category with children or active contests' })
  async remove(@Param('id') id: string, @Req() req: any): Promise<CategoryResponseDto> {
    return this.categoriesService.remove(id, req.user.sub);
  }
}
