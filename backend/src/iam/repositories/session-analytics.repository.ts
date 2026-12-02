import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SessionAnalytics } from '../entities/session-analytics.entity';

@Injectable()
export class SessionAnalyticsRepository {
  constructor(
    @InjectRepository(SessionAnalytics)
    private readonly repository: Repository<SessionAnalytics>,
  ) {}

  async findByUser(userId: string, orgId: string): Promise<SessionAnalytics[]> {
    return this.repository.find({
      where: { user_id: userId, organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async findById(id: string, orgId: string): Promise<SessionAnalytics | null> {
    return this.repository.findOne({
      where: { id, organization_id: orgId },
    });
  }

  async create(data: Partial<SessionAnalytics>): Promise<SessionAnalytics> {
    return this.repository.save(this.repository.create(data));
  }

  async update(id: string, data: Partial<SessionAnalytics>): Promise<SessionAnalytics> {
    await this.repository.update(id, data);
    return this.findById(id, data.organization_id!);
  }

  async deleteOlderThan(orgId: string, olderThan: Date): Promise<number> {
    return this.repository
      .createQueryBuilder()
      .where('organization_id = :orgId', { orgId })
      .andWhere('created_at < :olderThan', { olderThan })
      .delete()
      .execute()
      .then(result => result.affected || 0);
  }

  async getActiveSessions(orgId: string): Promise<SessionAnalytics[]> {
    return this.repository.find({
      where: { organization_id: orgId, status: 'active' },
      order: { created_at: 'DESC' },
    });
  }

  async getUserActivitySummary(userId: string, orgId: string, days: number = 30): Promise<any> {
    const since = new Date();
    since.setDate(since.getDate() - days);

    return this.repository
      .createQueryBuilder('session')
      .select([
        'COUNT(session.id) as total_sessions',
        'SUM(session.login_duration_minutes) as total_login_minutes',
        'SUM(session.actions_count) as total_actions',
        'AVG(session.risk_score->>\'score\') as avg_risk_score',
      ])
      .where('session.organization_id = :orgId', { orgId })
      .andWhere('session.user_id = :userId', { userId })
      .andWhere('session.created_at >= :since', { since })
      .getRawOne();
  }

  async getSuspiciousSessions(orgId: string, minRiskScore: number = 5): Promise<SessionAnalytics[]> {
    return this.repository
      .createQueryBuilder('session')
      .where('session.organization_id = :orgId', { orgId })
      .andWhere('session.status = \'active\'')
      .andWhere('session.risk_score->>\'score\'::numeric >= :score', { score: minRiskScore })
      .orderBy('session.risk_score->>\'score\'', 'DESC')
      .limit(100)
      .getMany();
  }

  async getSessionCount(orgId: string, dateRange?: { from: Date; to: Date }): Promise<number> {
    const query = this.repository
      .createQueryBuilder('session')
      .where('session.organization_id = :orgId', { orgId })
      .andWhere('session.status = \'active\'');

    if (dateRange) {
      query
        .andWhere('session.created_at >= :from', { from: dateRange.from })
        .andWhere('session.created_at <= :to', { to: dateRange.to });
    }

    return query.getCount();
  }

  async getUniqueUserCount(orgId: string, dateRange?: { from: Date; to: Date }): Promise<number> {
    const query = this.repository
      .createQueryBuilder('session')
      .select('COUNT(DISTINCT session.user_id)', 'count')
      .where('session.organization_id = :orgId', { orgId });

    if (dateRange) {
      query
        .andWhere('session.created_at >= :from', { from: dateRange.from })
        .andWhere('session.created_at <= :to', { to: dateRange.to });
    }

    const result = await query.getRawOne();
    return parseInt(result.count, 10);
  }

  async getGeographicDistribution(orgId: string): Promise<{ country: string; count: number }[]> {
    return this.repository
      .createQueryBuilder('session')
      .select('session.country_code', 'country')
      .addSelect('COUNT(session.id)', 'count')
      .where('session.organization_id = :orgId', { orgId })
      .andWhere('session.country_code IS NOT NULL')
      .andWhere('session.country_code != \'\'')
      .groupBy('session.country_code')
      .orderBy('count', 'DESC')
      .limit(20)
      .getRawMany();
  }

  async getLoginLocations(orgId: string, limit: number = 100): Promise<any[]> {
    return this.repository
      .createQueryBuilder('session')
      .select([
        'session.city',
        'session.country_code',
        'session.latitude',
        'session.longitude',
        'COUNT(session.id) as count',
      ])
      .where('session.organization_id = :orgId', { orgId })
      .andWhere('session.city IS NOT NULL')
      .andWhere('session.country_code IS NOT NULL')
      .groupBy('session.city')
      .addGroupBy('session.country_code')
      .addGroupBy('session.latitude')
      .addGroupBy('session.longitude')
      .orderBy('count', 'DESC')
      .limit(limit)
      .getRawMany();
  }
}