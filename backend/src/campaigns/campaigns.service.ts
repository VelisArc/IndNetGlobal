import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  Campaign,
  CampaignStatus,
  CAMPAIGN_STATUSES,
} from './entities/campaign.entity';
import {
  CampaignSegment,
  SegmentEntityType,
  SEGMENT_ENTITY_TYPES,
} from './entities/campaign-segment.entity';
import { CampaignVariant } from './entities/campaign-variant.entity';
import {
  CampaignSend,
  SendStatus,
} from './entities/campaign-send.entity';
import {
  CampaignEvent,
  CampaignEventType,
  CAMPAIGN_EVENT_TYPES,
} from './entities/campaign-event.entity';
import { SuppressionEntry } from './entities/suppression-entry.entity';
import {
  matchesSegment,
  filterSegment,
  buildSendPlan,
  campaignRates,
  pickWinner,
  VariantInput,
  CampaignRates,
  WinnerResult,
} from './campaign-math.util';
import { AuditService } from '../audit/audit.service';

export interface CreateSegmentDto {
  name: string;
  entity_type: SegmentEntityType;
  rules: Record<string, any>;
}

export interface CreateCampaignDto {
  name: string;
  objective: string;
  channel: string;
  segment_id?: string;
  budget?: number;
  currency?: string;
}

export interface LaunchRecipient {
  id?: string;
  address: string;
  type: string;
}

