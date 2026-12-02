import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';
import { User } from '../iam/entities/user.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { SupplierBlacklist } from '../procurement/entities/supplier-blacklist.entity';
import { RateContract } from '../procurement/entities/rate-contract.entity';
import { QualityNcr } from '../quality/entities/quality-ncr.entity';
import { Dispute } from '../dispute/entities/dispute.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { VerificationCase } from '../public-profile/entities/verification-case.entity';
import { Organization } from '../iam/entities/organization.entity';
import { SupplierRiskConfig, RiskWeights } from './entities/supplier-risk-config.entity';
import { SupplierRiskSnapshot } from './entities/supplier-risk-snapshot.entity';
import { buildRecommendations, commercialComponent, compositeScore, concentrationComponent, deliveryComponent, disputeComponent, normaliseWeights, qualityComponent, responsivenessComponent, riskBand, verificationComponent, RiskComponentInput } from './risk-math.util';
import { requireNumber, requireString } from '../utils/validation.util';
import { round2 } from '../forecasting/forecasting-math.util';

const VERIFICATION_LEVELS: Record<string, number> = {
  verified: 3,
  under_review: 2,
  pending: 2,
  rejected: 0,
  expired: 1,
  unverified: 0,
};

export interface SupplierRiskView {
  snapshot: SupplierRiskSnapshot;
  previous: SupplierRiskSnapshot | null;
  trend: 'improving' | 'stable' | 'degrading' | 'new';
}

@Injectable()
export class RiskService {
  private readonly logger = new Logger(RiskService.name);

