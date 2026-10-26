import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { FeedbackReport } from './feedback-report.entity';
import { User } from '../iam/entities/user.entity';

@Injectable()
export class FeedbackService {
  constructor(
    @InjectRepository(FeedbackReport) private readonly repo: Repository<FeedbackReport>,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
  ) {}

  async create(user: any, body: any, files: Express.Multer.File[]) {
    const title = String(body.title || '').trim();
    const description = String(body.description || '').trim();
    if (!title || !description) throw new BadRequestException('Title and description are required');
    return this.repo.save(this.repo.create({
      user_id: user.id,
      organization_id: user.organization_id || null,
      title: title.slice(0, 200),
      category: String(body.category || 'problem').slice(0, 60),
      description,
      page_url: String(body.page_url || '').slice(0, 2000),
      image_urls: files.map((file) => `/uploads/feedback/${file.filename}`),
    }));
  }

  async list(query: any) {
    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
    const qb = this.repo.createQueryBuilder('f');
    if (query.status) qb.andWhere('f.status = :status', { status: query.status });
    if (query.q?.trim()) qb.andWhere('(LOWER(f.title) LIKE :q OR LOWER(f.description) LIKE :q)', { q: `%${query.q.trim().toLowerCase()}%` });
    const [items, total] = await qb.orderBy('f.created_at', 'DESC').skip((page - 1) * limit).take(limit).getManyAndCount();
    const users = items.length ? await this.userRepo.findBy({ id: In(items.map((item) => item.user_id)) }) : [];
    const userMap = new Map(users.map((user) => [user.id, user]));
    return { items: items.map((item) => ({ ...item, user: userMap.get(item.user_id) || null })), total, page, limit, totalPages: Math.max(Math.ceil(total / limit), 1) };
  }

  async update(id: string, body: any, actorId: string) {
    const item = await this.repo.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Feedback report not found');
    if (body.status !== undefined) {
      if (!['new', 'in_review', 'resolved', 'closed'].includes(body.status)) throw new BadRequestException('Invalid feedback status');
      item.status = body.status;
      item.resolved_by = ['resolved', 'closed'].includes(body.status) ? actorId : null;
    }
    if (body.priority !== undefined) {
      if (!['normal', 'high', 'urgent'].includes(body.priority)) throw new BadRequestException('Invalid feedback priority');
      item.priority = body.priority;
    }
    if (body.admin_notes !== undefined) item.admin_notes = String(body.admin_notes).slice(0, 10000);
    return this.repo.save(item);
  }
}