/** Allowed campaign status transitions (mirrors the entity state machine). */
const CAMPAIGN_TRANSITIONS: Record<CampaignStatus, CampaignStatus[]> = {
  draft: ['scheduled', 'running', 'cancelled'],
  scheduled: ['running', 'paused', 'cancelled'],
  running: ['paused', 'completed'],
  paused: ['running', 'completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

const SEND_STATUS_BY_EVENT: Record<string, SendStatus> = {
  delivered: 'delivered',
  bounced: 'bounced',
  failed: 'failed',
};

@Injectable()
export class CampaignsService {
  constructor(
    @InjectRepository(Campaign)
    private campaignRepo: Repository<Campaign>,
    @InjectRepository(CampaignSegment)
    private segmentRepo: Repository<CampaignSegment>,
    @InjectRepository(CampaignVariant)
    private variantRepo: Repository<CampaignVariant>,
    @InjectRepository(CampaignSend)
    private sendRepo: Repository<CampaignSend>,
    @InjectRepository(CampaignEvent)
    private eventRepo: Repository<CampaignEvent>,
    @InjectRepository(SuppressionEntry)
    private suppressionRepo: Repository<SuppressionEntry>,
    private auditService: AuditService,
    private eventEmitter: EventEmitter2,
  ) {}

  // ============================================================
  // Numbering
  // ============================================================

  private stamp(date = new Date()): string {
    return date.toISOString().slice(0, 10).replace(/-/g, '');
  }

  private async nextNumber(
    repo: Repository<any>,
    organizationId: string,
    prefix: string,
  ): Promise<string> {
    const total = await repo.count({ where: { organization_id: organizationId } });
    return `${prefix}-${this.stamp()}-${String(total + 1).padStart(5, '0')}`;
  }

  // ============================================================
  // Segments
  // ============================================================

  async createSegment(
    organizationId: string,
    dto: CreateSegmentDto,
    userId: string,
  ): Promise<CampaignSegment> {
    if (!dto?.name || !dto.name.trim()) {
      throw new BadRequestException('name is required');
    }
    if (!SEGMENT_ENTITY_TYPES.includes(dto.entity_type)) {
      throw new BadRequestException(
        `entity_type must be one of ${SEGMENT_ENTITY_TYPES.join(', ')}`,
      );
    }
    if (!dto.rules || !Array.isArray(dto.rules.rules)) {
      throw new BadRequestException('rules must be an object with a rules array');
    }
    const segment = this.segmentRepo.create({
      organization_id: organizationId,
      segment_number: await this.nextNumber(
        this.segmentRepo,
        organizationId,
        'SEG',
      ),
      name: dto.name.trim().slice(0, 240),
      entity_type: dto.entity_type,
      rules: dto.rules,
      status: 'draft',
      last_count: 0,
      created_by: userId ?? null,
    });
    await this.segmentRepo.save(segment);
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'campaigns.segment.created',
      resource_type: 'campaign_segment',
      resource_id: segment.id,
      metadata: { name: segment.name, entity_type: segment.entity_type },
    });
    return segment;
  }

  async listSegments(organizationId: string): Promise<CampaignSegment[]> {
    return this.segmentRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async getSegment(organizationId: string, id: string): Promise<CampaignSegment> {
    const segment = await this.segmentRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!segment) throw new NotFoundException('Segment not found');
    return segment;
  }

  /**
   * Evaluate a segment's rules against a caller-supplied record set. The match
   * count is persisted onto the segment so the workspace shows a last-match
   * figure. Records never leave the caller's request; nothing is stored.
   */
  async evaluateSegment(
    organizationId: string,
    id: string,
    records: Record<string, any>[],
    limit = 50,
    userId?: string,
  ): Promise<{ matched: number; evaluated: number; sample: Record<string, any>[] }> {
    const segment = await this.getSegment(organizationId, id);
    if (!Array.isArray(records)) {
      throw new BadRequestException('records must be an array');
    }
    const capped = records.slice(0, Math.max(1, Math.min(limit, 5000)));
    const matchedRecords = filterSegment(capped, segment.rules);
    segment.last_count = matchedRecords.length;
    segment.last_evaluated_at = new Date();
    if (segment.status === 'draft') segment.status = 'active';
    await this.segmentRepo.save(segment);
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'campaigns.segment.evaluated',
      resource_type: 'campaign_segment',
      resource_id: segment.id,
      metadata: { matched: matchedRecords.length, evaluated: capped.length },
    });
    return {
      matched: matchedRecords.length,
      evaluated: capped.length,
      sample: matchedRecords.slice(0, 10),
    };
  }

  // ============================================================
  // Campaigns
  // ============================================================

  async createCampaign(
    organizationId: string,
    dto: CreateCampaignDto,
    userId: string,
  ): Promise<Campaign> {
    if (!dto?.name || !dto.name.trim()) {
      throw new BadRequestException('name is required');
    }
    if (!CAMPAIGN_STATUSES.includes('draft')) {
      throw new BadRequestException('invalid campaign state');
    }
    const objective = dto.objective as any;
    const channel = dto.channel as any;
    if (dto.segment_id) {
      // Validate the segment belongs to this tenant before linking it.
      await this.getSegment(organizationId, dto.segment_id);
    }
    const campaign = this.campaignRepo.create({
      organization_id: organizationId,
      campaign_number: await this.nextNumber(
        this.campaignRepo,
        organizationId,
        'CMP',
      ),
      name: dto.name.trim().slice(0, 240),
      objective,
      channel,
      segment_id: dto.segment_id || null,
      status: 'draft',
      budget: Number(dto.budget ?? 0),
      currency: (dto.currency || 'INR').slice(0, 3),
      created_by: userId ?? null,
    });
    await this.campaignRepo.save(campaign);
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'campaigns.campaign.created',
      resource_type: 'campaign',
      resource_id: campaign.id,
      metadata: { name: campaign.name, channel: campaign.channel },
    });
    return campaign;
  }

  async listCampaigns(organizationId: string): Promise<Campaign[]> {
    return this.campaignRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async getCampaign(organizationId: string, id: string): Promise<Campaign> {
    const campaign = await this.campaignRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!campaign) throw new NotFoundException('Campaign not found');
    return campaign;
  }

  async addVariant(
    organizationId: string,
    campaignId: string,
    dto: { variant_key: string; subject?: string; content?: string; weight?: number },
    userId: string,
  ): Promise<CampaignVariant> {
    const campaign = await this.getCampaign(organizationId, campaignId);
    if (campaign.status === 'completed' || campaign.status === 'cancelled') {
      throw new BadRequestException('Cannot add variants to a closed campaign');
    }
    if (!dto?.variant_key || !dto.variant_key.trim()) {
      throw new BadRequestException('variant_key is required');
    }
    const weight = Number(dto.weight ?? 50);
    if (!(weight > 0 && weight <= 100)) {
      throw new BadRequestException('weight must be > 0 and <= 100');
    }
    const variant = this.variantRepo.create({
      organization_id: organizationId,
      campaign_id: campaign.id,
      variant_key: dto.variant_key.trim().slice(0, 16),
      subject: (dto.subject || '').slice(0, 240),
      content: dto.content || '',
      weight: Math.round(weight),
      is_control: false,
    });
    await this.variantRepo.save(variant);
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'campaigns.campaign.variant_added',
      resource_type: 'campaign',
      resource_id: campaign.id,
      metadata: { variant_key: variant.variant_key, weight: variant.weight },
    });
    return variant;
  }

  async listVariants(organizationId: string, campaignId: string): Promise<CampaignVariant[]> {
    await this.getCampaign(organizationId, campaignId);
    return this.variantRepo.find({
      where: { organization_id: organizationId, campaign_id: campaignId },
      order: { created_at: 'ASC' },
    });
  }

  async scheduleCampaign(
    organizationId: string,
    campaignId: string,
    scheduledAt: string | undefined,
    userId: string,
  ): Promise<Campaign> {
    const campaign = await this.getCampaign(organizationId, campaignId);
    if (campaign.status !== 'draft') {
      throw new BadRequestException('Only draft campaigns can be scheduled');
    }
    if (scheduledAt) {
      const when = new Date(scheduledAt);
      if (Number.isNaN(when.getTime())) {
        throw new BadRequestException('scheduled_at must be a valid date');
      }
      campaign.scheduled_at = when;
    }
    campaign.status = 'scheduled';
    await this.campaignRepo.save(campaign);
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'campaigns.campaign.scheduled',
      resource_type: 'campaign',
      resource_id: campaign.id,
      metadata: { scheduled_at: campaign.scheduled_at },
    });
    return campaign;
  }

  async transitionCampaign(
    organizationId: string,
    campaignId: string,
    status: CampaignStatus,
    userId: string,
  ): Promise<Campaign> {
    const campaign = await this.getCampaign(organizationId, campaignId);
    if (!CAMPAIGN_STATUSES.includes(status)) {
      throw new BadRequestException(
        `status must be one of ${CAMPAIGN_STATUSES.join(', ')}`,
      );
    }
    const allowed = CAMPAIGN_TRANSITIONS[campaign.status] || [];
    if (!allowed.includes(status)) {
      throw new BadRequestException(
        `Illegal transition ${campaign.status} -> ${status}`,
      );
    }
    campaign.status = status;
    if (status === 'running' && !campaign.started_at) campaign.started_at = new Date();
    if (status === 'completed') campaign.completed_at = new Date();
    await this.campaignRepo.save(campaign);
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'campaigns.campaign.transitioned',
      resource_type: 'campaign',
      resource_id: campaign.id,
      metadata: { status },
    });
    this.eventEmitter.emit('campaigns.campaign.transitioned', {
      organizationId,
      campaign,
      status,
    });
    return campaign;
  }

  /**
   * Launch a campaign: expand the recipient list into a deterministic per-send
   * plan, drop suppressed addresses, persist one send row per deliverable
   * recipient and move the campaign to running.
   */
  async launchCampaign(
    organizationId: string,
    campaignId: string,
    recipients: LaunchRecipient[],
    userId: string,
  ): Promise<{ queued: number; suppressed: number; campaign_id: string }> {
    const campaign = await this.getCampaign(organizationId, campaignId);
    if (!['draft', 'scheduled'].includes(campaign.status)) {
      throw new BadRequestException(
        `A ${campaign.status} campaign cannot be launched`,
      );
    }
    if (!Array.isArray(recipients) || recipients.length === 0) {
      throw new BadRequestException('recipients must be a non-empty array');
    }
    if (recipients.length > 5000) {
      throw new BadRequestException('A single launch is capped at 5000 recipients');
    }

    const variants = await this.variantRepo.find({
      where: { organization_id: organizationId, campaign_id: campaign.id },
    });
    const variantInputs: VariantInput[] = variants.map((v) => ({
      key: v.variant_key,
      weight: v.weight,
    }));

    const suppressions = await this.suppressionRepo.find({
      where: { organization_id: organizationId, channel: campaign.channel },
    });
    const suppressedSet = new Set(
      suppressions.map((s) => s.address.toLowerCase()),
    );

    const plan = buildSendPlan(
      recipients.map((r) => ({ id: r.id, address: r.address, type: r.type })),
      variantInputs,
      suppressedSet,
    );

    const now = new Date();
    const deliverable = plan.filter((p) => !p.suppressed);
    const sendRows: CampaignSend[] = [];
    for (let i = 0; i < deliverable.length; i++) {
      const item = deliverable[i];
      const send = this.sendRepo.create({
        organization_id: organizationId,
        send_number: `${campaign.campaign_number}-S${String(i + 1).padStart(4, '0')}`,
        campaign_id: campaign.id,
        variant_key: item.variant ?? '',
        recipient_type: (item.recipient.type || 'customer').slice(0, 24),
        recipient_id: item.recipient.id ?? null,
        recipient_address: item.recipient.address.slice(0, 320),
        status: 'queued',
        sent_at: now,
      });
      sendRows.push(send);
    }
    if (sendRows.length > 0) {
      await this.sendRepo.save(sendRows);
    }

    campaign.status = 'running';
    if (!campaign.started_at) campaign.started_at = now;
    await this.campaignRepo.save(campaign);

    const suppressedCount = plan.length - deliverable.length;
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'campaigns.campaign.launched',
      resource_type: 'campaign',
      resource_id: campaign.id,
      metadata: { queued: deliverable.length, suppressed: suppressedCount },
    });
    this.eventEmitter.emit('campaigns.campaign.launched', {
      organizationId,
      campaign,
      queued: deliverable.length,
      suppressed: suppressedCount,
    });
    return {
      queued: deliverable.length,
      suppressed: suppressedCount,
      campaign_id: campaign.id,
    };
  }

  // ============================================================
  // Sends & events
  // ============================================================

  async listSends(
    organizationId: string,
    campaignId?: string,
    limit = 100,
  ): Promise<CampaignSend[]> {
    const where: any = { organization_id: organizationId };
    if (campaignId) where.campaign_id = campaignId;
    return this.sendRepo.find({
      where,
      order: { created_at: 'DESC' },
      take: Math.max(1, Math.min(limit, 1000)),
    });
  }

  async getSend(organizationId: string, id: string): Promise<CampaignSend> {
    const send = await this.sendRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!send) throw new NotFoundException('Send not found');
    return send;
  }

  async recordEvent(
    organizationId: string,
    sendId: string,
    dto: { event_type: CampaignEventType; revenue?: number },
    userId: string,
  ): Promise<CampaignEvent> {
    const send = await this.getSend(organizationId, sendId);
    if (!CAMPAIGN_EVENT_TYPES.includes(dto?.event_type)) {
      throw new BadRequestException(
        `event_type must be one of ${CAMPAIGN_EVENT_TYPES.join(', ')}`,
      );
    }
    const revenue = Number(dto.revenue ?? 0);
    if (!(revenue >= 0)) {
      throw new BadRequestException('revenue must be >= 0');
    }
    const event = this.eventRepo.create({
      organization_id: organizationId,
      campaign_id: send.campaign_id,
      send_id: send.id,
      event_type: dto.event_type,
      occurred_at: new Date(),
      revenue,
      metadata: null,
    });
    await this.eventRepo.save(event);

    const mappedStatus = SEND_STATUS_BY_EVENT[dto.event_type];
    if (mappedStatus) {
      send.status = mappedStatus;
      if (dto.event_type === 'delivered') send.delivered_at = new Date();
      await this.sendRepo.save(send);
    }

    // A complaint or unsubscribe on a channel suppresses the address for good.
    if (dto.event_type === 'unsubscribed' || dto.event_type === 'complained') {
      const campaign = await this.getCampaign(organizationId, send.campaign_id);
      await this.addSuppression(
        organizationId,
        {
          address: send.recipient_address,
          channel: campaign.channel,
          reason: dto.event_type,
        },
        userId,
        true,
      );
    }

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'campaigns.send.event_recorded',
      resource_type: 'campaign_send',
      resource_id: send.id,
      metadata: { event_type: dto.event_type, revenue },
    });
    return event;
  }

  // ============================================================
  // Suppressions
  // ============================================================

  async listSuppressions(organizationId: string): Promise<SuppressionEntry[]> {
    return this.suppressionRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async addSuppression(
    organizationId: string,
    dto: { address: string; channel: string; reason?: string },
    userId: string,
    internal = false,
  ): Promise<SuppressionEntry> {
    if (!dto?.address || !dto.address.trim()) {
      throw new BadRequestException('address is required');
    }
    const address = dto.address.trim().toLowerCase().slice(0, 320);
    const channel = (dto.channel || 'email').slice(0, 12);
    const existing = await this.suppressionRepo.findOne({
      where: { organization_id: organizationId, channel, address },
    });
    if (existing) return existing;
    const entry = this.suppressionRepo.create({
      organization_id: organizationId,
      channel,
      address,
      reason: (dto.reason || '').slice(0, 240),
    });
    await this.suppressionRepo.save(entry);
    if (!internal) {
      await this.auditService.log({
        organization_id: organizationId,
        actor_user_id: userId,
        action: 'campaigns.suppression.added',
        resource_type: 'suppression_entry',
        resource_id: entry.id,
        metadata: { channel, reason: entry.reason },
      });
    }
    return entry;
  }

  // ============================================================
  // Reports & summary
  // ============================================================

  async campaignReport(
    organizationId: string,
    campaignId: string,
  ): Promise<{ campaign_name: string; winner: WinnerResult; rates: CampaignRates }> {
    const campaign = await this.getCampaign(organizationId, campaignId);
    const [variants, sends, events] = await Promise.all([
      this.variantRepo.find({
        where: { organization_id: organizationId, campaign_id: campaignId },
      }),
      this.sendRepo.find({
        where: { organization_id: organizationId, campaign_id: campaignId },
      }),
      this.eventRepo.find({
        where: { organization_id: organizationId, campaign_id: campaignId },
      }),
    ]);

    const sendById = new Map(sends.map((s) => [s.id, s]));
    const stats = variants.map((v) => {
      const variantSends = sends.filter((s) => s.variant_key === v.variant_key);
      const variantSendIds = new Set(variantSends.map((s) => s.id));
      const variantEvents = events.filter((e) => variantSendIds.has(e.send_id));
      const counts = variantEvents.reduce(
        (acc, e) => {
          if (e.event_type === 'opened') acc.opened += 1;
          if (e.event_type === 'clicked') acc.clicked += 1;
          if (e.event_type === 'converted') acc.converted += 1;
          acc.revenue += Number(e.revenue ?? 0);
          return acc;
        },
        { opened: 0, clicked: 0, converted: 0, revenue: 0 },
      );
      return {
        variant_key: v.variant_key,
        sends: variantSends.length,
        delivered: variantSends.filter((s) => s.status === 'delivered').length,
        opened: counts.opened,
        clicked: counts.clicked,
        converted: counts.converted,
        revenue: counts.revenue,
      };
    });

    return {
      campaign_name: campaign.name,
      winner: pickWinner(stats),
      rates: campaignRates(sends, events),
    };
  }

  async summary(organizationId: string): Promise<{
    campaign_count: number;
    segment_count: number;
    total_sends: number;
    by_status: Record<string, number>;
    rates: CampaignRates;
  }> {
    const [campaigns, segments, sends, events] = await Promise.all([
      this.campaignRepo.find({ where: { organization_id: organizationId } }),
      this.segmentRepo.find({ where: { organization_id: organizationId } }),
      this.sendRepo.find({ where: { organization_id: organizationId } }),
      this.eventRepo.find({ where: { organization_id: organizationId } }),
    ]);

    const by_status: Record<string, number> = {};
    for (const campaign of campaigns) {
      by_status[campaign.status] = (by_status[campaign.status] || 0) + 1;
    }

    return {
      campaign_count: campaigns.length,
      segment_count: segments.length,
      total_sends: sends.length,
      by_status,
      rates: campaignRates(sends, events),
    };
  }
}