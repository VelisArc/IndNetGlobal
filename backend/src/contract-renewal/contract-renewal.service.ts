import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Not, Between } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { DecisionRegisterService } from '../decision-register/decision-register.service';
import { NotificationService } from '../notifications/services/notification.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  requireFields,
  requireString,
  requireNumber,
  requireUuid,
  optionalDate,
  requireEnum,
} from '../utils/validation.util';
import {
  ContractRenewal,
  type ContractRenewalStatus,
  CONTRACT_RENEWAL_STATUS,
  RENEWAL_TYPE,
} from './entities/contract-renewal.entity';
import {
  ExpiryAlert,
  ExpiryAlertStatus,
  ExpiryAlertType,
  EXPIRY_ALERT_SEVERITY,
  EXPIRY_ALERT_STATUS,
  EXPIRY_ALERT_TYPE,
} from './entities/expiry-alert.entity';
import {
  RenewalQuote,
  RenewalQuoteStatus,
  RENEWAL_QUOTE_STATUS,
} from './entities/renewal-quote.entity';

type Actor = { id?: string; user_id?: string; organization_id: string };

const RENEWAL_TRANSITIONS: Record<ContractRenewalStatus, ContractRenewalStatus[]> = {
  draft: ['under_review', 'cancelled'],
  under_review: ['quoted', 'cancelled'],
  quoted: ['approved', 'cancelled'],
  approved: ['renewed', 'cancelled'],
  renewed: [],
  expired: [],
  cancelled: [],
  auto_renewed: [],
};

const EXPIRY_SEVERITIES: Record<string, 'low' | 'medium' | 'high' | 'critical'> = {
  low: 'low',
  medium: 'medium',
  high: 'high',
  critical: 'critical',
};

@Injectable()
export class ContractRenewalService {
  private readonly logger = new Logger(ContractRenewalService.name);

  constructor(
    @InjectRepository(ContractRenewal)
    private readonly renewals: Repository<ContractRenewal>,
    @InjectRepository(ExpiryAlert)
    private readonly alerts: Repository<ExpiryAlert>,
    @InjectRepository(RenewalQuote)
    private readonly quotes: Repository<RenewalQuote>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly decisions?: DecisionRegisterService,
  ) {}

  private async writeAudit(
    actor: Actor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata: Record<string, unknown> = {},
  ): Promise<void> {
    await this.audit
      .log({
        organization_id: actor.organization_id,
        actor_user_id: actor.id || actor.user_id,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      })
      .catch((err) => this.logger.warn(`Audit write failed: ${err.message}`));
  }

  // ============================================================
  // Contract Renewals
  // ============================================================

  async createRenewal(
    orgId: string,
    data: any,
    actorId?: string,
  ): Promise<ContractRenewal> {
    requireFields(data, ['contract_name']);
    const name = requireString(data.contract_name, 'contract_name', {
      min: 1,
      max: 200,
    });
    const counterParty = requireString(data.counter_party, 'counter_party', {
      max: 200,
    });
    const renewalType = requireEnum(
      data.renewal_type || 'manual',
      'renewal_type',
      RENEWAL_TYPE,
    );
    const noticePeriod = requireNumber(data.notice_period_days, 'notice_period_days', {
      min: 0,
      max: 3650,
    });
    optionalDate(data.current_expiry_date, 'current_expiry_date');
    optionalDate(data.renewal_date, 'renewal_date');
    requireNumber(data.current_value, 'current_value', { min: 0 });
    requireNumber(data.renewal_value, 'renewal_value', { min: 0 });

    const renewal = this.renewals.create({
      ...data,
      organization_id: orgId,
      contract_name: name,
      counter_party: counterParty || null,
      renewal_type: renewalType,
      renewal_status: 'draft',
      notice_period_days: noticePeriod,
      current_value: data.current_value,
      renewal_value: data.renewal_value,
      currency: data.currency || 'INR',
      terms_changes: data.terms_changes || {},
      renewal_notes: data.renewal_notes || null,
      notified_user_ids: data.notified_user_ids || [],
      created_by: actorId || null,
      updated_by: actorId || null,
    } as any);
    const saved = (await this.renewals.save(renewal)) as unknown as ContractRenewal;

    await this.writeAudit(
      { id: actorId, organization_id: orgId },
      'contract_renewal.create',
      'contract_renewal',
      saved.id,
      { contract_name: saved.contract_name },
    );
    return saved;
  }

