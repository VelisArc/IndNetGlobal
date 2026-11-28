import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import { Brackets, DataSource, Repository } from 'typeorm';
import { User } from '../iam/entities/user.entity';
import {
  Article,
  ArticleStatus,
  ArticleVisibility,
} from './entities/article.entity';
import { ArticleVersion } from './entities/article-version.entity';
import { Category } from './entities/category.entity';
import {
  CreateArticleDto,
  CreateCategoryDto,
  KnowledgeListQueryDto,
  UpdateArticleDto,
  UpdateCategoryDto,
} from './dto/knowledge-management.dto';

const ADMIN_ROLES = new Set([
  'owner',
  'workspace_owner',
  'org_admin',
  'organization_admin',
  'admin',
  'super_admin',
]);

@Injectable()
export class KnowledgeManagementService {
  constructor(
    @InjectRepository(Article) private readonly articles: Repository<Article>,
    @InjectRepository(ArticleVersion)
    private readonly versions: Repository<ArticleVersion>,
    @InjectRepository(Category) private readonly categories: Repository<Category>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly dataSource: DataSource,
  ) {}

  async listCategories(organizationId: string): Promise<Category[]> {
    return this.categories.find({
      where: { organization_id: organizationId, is_active: true },
      order: { sort_order: 'ASC', name: 'ASC' },
    });
  }

