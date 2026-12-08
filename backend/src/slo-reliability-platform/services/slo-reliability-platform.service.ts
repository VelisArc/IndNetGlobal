import {
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../../audit/audit.service';
import { NotificationService } from '../../notifications/services/notification.service';
import { WebhooksService } from '../../webhooks/webhooks.service';
import { DecisionRegisterService } from '../../decision-register/decision-register.service';
import {
  ComplianceStatus,
  ErrorBudgetPolicy,
  SLOMeasurement,
  SLOStatus,
  SLOType,
  ServiceLevelObjective,
} from '../entities';
import {
  CreateSLODto,
  ListSLODto,
  SLOResponseDto,
  UpdateSLODto,
} from '../dto';

@Injectable()
export class SloReliabilityPlatformService {
  private readonly logger = new Logger(SloReliabilityPlatformService.name);

  constructor(
    @InjectRepository(ServiceLevelObjective)
    private readonly sloRepository: Repository<ServiceLevelObjective>,
    @InjectRepository(SLOMeasurement)
    private readonly measurementRepository: Repository<SLOMeasurement>,
    @Optional() private readonly auditService?: AuditService,
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly webhooks?: WebhooksService,
    @Optional() private readonly decisions?: DecisionRegisterService,
  ) {}

  async createSLO(
    dto: CreateSLODto,
    organizationId: string,
    userId: string,
  ): Promise<SLOResponseDto> {
    const budgetPct = Number(dto.error_budget_percent ?? 0.1);
    const slo = this.sloRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? SLOStatus.ACTIVE,
      slo_definition: dto.slo_definition ?? {},
      measurement_window: dto.measurement_window ?? {},
      error_budget_policy: dto.error_budget_policy ?? {},
      indicators: dto.indicators ?? [],
      alerts: dto.alerts ?? [],
      error_budget_policy_type:
        dto.error_budget_policy_type ?? ErrorBudgetPolicy.ALERT_ONLY,
      error_budget_percent: budgetPct,
      error_budget_remaining_percent: budgetPct,
      target_value: Number(dto.target_value ?? 99.9),
      target_unit: dto.target_unit ?? '%',
      current_value: 0,
      compliance_score: 100,
      compliance_status: ComplianceStatus.COMPLIANT,
      total_measurements: 0,
      compliant_measurements: 0,
      non_compliant_measurements: 0,
      owner_team: dto.owner_team ?? '',
      stakeholder_team: dto.stakeholder_team ?? '',
    });
    const saved = await this.sloRepository.save(slo);

    await this.auditService
      ?.log({
        organization_id: organizationId,
        actor_user_id: userId || undefined,
        action: 'slo.created',
        resource_type: 'service_level_objective',
        resource_id: saved.id,
        metadata: {
          slo_name: saved.slo_name,
          slo_type: saved.slo_type,
          target_value: saved.target_value,
        },
      })
      .catch(() => undefined);

    return this.toResponse(saved);
  }

  async listSLOS(
    dto: ListSLODto,
    organizationId: string,
  ): Promise<{ data: SLOResponseDto[]; total: number; page: number; limit: number }> {
    const page = Math.max(1, dto.page ?? 1);
    const limit = Math.min(100, Math.max(1, dto.limit ?? 20));
    const skip = (page - 1) * limit;

    const qb = this.sloRepository
      .createQueryBuilder('s')
      .where('s.organization_id = :orgId', { orgId: organizationId });

    if (dto.search?.trim()) {
      const term = `%${dto.search.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(s.slo_name) LIKE :term OR LOWER(COALESCE(s.description, \'\')) LIKE :term OR LOWER(COALESCE(s.service_name, \'\')) LIKE :term)',
        { term },
      );
    }
    if (dto.slo_type) {
      qb.andWhere('s.slo_type = :type', { type: dto.slo_type });
    }
    if (dto.status) {
      qb.andWhere('s.status = :status', { status: dto.status });
    }

    qb.orderBy('s.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total, page, limit };
  }

  async getSLO(
    id: string,
    organizationId: string,
  ): Promise<SLOResponseDto> {
    const slo = await this.sloRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!slo) {
      throw new NotFoundException('SLO not found');
    }
    return this.toResponse(slo);
  }

  async updateSLO(
    id: string,
    dto: UpdateSLODto,
    organizationId: string,
  ): Promise<SLOResponseDto> {
    const slo = await this.sloRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!slo) {
      throw new NotFoundException('SLO not found');
    }
    Object.assign(slo, dto);
    const saved = await this.sloRepository.save(slo);
    return this.toResponse(saved);
  }

  async deleteSLO(id: string, organizationId: string): Promise<void> {
    const slo = await this.sloRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!slo) {
      throw new NotFoundException('SLO not found');
    }
    await this.sloRepository.remove(slo);
  }

  async listMeasurements(
    sloId: string,
    organizationId: string,
    limit = 50,
  ): Promise<SLOMeasurement[]> {
    await this.getSLO(sloId, organizationId);
    return this.measurementRepository.find({
      where: { slo_id: sloId, organization_id: organizationId },
      order: { measured_at: 'DESC' },
      take: Math.min(200, Math.max(1, limit)),
    });
  }

  private evaluateCompliance(slo: ServiceLevelObjective, measuredValue: number): boolean {
    const target = Number(slo.target_value ?? 0);
    // Lower-is-better metrics: latency & error_rate
    if (
      slo.slo_type === SLOType.LATENCY ||
      slo.slo_type === SLOType.ERROR_RATE
    ) {
      return measuredValue <= target;
    }
    return measuredValue >= target;
  }

  async recordMeasurement(
    sloId: string,
    organizationId: string,
    measuredValue: number,
    measuredAt: Date,
    metadata?: any,
  ): Promise<any> {
    const slo = await this.sloRepository.findOne({
      where: { id: sloId, organization_id: organizationId },
    });
    if (!slo) {
      throw new NotFoundException('SLO not found');
    }

    const isCompliant = this.evaluateCompliance(slo, measuredValue);
    const measurement = this.measurementRepository.create({
      organization_id: organizationId,
      slo_id: sloId,
      measured_value: measuredValue,
      is_compliant: isCompliant,
      metadata: metadata ?? {},
      measured_at: measuredAt,
    });
    const saved = await this.measurementRepository.save(measurement);

    const totalMeasurements = Number(slo.total_measurements || 0) + 1;
    const compliantMeasurements =
      Number(slo.compliant_measurements || 0) + (isCompliant ? 1 : 0);
    const nonCompliantMeasurements =
      Number(slo.non_compliant_measurements || 0) + (isCompliant ? 0 : 1);
    const complianceScore =
      Math.round((compliantMeasurements / totalMeasurements) * 10000) / 100;

    const totalBudget = Math.max(0, Number(slo.error_budget_percent || 0));
    const errorRatePct = 100 - complianceScore;
    const remainingBudget =
      totalBudget > 0
        ? Math.max(0, Math.round((totalBudget - errorRatePct) * 100) / 100)
        : 0;
    const budgetRatio = totalBudget > 0 ? remainingBudget / totalBudget : 1;

    const nextComplianceStatus =
      remainingBudget <= 0 || complianceScore < 80
        ? ComplianceStatus.NON_COMPLIANT
        : budgetRatio <= 0.25 || complianceScore < 95
          ? ComplianceStatus.AT_RISK
          : ComplianceStatus.COMPLIANT;

    const previouslyExhausted = Number(slo.error_budget_remaining_percent || 0) <= 0;
    await this.sloRepository.update(sloId, {
      current_value: measuredValue,
      compliance_score: complianceScore,
      compliance_status: nextComplianceStatus,
      error_budget_remaining_percent: remainingBudget,
      total_measurements: totalMeasurements,
      compliant_measurements: compliantMeasurements,
      non_compliant_measurements: nonCompliantMeasurements,
      last_measurement_at: measuredAt,
    });

    if (
      nextComplianceStatus === ComplianceStatus.NON_COMPLIANT &&
      (!previouslyExhausted || !isCompliant)
    ) {
      await this.notifications
        ?.broadcast(organizationId, {
          type: 'slo.budget_exhausted',
          title: `SLO Breach: ${slo.slo_name}`,
          body: `Compliance dropped to ${complianceScore}% (remaining error budget: ${remainingBudget}%). Policy: ${slo.error_budget_policy_type}.`,
          priority: 'high',
          metadata: {
            slo_id: slo.id,
            service_name: slo.service_name,
            compliance_score: complianceScore,
            error_budget_remaining_percent: remainingBudget,
          },
        })
        .catch(() => undefined);

      await this.webhooks
        ?.dispatchEvent(organizationId, 'slo.breached', {
          slo_id: slo.id,
          slo_name: slo.slo_name,
          service_name: slo.service_name,
          measured_value: measuredValue,
          compliance_score: complianceScore,
          error_budget_remaining_percent: remainingBudget,
          policy: slo.error_budget_policy_type,
        })
        .catch(() => undefined);

      await this.raiseBreachDecision(
        organizationId,
        slo,
        complianceScore,
        remainingBudget,
      );
    }

    return {
      measurementId: saved.id,
      sloId,
      measured_value: measuredValue,
      is_compliant: isCompliant,
      compliance_score: complianceScore,
      compliance_status: nextComplianceStatus,
      error_budget_remaining_percent: remainingBudget,
      measured_at: saved.measured_at,
    };
  }

  /**
   * Turn an SLO error-budget exhaustion into a governed remediation decision.
   * Uses a deterministic reference derived from the SLO id so repeated sweeps
   * remain idempotent; any decision-register failure is logged and swallowed
   * so already-committed measurements are never rolled back.
   */
  private async raiseBreachDecision(
    orgId: string,
    slo: ServiceLevelObjective,
    complianceScore: number,
    remainingBudget: number,
  ): Promise<boolean> {
    if (!this.decisions) return false;
    const impact: 'critical' | 'high' =
      remainingBudget <= 0 || complianceScore < 80 ? 'critical' : 'high';
    try {
      await this.decisions.createDecision(
        { organization_id: orgId, id: slo.created_by_id || null },
        {
          title: `Remediate SLO error budget exhaustion: ${slo.slo_name}`,
          reference: `SLO-${slo.id.slice(0, 36)}`,
          question: `How should the exhausted error budget for "${slo.slo_name}" (${slo.service_name || 'service'}) be remediated?`,
          context: [
            `SLO ${slo.slo_name} (${slo.slo_type}) dropped to ${complianceScore}% compliance with ${remainingBudget}% remaining error budget against target ${slo.target_value}${slo.target_unit || ''}.`,
            `Policy: ${slo.error_budget_policy_type}.`,
            slo.description || '',
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 8000),
          category: 'operational',
          impact,
          owner_user_id: slo.created_by_id || null,
          stakeholders: slo.owner_team ? [slo.owner_team] : [],
          linked_records: [{ type: 'service_level_objective', id: slo.id }],
          tags: ['slo', 'error_budget_exhausted', `type:${slo.slo_type}`],
          metadata: {
            slo_id: slo.id,
            slo_name: slo.slo_name,
            service_name: slo.service_name,
            slo_type: slo.slo_type,
            compliance_score: complianceScore,
            error_budget_remaining_percent: remainingBudget,
            policy: slo.error_budget_policy_type,
          },
        },
      );
      return true;
    } catch (error) {
      this.logger.warn(
        `Decision record for breached SLO ${slo.id} was not created: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
      return false;
    }
  }

  async evaluateErrorBudgets(organizationId: string): Promise<{
    evaluated: number;
    at_risk: number;
    exhausted: number;
    decisions_raised: number;
  }> {
    const activeSlos = await this.sloRepository.find({
      where: { organization_id: organizationId, status: SLOStatus.ACTIVE },
    });
    let atRisk = 0;
    let exhausted = 0;
    let decisionsRaised = 0;
    for (const slo of activeSlos) {
      const remaining = Number(slo.error_budget_remaining_percent || 0);
      const score = Number(slo.compliance_score ?? 100);
      if (slo.compliance_status === ComplianceStatus.AT_RISK) atRisk += 1;
      if (
        slo.compliance_status === ComplianceStatus.NON_COMPLIANT ||
        remaining <= 0
      ) {
        exhausted += 1;
        const created = await this.raiseBreachDecision(
          organizationId,
          slo,
          score,
          remaining,
        );
        if (created) decisionsRaised += 1;
      }
    }
    return {
      evaluated: activeSlos.length,
      at_risk: atRisk,
      exhausted,
      decisions_raised: decisionsRaised,
    };
  }

  async getStats(organizationId: string): Promise<any> {
    const slos = await this.sloRepository.find({
      where: { organization_id: organizationId },
    });
    const measurements = await this.measurementRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_slos: slos.length,
      active_slos: slos.filter((s) => s.status === SLOStatus.ACTIVE).length,
      by_status: slos.reduce(
        (acc, s) => {
          acc[s.status] = (acc[s.status] ?? 0) + 1;
          return acc;
        },
        {} as Record<string, number>,
      ),
      by_type: slos.reduce(
        (acc, s) => {
          acc[s.slo_type] = (acc[s.slo_type] ?? 0) + 1;
          return acc;
        },
        {} as Record<string, number>,
      ),
      by_compliance: slos.reduce(
        (acc, s) => {
          acc[s.compliance_status] = (acc[s.compliance_status] ?? 0) + 1;
          return acc;
        },
        {} as Record<string, number>,
      ),
      compliant_slos: slos.filter(
        (s) => s.compliance_status === ComplianceStatus.COMPLIANT,
      ).length,
      at_risk_slos: slos.filter(
        (s) => s.compliance_status === ComplianceStatus.AT_RISK,
      ).length,
      non_compliant_slos: slos.filter(
        (s) => s.compliance_status === ComplianceStatus.NON_COMPLIANT,
      ).length,
      total_measurements: slos.reduce(
        (s, x) => s + Number(x.total_measurements || 0),
        0,
      ),
      avg_compliance_score:
        slos.length > 0
          ? Math.round(
              (slos.reduce((s, x) => s + Number(x.compliance_score || 0), 0) /
                slos.length) *
                100,
            ) / 100
          : 0,
      total_measurement_records: measurements.length,
      compliant_measurements: measurements.filter((m) => m.is_compliant).length,
      error_budget_remaining_avg:
        slos.length > 0
          ? Math.round(
              (slos.reduce(
                (s, x) => s + Number(x.error_budget_remaining_percent || 0),
                0,
              ) /
                slos.length) *
                100,
            ) / 100
          : 0,
    };
  }

  private toResponse(slo: ServiceLevelObjective): SLOResponseDto {
    return {
      id: slo.id,
      organization_id: slo.organization_id,
      created_by_id: slo.created_by_id,
      slo_name: slo.slo_name,
      description: slo.description,
      slo_type: slo.slo_type,
      status: slo.status,
      service_name: slo.service_name,
      service_version: slo.service_version,
      slo_definition: slo.slo_definition,
      target_value: Number(slo.target_value),
      target_unit: slo.target_unit,
      measurement_window: slo.measurement_window,
      error_budget_policy: slo.error_budget_policy,
      indicators: slo.indicators,
      alerts: slo.alerts,
      error_budget_policy_type: slo.error_budget_policy_type,
      error_budget_percent: Number(slo.error_budget_percent),
      error_budget_remaining_percent: Number(slo.error_budget_remaining_percent),
      current_value: Number(slo.current_value),
      compliance_score: Number(slo.compliance_score),
      compliance_status: slo.compliance_status,
      total_measurements: slo.total_measurements,
      compliant_measurements: slo.compliant_measurements,
      non_compliant_measurements: slo.non_compliant_measurements,
      last_measurement_at: slo.last_measurement_at,
      owner_team: slo.owner_team,
      stakeholder_team: slo.stakeholder_team,
      created_at: slo.created_at,
      updated_at: slo.updated_at,
    };
  }
}
