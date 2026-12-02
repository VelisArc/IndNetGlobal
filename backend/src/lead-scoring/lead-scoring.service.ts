import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ConflictException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import {
  LeadScore,
  LeadScoreStatus,
  LeadSource,
} from './entities/lead-score.entity';
import { EmailTemplate, TemplateChannel } from './entities/email-template.entity';
import {
  SalesCampaign,
  CampaignStatus,
  CampaignType,
} from './entities/sales-campaign.entity';
import {
  DealRotAlert,
  DealRotStatus,
  DealRotSeverity,
} from './entities/deal-rot-alert.entity';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { CrmContact } from '../crm/entities/crm-contact.entity';
import { CrmDeal } from '../crm/entities/crm-deal.entity';
import {
  requireString,
  requireNumber,
  requireFields,
} from '../utils/validation.util';

interface Actor {
  id: string;
  organization_id: string;
}

@Injectable()
export class LeadScoringService {
  private readonly logger = new Logger(LeadScoringService.name);

  constructor(
    @InjectRepository(LeadScore)
    private readonly leadRepo: Repository<LeadScore>,
    @InjectRepository(EmailTemplate)
    private readonly templateRepo: Repository<EmailTemplate>,
    @InjectRepository(SalesCampaign)
    private readonly campaignRepo: Repository<SalesCampaign>,
    @InjectRepository(DealRotAlert)
    private readonly rotAlertRepo: Repository<DealRotAlert>,
    @InjectRepository(CrmContact)
    private readonly contactRepo: Repository<CrmContact>,
    @InjectRepository(CrmDeal)
    private readonly dealRepo: Repository<CrmDeal>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Inject(forwardRef(() => WebhooksService))
    private readonly webhooks: WebhooksService,
  ) {}

  // ========================================================================
  // Lead Scoring
  // ========================================================================

  async listLeads(orgId: string, filters: { status?: string; source?: string; min_score?: number } = {}) {
    const qb = this.leadRepo.createQueryBuilder('lead')
      .where('lead.organization_id = :orgId', { orgId });

    if (filters.status) qb.andWhere('lead.status = :status', { status: filters.status });
    if (filters.source) qb.andWhere('lead.source = :source', { source: filters.source });
    if (filters.min_score !== undefined) qb.andWhere('lead.score >= :minScore', { minScore: filters.min_score });

    return qb.orderBy('lead.score', 'DESC').addOrderBy('lead.created_at', 'DESC')
      .take(100).getMany();
  }

