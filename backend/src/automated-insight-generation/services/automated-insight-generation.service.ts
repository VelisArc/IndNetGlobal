import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Insight,
  InsightDigest,
  InsightStatus,
  InsightSeverity,
} from '../entities';
import {
  CreateInsightDto,
  UpdateInsightDto,
  ListInsightsDto,
  InsightResponseDto,
} from '../dto';

@Injectable()
export class AutomatedInsightGenerationService {
  private readonly logger = new Logger(AutomatedInsightGenerationService.name);

  constructor(
    @InjectRepository(Insight)
    private readonly insightRepository: Repository<Insight>,
    @InjectRepository(InsightDigest)
    private readonly digestRepository: Repository<InsightDigest>,
  ) {}

  async createInsight(
    dto: CreateInsightDto,
    organizationId: string,
    userId: string,
  ): Promise<InsightResponseDto> {
    const insight = this.insightRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      severity: dto.severity ?? InsightSeverity.MEDIUM,
      status: InsightStatus.NEW,
      data_points: dto.data_points ?? {},
      metrics: dto.metrics ?? {},
      recommendations: dto.recommendations ?? [],
      visual_config: dto.visual_config ?? {},
      confidence_score: dto.confidence_score ?? 0,
    });
    const saved = await this.insightRepository.save(insight);
    return this.toResponse(saved);
  }

  async listInsights(
    dto: ListInsightsDto,
    organizationId: string,
  ): Promise<{ data: InsightResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.insightRepository
      .createQueryBuilder('i')
      .where('i.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(i.title ILIKE :search OR i.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.insight_type) {
      qb.andWhere('i.insight_type = :type', { type: dto.insight_type });
    }
    if (dto.severity) {
      qb.andWhere('i.severity = :severity', { severity: dto.severity });
    }
    if (dto.status) {
      qb.andWhere('i.status = :status', { status: dto.status });
    }

    qb.orderBy('i.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getInsight(
    id: string,
    organizationId: string,
  ): Promise<InsightResponseDto> {
    const insight = await this.insightRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!insight) {
      throw new NotFoundException('Insight not found');
    }
    return this.toResponse(insight);
  }

  async updateInsight(
    id: string,
    dto: UpdateInsightDto,
    organizationId: string,
  ): Promise<InsightResponseDto> {
    const insight = await this.insightRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!insight) {
      throw new NotFoundException('Insight not found');
    }
    Object.assign(insight, dto);
    const saved = await this.insightRepository.save(insight);
    return this.toResponse(saved);
  }

  async deleteInsight(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const insight = await this.insightRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!insight) {
      throw new NotFoundException('Insight not found');
    }
    await this.insightRepository.remove(insight);
  }

  async dismissInsight(
    id: string,
    organizationId: string,
    userId: string,
    reason: string,
  ): Promise<InsightResponseDto> {
    const insight = await this.insightRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!insight) {
      throw new NotFoundException('Insight not found');
    }
    insight.status = InsightStatus.DISMISSED;
    insight.dismissed_reason = reason;
    insight.dismissed_by_id = userId;
    insight.dismissed_at = new Date();
    const saved = await this.insightRepository.save(insight);
    return this.toResponse(saved);
  }

  async actionInsight(
    id: string,
    organizationId: string,
    userId: string,
  ): Promise<InsightResponseDto> {
    const insight = await this.insightRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!insight) {
      throw new NotFoundException('Insight not found');
    }
    insight.status = InsightStatus.ACTIONED;
    insight.actioned_at = new Date();
    insight.actioned_by_id = userId;
    const saved = await this.insightRepository.save(insight);
    return this.toResponse(saved);
  }

  async getStats(organizationId: string): Promise<any> {
    const insights = await this.insightRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_insights: insights.length,
      by_status: insights.reduce((acc, i) => {
        acc[i.status] = (acc[i.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_type: insights.reduce((acc, i) => {
        acc[i.insight_type] = (acc[i.insight_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_severity: insights.reduce((acc, i) => {
        acc[i.severity] = (acc[i.severity] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      new_insights: insights.filter((i) => i.status === 'new').length,
      actioned_insights: insights.filter((i) => i.status === 'actioned').length,
      avg_confidence:
        insights.length > 0
          ? Math.round(
              (insights.reduce((s, i) => s + Number(i.confidence_score || 0), 0) /
                insights.length) *
                100,
            ) / 100
          : 0,
    };
  }

  private toResponse(insight: Insight): InsightResponseDto {
    return {
      id: insight.id,
      organization_id: insight.organization_id,
      created_by_id: insight.created_by_id,
      title: insight.title,
      description: insight.description,
      insight_type: insight.insight_type,
      severity: insight.severity,
      status: insight.status,
      source_module: insight.source_module,
      source_entity_id: insight.source_entity_id,
      data_points: insight.data_points,
      metrics: insight.metrics,
      recommendations: insight.recommendations,
      visual_config: insight.visual_config,
      confidence_score: insight.confidence_score,
      dismissed_reason: insight.dismissed_reason,
      dismissed_by_id: insight.dismissed_by_id,
      dismissed_at: insight.dismissed_at,
      actioned_at: insight.actioned_at,
      actioned_by_id: insight.actioned_by_id,
      created_at: insight.created_at,
      updated_at: insight.updated_at,
    };
  }
}
