import { Injectable, NotFoundException, BadRequestException, ConflictException, Inject } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { plainToInstance } from 'class-transformer';
import { PrismaService } from 'src/prisma/prisma.service';
import { MediaService } from '../media/media.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { QueryCategoryDto } from './dto/query-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { CategoryResponseDto, CategoryStatsDto, PaginatedCategoryResponseDto } from './dto/category-response.dto';
import { CategoryMode, Prisma, Category } from '@skillgap/prisma';
import { AuditService } from './audit.service';

/**
 * Result of a paginated category query
 */
export interface PaginatedCategories {
  data: CategoryResponseDto[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

/**
 * Statistics for category management
 */
export interface CategoryStats {
  totalCategories: number;
  parentCategories: number;
  subcategories: number;
  categoriesWithContests: number;
  categoriesWithUsers: number;
  onlineCategories: number;
  offlineCategories: number;
  bothCategories: number;
  teamBasedCategories: number;
}

/**
 * Recursive category tree node
 */
export interface CategoryTreeNode extends Category {
  children: CategoryTreeNode[];
}

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mediaService: MediaService,
    private readonly auditService: AuditService,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
  ) {}

  /**
   * Invalidate all category-related cache entries.
   * Uses the store's reset method for Redis cache.
   */
  private async invalidateCache(): Promise<void> {
    try {
      // Try multiple methods based on different cache-manager versions
      const manager = this.cacheManager as any;
      
      if (typeof manager.reset === 'function') {
        await manager.reset();
      } else if (typeof manager.clear === 'function') {
        await manager.clear();
      } else if (manager.store) {
        if (typeof manager.store.reset === 'function') {
          await manager.store.reset();
        } else if (typeof manager.store.clear === 'function') {
          await manager.store.clear();
        } else if (manager.store.client?.flushdb) {
          await manager.store.client.flushdb();
        }
      }
      
      // For Redis specifically, we might also want to try this if using cache-manager-redis-yet
      if (manager.store?.client?.flushdb) {
        await manager.store.client.flushdb();
      }
      
    } catch (error) {
      console.error('Categories cache invalidation failed:', error);
    }
  }