  async listRenewals(orgId: string, params?: {
    status?: ContractRenewalStatus;
    renewal_type?: string;
    q?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: ContractRenewal[]; total: number }> {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(100, Math.max(1, params?.limit ?? 20));
    const where: any = { organization_id: orgId };
    if (params?.status) where.renewal_status = params.status;
    if (params?.renewal_type) where.renewal_type = params.renewal_type;
    const [data, total] = await this.renewals.findAndCount({
      where,
      order: { updated_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { data, total };
  }

  async getRenewal(orgId: string, id: string): Promise<ContractRenewal> {
    const renewal = await this.renewals.findOne({
      where: { id, organization_id: orgId },
    });
    if (!renewal) throw new NotFoundException('Contract renewal not found');
    return renewal;
  }

  async updateRenewal(
    orgId: string,
    id: string,
    data: any,
    actorId?: string,
  ): Promise<ContractRenewal> {
    const renewal = await this.getRenewal(orgId, id);
    const allowed: Array<keyof ContractRenewal> = [
      'contract_name',
      'counter_party',
      'current_expiry_date',
      'renewal_date',
      'renewal_type',
      'notice_period_days',
      'current_value',
      'renewal_value',
      'currency',
      'terms_changes',
      'renewal_notes',
      'notified_user_ids',
    ];
    for (const key of allowed) {
      if (data[key] !== undefined) (renewal as any)[key] = data[key];
    }
    renewal.updated_by = actorId || null;
    renewal.updated_at = new Date();
    const saved = await this.renewals.save(renewal);

    await this.writeAudit(
      { id: actorId, organization_id: orgId },
      'contract_renewal.update',
      'contract_renewal',
      id,
    );
    return saved;
  }

  async deleteRenewal(
    orgId: string,
    id: string,
    actorId?: string,
  ): Promise<void> {
    const renewal = await this.getRenewal(orgId, id);
    if (renewal.renewal_status !== 'draft') {
      throw new ConflictException(
        'Only draft renewals can be deleted',
      );
    }
    await this.renewals.remove(renewal);
    await this.writeAudit(
      { id: actorId, organization_id: orgId },
      'contract_renewal.delete',
      'contract_renewal',
      id,
    );
  }

  async transitionRenewal(
    orgId: string,
    id: string,
    toStatus: ContractRenewalStatus,
    actorId?: string,
    note?: string,
  ): Promise<ContractRenewal> {
    const renewal = await this.getRenewal(orgId, id);
    const allowed = RENEWAL_TRANSITIONS[renewal.renewal_status] ?? [];
    if (!allowed.includes(toStatus)) {
      throw new ConflictException(
        `Cannot transition renewal from '${renewal.renewal_status}' to '${toStatus}'`,
      );
    }
    const previousStatus = renewal.renewal_status;
    renewal.renewal_status = toStatus;
    renewal.updated_by = actorId || null;
    if (toStatus === 'approved') {
      renewal.approved_by = actorId || null;
      renewal.approved_at = new Date();
    }
    if (note) renewal.renewal_notes = `${renewal.renewal_notes || ''}\n${note}`.trim();
    const saved = await this.renewals.save(renewal);

    await this.writeAudit(
      { id: actorId, organization_id: orgId },
      `contract_renewal.${toStatus}`,
      'contract_renewal',
      id,
      { from: previousStatus, to: toStatus },
    );
    return saved;
  }

  // ============================================================
  // Expiry Alerts
  // ============================================================

  async recordExpiryAlert(
    orgId: string,
    data: any,
    actorId?: string,
  ): Promise<ExpiryAlert> {
    requireFields(data, ['alert_type', 'severity']);
    const alertType = requireEnum(data.alert_type, 'alert_type', EXPIRY_ALERT_TYPE);
    const severity = requireEnum(data.severity, 'severity', EXPIRY_ALERT_SEVERITY);
    const status = requireEnum(
      data.status || 'open',
      'status',
      EXPIRY_ALERT_STATUS,
    );
    optionalDate(data.expiry_date, 'expiry_date');
    optionalDate(data.sent_at, 'sent_at');

    const alert = this.alerts.create({
      ...data,
      organization_id: orgId,
      alert_type: alertType,
      severity,
      status,
      expiry_date: data.expiry_date || null,
      notified_to: data.notified_to || [],
      message: data.message || null,
      created_by: actorId || null,
    } as any);
    const saved = (await this.alerts.save(alert)) as unknown as ExpiryAlert;

    await this.writeAudit(
      { id: actorId, organization_id: orgId },
      'contract_expiry_alert.create',
      'expiry_alert',
      saved.id,
      { alert_type: saved.alert_type, severity: saved.severity },
    );
    return saved;
  }

  async listExpiryAlerts(orgId: string, params?: {
    status?: ExpiryAlertStatus;
    severity?: string;
    alert_type?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: ExpiryAlert[]; total: number }> {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(100, Math.max(1, params?.limit ?? 20));
    const where: any = { organization_id: orgId };
    if (params?.status) where.status = params.status;
    if (params?.severity) where.severity = params.severity;
    if (params?.alert_type) where.alert_type = params.alert_type;
    const [data, total] = await this.alerts.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { data, total };
  }

  async acknowledgeAlert(
    orgId: string,
    id: string,
    actorId?: string,
  ): Promise<ExpiryAlert> {
    const alert = await this.alerts.findOne({
      where: { id, organization_id: orgId },
    });
    if (!alert) throw new NotFoundException('Expiry alert not found');
    if (alert.status !== 'open') {
      throw new ConflictException('Only open alerts can be acknowledged');
    }
    alert.status = 'acknowledged';
    alert.acknowledged_at = new Date();
    alert.acknowledged_by = actorId || null;
    const saved = await this.alerts.save(alert);

    await this.writeAudit(
      { id: actorId, organization_id: orgId },
      'contract_expiry_alert.acknowledge',
      'expiry_alert',
      id,
    );
    return saved;
  }

  async resolveAlert(
    orgId: string,
    id: string,
    actorId?: string,
    note?: string,
  ): Promise<ExpiryAlert> {
    const alert = await this.alerts.findOne({
      where: { id, organization_id: orgId },
    });
    if (!alert) throw new NotFoundException('Expiry alert not found');
    if (alert.status === 'resolved') return alert;
    alert.status = 'resolved';
    alert.resolved_at = new Date();
    alert.resolved_by = actorId || null;
    if (note) alert.resolution_note = note;
    const saved = await this.alerts.save(alert);

    await this.writeAudit(
      { id: actorId, organization_id: orgId },
      'contract_expiry_alert.resolve',
      'expiry_alert',
      id,
      { note },
    );
    return saved;
  }

  // ============================================================
  // Renewal Quotes
  // ============================================================

  async createRenewalQuote(
    orgId: string,
    data: any,
    actorId?: string,
  ): Promise<RenewalQuote> {
    requireFields(data, ['contract_renewal_id']);
    requireUuid(data.contract_renewal_id, 'contract_renewal_id');
    const renewal = await this.getRenewal(orgId, data.contract_renewal_id);
    if (!['quoted', 'approved', 'under_review'].includes(renewal.renewal_status)) {
      throw new ConflictException(
        'Renewal must be under review or quoted before a renewal quote can be submitted',
      );
    }
    optionalDate(data.quoted_at, 'quoted_at');
    optionalDate(data.valid_until, 'valid_until');
    requireNumber(data.quoted_value, 'quoted_value', { min: 0 });

    const quote = this.quotes.create({
      ...data,
      organization_id: orgId,
      contract_id: renewal.source_contract_id || null,
      quoted_value: data.quoted_value,
      currency: data.currency || renewal.currency,
      quoted_at: data.quoted_at || new Date(),
      valid_until: data.valid_until || null,
      status: 'submitted',
      terms: data.terms || null,
      line_items: data.line_items || [],
      comparison: data.comparison || {},
      created_by: actorId || null,
    } as any);
    const saved = (await this.quotes.save(quote)) as unknown as RenewalQuote;

    await this.writeAudit(
      { id: actorId, organization_id: orgId },
      'contract_renewal_quote.create',
      'renewal_quote',
      saved.id,
      { contract_renewal_id: saved.contract_renewal_id },
    );
    return saved;
  }

  async listRenewalQuotes(orgId: string, params?: {
    contract_renewal_id?: string;
    status?: RenewalQuoteStatus;
    page?: number;
    limit?: number;
  }): Promise<{ data: RenewalQuote[]; total: number }> {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(100, Math.max(1, params?.limit ?? 20));
    const where: any = { organization_id: orgId };
    if (params?.contract_renewal_id) where.contract_renewal_id = params.contract_renewal_id;
    if (params?.status) where.status = params.status;
    const [data, total] = await this.quotes.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { data, total };
  }

  async decideRenewalQuote(
    orgId: string,
    id: string,
    decision: RenewalQuoteStatus,
    actorId?: string,
    note?: string,
  ): Promise<RenewalQuote> {
    const quote = await this.quotes.findOne({
      where: { id, organization_id: orgId },
    });
    if (!quote) throw new NotFoundException('Renewal quote not found');
    if (!['accepted', 'rejected'].includes(decision)) {
      throw new BadRequestException('Decision must be accepted or rejected');
    }
    if (quote.status !== 'submitted') {
      throw new ConflictException('Only submitted quotes can be decided');
    }
    quote.status = decision;
    quote.decided_by = actorId || null;
    quote.decided_at = new Date();
    if (note) quote.decision_note = note;
    const saved = await this.quotes.save(quote);

    await this.writeAudit(
      { id: actorId, organization_id: orgId },
      `contract_renewal_quote.${decision}`,
      'renewal_quote',
      id,
    );
    return saved;
  }

  // ============================================================
  // Expiry scan (cron-friendly)
  // ============================================================

  async scanExpiringContracts(
    orgId: string,
    lookaheadDays: number = 90,
    actorId?: string,
  ): Promise<{ scanned: number; alertsCreated: number; autoRenewed: number }> {
    const now = new Date();
    const horizonDays = Math.max(1, Math.min(365, Number(lookaheadDays) || 90));

    const renewals = await this.renewals.find({
      where: {
        organization_id: orgId,
        renewal_status: Not(In(['renewed', 'auto_renewed', 'cancelled', 'expired'])),
      },
    });

    let scanned = 0;
    let alertsCreated = 0;
    let autoRenewed = 0;

    for (const renewal of renewals) {
      if (!renewal.current_expiry_date) continue;
      scanned++;
      const expiryDate = new Date(renewal.current_expiry_date);
      const expiry = expiryDate.getTime();
      const daysRemaining = Math.ceil(
        (expiry - now.getTime()) / (1000 * 60 * 60 * 24),
      );

      // Process approved auto-renewals whose expiry window has arrived
      if (
        daysRemaining <= 0 &&
        renewal.renewal_type === 'auto' &&
        renewal.renewal_status === 'approved'
      ) {
        renewal.renewal_status = 'auto_renewed';
        renewal.updated_by = actorId || null;
        await this.renewals.save(renewal);
        autoRenewed++;
        await this.writeAudit(
          { id: actorId, organization_id: orgId },
          'contract_renewal.auto_renewed',
          'contract_renewal',
          renewal.id,
          { contract_name: renewal.contract_name },
        );
        await this.webhooks
          ?.dispatchEvent(orgId, 'contract_renewal.auto_renewed', {
            renewal_id: renewal.id,
            contract_name: renewal.contract_name,
          })
          .catch(() => undefined);
        continue;
      }

      const alreadyOpen = await this.alerts.findOne({
        where: {
          organization_id: orgId,
          contract_renewal_id: renewal.id,
          status: 'open',
        },
      });
      if (alreadyOpen) continue;

      let alertType: ExpiryAlertType | null = null;
      let severity: 'low' | 'medium' | 'high' | 'critical' = 'low';

      if (daysRemaining < 0) {
        alertType = 'expired';
        severity = 'critical';
      } else if (daysRemaining <= Math.min(7, horizonDays)) {
        alertType = 'expiry_7d';
        severity = 'critical';
      } else if (daysRemaining <= Math.min(30, horizonDays)) {
        alertType = 'expiry_30d';
        severity = 'high';
      } else if (daysRemaining <= Math.min(60, horizonDays)) {
        alertType = 'expiry_60d';
        severity = 'medium';
      } else if (daysRemaining <= horizonDays) {
        alertType = 'expiry_90d';
        severity = 'low';
      } else if (renewal.renewal_date && new Date(renewal.renewal_date) <= now) {
        alertType = 'renewal_due';
        severity = 'medium';
      }

      if (!alertType) continue;

      const alertMessage = `Contract "${renewal.contract_name}" ${
        daysRemaining < 0
          ? 'has expired'
          : `expires in ${daysRemaining} day(s)`
      } (${expiryDate.toISOString().slice(0, 10)}).`;

      const alert = await this.recordExpiryAlert(
        orgId,
        {
          contract_renewal_id: renewal.id,
          contract_id: renewal.source_contract_id,
          contract_name: renewal.contract_name,
          alert_type: alertType,
          severity,
          status: 'open',
          message: alertMessage,
          expiry_date: expiryDate,
          notified_to: renewal.notified_user_ids || [],
          sent_at: new Date(),
        },
        actorId,
      );
      alertsCreated++;

      await this.webhooks
        ?.dispatchEvent(orgId, 'contract_renewal.expiry_alert', {
          alert_id: alert.id,
          renewal_id: renewal.id,
          contract_name: renewal.contract_name,
          alert_type: alertType,
          severity,
          days_remaining: daysRemaining,
        })
        .catch(() => undefined);

      if (severity === 'critical' || severity === 'high') {
        await this.notifications
          ?.broadcast(orgId, {
            type: 'contract_renewal.expiry_alert',
            title: `Contract Expiry (${severity.toUpperCase()}): ${renewal.contract_name}`,
            body: alertMessage,
            priority: severity === 'critical' ? 'urgent' : 'high',
            metadata: {
              renewal_id: renewal.id,
              alert_id: alert.id,
              days_remaining: daysRemaining,
            },
          })
          .catch(() => undefined);
      }

      if (severity === 'critical' && this.decisions) {
        try {
          await this.decisions.createDecision(
            { id: actorId || null, organization_id: orgId },
            {
              reference: `CR-${renewal.id.slice(0, 36)}`,
              title: `Renewal decision required: ${renewal.contract_name}`,
              question: `Should "${renewal.contract_name}" (${renewal.counter_party || 'counterparty'}) be renewed, renegotiated, or terminated?`,
              context: alertMessage,
              category: 'compliance',
              impact: 'high',
              linked_records: [
                {
                  type: 'contract_renewal',
                  id: renewal.id,
                  label: renewal.contract_name,
                },
              ],
            },
          );
        } catch (err) {
          this.logger.debug(
            `Decision bridge skipped for renewal ${renewal.id}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        }
      }
    }

    return { scanned, alertsCreated, autoRenewed };
  }

  async getDashboardSummary(orgId: string): Promise<any> {
    const [totalRenewals, byStatus, openAlerts, criticalAlerts] =
      await Promise.all([
        this.renewals.count({ where: { organization_id: orgId } }),
        this.renewals
          .createQueryBuilder('r')
          .select('r.renewal_status', 'status')
          .addSelect('COUNT(*)', 'count')
          .where('r.organization_id = :orgId', { orgId })
          .groupBy('r.renewal_status')
          .getRawMany(),
        this.alerts.count({
          where: { organization_id: orgId, status: 'open' },
        }),
        this.alerts.count({
          where: { organization_id: orgId, status: 'open', severity: 'critical' },
        }),
      ]);

    const now = new Date();
    const horizon = new Date(now);
    horizon.setDate(horizon.getDate() + 30);
    const expiringSoon = await this.renewals.count({
      where: {
        organization_id: orgId,
        renewal_status: Not(In(['expired', 'cancelled', 'renewed', 'auto_renewed'])),
        current_expiry_date: Between(now, horizon),
      },
    });
    return {
      total_renewals: totalRenewals,
      by_status: byStatus,
      open_alerts: openAlerts,
      critical_alerts: criticalAlerts,
      expiring_soon: expiringSoon,
      generated_at: new Date().toISOString(),
    };
  }
}
