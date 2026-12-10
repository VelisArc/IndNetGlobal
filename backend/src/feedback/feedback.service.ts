import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { FeedbackReport } from './feedback-report.entity';
import { User } from '../iam/entities/user.entity';
import { parsePagination } from '../utils/validation.util';

export const FEEDBACK_CATEGORIES = [
  'problem',
  'account_access',
  'account_profile',
  'company_profile',
  'products_catalog',
  'supplier_network',
  'procurement',
  'payments',
  'security',
  'api_integrations',
  'data_privacy',
  'performance',
  'feature_request',
  'suggestion',
  'account',
  'payment',
  'other',
] as const;

@Injectable()
export class FeedbackService {
  constructor(
    @InjectRepository(FeedbackReport)
    private readonly repo: Repository<FeedbackReport>,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
  ) {}

  async create(user: any, body: any, files: Express.Multer.File[]) {
    const title = String(body.title || '').trim();
    const description = String(body.description || '').trim();
    if (!title || !description)
      throw new BadRequestException('Title and description are required');
    const category = String(body.category || 'problem').trim();
    if (!FEEDBACK_CATEGORIES.includes(category as any))
      throw new BadRequestException('Choose a valid feedback category');
    const reporterEmail = String(user?.email || body.reporter_email || '')
      .trim()
      .toLowerCase();
    if (!reporterEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reporterEmail)) {
      throw new BadRequestException(
        'A valid contact email is required so support can respond',
      );
    }
    return this.repo.save(
      this.repo.create({
        user_id: user?.id || null,
        reporter_email: reporterEmail.slice(0, 320),
        organization_id: user?.organization_id || null,
        title: title.slice(0, 200),
        category,
        description: description.slice(0, 20000),
        page_url: String(body.page_url || '').slice(0, 2000),
        image_urls: files.map((file) => `/uploads/feedback/${file.filename}`),
      }),
    );
  }

  async list(query: any) {
    const paging = parsePagination(query, { defaultLimit: 20, maxLimit: 100 });
    const page = paging.page;
    const limit = paging.limit;
    const qb = this.repo.createQueryBuilder('f');
    if (query.status)
      qb.andWhere('f.status = :status', { status: query.status });
    if (query.category)
      qb.andWhere('f.category = :category', { category: query.category });
    if (query.q?.trim())
      qb.andWhere('(LOWER(f.title) LIKE :q OR LOWER(f.description) LIKE :q)', {
        q: `%${query.q.trim().toLowerCase()}%`,
      });
    const [items, total] = await qb
      .orderBy('f.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    const userIds = items.map((item) => item.user_id).filter(Boolean);
    const users = userIds.length
      ? await this.userRepo.find({
          where: { id: In(userIds) },
          select: ['id', 'first_name', 'last_name', 'email', 'avatar_url'],
        })
      : [];
    const userMap = new Map(users.map((user) => [user.id, user]));
    return {
      items: items.map((item) => ({
        ...item,
        user: item.user_id ? userMap.get(item.user_id) || null : null,
      })),
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    };
  }

  async getAttachmentName(id: string, index: number): Promise<string> {
    const item = await this.repo.findOne({
      where: { id },
      select: ['id', 'image_urls'],
    });
    const path = item?.image_urls?.[index];
    const match = typeof path === 'string' &&
      /^\/uploads\/feedback\/([a-f0-9-]{36}\.(?:png|jpe?g|gif|webp))$/i.exec(path);
    if (!match) throw new NotFoundException('Attachment not found');
    return match[1];
  }

  async update(id: string, body: any, actorId: string) {
    const item = await this.repo.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Feedback report not found');
    if (body.status !== undefined) {
      if (!['new', 'in_review', 'resolved', 'closed'].includes(body.status))
        throw new BadRequestException('Invalid feedback status');
      item.status = body.status;
      item.resolved_by = ['resolved', 'closed'].includes(body.status)
        ? actorId
        : null;
    }
    if (body.priority !== undefined) {
      if (!['normal', 'high', 'urgent'].includes(body.priority))
        throw new BadRequestException('Invalid feedback priority');
      item.priority = body.priority;
    }
    if (body.admin_notes !== undefined)
      item.admin_notes = String(body.admin_notes).slice(0, 10000);
    return this.repo.save(item);
  }
}
