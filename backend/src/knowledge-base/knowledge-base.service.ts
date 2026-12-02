import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { KbArticle } from './entities/kb-article.entity';
import { KbCategory } from './entities/kb-category.entity';
import { AuditService } from '../audit/audit.service';

export type KbArticleStatus = 'draft' | 'published' | 'archived';
export type KbArticleVisibility = 'public' | 'internal' | 'org_only';

@Injectable()
export class KnowledgeBaseService {
  private readonly logger = new Logger(KnowledgeBaseService.name);

  constructor(
    @InjectRepository(KbArticle)
    private readonly articleRepo: Repository<KbArticle>,
    @InjectRepository(KbCategory)
    private readonly categoryRepo: Repository<KbCategory>,
    private readonly auditService: AuditService,
  ) {}

  async listCategories(organizationId: string) {
    const items = await this.categoryRepo.find({
      where: { organization_id: organizationId },
      order: { sort_order: 'ASC', name: 'ASC' },
    });
    return { items, total: items.length };
  }

  async createCategory(actor: { id: string; organization_id: string }, body: any) {
    const orgId = actor.organization_id;
    const category = this.categoryRepo.create({
      organization_id: orgId,
      name: body.name.trim().slice(0, 200),
      slug: body.slug || this.slugify(body.name),
      description: body.description || null,
      parent_id: body.parent_id || null,
      sort_order: Number(body.sort_order) || 0,
      is_active: body.is_active !== false,
    });
    const saved = await this.categoryRepo.save(category);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'kb.category_create',
      resource_type: 'kb_category',
      resource_id: saved.id,
      metadata: { name: saved.name },
    });
    return saved;
  }

  async listArticles(organizationId: string, categoryId?: string, status?: string, visibility?: string, limit = 20) {
    const where: any = { organization_id: organizationId };
    if (categoryId) where.category_id = categoryId;
    if (status) where.status = status;
    if (visibility) where.visibility = visibility;
    const [items, total] = await this.articleRepo.findAndCount({
      where,
      order: { updated_at: 'DESC' },
      take: Math.min(limit, 100),
    });
    return { items, total };
  }

  async getArticle(organizationId: string, articleId: string) {
    const article = await this.articleRepo.findOne({
      where: { id: articleId, organization_id: organizationId },
    });
    if (!article) throw new NotFoundException('Article not found');
    article.view_count += 1;
    await this.articleRepo.save(article);
    return article;
  }

  async createArticle(actor: { id: string; organization_id: string }, body: any) {
    const orgId = actor.organization_id;
    const slug = body.slug || this.slugify(body.title);
    const existing = await this.articleRepo.findOne({ where: { slug } });
    if (existing) throw new BadRequestException('An article with this slug already exists');
    const article = this.articleRepo.create({
      organization_id: orgId,
      category_id: body.category_id || null,
      author_id: actor.id,
      title: body.title.trim().slice(0, 300),
      slug,
      content: body.content || '',
      summary: body.summary || null,
      tags: body.tags || [],
      status: body.status || 'draft',
      visibility: body.visibility || 'org_only',
      published_at: body.status === 'published' ? new Date() : null,
    });
    const saved = await this.articleRepo.save(article);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'kb.article_create',
      resource_type: 'kb_article',
      resource_id: saved.id,
      metadata: { title: saved.title, status: saved.status },
    });
    return saved;
  }

  async updateArticle(organizationId: string, articleId: string, body: any) {
    const article = await this.articleRepo.findOne({
      where: { id: articleId, organization_id: organizationId },
    });
    if (!article) throw new NotFoundException('Article not found');
    if (body.title) article.title = body.title;
    if (body.slug) article.slug = body.slug;
    if (body.content !== undefined) article.content = body.content;
    if (body.summary !== undefined) article.summary = body.summary;
    if (body.tags !== undefined) article.tags = body.tags;
    if (body.status) {
      article.status = body.status;
      if (body.status === 'published' && !article.published_at) article.published_at = new Date();
    }
    if (body.visibility) article.visibility = body.visibility;
    if (body.category_id !== undefined) article.category_id = body.category_id || null;
    return this.articleRepo.save(article);
  }

  async deleteArticle(organizationId: string, articleId: string) {
    const article = await this.articleRepo.findOne({
      where: { id: articleId, organization_id: organizationId },
    });
    if (!article) throw new NotFoundException('Article not found');
    await this.articleRepo.remove(article);
    return { deleted: true };
  }

  async getStats(organizationId: string) {
    const [articles, totalCategories] = await Promise.all([
      this.articleRepo.find({ where: { organization_id: organizationId } }),
      this.categoryRepo.count({ where: { organization_id: organizationId } }),
    ]);
    return {
      total_articles: articles.length,
      published_articles: articles.filter((a) => a.status === 'published').length,
      draft_articles: articles.filter((a) => a.status === 'draft').length,
      total_categories: totalCategories,
      total_views: articles.reduce((sum, a) => sum + Number(a.view_count || 0), 0),
    };
  }

  async search(organizationId: string, q: string, limit = 20) {
    const pattern = `%${q.trim().toLowerCase()}%`;
    const items = await this.articleRepo.find({
      where: {
        organization_id: organizationId,
        status: 'published',
        visibility: 'org_only',
      },
      order: { updated_at: 'DESC' },
      take: Math.min(limit, 100),
    });
    return items.filter((a) =>
      (a.title + ' ' + a.content + ' ' + (a.summary || '')).toLowerCase().includes(q.trim().toLowerCase()),
    );
  }

  private slugify(text: string): string {
    return text
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 200);
  }
}