  async createLead(actor: Actor, dto: any) {
    const orgId = actor.organization_id;
    requireFields(dto, ['lead_name', 'source']);

    if (!Object.values(LeadSource).includes(dto.source)) {
      throw new BadRequestException(
        `Invalid source. Valid: ${Object.values(LeadSource).join(', ')}`,
      );
    }

    const score = this.computeScore(dto);
    const grade = this.computeGrade(score.total);

    const lead = this.leadRepo.create({
      organization_id: orgId,
      lead_name: requireString(dto.lead_name, 'lead_name', { min: 2, max: 200 }),
      company_name: dto.company_name || null,
      email: dto.email || null,
      phone: dto.phone || null,
      source: dto.source,
      status: dto.status || LeadScoreStatus.NEW,
      score: score.total,
      grade,
      scoring_factors: score.factors,
      notes: dto.notes || null,
      next_follow_up_at: dto.next_follow_up_at ? new Date(dto.next_follow_up_at) : null,
      assigned_to: dto.assigned_to || null,
      is_hot_lead: score.total >= 80,
      created_by: actor.id || null,
    });
    const saved = await this.leadRepo.save(lead);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'lead.lead_created',
      resource_type: 'lead_score',
      resource_id: saved.id,
      metadata: { lead_name: saved.lead_name, score: saved.score, grade: saved.grade },
    });

    await this.webhooks.dispatchEvent(orgId, 'lead.created', {
      lead_id: saved.id,
      lead_name: saved.lead_name,
      score: saved.score,
      grade: saved.grade,
      source: saved.source,
    });

    return saved;
  }

  async scoreLead(orgId: string, leadId: string, actorId: string | null) {
    const lead = await this.leadRepo.findOne({ where: { id: leadId, organization_id: orgId } });
    if (!lead) throw new NotFoundException('Lead not found');

    const score = this.computeScore({});
    const grade = this.computeGrade(score.total);

    lead.score = score.total;
    lead.grade = grade;
    lead.scoring_factors = score.factors;
    lead.is_hot_lead = score.total >= 80;
    const saved = await this.leadRepo.save(lead);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'lead.lead_scored',
      resource_type: 'lead_score',
      resource_id: saved.id,
      metadata: { score: saved.score, grade: saved.grade },
    });

    return saved;
  }

  async convertLead(
    actor: Actor,
    leadId: string,
    dto: { contact_id?: string; notes?: string },
  ) {
    const orgId = actor.organization_id;
    const lead = await this.leadRepo.findOne({ where: { id: leadId, organization_id: orgId } });
    if (!lead) throw new NotFoundException('Lead not found');

    lead.status = LeadScoreStatus.CONVERTED;
    if (dto.contact_id) lead.contact_id = dto.contact_id;
    const saved = await this.leadRepo.save(lead);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'lead.lead_converted',
      resource_type: 'lead_score',
      resource_id: saved.id,
      metadata: { contact_id: dto.contact_id },
    });

    await this.webhooks.dispatchEvent(orgId, 'lead.converted', {
      lead_id: saved.id,
      lead_name: saved.lead_name,
      contact_id: dto.contact_id || null,
    });

    return saved;
  }

  // ========================================================================
  // Email Templates
  // ========================================================================

  async listTemplates(orgId: string, channel?: string) {
    const where: any = { organization_id: orgId, is_active: true };
    if (channel) where.channel = channel;
    return this.templateRepo.find({ where, order: { template_name: 'ASC' } });
  }

  async createTemplate(actor: Actor, dto: any) {
    const orgId = actor.organization_id;
    requireFields(dto, ['template_name', 'channel', 'subject', 'body']);

    if (!Object.values(TemplateChannel).includes(dto.channel)) {
      throw new BadRequestException(
        `Invalid channel. Valid: ${Object.values(TemplateChannel).join(', ')}`,
      );
    }

    const template = this.templateRepo.create({
      organization_id: orgId,
      template_name: requireString(dto.template_name, 'template_name', { min: 2, max: 100 }),
      category: dto.category || null,
      channel: dto.channel,
      subject: requireString(dto.subject, 'subject', { min: 1, max: 200 }),
      body: requireString(dto.body, 'body', { min: 1 }),
      variables: dto.variables || {},
      created_by: actor.id || null,
    });
    const saved = await this.templateRepo.save(template);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'lead.email_template_created',
      resource_type: 'email_template',
      resource_id: saved.id,
      metadata: { template_name: saved.template_name, channel: saved.channel },
    });

    return saved;
  }

  async renderTemplate(orgId: string, template_id: string, variables: Record<string, any>) {
    const template = await this.templateRepo.findOne({
      where: { id: template_id, organization_id: orgId, is_active: true },
    });
    if (!template) throw new NotFoundException('Template not found');

    const allVars = { ...template.variables, ...variables };
    let renderedBody = template.body;
    let renderedSubject = template.subject;
    for (const [key, value] of Object.entries(allVars)) {
      const regex = new RegExp(`{{\\s*${key}\\s*}}`, 'g');
      renderedBody = renderedBody.replace(regex, String(value));
      renderedSubject = renderedSubject.replace(regex, String(value));
    }

    return {
      template_id: template_id,
      channel: template.channel,
      subject: renderedSubject,
      body: renderedBody,
      variables_used: Object.keys(allVars),
    };
  }

  // ========================================================================
  // Sales Campaigns
  // ========================================================================

  async listCampaigns(orgId: string, status?: string) {
    const where: any = { organization_id: orgId };
    if (status) where.status = status;
    return this.campaignRepo.find({ where, order: { created_at: 'DESC' } });
  }

  async createCampaign(actor: Actor, dto: any) {
    const orgId = actor.organization_id;
    requireFields(dto, ['campaign_name', 'campaign_type']);

    if (!Object.values(CampaignType).includes(dto.campaign_type)) {
      throw new BadRequestException(
        `Invalid campaign_type. Valid: ${Object.values(CampaignType).join(', ')}`,
      );
    }

    const campaign = this.campaignRepo.create({
      organization_id: orgId,
      campaign_name: requireString(dto.campaign_name, 'campaign_name', { min: 2, max: 100 }),
      campaign_type: dto.campaign_type,
      status: dto.status || CampaignStatus.DRAFT,
      description: dto.description || null,
      target_audience: dto.target_audience || {},
      template_id: dto.template_id || null,
      scheduled_at: dto.scheduled_at ? new Date(dto.scheduled_at) : null,
      created_by: actor.id || null,
    });
    const saved = await this.campaignRepo.save(campaign);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'lead.campaign_created',
      resource_type: 'sales_campaign',
      resource_id: saved.id,
      metadata: { campaign_name: saved.campaign_name, campaign_type: saved.campaign_type },
    });

    return saved;
  }

  async launchCampaign(orgId: string, campaignId: string, actorId: string | null) {
    const campaign = await this.campaignRepo.findOne({
      where: { id: campaignId, organization_id: orgId },
    });
    if (!campaign) throw new NotFoundException('Campaign not found');
    if (campaign.status !== CampaignStatus.DRAFT) {
      throw new BadRequestException('Only draft campaigns can be launched');
    }

    campaign.status = CampaignStatus.ACTIVE;
    campaign.started_at = new Date();
    const saved = await this.campaignRepo.save(campaign);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'lead.campaign_launched',
      resource_type: 'sales_campaign',
      resource_id: saved.id,
      metadata: { campaign_name: saved.campaign_name },
    });

    return saved;
  }

  // ========================================================================
  // Deal Rot Detection
  // ========================================================================

  async listDealRotAlerts(orgId: string, status?: string) {
    const where: any = { organization_id: orgId };
    if (status) where.status = status;
    return this.rotAlertRepo.find({ where, order: { severity: 'DESC', created_at: 'DESC' } });
  }

  async detectDealRot(orgId: string, actorId: string | null) {
    const deals = await this.dealRepo.find({
      where: { organization_id: orgId },
    });
    const alerts: DealRotAlert[] = [];

    for (const deal of deals) {
      const daysInStage = this.daysInStage(deal);
      const threshold = this.getThresholdForStage(deal.stage);

      if (daysInStage > threshold) {
        let severity: DealRotSeverity;
        if (daysInStage > threshold * 2) severity = DealRotSeverity.CRITICAL;
        else if (daysInStage > threshold * 1.5) severity = DealRotSeverity.HIGH;
        else if (daysInStage > threshold * 1.2) severity = DealRotSeverity.MEDIUM;
        else severity = DealRotSeverity.LOW;

        const existing = await this.rotAlertRepo.findOne({
          where: { organization_id: orgId, deal_id: deal.id, status: DealRotStatus.OPEN },
        });
        if (existing) continue;

        const alert = this.rotAlertRepo.create({
          organization_id: orgId,
          deal_id: deal.id,
          contact_id: deal.contact_id || null,
          deal_title: deal.title,
          severity,
          status: DealRotStatus.OPEN,
          days_in_stage: daysInStage,
          threshold_days: threshold,
          reason: `Deal "${deal.title}" has been in stage "${deal.stage}" for ${daysInStage} days (threshold: ${threshold} days)`,
          recommended_action: this.recommendActionForRot(deal.stage, daysInStage),
          created_by: actorId || null,
        });
        const saved = await this.rotAlertRepo.save(alert);
        alerts.push(saved);
      }
    }

    return {
      deals_scanned: deals.length,
      alerts_generated: alerts.length,
      alerts,
    };
  }

  async acknowledgeRotAlert(
    orgId: string,
    alertId: string,
    actorId: string | null,
  ) {
    const alert = await this.rotAlertRepo.findOne({
      where: { id: alertId, organization_id: orgId },
    });
    if (!alert) throw new NotFoundException('Deal rot alert not found');

    alert.status = DealRotStatus.ACKNOWLEDGED;
    alert.acknowledged_by = actorId || null;
    alert.acknowledged_at = new Date();
    const saved = await this.rotAlertRepo.save(alert);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'lead.rot_alert_acknowledged',
      resource_type: 'deal_rot_alert',
      resource_id: saved.id,
      metadata: { deal_title: saved.deal_title },
    });

    return saved;
  }

  // ========================================================================
  // Summary
  // ========================================================================

  async getSummary(orgId: string) {
    const [leads, campaigns, rotAlerts] = await Promise.all([
      this.leadRepo.find({ where: { organization_id: orgId } }),
      this.campaignRepo.find({ where: { organization_id: orgId } }),
      this.rotAlertRepo.find({ where: { organization_id: orgId } }),
    ]);

    return {
      total_leads: leads.length,
      new_leads: leads.filter((l) => l.status === LeadScoreStatus.NEW).length,
      qualified_leads: leads.filter((l) => l.status === LeadScoreStatus.QUALIFIED).length,
      converted_leads: leads.filter((l) => l.status === LeadScoreStatus.CONVERTED).length,
      hot_leads: leads.filter((l) => l.is_hot_lead).length,
      average_score: leads.length
        ? Math.round(leads.reduce((s, l) => s + l.score, 0) / leads.length)
        : 0,
      total_campaigns: campaigns.length,
      active_campaigns: campaigns.filter((c) => c.status === CampaignStatus.ACTIVE).length,
      open_rot_alerts: rotAlerts.filter((a) => a.status === DealRotStatus.OPEN).length,
      critical_rot_alerts: rotAlerts.filter((a) => a.severity === DealRotSeverity.CRITICAL && a.status === DealRotStatus.OPEN).length,
    };
  }

  // ========================================================================
  // Private helpers
  // ========================================================================

  private computeScore(dto: any): { total: number; factors: Record<string, any> } {
    const factors: Record<string, any> = {};
    let total = 0;

    const sourceScores: Record<string, number> = {
      inquiry: 30,
      referral: 25,
      website: 20,
      partner: 20,
      event: 15,
      cold_outreach: 10,
      other: 5,
    };
    const sourceScore = sourceScores[dto.source] || 5;
    factors.source = sourceScore;
    total += sourceScore;

    if (dto.email) { factors.email_present = 10; total += 10; }
    if (dto.phone) { factors.phone_present = 10; total += 10; }
    if (dto.company_name) { factors.company_present = 15; total += 15; }
    if (dto.assigned_to) { factors.assigned = 10; total += 10; }

    total = Math.min(100, total);
    return { total, factors };
  }

  private computeGrade(score: number): string {
    if (score >= 90) return 'A+';
    if (score >= 80) return 'A';
    if (score >= 70) return 'B+';
    if (score >= 60) return 'B';
    if (score >= 50) return 'C';
    return 'D';
  }

  private daysInStage(deal: any): number {
    const updated = deal.updated_at ? new Date(deal.updated_at) : new Date(deal.created_at);
    return Math.floor((Date.now() - updated.getTime()) / (1000 * 60 * 60 * 24));
  }

  private getThresholdForStage(stage: string): number {
    const thresholds: Record<string, number> = {
      lead: 7,
      qualified: 14,
      proposal: 21,
      negotiation: 30,
      closed_won: 0,
      closed_lost: 0,
    };
    return thresholds[stage] || 14;
  }

  private recommendActionForRot(stage: string, days: number): string {
    if (days > 60) return 'Escalate to sales manager; consider closing as lost';
    if (days > 30) return 'Schedule follow-up call; send updated proposal';
    return 'Send a gentle check-in email; re-engage the contact';
  }
}
