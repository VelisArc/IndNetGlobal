import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';

import { CalendarEvent, CalendarReminder } from '../entities/calendar-entities';
import { AuditService } from '../../audit/audit.service';

export interface CreateCalendarEventDto {
  user_id?: string;
  team_id?: string;
  title: string;
  description?: string;
  type?: 'meeting' | 'call' | 'appointment' | 'task' | 'reminder';
  start_at: Date;
  end_at: Date;
  time_zone?: string;
  attendees?: Array<{ user_id: string; email: string; name: string; status?: 'invited' | 'accepted' | 'declined' | 'tentative' }>;
  location?: string;
  video_call?: Record<string, any>;
  reminder_minutes?: number;
  metadata?: Record<string, any>;
}

@Injectable()
export class CalendarService {
  private readonly logger = new Logger(CalendarService.name);

  constructor(
    @InjectRepository(CalendarEvent)
    private readonly eventRepo: Repository<CalendarEvent>,
    @InjectRepository(CalendarReminder)
    private readonly reminderRepo: Repository<CalendarReminder>,
    @Inject(forwardRef(() => AuditService))
    private readonly auditService: AuditService,
  ) {}

  async listEvents(
    organizationId: string,
    { userId, teamId, startAt, endAt, page, limit }: {
      userId?: string; teamId?: string; startAt?: string; endAt?: string; page?: number; limit?: number;
    },
  ) {
    const where: any = { organization_id: organizationId };
    if (userId) where.user_id = userId;
    if (teamId) where.team_id = teamId;
    if (startAt || endAt) {
      where.start_at = {};
      if (startAt) where.start_at.$gte = new Date(startAt);
      if (endAt) where.start_at.$lte = new Date(endAt);
    }
    const p = Math.max(page ?? 1, 1);
    const l = Math.min(limit ?? 20, 100);
    const [items, total] = await this.eventRepo.findAndCount({
      where, order: { start_at: 'ASC' }, skip: (p - 1) * l, take: l,
    });
    return { items, total, page: p, limit: l };
  }

  async createEvent(organizationId: string, actorId: string, dto: CreateCalendarEventDto): Promise<CalendarEvent> {
    if (dto.end_at <= dto.start_at) throw new BadRequestException('end_at must be after start_at');

    const event = this.eventRepo.create({
      organization_id: organizationId,
      user_id: dto.user_id ?? null,
      team_id: dto.team_id ?? null,
      title: dto.title,
      description: dto.description ?? null,
      type: dto.type || 'meeting',
      status: 'scheduled',
      start_at: dto.start_at,
      end_at: dto.end_at,
      time_zone: dto.time_zone ?? null,
      attendees: dto.attendees || [],
      location: dto.location ?? null,
      video_call: dto.video_call ?? null,
      reminder_minutes: dto.reminder_minutes ?? 15,
      metadata: dto.metadata || {},
    });
    const saved = await this.eventRepo.save(event);

    // Create reminders for each attendee
    const reminderUsers = new Set<string>();
    if (dto.user_id) reminderUsers.add(dto.user_id);
    for (const att of (dto.attendees || [])) reminderUsers.add(att.user_id);

    for (const uid of reminderUsers) {
      await this.reminderRepo.save(this.reminderRepo.create({
        organization_id: organizationId,
        event_id: saved.id,
        user_id: uid,
        minutes_before: dto.reminder_minutes ?? 15,
        status: 'pending',
      }));
    }

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'calendar.event.create',
      resource_type: 'calendar_event',
      resource_id: saved.id,
      metadata: { title: dto.title, start_at: dto.start_at, attendee_count: (dto.attendees || []).length },
    });

    return saved;
  }

  async getEvent(organizationId: string, id: string): Promise<CalendarEvent> {
    const event = await this.eventRepo.findOne({ where: { id, organization_id: organizationId } });
    if (!event) throw new NotFoundException('Calendar event not found');
    return event;
  }

  async updateEvent(
    organizationId: string,
    actorId: string,
    id: string,
    dto: Partial<CreateCalendarEventDto>,
  ): Promise<CalendarEvent> {
    const event = await this.getEvent(organizationId, id);
    if (dto.end_at && dto.start_at && new Date(dto.end_at) <= new Date(dto.start_at)) {
      throw new BadRequestException('end_at must be after start_at');
    }
    Object.assign(event, dto);
    const saved = await this.eventRepo.save(event);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'calendar.event.update',
      resource_type: 'calendar_event',
      resource_id: saved.id,
      metadata: { updated_fields: Object.keys(dto) },
    });

    return saved;
  }

  async deleteEvent(organizationId: string, actorId: string, id: string): Promise<void> {
    const event = await this.getEvent(organizationId, id);
    await this.reminderRepo.delete({ event_id: id });
    await this.eventRepo.remove(event);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'calendar.event.delete',
      resource_type: 'calendar_event',
      resource_id: id,
    });
  }

  async listReminders(
    organizationId: string,
    { userId, status, page, limit }: { userId?: string; status?: string; page?: number; limit?: number },
  ) {
    const where: any = { organization_id: organizationId };
    if (userId) where.user_id = userId;
    if (status) where.status = status;
    const p = Math.max(page ?? 1, 1);
    const l = Math.min(limit ?? 20, 100);
    const [items, total] = await this.reminderRepo.findAndCount({
      where, order: { created_at: 'DESC' }, skip: (p - 1) * l, take: l,
    });
    return { items, total, page: p, limit: l };
  }

  async markReminderSent(organizationId: string, reminderId: string): Promise<void> {
    await this.reminderRepo.update({ id: reminderId, organization_id: organizationId }, { status: 'sent', sent_at: new Date() });
  }

  async getUpcomingEvents(organizationId: string, userId: string, minutesAhead: number = 60) {
    const now = new Date();
    const ahead = new Date(now.getTime() + minutesAhead * 60000);
    return this.eventRepo.find({
      where: {
        organization_id: organizationId,
        user_id: userId,
        status: 'scheduled',
        start_at: Between(now, ahead),
      },
      order: { start_at: 'ASC' },
    });
  }
}