  async createCategory(
    organizationId: string,
    userId: string,
    dto: CreateCategoryDto,
  ): Promise<Category> {
    this.assertText(dto.name, 'name');
    this.assertNotNullValues(dto, ['name', 'sort_order', 'is_active']);
    await this.assertCategoryParent(organizationId, dto.parent_category_id);
    const slug = await this.uniqueSlug(
      organizationId,
      dto.slug || dto.name,
      this.categories,
    );
    const category = this.categories.create({
      ...dto,
      slug,
      organization_id: organizationId,
      created_by_id: userId,
    });
    try {
      return await this.categories.save(category);
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new ConflictException('A category with this slug already exists');
      }
      throw error;
    }
  }

  async updateCategory(
    organizationId: string,
    id: string,
    dto: UpdateCategoryDto,
  ): Promise<Category> {
    const category = await this.findCategory(organizationId, id);
    if (dto.name !== undefined) this.assertText(dto.name, 'name');
    this.assertNotNullValues(dto, ['name', 'sort_order', 'is_active']);
    if (dto.parent_category_id !== undefined) {
      await this.assertCategoryParent(organizationId, dto.parent_category_id, id);
    }
    if (dto.slug !== undefined) {
      category.slug = await this.uniqueSlug(
        organizationId,
        dto.slug,
        this.categories,
        id,
      );
    }
    Object.assign(category, dto, { slug: category.slug });
    try {
      return await this.categories.save(category);
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new ConflictException('A category with this slug already exists');
      }
      throw error;
    }
  }

  async listArticles(
    organizationId: string,
    user: User,
    query: KnowledgeListQueryDto,
  ): Promise<{ items: Article[]; total: number; page: number; limit: number }> {
    const page = Math.max(1, Math.floor(Number(query.page) || 1));
    const limit = Math.min(100, Math.max(1, Math.floor(Number(query.limit) || 25)));
    const admin = this.isAdmin(user);
    const builder = this.articles
      .createQueryBuilder('article')
      .leftJoin(User, 'author', 'author.id = article.author_id')
      .where('article.organization_id = :organizationId', { organizationId });

    if (!admin) {
      builder.andWhere(
        new Brackets((visibility) => {
          visibility
            .where('article.visibility IN (:...sharedVisibilities)', {
              sharedVisibilities: [
                ArticleVisibility.ORGANIZATION,
                ArticleVisibility.PUBLIC,
              ],
            })
            .orWhere(
              'article.visibility = :privateVisibility AND article.author_id = :userId',
              { privateVisibility: ArticleVisibility.PRIVATE, userId: user.id },
            );
          if (user.team_id) {
            visibility.orWhere(
              'article.visibility = :teamVisibility AND author.team_id = :teamId',
              { teamVisibility: ArticleVisibility.TEAM, teamId: user.team_id },
            );
          }
          if (user.department) {
            visibility.orWhere(
              'article.visibility = :departmentVisibility AND author.department = :department',
              {
                departmentVisibility: ArticleVisibility.DEPARTMENT,
                department: user.department,
              },
            );
          }
        }),
      );
      builder.andWhere(
        new Brackets((status) =>
          status
            .where('article.status = :published', {
              published: ArticleStatus.PUBLISHED,
            })
            .orWhere('article.author_id = :userId', { userId: user.id }),
        ),
      );
    }

    if (query.type) {
      builder.andWhere('article.type = :type', { type: query.type });
    }
    if (query.category_id) {
      builder.andWhere('article.category_id = :categoryId', {
        categoryId: query.category_id,
      });
    }
    const search = query.search?.trim().toLowerCase();
    if (search) {
      builder.andWhere(
        '(LOWER(article.title) LIKE :search OR LOWER(article.excerpt) LIKE :search OR LOWER(article.slug) LIKE :search)',
        { search: `%${search}%` },
      );
    }

    const [items, total] = await builder
      .orderBy('article.is_featured', 'DESC')
      .addOrderBy('article.updated_at', 'DESC')
      .addOrderBy('article.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getArticle(
    organizationId: string,
    id: string,
    user: User,
  ): Promise<Article> {
    const article = await this.findArticle(organizationId, id);
    await this.assertCanRead(article, user);
    await this.articles.increment(
      { id, organization_id: organizationId },
      'view_count',
      1,
    );
    article.view_count = (article.view_count || 0) + 1;
    return article;
  }

  async createArticle(
    organizationId: string,
    userId: string,
    dto: CreateArticleDto,
  ): Promise<Article> {
    this.assertText(dto.title, 'title');
    this.assertNotNullValues(dto, ['title', 'type', 'visibility', 'allow_comments']);
    const category = dto.category_id
      ? await this.findCategory(organizationId, dto.category_id)
      : null;
    if (category && !category.is_active) {
      throw new BadRequestException('Cannot use an inactive category');
    }
    const slug = await this.uniqueSlug(
      organizationId,
      dto.slug || dto.title,
      this.articles,
    );
    const article = this.articles.create({
      ...dto,
      slug,
      category_name: category?.name || null,
      status: ArticleStatus.DRAFT,
      version: 1,
      author_id: userId,
      organization_id: organizationId,
    });
    try {
      return await this.articles.save(article);
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new ConflictException('An article with this slug already exists');
      }
      throw error;
    }
  }

  async updateArticle(
    organizationId: string,
    id: string,
    user: User,
    dto: UpdateArticleDto,
  ): Promise<Article> {
    const fields = Object.keys(dto).filter((key) => (dto as any)[key] !== undefined);
    if (!fields.length) throw new BadRequestException('Provide at least one field to update');
    if (dto.title !== undefined) this.assertText(dto.title, 'title');
    this.assertNotNullValues(dto, ['title', 'type', 'visibility', 'allow_comments']);

    return this.dataSource.transaction(async (manager) => {
      const articleRepository = manager.getRepository(Article);
      const versionRepository = manager.getRepository(ArticleVersion);
      const articleQuery = articleRepository
        .createQueryBuilder('article')
        .where('article.id = :id AND article.organization_id = :organizationId', {
          id,
          organizationId,
        });
      if (this.dataSource.options.type === 'postgres') {
        articleQuery.setLock('pessimistic_write');
      }
      const article = await articleQuery.getOne();
      if (!article) throw new NotFoundException('Article not found');
      if (!this.isAdmin(user) && article.author_id !== user.id) {
        throw new ForbiddenException('Only the article author or an organization admin can edit it');
      }

      let categoryName = article.category_name;
      if (dto.category_id !== undefined) {
        if (dto.category_id) {
          const category = await manager.getRepository(Category).findOne({
            where: { id: dto.category_id, organization_id: organizationId },
          });
          if (!category || !category.is_active) {
            throw new BadRequestException('Category is missing, inactive, or outside this organization');
          }
          categoryName = category.name;
        } else {
          categoryName = null;
        }
      }

      if (dto.slug !== undefined) {
        const slug = this.slugify(dto.slug);
        const duplicate = await articleRepository.findOne({
          where: { organization_id: organizationId, slug },
          select: ['id'],
        });
        if (duplicate && duplicate.id !== id) {
          throw new ConflictException('An article with this slug already exists');
        }
        dto.slug = slug;
      }

      const previousVersion = article.version || 1;
      await versionRepository.save(
        versionRepository.create({
          version: previousVersion,
          title: article.title,
          excerpt: article.excerpt,
          content: article.content,
          tags: article.tags,
          keywords: article.keywords,
          change_summary: dto.change_summary,
          created_by_id: user.id,
          article_id: article.id,
          organization_id: organizationId,
        }),
      );

      const { change_summary: _changeSummary, ...editable } = dto;
      Object.assign(article, editable, { category_name: categoryName });
      article.version = previousVersion + 1;
      // Any content revision invalidates prior review/publication approval.
      article.status = ArticleStatus.DRAFT;
      article.reviewer_id = null;
      article.reviewed_at = null;
      article.approved_by_id = null;
      article.approved_at = null;
      article.published_by_id = null;
      article.published_at = null;
      return articleRepository.save(article);
    });
  }

  async getArticleVersions(
    organizationId: string,
    articleId: string,
    user: User,
  ): Promise<ArticleVersion[]> {
    const article = await this.findArticle(organizationId, articleId);
    await this.assertCanRead(article, user);
    return this.versions.find({
      where: { organization_id: organizationId, article_id: articleId },
      order: { version: 'DESC' },
    });
  }

  async submitForReview(
    organizationId: string,
    id: string,
    user: User,
  ): Promise<Article> {
    const article = await this.findArticle(organizationId, id);
    this.assertCanManage(article, user);
    if (article.status !== ArticleStatus.DRAFT) {
      throw new ConflictException('Only a draft article can be submitted for review');
    }
    article.status = ArticleStatus.IN_REVIEW;
    article.reviewer_id = null;
    article.reviewed_at = null;
    return this.articles.save(article);
  }

  async approveArticle(
    organizationId: string,
    id: string,
    user: User,
  ): Promise<Article> {
    this.assertAdmin(user);
    const article = await this.findArticle(organizationId, id);
    if (article.status !== ArticleStatus.IN_REVIEW) {
      throw new ConflictException('Only an article in review can be approved');
    }
    article.status = ArticleStatus.APPROVED;
    article.reviewer_id = user.id;
    article.reviewed_at = new Date();
    article.approved_by_id = user.id;
    article.approved_at = article.reviewed_at;
    return this.articles.save(article);
  }

  async publishArticle(
    organizationId: string,
    id: string,
    user: User,
  ): Promise<Article> {
    this.assertAdmin(user);
    const article = await this.findArticle(organizationId, id);
    if (article.status !== ArticleStatus.APPROVED) {
      throw new ConflictException('Only an approved article can be published');
    }
    article.status = ArticleStatus.PUBLISHED;
    article.published_by_id = user.id;
    article.published_at = new Date();
    return this.articles.save(article);
  }

  async archiveArticle(
    organizationId: string,
    id: string,
    user: User,
  ): Promise<Article> {
    const article = await this.findArticle(organizationId, id);
    this.assertCanManage(article, user);
    if (article.status !== ArticleStatus.PUBLISHED) {
      throw new ConflictException('Only a published article can be archived');
    }
    article.status = ArticleStatus.ARCHIVED;
    article.archived_at = new Date();
    return this.articles.save(article);
  }

  private async assertCategoryParent(
    organizationId: string,
    parentId?: string | null,
    currentId?: string,
  ): Promise<void> {
    let candidate = parentId;
    const visited = new Set<string>();
    for (let depth = 0; candidate && depth < 100; depth += 1) {
      if (candidate === currentId || visited.has(candidate)) {
        throw new BadRequestException('Category hierarchy cannot contain a cycle');
      }
      visited.add(candidate);
      const parent = await this.categories.findOne({
        where: { id: candidate, organization_id: organizationId },
        select: ['id', 'parent_category_id'],
      });
      if (!parent) {
        throw new BadRequestException('Parent category must belong to this organization');
      }
      candidate = parent.parent_category_id;
    }
    if (candidate) throw new BadRequestException('Category hierarchy is too deep');
  }

  private async assertCanRead(article: Article, user: User): Promise<void> {
    if (article.organization_id !== user.organization_id) {
      throw new NotFoundException('Article not found');
    }
    if (this.isAdmin(user) || article.author_id === user.id) return;
    if (article.status !== ArticleStatus.PUBLISHED) {
      throw new NotFoundException('Article not found');
    }
    if ([ArticleVisibility.ORGANIZATION, ArticleVisibility.PUBLIC].includes(article.visibility)) return;
    const author = article.author_id
      ? await this.users.findOne({
          where: { id: article.author_id, organization_id: article.organization_id },
          select: ['id', 'team_id', 'department'],
        })
      : null;
    if (
      article.visibility === ArticleVisibility.TEAM &&
      author?.team_id && user.team_id === author.team_id
    ) return;
    if (
      article.visibility === ArticleVisibility.DEPARTMENT &&
      author?.department && user.department === author.department
    ) return;
    throw new NotFoundException('Article not found');
  }

  private async findArticle(organizationId: string, id: string): Promise<Article> {
    const article = await this.articles.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!article) throw new NotFoundException('Article not found');
    return article;
  }

  private async findCategory(organizationId: string, id: string): Promise<Category> {
    const category = await this.categories.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!category) throw new NotFoundException('Category not found');
    return category;
  }

  private async uniqueSlug<T extends { id: string; slug: string; organization_id: string }>(
    organizationId: string,
    value: string,
    repository: Repository<T>,
    currentId?: string,
  ): Promise<string> {
    const base = this.slugify(value);
    let candidate = base;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const existing = await repository.findOne({
        where: { organization_id: organizationId, slug: candidate } as any,
        select: ['id'] as any,
      });
      if (!existing || existing.id === currentId) return candidate;
      candidate = `${base.slice(0, 82)}-${randomBytes(4).toString('hex')}`;
    }
    throw new ConflictException('Could not generate a unique slug');
  }

  private slugify(value: string): string {
    const slug = (value || '')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 100)
      .replace(/-+$/g, '');
    if (!slug) throw new BadRequestException('Slug must contain letters or numbers');
    return slug;
  }

  private assertText(value: unknown, field: string): void {
    if (typeof value !== 'string' || !value.trim()) {
      throw new BadRequestException(`${field} cannot be empty`);
    }
  }

  private assertNotNullValues(dto: object, fields: string[]): void {
    const values = dto as Record<string, unknown>;
    for (const field of fields) {
      if (Object.prototype.hasOwnProperty.call(values, field) && values[field] === null) {
        throw new BadRequestException(`${field} cannot be null`);
      }
    }
  }

  private assertCanManage(article: Article, user: User): void {
    if (!this.isAdmin(user) && article.author_id !== user.id) {
      throw new ForbiddenException('Only the article author or an organization admin can change its status');
    }
  }

  private assertAdmin(user: User): void {
    if (!this.isAdmin(user)) {
      throw new ForbiddenException('Organization administrator role is required');
    }
  }

  private isAdmin(user: User): boolean {
    return ADMIN_ROLES.has(user?.role);
  }

  private isUniqueViolation(error: any): boolean {
    return error?.code === '23505' || error?.code === 'SQLITE_CONSTRAINT' ||
      error?.driverError?.code === '23505';
  }
}