  /**
   * Get all categories with filtering, search and pagination.
   * 
   * @param query Filtering and pagination parameters
   * @returns Paginated list of categories with their child count and active contest count
   */
  async findAll(query: QueryCategoryDto): Promise<PaginatedCategories> {
    const { parentId, mode, isTeamBased, search, page = 1, limit = 10 } = query;
    const where: Prisma.CategoryWhereInput = {
      deletedAt: null,
    };

    if (parentId === 'root') {
      where.parentId = null;
    } else if (parentId) {
      where.parentId = parentId;
    }

    if (mode) {
      if (mode === CategoryMode.online || mode === CategoryMode.offline) {
        where.mode = { in: [mode, CategoryMode.both] };
      } else {
        where.mode = mode;
      }
    }

    if (isTeamBased !== undefined) {
      where.isTeamBased = isTeamBased;
    }

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.category.findMany({
        where,
        include: {
          children: true,
          _count: {
            select: { contests: true },
          },
        },
        orderBy: { name: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.category.count({ where }),
    ]) as [PaginatedCategories['data'], number];

    const result = plainToInstance(PaginatedCategoryResponseDto, {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
    return result;
  }

  /**
   * Get trending categories based on active contests and unique user participation.
   * Trending score = (count of active contests) + (count of unique participating users).
   * 
   * @returns Top 10 categories by activity score
   */
  async getTrendingCategories(): Promise<CategoryResponseDto[]> {
    // Optimized raw SQL query to count active contests and unique users per category
    const trending = await this.prisma.$queryRaw<any[]>`
      SELECT 
        c.id, 
        c.name, 
        c.image, 
        c.description,
        CAST(COUNT(DISTINCT co.id) AS INTEGER) as contests,
        CAST(COUNT(DISTINCT u.user_id) AS INTEGER) as users
      FROM categories c
      LEFT JOIN contests co ON c.id = co."categoryId" AND co.settled = false AND co."isGroup" = false
      LEFT JOIN (
        SELECT "categoryId", "hostId" as user_id FROM contests WHERE settled = false AND "isGroup" = false
        UNION
        SELECT "categoryId", "opponentId" as user_id FROM contests WHERE settled = false AND "isGroup" = false AND "opponentId" IS NOT NULL
      ) u ON c.id = u."categoryId"
      WHERE c."deletedAt" IS NULL
      GROUP BY c.id
      ORDER BY (COUNT(DISTINCT co.id) + COUNT(DISTINCT u.user_id)) DESC
      LIMIT 10
    `;

    // If no active contests, return random 10 categories
    if (trending.length === 0 || trending.every(t => (t.contests || 0) === 0)) {
       const random = await this.prisma.category.findMany({ take: 10 });
       return plainToInstance(CategoryResponseDto, random);
    }

    return plainToInstance(CategoryResponseDto, trending.map(t => ({
      ...t,
      _count: { contests: t.contests }
    })));
  }

  /**
   * Get category tree (root categories with nested children).
   * Supports up to 2 levels of subcategories.
   * 
   * @returns Array of root categories with nested children
   */
  async getTree(): Promise<CategoryResponseDto[]> {
    const tree = await this.prisma.category.findMany({
      where: { parentId: null, deletedAt: null },
      include: {
        children: {
          where: { deletedAt: null },
          include: {
            children: {
              where: { deletedAt: null }
            }, 
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    return plainToInstance(CategoryResponseDto, tree);
  }

  /**
   * Get all subcategories (categories that have a parent).
   * Typically used for selection screens where only terminal nodes or games are needed.
   * 
   * @returns Array of categories that are not root categories
   */
  async getSubcategories(): Promise<CategoryResponseDto[]> {
    const subcats = await this.prisma.category.findMany({
      where: {
        parentId: { not: null },
        deletedAt: null,
      },
      include: {
        parent: {
          where: { deletedAt: null }
        },
      },
      orderBy: { name: 'asc' },
    });

    return plainToInstance(CategoryResponseDto, subcats);
  }

  /**
   * Get a single category by ID.
   * 
   * @param id Category UUID
   * @returns Category with its parent and immediate children
   * @throws NotFoundException if category doesn't exist
   */
  async findOne(id: string): Promise<CategoryResponseDto> {
    const category = await this.prisma.category.findFirst({
      where: { id, deletedAt: null },
      include: {
        parent: true,
        children: {
          where: { deletedAt: null }
        },
      },
    });

    if (!category) {
      throw new NotFoundException(`Category with ID ${id} not found`);
    }

    return plainToInstance(CategoryResponseDto, category);
  }

  /**
   * Get comprehensive category statistics for the admin dashboard.
   * 
   * @returns Object containing counts for various category segments
   */
  async getStats(): Promise<CategoryStatsDto> {
    const [
      totalCategories,
      parentCategories,
      subcategories,
      categoriesWithContests,
      categoriesWithUsers,
      onlineCategories,
      offlineCategories,
      bothCategories,
      teamBasedCategories,
    ] = await Promise.all([
      this.prisma.category.count({ where: { deletedAt: null } }),
      this.prisma.category.count({ where: { parentId: null, deletedAt: null } }),
      this.prisma.category.count({ where: { parentId: { not: null }, deletedAt: null } }),
      this.prisma.category.count({ where: { contests: { some: {} }, deletedAt: null } }),
      this.prisma.category.count({ where: { users: { some: {} }, deletedAt: null } }),
      this.prisma.category.count({ where: { mode: CategoryMode.online, deletedAt: null } }),
      this.prisma.category.count({ where: { mode: CategoryMode.offline, deletedAt: null } }),
      this.prisma.category.count({ where: { mode: CategoryMode.both, deletedAt: null } }),
      this.prisma.category.count({ where: { isTeamBased: true, deletedAt: null } }),
    ]);

    return plainToInstance(CategoryStatsDto, {
      totalCategories,
      parentCategories,
      subcategories,
      categoriesWithContests,
      categoriesWithUsers,
      onlineCategories,
      offlineCategories,
      bothCategories,
      teamBasedCategories,
    });
  }

  /**
   * Create a new category with image upload and validation.
   * Enforces name uniqueness, parent existence, and maximum hierarchy depth.
   *
   * @param createCategoryDto Category data
   * @param file Optional image file
   * @returns The created category
   * @throws BadRequestException if validation fails
   * @throws ConflictException if name already exists
   */
  async create(
    createCategoryDto: CreateCategoryDto,
    userId: string,
    file?: Express.Multer.File,
  ): Promise<CategoryResponseDto> {
    // 1. Image validation
    if (file) {
      const upload = await this.mediaService.uploadImage(file.buffer, 'image');
      createCategoryDto.image = upload.secure_url;
    }

    if (!createCategoryDto.image) {
      throw new BadRequestException('Image is required for category creation');
    }

    // 2. Name uniqueness
    const existing = await this.prisma.category.findUnique({
      where: { name: createCategoryDto.name },
    });

    if (existing) {
      throw new ConflictException(`Category with name "${createCategoryDto.name}" already exists`);
    }

    // 3. Parent validation
    if (createCategoryDto.parentId) {
      const parent = await this.prisma.category.findUnique({
        where: { id: createCategoryDto.parentId },
        include: {
          parent: {
            include: {
              parent: {
                include: { parent: { include: { parent: { include: { parent: true } } } } },
              },
            },
          },
        },
      });

      if (!parent) {
        throw new BadRequestException(`Parent category ${createCategoryDto.parentId} not found`);
      }

      // Max depth validation (MAX_DEPTH = 5)
      let depth = 1;
      let currentParent = parent.parent;
      while (currentParent) {
        depth++;
        currentParent = (currentParent as any).parent;
      }

      if (depth >= 5) {
        throw new BadRequestException('Maximum category depth (5) reached');
      }
    }

    try {
      const category = await this.prisma.category.create({
        data: {
          ...createCategoryDto,
          mode: createCategoryDto.mode as CategoryMode,
        },
      });

      await this.auditService.log({
        userId,
        entityType: 'Category',
        entityId: category.id,
        action: 'CREATE',
        newData: category,
      });

      await this.invalidateCache(); // Invalidate all categories cache
      return plainToInstance(CategoryResponseDto, category);
    } catch (error) {
      // Rollback image upload if database creation fails
      if (createCategoryDto.image) {
        const publicId = this.mediaService.extractPublicId(createCategoryDto.image);
        if (publicId) await this.mediaService.deleteImage(publicId);
      }
      throw error;
    }
  }

  /**
   * Update an existing category.
   * 
   * @param id Category UUID
   * @param updateCategoryDto Updated data
   * @param file Optional new image file
   * @returns The updated category
   * @throws NotFoundException if category doesn't exist
   * @throws BadRequestException for circular references or invalid parent
   */
  async update(id: string, updateCategoryDto: UpdateCategoryDto, userId: string, file?: Express.Multer.File): Promise<CategoryResponseDto> {
    const existing = await this.prisma.category.findFirst({
      where: { id, deletedAt: null },
    });

    if (!existing) {
      throw new NotFoundException(`Category with ID ${id} not found`);
    }

    // Circular reference check
    if (updateCategoryDto.parentId === id) {
      throw new BadRequestException('A category cannot be its own parent');
    }

    // Parent validation
    if (updateCategoryDto.parentId) {
      const parent = await this.prisma.category.findUnique({
        where: { id: updateCategoryDto.parentId },
      });

      if (!parent) {
        throw new BadRequestException(`Parent category ${updateCategoryDto.parentId} not found`);
      }
    }

    if (file) {
      if (existing.image) {
        const publicId = this.mediaService.extractPublicId(existing.image);
        if (publicId) await this.mediaService.deleteImage(publicId);
      }

      const upload = await this.mediaService.uploadImage(file.buffer, 'image');
      updateCategoryDto.image = upload.secure_url;
    }

    const updated = await this.prisma.category.update({
      where: { id },
      data: {
        ...updateCategoryDto,
        mode: updateCategoryDto.mode as CategoryMode,
      },
    });

    await this.auditService.log({
      userId,
      entityType: 'Category',
      entityId: id,
      action: 'UPDATE',
      oldData: existing,
      newData: updated,
    });

        await this.invalidateCache(); // Invalidate all categories cache
    return plainToInstance(CategoryResponseDto, updated);
  }

  /**
   * Remove a category from the system.
   * Prevents deletion if the category has children or active contests.
   * 
   * @param id Category UUID
   * @returns The deleted category
   * @throws NotFoundException if category doesn't exist
   * @throws BadRequestException if category has dependents
   */
  async remove(id: string, userId: string): Promise<CategoryResponseDto> {
    const category = await this.prisma.category.findFirst({
      where: { id, deletedAt: null },
      include: {
        children: { where: { deletedAt: null } },
        contests: true,
      },
    });

    if (!category) {
      throw new NotFoundException(`Category with ID ${id} not found`);
    }

    if (category.children.length > 0) {
      throw new BadRequestException('Cannot delete category because it has subcategories');
    }

    if (category.contests.length > 0) {
      throw new BadRequestException('Cannot delete category because it has associated contests');
    }

    const deleted = await this.prisma.category.update({
      where: { id },
      data: { 
        deletedAt: new Date(),
        name: `${category.name}_deleted_${Date.now()}` // Allow name reuse
      },
    });

    await this.auditService.log({
      userId,
      entityType: 'Category',
      entityId: id,
      action: 'SOFT_DELETE',
      oldData: category,
    });

        await this.invalidateCache(); // Invalidate all categories cache
    return plainToInstance(CategoryResponseDto, deleted);
  }

  /**
   * Batch update category images using a list of files.
   * Each file's fieldname is expected to be a Category UUID.
   * 
   * @param files Array of uploaded files
   * @returns Array of update results (success/error)
   */
  async batchUpdateImages(files: Express.Multer.File[]): Promise<{ id: string; status: string; url?: string; message?: string }[]> {
    const results: { id: string; status: string; url?: string; message?: string }[] = [];

    for (const file of files) {
      const categoryId = file.fieldname;
      
      const category = await this.prisma.category.findUnique({
        where: { id: categoryId },
      });

      if (!category) {
        results.push({ id: categoryId, status: 'error', message: 'Not found' });
        continue;
      }

      try {
        // Delete old image if exists
        if (category.image) {
          const publicId = this.mediaService.extractPublicId(category.image);
          if (publicId) {
            await this.mediaService.deleteImage(publicId);
          }
        }

        // Upload new image
        const upload = await this.mediaService.uploadImage(file.buffer, 'image');
        
        await this.prisma.category.update({
          where: { id: categoryId },
          data: { image: upload.secure_url },
        });

        results.push({ id: categoryId, status: 'success', url: upload.secure_url });
      } catch (error: any) {
        results.push({ id: categoryId, status: 'error', message: error.message });
      }
    }

    return results;
  }
}
