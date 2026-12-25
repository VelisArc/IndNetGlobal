import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { FeedbackReport } from './feedback-report.entity';
import { FeedbackEvent } from './feedback-event.entity';
import { User } from '../iam/entities/user.entity';
import {
  parsePagination,
  requireString,
  requireUuid,
} from '../utils/validation.util';

/** Keep useful route context without storing query tokens, fragments or identifiers. */
export function feedbackPagePath(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const url = new URL(value, 'https://feedback.invalid');
    if (!['http:', 'https:'].includes(url.protocol)) return '';
    return url.pathname
      .split('/')
      .map((segment) =>
        /^[a-z0-9_-]{1,32}$/i.test(segment)
          ? segment
          : segment
            ? '[redacted]'
            : '',
      )
      .join('/')
      .slice(0, 500);
  } catch {
    return '';
  }
}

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
    return this.repo.manager.transaction(async (manager) => {
      const reports = manager.getRepository(FeedbackReport);
      const report = await reports.save(
        reports.create({
          user_id: user?.id || null,
          reporter_email: reporterEmail.slice(0, 320),
          organization_id: user?.organization_id || null,
          title: title.slice(0, 200),
          category,
          description: description.slice(0, 20000),
          page_url: feedbackPagePath(body.page_url),
          image_urls: files.map((file) => `/uploads/feedback/${file.filename}`),
        }),
      );
      await manager.getRepository(FeedbackEvent).save({
        report_id: report.id,
        kind: 'created',
        actor_id: user?.id || null,
        status: report.status,
        priority: report.priority,
      });
      return report;
    });
  }

  private ownerWhere(user: any) {
    if (!user?.id || !user?.organization_id)
      throw new NotFoundException('Feedback report not found');
    return { user_id: user.id, organization_id: user.organization_id };
  }

  private publicReport(report: FeedbackReport) {
    const { id, title, category, description, status, created_at, updated_at } =
      report;
    return { id, title, category, description, status, created_at, updated_at };
  }

  async mine(user: any, query: any) {
    const where = this.ownerWhere(user);
    const { page, limit } = parsePagination(query, {
      defaultLimit: 20,
      maxLimit: 100,
    });
    const [items, total] = await this.repo.findAndCount({
      where,
      order: { created_at: 'DESC', id: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return {
      items: items.map((item) => this.publicReport(item)),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async mineDetail(user: any, id: string) {
    const report = await this.repo.findOneBy({ id, ...this.ownerWhere(user) });
    if (!report) throw new NotFoundException('Feedback report not found');
    const events = await this.repo.manager.getRepository(FeedbackEvent).find({
      where: [
        { report_id: id, kind: 'created' },
        { report_id: id, kind: 'status_changed' },
        { report_id: id, kind: 'reply' },
      ],
      order: { created_at: 'ASC', id: 'ASC' },
    });
    return {
      ...this.publicReport(report),
      events: events.map(({ kind, status, public_message, created_at }) => ({
        kind,
        status,
        public_message,
        created_at,
      })),
    };
  }

  async history(id: string) {
    if (!(await this.repo.findOneBy({ id })))
      throw new NotFoundException('Feedback report not found');
    return this.repo.manager.getRepository(FeedbackEvent).find({
      where: { report_id: id },
      order: { created_at: 'DESC', id: 'DESC' },
    });
  }

  async reply(id: string, actorId: string, body: any) {
    requireUuid(body?.client_request_id, 'client_request_id');
    const requestId = body.client_request_id as string;
    const message = requireString(body?.message, 'message', {
      required: true,
      min: 3,
      max: 4000,
    });
    return this.repo.manager.transaction(async (manager) => {
      const query = manager
        .getRepository(FeedbackReport)
        .createQueryBuilder('f')
        .where('f.id = :id', { id });
      if (manager.connection.options.type === 'postgres')
        query.setLock('pessimistic_write');
      const report = await query.getOne();
      if (!report) throw new NotFoundException('Feedback report not found');
      const events = manager.getRepository(FeedbackEvent);
      const existing = await events.findOneBy({
        report_id: id,
        request_id: requestId,
      });
      if (existing) {
        if (
          existing.kind !== 'reply' ||
          existing.public_message !== message ||
          existing.actor_id !== actorId
        )
          throw new ConflictException(
            'Request ID was used for a different reply',
          );
        return existing;
      }
      return events.save({
        report_id: id,
        kind: 'reply',
        actor_id: actorId,
        request_id: requestId,
        status: report.status,
        public_message: message,
      });
    });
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
      .addOrderBy('f.id', 'DESC')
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
        page_url: feedbackPagePath(item.page_url),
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
    const match =
      typeof path === 'string' &&
      /^\/uploads\/feedback\/([a-f0-9-]{36}\.(?:png|jpe?g|gif|webp))$/i.exec(
        path,
      );
    if (!match) throw new NotFoundException('Attachment not found');
    return match[1];
  }

  async update(id: string, body: any, actorId: string) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new BadRequestException('Feedback update must be an object');
    }
    return this.repo.manager.transaction(async (manager) => {
      const query = manager
        .getRepository(FeedbackReport)
        .createQueryBuilder('f')
        .where('f.id = :id', { id });
      if (manager.connection.options.type === 'postgres')
        query.setLock('pessimistic_write');
      const item = await query.getOne();
      if (!item) throw new NotFoundException('Feedback report not found');
      const previousStatus = item.status;
      const previousPriority = item.priority;
      const previousNotes = item.admin_notes;
      if (body.status !== undefined) {
        if (!['new', 'in_review', 'resolved', 'closed'].includes(body.status))
          throw new BadRequestException('Invalid feedback status');
        if (item.status !== body.status) {
          item.status = body.status;
          item.resolved_by = ['resolved', 'closed'].includes(body.status)
            ? actorId
            : null;
        }
      }
      if (body.priority !== undefined) {
        if (!['normal', 'high', 'urgent'].includes(body.priority))
          throw new BadRequestException('Invalid feedback priority');
        item.priority = body.priority;
      }
      if (body.admin_notes !== undefined)
        item.admin_notes = String(body.admin_notes).slice(0, 10000);
      const saved = await manager.getRepository(FeedbackReport).save(item);
      if (
        previousStatus !== item.status ||
        previousPriority !== item.priority ||
        previousNotes !== item.admin_notes
      ) {
        await manager
          .getRepository(FeedbackEvent)
          .save({
            report_id: id,
            kind: previousStatus !== item.status ? 'status_changed' : 'updated',
            actor_id: actorId,
            previous_status: previousStatus,
            status: item.status,
            priority: item.priority,
          });
      }
      return saved;
    });
  }
}