  constructor(
    @InjectRepository(SupplierRiskConfig)
    private readonly configRepo: Repository<SupplierRiskConfig>,
    @InjectRepository(SupplierRiskSnapshot)
    private readonly snapshotRepo: Repository<SupplierRiskSnapshot>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(SupplierBlacklist)
    private readonly blacklistRepo: Repository<SupplierBlacklist>,
    @InjectRepository(RateContract)
    private readonly contractRepo: Repository<RateContract>,
    @InjectRepository(QualityNcr)
    private readonly ncrRepo: Repository<QualityNcr>,
    @InjectRepository(Dispute)
    private readonly disputeRepo: Repository<Dispute>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(VerificationCase)
    private readonly verificationRepo: Repository<VerificationCase>,
    @InjectRepository(Organization)
    private readonly organizationRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  // ============================================================
  // Configuration
  // ============================================================

  async getConfig(organizationId: string): Promise<SupplierRiskConfig> {
    const existing = await this.configRepo.findOne({
      where: { organization_id: organizationId },
    });
    if (existing) return existing;
    return this.configRepo.save(
      this.configRepo.create({ organization_id: organizationId }),
    );
  }

  async updateConfig(
    organizationId: string,
    body: Record<string, any>,
  ): Promise<SupplierRiskConfig> {
    const config = await this.getConfig(organizationId);
    if (body.weights !== undefined) {
      if (typeof body.weights !== 'object' || body.weights === null) {
        throw new BadRequestException('weights must be an object');
      }
      // Stored unnormalised; normalised at scoring time so partial edits are safe.
      const weights: RiskWeights = { ...config.weights };
      for (const [key, value] of Object.entries(body.weights)) {
        if (!(key in weights)) continue;
        weights[key as keyof RiskWeights] = requireNumber(
          value,
          `weights.${key}`,
          { required: true, min: 0, max: 1 },
        );
      }
      config.weights = weights;
    }
    const bandFields: Array<[string, number, number]> = [
      ['low_band_min', 0, 100],
      ['moderate_band_min', 0, 100],
      ['elevated_band_min', 0, 100],
      ['high_band_min', 0, 100],
    ];
    for (const [field, min, max] of bandFields) {
      if (body[field] === undefined) continue;
      (config as any)[field] = requireNumber(body[field], field, {
        required: true,
        min,
        max,
      });
    }
    if (config.high_band_min > config.elevated_band_min ||
      config.elevated_band_min > config.moderate_band_min ||
      config.moderate_band_min > config.low_band_min) {
      throw new BadRequestException(
        'Band thresholds must satisfy high <= elevated <= moderate <= low',
      );
    }
    if (body.concentration_threshold !== undefined) {
      config.concentration_threshold = requireNumber(
        body.concentration_threshold,
        'concentration_threshold',
        { required: true, min: 0.01, max: 1 },
      );
    }
    if (body.window_days !== undefined) {
      config.window_days = requireNumber(body.window_days, 'window_days', {
        required: true,
        min: 30,
        max: 1825,
      });
    }
    if (body.paused !== undefined) config.paused = Boolean(body.paused);
    if (body.notify_on_degradation !== undefined) {
      config.notify_on_degradation = Boolean(body.notify_on_degradation);
    }
    return this.configRepo.save(config);
  }

  // ============================================================
  // Evidence gathering & scoring
  // ============================================================

  private windowStart(config: SupplierRiskConfig): Date {
    const start = new Date();
    start.setDate(start.getDate() - config.window_days);
    return start;
  }

  private async supplierNames(organizationId: string): Promise<
    Array<{ supplier_id: string; supplier_name: string; spend: number }>
  > {
    const since = this.windowStart(await this.getConfig(organizationId));
    const rows = await this.poRepo
      .createQueryBuilder('po')
      .select('COALESCE(po.supplier_id, po.supplier_name)', 'supplier_id')
      .addSelect('MAX(po.supplier_name)', 'supplier_name')
      .addSelect('COALESCE(SUM(po.total_amount), 0)', 'spend')
      .where('po.organization_id = :organizationId', { organizationId })
      .andWhere('po.created_at >= :since', { since })
      .groupBy('COALESCE(po.supplier_id, po.supplier_name)')
      .getRawMany();
    return rows
      .map((row) => ({
        supplier_id: String(row.supplier_id || ''),
        supplier_name: String(row.supplier_name || row.supplier_id || ''),
        spend: Number(row.spend || 0),
      }))
      .filter((row) => row.supplier_id.length > 0);
  }

  /**
   * Score one supplier. Evidence comes from purchase orders (delivery
   * reliability and spend), quality NCRs, disputes, rate contracts, RFx
   * participation, verification status and concentration. Missing evidence
   * keeps the neutral 50 so a new supplier is never rewarded or punished for
   * a lack of history.
   */
  async scoreSupplier(
    organizationId: string,
    supplierId: string,
    supplierName?: string,
  ): Promise<SupplierRiskSnapshot> {
    const config = await this.getConfig(organizationId);
    const since = this.windowStart(config);

    const pos = await this.poRepo.find({
      where: {
        organization_id: organizationId,
        ...(supplierId ? { supplier_id: supplierId } : { supplier_name: supplierName || '' }),
      },
    });
    const scopedPos = pos.filter(
      (po) => new Date(po.created_at) >= since,
    );
    const completed = scopedPos.filter(
      (po) => po.actual_delivery_date && po.expected_delivery_date,
    );
    const onTime = completed.filter(
      (po) =>
        new Date(po.actual_delivery_date) <= new Date(po.expected_delivery_date),
    ).length;
    const spend = scopedPos.reduce(
      (sum, po) => sum + Number(po.total_amount || 0),
      0,
    );

    const ncrs = await this.ncrRepo.find({
      where: {
        organization_id: organizationId,
        ...(supplierId ? { supplier_id: supplierId } : { supplier_name: supplierName || '' }),
      },
    });
    const openNcrs = ncrs.filter((ncr) => ncr.status !== 'closed').length;
    const criticalNcrs = ncrs.filter(
      (ncr) => ncr.severity === 'critical' && ncr.status !== 'closed',
    ).length;

    const receiptCount = Math.max(completed.length, ncrs.length, 1);

    const disputes = scopedPos.length
      ? await this.disputeRepo.find({
          // A dispute belongs to the tenant on whichever side of the order it
          // sits, so both buyer and seller scopes must be considered.
          where: [
            {
              buyer_org_id: organizationId,
              order_id: In(scopedPos.map((po) => po.id)),
            },
            {
              seller_org_id: organizationId,
              order_id: In(scopedPos.map((po) => po.id)),
            },
          ],
        })
      : [];
    const openDisputes = disputes.filter(
      (dispute) => dispute.status !== 'resolved' && dispute.status !== 'closed',
    ).length;

    const contracts = supplierId
      ? await this.contractRepo.find({
          where: { organization_id: organizationId, supplier_id: supplierId },
        })
      : [];
    const activeContracts = contracts.filter(
      (contract) => contract.status === 'active',
    ).length;

    const blacklist = supplierId
      ? await this.blacklistRepo.findOne({
          where: { organization_id: organizationId, supplier_profile_id: supplierId },
        })
      : null;

    let verificationLevel = 0;
    if (supplierId) {
      const supplier = await this.supplierRepo.findOne({
        where: { id: supplierId },
      });
      if (supplier) {
        verificationLevel = Math.max(
          verificationLevel,
          VERIFICATION_LEVELS[String(supplier.verification_status || 'unverified')] ?? 0,
        );
        // The supplier's own organization carries the platform-level KYC case.
        const orgCase = await this.verificationRepo.findOne({
          where: { org_id: supplier.org_id, status: In(['approved']) },
        });
        if (orgCase) verificationLevel = 3;
      }
    }

    const totals = await this.supplierNames(organizationId);
    const totalSpend = totals.reduce((sum, row) => sum + row.spend, 0);
    const spendShare = totalSpend > 0 ? spend / totalSpend : 0;

    const input: RiskComponentInput = {
      onTimeRate: completed.length > 0 ? onTime / completed.length : null,
      criticalNcrRate: criticalNcrs / receiptCount,
      anyNcrRate: ncrs.length / receiptCount,
      contractCoverage: spend > 0 ? Math.min(1, activeContracts / Math.max(1, completed.length)) : 0,
      contractBreachRate: null,
      quoteResponseRate: null,
      openDisputes,
      purchaseOrders: scopedPos.length,
      verificationLevel,
      spendShare,
      blacklisted: Boolean(blacklist),
    };

    const weights = normaliseWeights(config.weights);
    const components = {
      delivery: deliveryComponent(input.onTimeRate),
      quality: qualityComponent(input),
      commercial: commercialComponent(input),
      responsiveness: responsivenessComponent(input.quoteResponseRate),
      dispute: disputeComponent(openDisputes, scopedPos.length),
      verification: verificationComponent(verificationLevel),
      concentration: concentrationComponent(
        spendShare,
        config.concentration_threshold,
      ),
    };
    let composite = compositeScore(components, weights);
    if (input.blacklisted) composite = Math.min(composite, 15);
    const band = riskBand(composite, config);

    const evidence = {
      purchase_orders: scopedPos.length,
      on_time_deliveries: onTime,
      late_deliveries: Math.max(0, completed.length - onTime),
      open_ncrs: openNcrs,
      critical_ncrs: criticalNcrs,
      open_disputes: openDisputes,
      active_rate_contracts: activeContracts,
      quote_response_rate: input.quoteResponseRate,
      spend_total: round2(spend),
      spend_share: round2(spendShare * 10000) / 10000,
      contract_coverage: round2(input.contractCoverage * 10000) / 10000,
      data_completeness: this.dataCompleteness(input),
      composite_score: composite,
      band,
      delivery_score: components.delivery,
      quality_score: components.quality,
      commercial_score: components.commercial,
      responsiveness_score: components.responsiveness,
      dispute_score: components.dispute,
      verification_score: components.verification,
      concentration_score: components.concentration,
      blacklisted: input.blacklisted,
      supplier_name: supplierName || totals.find((row) => row.supplier_id === supplierId)?.supplier_name || '',
      summary: this.summarise(band, components, input),
      recommendations: buildRecommendations(band, components, input),
      computed_at: new Date(),
    };

    const latest = await this.snapshotRepo.findOne({
      where: { organization_id: organizationId, supplier_id: supplierId || undefined },
      order: { version: 'DESC' },
    });
    const version = (latest?.version ?? 0) + 1;
    const snapshot = this.snapshotRepo.create({
      organization_id: organizationId,
      supplier_id: supplierId || null,
      supplier_name: evidence.supplier_name,
      band: evidence.band,
      version,
      composite_score: evidence.composite_score,
      delivery_score: evidence.delivery_score,
      quality_score: evidence.quality_score,
      commercial_score: evidence.commercial_score,
      responsiveness_score: evidence.responsiveness_score,
      dispute_score: evidence.dispute_score,
      verification_score: evidence.verification_score,
      concentration_score: evidence.concentration_score,
      blacklisted: evidence.blacklisted,
      purchase_orders: evidence.purchase_orders,
      on_time_deliveries: evidence.on_time_deliveries,
      late_deliveries: evidence.late_deliveries,
      open_ncrs: evidence.open_ncrs,
      critical_ncrs: evidence.critical_ncrs,
      open_disputes: evidence.open_disputes,
      active_rate_contracts: evidence.active_rate_contracts,
      quote_response_rate: evidence.quote_response_rate,
      spend_total: evidence.spend_total,
      spend_share: evidence.spend_share,
      contract_coverage: evidence.contract_coverage,
      data_completeness: evidence.data_completeness,
      summary: evidence.summary,
      recommendations: evidence.recommendations,
      computed_at: evidence.computed_at,
    });
    const saved = await this.snapshotRepo.save(snapshot);
    if (latest) {
      await this.detectDegradation(config, saved, latest);
    }
    return saved;
  }

  private dataCompleteness(input: RiskComponentInput): number {
    const checks = [
      input.onTimeRate !== null,
      input.purchaseOrders > 0,
      input.verificationLevel > 0,
      input.contractCoverage > 0,
      input.openDisputes > 0,
    ];
    return round2(checks.filter(Boolean).length / checks.length);
  }

  private summarise(
    band: string,
    components: Record<string, number>,
    input: RiskComponentInput,
  ): string {
    const weakest = Object.entries(components).sort(
      ([, a], [, b]) => a - b,
    )[0];
    const weakestLabel = weakest ? weakest[0].replace(/_/g, ' ') : 'none';
    return `${band} risk; weakest signal: ${weakestLabel} (${weakest ? weakest[1] : 0}/100); ${input.purchaseOrders} order(s) and ${round2(input.spendShare * 100)}% of spend in window`;
  }

  private async detectDegradation(
    config: SupplierRiskConfig,
    current: SupplierRiskSnapshot,
    previous: SupplierRiskSnapshot,
  ): Promise<void> {
    const order = ['low', 'moderate', 'elevated', 'high', 'critical'];
    const degraded = order.indexOf(current.band) > order.indexOf(previous.band);
    if (!degraded || !config.notify_on_degradation) return;
    try {
      const admins = await this.userRepo.find({
        where: {
          organization_id: config.organization_id,
          role: In(['owner', 'org_admin', 'super_admin']),
        },
        select: ['id'],
      });
      for (const admin of admins) {
        await this.notificationService.sendInApp(admin.id, {
          title: `Supplier risk increased: ${current.supplier_name}`,
          body: `Band moved ${previous.band} → ${current.band} (score ${current.composite_score}). ${current.summary}`,
          type: 'system_alert',
          priority: current.band === 'critical' ? 'urgent' : 'high',
          action: '/workspace/risk',
          metadata: {
            supplier_id: current.supplier_id,
            band: current.band,
            previous_band: previous.band,
          },
        });
      }
    } catch (error) {
      this.logger.warn(
        `Could not deliver risk degradation notice: ${(error as Error)?.message || error}`,
      );
    }
  }

  /** Score every supplier with activity in the window. */
  async sweep(organizationId: string): Promise<SupplierRiskSnapshot[]> {
    const config = await this.getConfig(organizationId);
    if (config.paused) return [];
    const suppliers = await this.supplierNames(organizationId);
    const snapshots: SupplierRiskSnapshot[] = [];
    for (const supplier of suppliers) {
      try {
        snapshots.push(
          await this.scoreSupplier(
            organizationId,
            supplier.supplier_id,
            supplier.supplier_name,
          ),
        );
      } catch (error) {
        this.logger.warn(
          `Risk scoring failed for supplier ${supplier.supplier_id}: ${
            (error as Error)?.message || error
          }`,
        );
      }
    }
    await this.auditService.log({
      organization_id: organizationId,
      action: 'risk.sweep',
      resource_type: 'supplier_risk',
      resource_id: organizationId,
      metadata: { suppliers: snapshots.length },
    });
    return snapshots;
  }

  // ============================================================
  // Queries & overrides
  // ============================================================

  async listSnapshots(
    organizationId: string,
    filters: { band?: string; limit?: number } = {},
  ): Promise<SupplierRiskSnapshot[]> {
    const query = this.snapshotRepo
      .createQueryBuilder('snapshot')
      .where('snapshot.organization_id = :organizationId', { organizationId })
      .andWhere('snapshot.id IN (SELECT MAX(id) FROM supplier_risk_snapshots WHERE organization_id = :organizationId GROUP BY supplier_id)', {
        organizationId,
      });
    if (filters.band) {
      query.andWhere('snapshot.band = :band', { band: filters.band });
    }
    return query
      .orderBy('snapshot.composite_score', 'ASC')
      .take(Math.min(Math.max(1, filters.limit ?? 100), 500))
      .getMany();
  }

  async getSupplierHistory(
    organizationId: string,
    supplierId: string,
  ): Promise<SupplierRiskSnapshot[]> {
    return this.snapshotRepo.find({
      where: { organization_id: organizationId, supplier_id: supplierId },
      order: { version: 'DESC' },
      take: 50,
    });
  }

  async overrideSnapshot(
    organizationId: string,
    supplierId: string,
    body: { adjustment: number; reason: string },
    actor: { id: string; name?: string },
  ): Promise<SupplierRiskSnapshot> {
    const adjustment = requireNumber(body.adjustment, 'adjustment', {
      required: true,
      min: -50,
      max: 50,
    });
    const reason = requireString(body.reason, 'reason', { min: 5, max: 300 });
    const latest = await this.snapshotRepo.findOne({
      where: { organization_id: organizationId, supplier_id: supplierId },
      order: { version: 'DESC' },
    });
    if (!latest) {
      throw new NotFoundException('No risk snapshot for this supplier');
    }
    const adjustedScore = Math.max(
      0,
      Math.min(100, latest.composite_score + adjustment),
    );
    const snapshot = this.snapshotRepo.create({
      organization_id: latest.organization_id,
      supplier_id: latest.supplier_id,
      supplier_name: latest.supplier_name,
      band: riskBand(adjustedScore, await this.getConfig(organizationId)),
      version: latest.version + 1,
      composite_score: adjustedScore,
      delivery_score: latest.delivery_score,
      quality_score: latest.quality_score,
      commercial_score: latest.commercial_score,
      responsiveness_score: latest.responsiveness_score,
      dispute_score: latest.dispute_score,
      verification_score: latest.verification_score,
      concentration_score: latest.concentration_score,
      blacklisted: latest.blacklisted,
      purchase_orders: latest.purchase_orders,
      on_time_deliveries: latest.on_time_deliveries,
      late_deliveries: latest.late_deliveries,
      open_ncrs: latest.open_ncrs,
      critical_ncrs: latest.critical_ncrs,
      open_disputes: latest.open_disputes,
      active_rate_contracts: latest.active_rate_contracts,
      quote_response_rate: latest.quote_response_rate,
      spend_total: latest.spend_total,
      spend_share: latest.spend_share,
      contract_coverage: latest.contract_coverage,
      data_completeness: latest.data_completeness,
      manual_adjustment: adjustment,
      override_reason: reason,
      summary: `${latest.summary} (manual adjustment ${adjustment >= 0 ? '+' : ''}${adjustment}: ${reason})`,
      recommendations: latest.recommendations,
      acknowledged_by: actor.id,
      acknowledged_by_name: actor.name || '',
      acknowledged_at: new Date(),
      computed_at: new Date(),
    });
    const saved = await this.snapshotRepo.save(snapshot);
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actor.id,
      action: 'risk.override',
      resource_type: 'supplier_risk',
      resource_id: saved.id,
      metadata: {
        supplier_id: supplierId,
        adjustment,
        reason,
        composite_score: saved.composite_score,
      },
    });
    return saved;
  }

  async getSummary(organizationId: string): Promise<Record<string, any>> {
    const snapshots = await this.listSnapshots(organizationId, { limit: 500 });
    const config = await this.getConfig(organizationId);
    const counts: Record<string, number> = {
      low: 0,
      moderate: 0,
      elevated: 0,
      high: 0,
      critical: 0,
    };
    let exposedSpend = 0;
    for (const snapshot of snapshots) {
      counts[snapshot.band] = (counts[snapshot.band] || 0) + 1;
      if (snapshot.band === 'high' || snapshot.band === 'critical') {
        exposedSpend += Number(snapshot.spend_total || 0);
      }
    }
    return {
      paused: config.paused,
      window_days: config.window_days,
      suppliers_tracked: snapshots.length,
      bands: counts,
      at_risk_spend: round2(exposedSpend),
      weights: normaliseWeights(config.weights),
      thresholds: {
        low_band_min: config.low_band_min,
        moderate_band_min: config.moderate_band_min,
        elevated_band_min: config.elevated_band_min,
        high_band_min: config.high_band_min,
      },
    };
  }
}
