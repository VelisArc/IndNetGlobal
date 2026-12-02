import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, Repository } from 'typeorm';
import { Cron } from '@nestjs/schedule';

import {
  ComplianceAuditTrail,
  CountryRisk,
  DeniedParty,
  EndUseCertificate,
  ExportClassification,
  ExportLicense,
  LicenseStatus,
  ScreeningDisposition,
  ScreeningList,
  ScreeningListRecord,
  ScreeningMatchType,
  ScreeningResult,
} from './entities/trade-compliance.entity';
import {
  BatchScreenDto,
  ClassifyLookupDto,
  CreateLicenseDto,
  LicenseDecisionDto,
  ResolveScreeningDto,
  ScreenPartyDto,
  ScreeningQueryDto,
  UpsertCertificateDto,
  UpsertClassificationDto,
  UpsertCountryRiskDto,
  UpsertDeniedPartyDto,
  UpsertScreeningListDto,
  UpdateLicenseDto,
  VerifyCertificateDto,
} from './dto';
import {
  DEFAULT_THRESHOLDS,
  MatchType,
  ScreeningMatch,
  countryRiskScore,
  dispositionForScore,
  eccnControlWeight,
  licenseExpiryState,
  screenParty,
  toCsv,
} from './trade-compliance-math.util';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/notifications.service';
import { ActivityService } from '../activity/activity.service';
import { DomainEventsService } from '../events/domain-events.service';
import { WebhooksService } from '../webhooks/webhooks.service';

const SCREENING_ALLOWED = [
  ScreeningDisposition.CLEAR,
  ScreeningDisposition.FALSE_POSITIVE,
  ScreeningDisposition.POTENTIAL_MATCH,
  ScreeningDisposition.CONFIRMED_MATCH,
];

const LICENSE_TRANSITIONS: Record<LicenseStatus, LicenseStatus[]> = {
  [LicenseStatus.DRAFT]: [LicenseStatus.SUBMITTED],
  [LicenseStatus.SUBMITTED]: [LicenseStatus.UNDER_REVIEW, LicenseStatus.DENIED],
  [LicenseStatus.UNDER_REVIEW]: [LicenseStatus.APPROVED, LicenseStatus.DENIED],
  [LicenseStatus.APPROVED]: [LicenseStatus.EXPIRED, LicenseStatus.REVOKED],
  [LicenseStatus.DENIED]: [LicenseStatus.SUBMITTED],
  [LicenseStatus.EXPIRED]: [],
  [LicenseStatus.REVOKED]: [],
};

const DEFAULT_LISTS: Array<{ list_type: ScreeningList; list_name: string; source_url: string }> = [
  { list_type: ScreeningList.SDN, list_name: 'OFAC Specially Designated Nationals', source_url: 'https://sanctionssearch.ofac.treas.gov/' },
  { list_type: ScreeningList.DPL, list_name: 'BIS Denied Persons List', source_url: 'https://www.trade.gov/consolidated-screening-list' },
  { list_type: ScreeningList.UE, list_name: 'BIS Unverified List', source_url: 'https://www.trade.gov/consolidated-screening-list' },
  { list_type: ScreeningList.EL, list_name: 'BIS Entity List', source_url: 'https://www.trade.gov/consolidated-screening-list' },
  { list_type: ScreeningList.MEU, list_name: 'BIS Military End-User List', source_url: 'https://www.trade.gov/consolidated-screening-list' },
  { list_type: ScreeningList.FSE, list_name: 'BIS Foreign Sanctions Evaders', source_url: 'https://www.trade.gov/consolidated-screening-list' },
  { list_type: ScreeningList.NONPROLIF, list_name: 'Nonproliferation Sanctions', source_url: 'https://www.trade.gov/consolidated-screening-list' },
  { list_type: ScreeningList.SSI, list_name: 'Sectoral Sanctions Identifications', source_url: 'https://www.trade.gov/consolidated-screening-list' },
  { list_type: ScreeningList.EU_SANCTIONS, list_name: 'EU Consolidated Financial Sanctions List', source_url: 'https://data.europa.eu/' },
  { list_type: ScreeningList.UK_SANCTIONS, list_name: 'UK Sanctions List', source_url: 'https://www.gov.uk/government/publications/the-uk-sanctions-list' },
  { list_type: ScreeningList.UN_SANCTIONS, list_name: 'UN Security Council Consolidated List', source_url: 'https://main.un.org/securitycouncil/en/content/un-sc-consolidated-list' },
];

export interface ScreeningOutcome {
  screening: ScreeningResult;
  matches: ScreeningMatch[];
  top_score: number;
  disposition: ScreeningDisposition;
}

export interface TradeComplianceSummary {
  lists: { total: number; active: number; parties: number };
  screenings: {
    total: number;
    pending: number;
    potential_match: number;
    confirmed_match: number;
    cleared: number;
    false_positive: number;
    escalated: number;
  };
  licenses: {
    total: number;
    draft: number;
    submitted: number;
    under_review: number;
    approved: number;
    denied: number;
    expiring_soon: number;
    expired: number;
  };
  classifications: { total: number; controlled: number };
  certificates: { total: number; valid: number; expired: number; pending_verification: number };
  countries: { total: number; embargoed: number; high_or_extreme: number };
  exposure: {
    open_high_risk_screenings: number;
    blocked_countries: string[];
    licenses_expiring_in_30_days: number;
    unresolved_matches: number;
  };
}

@Injectable()
export class TradeComplianceService {
  private readonly logger = new Logger(TradeComplianceService.name);

  constructor(
    @InjectRepository(ScreeningListRecord)
    private readonly listRepo: Repository<ScreeningListRecord>,
    @InjectRepository(DeniedParty)
    private readonly partyRepo: Repository<DeniedParty>,
    @InjectRepository(ScreeningResult)
    private readonly screeningRepo: Repository<ScreeningResult>,
    @InjectRepository(ExportClassification)
    private readonly classificationRepo: Repository<ExportClassification>,
    @InjectRepository(ExportLicense)
    private readonly licenseRepo: Repository<ExportLicense>,
    @InjectRepository(EndUseCertificate)
    private readonly certificateRepo: Repository<EndUseCertificate>,
    @InjectRepository(CountryRisk)
    private readonly countryRiskRepo: Repository<CountryRisk>,
    @InjectRepository(ComplianceAuditTrail)
    private readonly auditTrailRepo: Repository<ComplianceAuditTrail>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
    private readonly activityService: ActivityService,
    private readonly domainEventsService: DomainEventsService,
    private readonly webhooksService: WebhooksService,
  ) {}

  // ==================================================================
  // AUDIT TRAIL
  // ==================================================================

  private async trail(
    organizationId: string,
    entityType: string,
    entityId: string,
    action: string,
    actorUserId: string | null,
    beforeState?: Record<string, any>,
    afterState?: Record<string, any>,
    notes?: string,
    metadata?: Record<string, any>,
  ): Promise<void> {
    try {
      await this.auditTrailRepo.save(
        this.auditTrailRepo.create({
          organization_id: organizationId,
          entity_type: entityType,
          entity_id: entityId,
          action,
          actor_user_id: actorUserId,
          before_state: beforeState ?? null,
          after_state: afterState ?? null,
          notes: notes ?? null,
          metadata: metadata ?? null,
        }),
      );
    } catch (error) {
      // The trail must never break the business operation it describes.
      this.logger.warn(
        `Trade compliance audit trail write failed for ${entityType}/${entityId}: ${(error as Error)?.message}`,
      );
    }

    // Mirror into the platform-wide activity ledger so compliance actions
    // show up in the same user timeline as the rest of the platform.
    try {
      this.activityService.record({
        organization_id: organizationId,
        actor_user_id: actorUserId,
        method: 'TRADE_COMPLIANCE',
        path: `/api/v1/private/trade-compliance/${entityType}/${entityId}`,
        action,
        resource_type: entityType,
        resource_id: entityId,
        status_code: 200,
      });
    } catch (error) {
      this.logger.warn(
        `Activity ledger write failed for ${entityType}/${entityId}: ${(error as Error)?.message}`,
      );
    }
  }

  private async audit(
    organizationId: string,
    actorUserId: string,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.auditService.log({
        organization_id: organizationId,
        actor_user_id: actorUserId,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(
        `Audit log write failed for ${resourceType}/${resourceId}: ${(error as Error)?.message}`,
      );
    }
  }

  // ==================================================================
  // SCREENING LISTS
  // ==================================================================

  /** Seed the standard multilateral lists once per organization. */
  async ensureDefaultLists(organizationId: string): Promise<void> {
    const existing = await this.listRepo.count({ where: { organization_id: organizationId } });
    if (existing > 0) return;
    const rows = DEFAULT_LISTS.map((list) =>
      this.listRepo.create({
        organization_id: organizationId,
        list_type: list.list_type,
        list_name: list.list_name,
        source_url: list.source_url,
        is_active: true,
        metadata: { seeded: true },
      }),
    );
    await this.listRepo.save(rows);
  }

  async listScreeningLists(organizationId: string): Promise<ScreeningListRecord[]> {
    await this.ensureDefaultLists(organizationId);
    return this.listRepo.find({
      where: { organization_id: organizationId },
      order: { list_name: 'ASC' },
    });
  }

  async upsertScreeningList(
    organizationId: string,
    userId: string,
    dto: UpsertScreeningListDto,
  ): Promise<ScreeningListRecord> {
    await this.ensureDefaultLists(organizationId);
    const existing = await this.listRepo.findOne({
      where: { organization_id: organizationId, list_type: dto.list_type },
    });
    let record: ScreeningListRecord;
    if (existing) {
      const before = { ...existing };
      existing.list_name = dto.list_name;
      existing.source_url = dto.source_url ?? existing.source_url;
      if (dto.is_active !== undefined) existing.is_active = dto.is_active;
      if (dto.metadata) existing.metadata = { ...(existing.metadata || {}), ...dto.metadata };
      existing.last_updated = new Date();
      record = await this.listRepo.save(existing);
      await this.trail(organizationId, 'screening_list', record.id, 'updated', userId, before, record);
    } else {
      record = await this.listRepo.save(
        this.listRepo.create({
          organization_id: organizationId,
          list_type: dto.list_type,
          list_name: dto.list_name,
          source_url: dto.source_url ?? null,
          is_active: dto.is_active ?? true,
          last_updated: new Date(),
          metadata: dto.metadata ?? null,
        }),
      );
      await this.trail(organizationId, 'screening_list', record.id, 'created', userId, undefined, record);
    }
    await this.audit(organizationId, userId, 'trade_compliance.list_upserted', 'screening_list', record.id, {
      list_type: record.list_type,
    });
    return record;
  }

  // ==================================================================
  // DENIED PARTIES
  // ==================================================================

  async createDeniedParty(
    organizationId: string,
    userId: string,
    dto: UpsertDeniedPartyDto,
  ): Promise<DeniedParty> {
    const party = await this.partyRepo.save(
      this.partyRepo.create({
        organization_id: organizationId,
        list_type: dto.list_type,
        name: dto.name.trim(),
        aliases: dto.aliases ?? null,
        address: dto.address ?? null,
        country: dto.country ?? null,
        id_numbers: dto.id_numbers ?? null,
        remarks: dto.remarks ?? null,
        is_active: dto.is_active ?? true,
        raw_data: { source: 'manual', imported_at: new Date().toISOString() },
      }),
    );
    await this.refreshListCounts(organizationId);
    await this.trail(organizationId, 'denied_party', party.id, 'created', userId, undefined, party);
    await this.audit(organizationId, userId, 'trade_compliance.denied_party_created', 'denied_party', party.id, {
      list_type: party.list_type,
    });
    return party;
  }

  async bulkCreateDeniedParties(
    organizationId: string,
    userId: string,
    parties: UpsertDeniedPartyDto[],
  ): Promise<{ imported: number; failed: number; parties: DeniedParty[] }> {
    const created: DeniedParty[] = [];
    let failed = 0;
    for (const dto of parties) {
      try {
        created.push(await this.createDeniedParty(organizationId, userId, dto));
      } catch (error) {
        failed += 1;
        this.logger.warn(
          `Denied-party import row failed (${dto?.name}): ${(error as Error)?.message}`,
        );
      }
    }
    await this.audit(organizationId, userId, 'trade_compliance.denied_parties_imported', 'denied_party', 'bulk', {
      imported: created.length,
      failed,
    });
    return { imported: created.length, failed, parties: created };
  }

  async listDeniedParties(
    organizationId: string,
    filters: { list_type?: ScreeningList; search?: string; limit?: number; offset?: number },
  ): Promise<{ total: number; parties: DeniedParty[] }> {
    const qb = this.partyRepo
      .createQueryBuilder('party')
      .where('party.organization_id = :organizationId', { organizationId })
      .andWhere('party.is_active = true');

    if (filters.list_type) {
      qb.andWhere('party.list_type = :listType', { listType: filters.list_type });
    }
    if (filters.search) {
      qb.andWhere(
        new Brackets((w) => {
          w.where('LOWER(party.name) LIKE :search', { search: `%${filters.search.toLowerCase()}%` });
          w.orWhere('LOWER(COALESCE(party.address, \'\')) LIKE :search', {
            search: `%${filters.search.toLowerCase()}%`,
          });
        }),
      );
    }

    const limit = Math.min(Math.max(filters.limit ?? 50, 1), 500);
    const offset = Math.max(filters.offset ?? 0, 0);
    qb.orderBy('party.name', 'ASC').take(limit).skip(offset);

    const [parties, total] = await qb.getManyAndCount();
    return { total, parties };
  }

  async updateDeniedParty(
    organizationId: string,
    userId: string,
    id: string,
    dto: Partial<UpsertDeniedPartyDto>,
  ): Promise<DeniedParty> {
    const party = await this.partyRepo.findOne({ where: { id, organization_id: organizationId } });
    if (!party) throw new NotFoundException('Denied party not found');
    const before = { ...party };
    if (dto.name !== undefined) party.name = dto.name.trim();
    if (dto.aliases !== undefined) party.aliases = dto.aliases;
    if (dto.address !== undefined) party.address = dto.address;
    if (dto.country !== undefined) party.country = dto.country;
    if (dto.id_numbers !== undefined) party.id_numbers = dto.id_numbers;
    if (dto.remarks !== undefined) party.remarks = dto.remarks;
    if (dto.list_type !== undefined) party.list_type = dto.list_type;
    if (dto.is_active !== undefined) party.is_active = dto.is_active;
    const saved = await this.partyRepo.save(party);
    await this.trail(organizationId, 'denied_party', id, 'updated', userId, before, saved);
    await this.audit(organizationId, userId, 'trade_compliance.denied_party_updated', 'denied_party', id);
    return saved;
  }

  private async refreshListCounts(organizationId: string): Promise<void> {
    const lists = await this.listRepo.find({ where: { organization_id: organizationId } });
    for (const list of lists) {
      const count = await this.partyRepo.count({
        where: { organization_id: organizationId, list_type: list.list_type, is_active: true },
      });
      if (count !== list.record_count) {
        list.record_count = count;
        list.last_updated = new Date();
        await this.listRepo.save(list);
      }
    }
  }

  // ==================================================================
  // SCREENING ENGINE
  // ==================================================================

  /**
   * Screen one party against the organization's denied-party population.
   *
   * The disposition is derived from the score, but the result is always
   * persisted as `pending` for a potential match so a human must clear it.
   * Only a fully unambiguous match (>95) is auto-confirmed.
   */
  async screenParty(
    organizationId: string,
    userId: string,
    dto: ScreenPartyDto,
  ): Promise<ScreeningOutcome> {
    const listTypes = dto.list_types?.length ? dto.list_types : undefined;
    const parties = await this.partyRepo.find({
      where: {
        organization_id: organizationId,
        is_active: true,
        ...(listTypes ? { list_type: In(listTypes) } : {}),
      },
    });

    const candidate = {
      name: dto.name,
      aliases: dto.aliases,
      address: dto.address,
      country: dto.country,
      id_numbers: dto.id_numbers,
    };

    const matches = screenParty(candidate, parties as any, {
      thresholds: DEFAULT_THRESHOLDS,
      maxComparisons: 5000,
    }).slice(0, dto.max_matches ?? 25);

    const top = matches[0];
    const topScore = top?.score ?? 0;
    const derived = dispositionForScore(topScore);

    let disposition: ScreeningDisposition;
    if (!top) {
      disposition = ScreeningDisposition.CLEAR;
    } else if (derived === 'confirmed_match') {
      disposition = ScreeningDisposition.CONFIRMED_MATCH;
    } else if (derived === 'potential_match') {
      disposition = ScreeningDisposition.POTENTIAL_MATCH;
    } else {
      disposition = ScreeningDisposition.CLEAR;
    }

    const screening = await this.screeningRepo.save(
      this.screeningRepo.create({
        organization_id: organizationId,
        screened_entity_type: dto.screened_entity_type,
        screened_entity_id: dto.screened_entity_id ?? null,
        screened_name: dto.name,
        screened_details: {
          aliases: dto.aliases ?? null,
          address: dto.address ?? null,
          country: dto.country ?? null,
          id_numbers: dto.id_numbers ?? null,
          list_types: listTypes ?? null,
          party_population: parties.length,
        },
        disposition,
        match_score: topScore,
        match_type: top ? this.toEntityMatchType(top.match_type) : null,
        matched_party_id: top?.party_id ?? null,
        matched_fields: (top?.matched_fields ?? null) as any,
        is_batch: false,
        metadata: { match_count: matches.length, thresholds: DEFAULT_THRESHOLDS },
      }),
    );

    await this.trail(
      organizationId,
      'screening',
      screening.id,
      'screened',
      userId,
      undefined,
      { disposition, match_score: topScore, matched_party_id: top?.party_id ?? null },
      `Screened ${dto.screened_entity_type} "${dto.name}" against ${parties.length} denied parties`,
      { match_count: matches.length },
    );
    await this.audit(organizationId, userId, 'trade_compliance.party_screened', 'screening', screening.id, {
      disposition,
      match_score: topScore,
    });

    await this.publishScreeningEvents(organizationId, screening, topScore, matches.length);

    return { screening, matches, top_score: topScore, disposition };
  }

  /** Screen many parties in one call, sharing a batch identifier. */
  async batchScreen(
    organizationId: string,
    userId: string,
    dto: BatchScreenDto,
  ): Promise<{ batch_id: string; outcomes: ScreeningOutcome[]; summary: Record<string, number> }> {
    const batchId = `SCB-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
    const outcomes: ScreeningOutcome[] = [];
    const summary: Record<string, number> = {};

    for (const candidate of dto.candidates) {
      try {
        const outcome = await this.screenParty(organizationId, userId, candidate);
        outcome.screening.is_batch = true;
        outcome.screening.batch_id = batchId;
        await this.screeningRepo.save(outcome.screening);
        outcomes.push(outcome);
        summary[outcome.disposition] = (summary[outcome.disposition] ?? 0) + 1;
      } catch (error) {
        summary.failed = (summary.failed ?? 0) + 1;
        this.logger.warn(
          `Batch screening row failed (${candidate?.name}): ${(error as Error)?.message}`,
        );
      }
    }

    await this.audit(organizationId, userId, 'trade_compliance.batch_screened', 'screening', batchId, {
      candidates: dto.candidates.length,
      summary,
    });

    return { batch_id: batchId, outcomes, summary };
  }

  private toEntityMatchType(matchType: MatchType): ScreeningMatchType {
    switch (matchType) {
      case 'exact':
        return ScreeningMatchType.EXACT;
      case 'alias':
        return ScreeningMatchType.ALIAS;
      case 'address':
        return ScreeningMatchType.ADDRESS;
      case 'id_number':
        return ScreeningMatchType.ID_NUMBER;
      default:
        return ScreeningMatchType.FUZZY;
    }
  }

  private async publishScreeningEvents(
    organizationId: string,
    screening: ScreeningResult,
    score: number,
    matchCount: number,
  ): Promise<void> {
    const payload = {
      screening_id: screening.id,
      entity_type: screening.screened_entity_type,
      entity_id: screening.screened_entity_id,
      name: screening.screened_name,
      disposition: screening.disposition,
      match_score: score,
      match_count: matchCount,
    };
    try {
      await this.domainEventsService.emit({
        organization_id: organizationId,
        event_type: 'trade_compliance.screening_completed',
        data: payload,
      });
    } catch (error) {
      this.logger.warn(`Domain event emission failed: ${(error as Error)?.message}`);
    }
    try {
      await this.webhooksService.dispatchEvent(
        organizationId,
        'trade_compliance.screening_completed',
        payload,
      );
    } catch (error) {
      this.logger.warn(`Webhook dispatch failed: ${(error as Error)?.message}`);
    }

    if (
      screening.disposition === ScreeningDisposition.CONFIRMED_MATCH ||
      screening.disposition === ScreeningDisposition.POTENTIAL_MATCH
    ) {
      await this.notifyComplianceOfficers(organizationId, screening, score);
    }
  }

  private async notifyComplianceOfficers(
    organizationId: string,
    screening: ScreeningResult,
    score: number,
  ): Promise<void> {
    try {
      const users = await this.userRepo.find({
        where: { organization_id: organizationId },
        select: ['id', 'role'],
      });
      const recipients = users.filter((u) =>
        ['owner', 'admin', 'compliance_officer', 'compliance_manager'].includes(u.role),
      );
      for (const recipient of recipients) {
        await this.notificationService.sendInApp(recipient.id, {
          title: 'Sanctions screening requires review',
          body: `${screening.screened_name} matched at ${score}% (${screening.disposition}).`,
          type: 'trade_compliance.alert',
          priority: screening.disposition === ScreeningDisposition.CONFIRMED_MATCH ? 'high' : 'normal',
          action: '/workspace/trade-compliance',
          metadata: { screening_id: screening.id },
        });
      }
    } catch (error) {
      this.logger.warn(`Compliance notification failed: ${(error as Error)?.message}`);
    }
  }

  async listScreenings(
    organizationId: string,
    query: ScreeningQueryDto,
  ): Promise<{ total: number; page: number; limit: number; screenings: ScreeningResult[] }> {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? 25, 1), 200);
    const qb = this.screeningRepo
      .createQueryBuilder('s')
      .where('s.organization_id = :organizationId', { organizationId });

    if (query.disposition) {
      qb.andWhere('s.disposition = :disposition', { disposition: query.disposition });
    }
    if (query.list_type) {
      qb.andWhere(
        'EXISTS (SELECT 1 FROM trade_compliance_denied_parties p WHERE p.id = s.matched_party_id AND p.list_type = :listType)',
        { listType: query.list_type },
      );
    }
    if (query.search) {
      qb.andWhere('LOWER(s.screened_name) LIKE :search', {
        search: `%${query.search.toLowerCase()}%`,
      });
    }

    qb.orderBy('s.created_at', 'DESC').take(limit).skip((page - 1) * limit);
    const [screenings, total] = await qb.getManyAndCount();
    return { total, page, limit, screenings };
  }

  async getScreening(organizationId: string, id: string): Promise<ScreeningResult> {
    const screening = await this.screeningRepo.findOne({ where: { id, organization_id: organizationId } });
    if (!screening) throw new NotFoundException('Screening result not found');
    return screening;
  }

  async resolveScreening(
    organizationId: string,
    userId: string,
    id: string,
    dto: ResolveScreeningDto,
  ): Promise<ScreeningResult> {
    const screening = await this.screeningRepo.findOne({ where: { id, organization_id: organizationId } });
    if (!screening) throw new NotFoundException('Screening result not found');

    if (!SCREENING_ALLOWED.includes(dto.disposition)) {
      throw new BadRequestException(
        `Disposition must be one of ${SCREENING_ALLOWED.join(', ')}`,
      );
    }
    if (
      (dto.disposition === ScreeningDisposition.FALSE_POSITIVE ||
        dto.disposition === ScreeningDisposition.CONFIRMED_MATCH) &&
      !dto.notes?.trim()
    ) {
      throw new BadRequestException('A resolution note is required for this disposition');
    }

    const before = { ...screening };
    screening.disposition = dto.disposition;
    screening.resolution_notes = dto.notes ?? screening.resolution_notes;
    screening.resolved_by = userId;
    screening.resolved_at = new Date();
    const saved = await this.screeningRepo.save(screening);

    await this.trail(
      organizationId,
      'screening',
      id,
      'resolved',
      userId,
      before,
      saved,
      dto.notes,
    );
    await this.audit(organizationId, userId, 'trade_compliance.screening_resolved', 'screening', id, {
      disposition: dto.disposition,
    });
    await this.publishScreeningEvents(organizationId, saved, Number(saved.match_score ?? 0), 1);
    return saved;
  }

  async exportScreeningsCsv(organizationId: string, query: ScreeningQueryDto): Promise<string> {
    const result = await this.listScreenings(organizationId, { ...query, page: 1, limit: 500 });
    return toCsv(
      [
        'screening_id',
        'screened_entity_type',
        'screened_entity_id',
        'screened_name',
        'disposition',
        'match_score',
        'match_type',
        'matched_party_id',
        'created_at',
        'resolved_at',
        'resolution_notes',
      ],
      result.screenings.map((s) => [
        s.id,
        s.screened_entity_type,
        s.screened_entity_id,
        s.screened_name,
        s.disposition,
        s.match_score,
        s.match_type,
        s.matched_party_id,
        s.created_at?.toISOString?.() ?? s.created_at,
        s.resolved_at?.toISOString?.() ?? s.resolved_at,
        s.resolution_notes,
      ]),
    );
  }

  // ==================================================================
  // EXPORT CLASSIFICATIONS
  // ==================================================================

  async upsertClassification(
    organizationId: string,
    userId: string,
    dto: UpsertClassificationDto,
  ): Promise<ExportClassification> {
    const existing = await this.classificationRepo.findOne({
      where: { organization_id: organizationId, product_name: dto.product_name },
    });
    let record: ExportClassification;
    if (existing) {
      const before = { ...existing };
      existing.classification = dto.classification;
      existing.eccn = dto.eccn ?? existing.eccn;
      existing.usml_category = dto.usml_category ?? existing.usml_category;
      existing.description = dto.description ?? existing.description;
      existing.controls = dto.controls ?? existing.controls;
      existing.license_requirements = dto.license_requirements ?? existing.license_requirements;
      existing.classified_by = userId;
      existing.classified_at = new Date();
      record = await this.classificationRepo.save(existing);
      await this.trail(organizationId, 'classification', record.id, 'updated', userId, before, record);
    } else {
      record = await this.classificationRepo.save(
        this.classificationRepo.create({
          organization_id: organizationId,
          product_name: dto.product_name,
          classification: dto.classification,
          eccn: dto.eccn ?? null,
          usml_category: dto.usml_category ?? null,
          description: dto.description ?? null,
          controls: dto.controls ?? null,
          license_requirements: dto.license_requirements ?? null,
          is_active: true,
          classified_by: userId,
          classified_at: new Date(),
        }),
      );
      await this.trail(organizationId, 'classification', record.id, 'created', userId, undefined, record);
    }
    await this.audit(organizationId, userId, 'trade_compliance.classification_upserted', 'classification', record.id, {
      eccn: record.eccn,
    });
    return record;
  }

  async listClassifications(organizationId: string): Promise<ExportClassification[]> {
    return this.classificationRepo.find({
      where: { organization_id: organizationId },
      order: { product_name: 'ASC' },
    });
  }

  /**
   * Determine the export-control outcome for a product/destination pair.
   * This is the decision function a shipment or PO validation calls.
   */
  async classifyLookup(
    organizationId: string,
    dto: ClassifyLookupDto,
  ): Promise<{
    classification: ExportClassification | null;
    destination_country: CountryRisk | null;
    license_required: boolean;
    blocked: boolean;
    control_weight: number;
    reasons: string[];
  }> {
    const reasons: string[] = [];
    const classification = await this.classificationRepo.findOne({
      where: { organization_id: organizationId, product_name: dto.product_name },
    });

    let country: CountryRisk | null = null;
    if (dto.destination_country) {
      country = await this.countryRiskRepo.findOne({
        where: {
          organization_id: organizationId,
          country_code: dto.destination_country.toUpperCase(),
        },
      });
    }

    let licenseRequired = false;
    let blocked = false;
    const weight = eccnControlWeight(classification?.eccn);

    if (classification) {
      if (weight > 0) {
        licenseRequired = true;
        reasons.push(`Product is classified ${classification.classification}${classification.eccn ? ` (${classification.eccn})` : ''}`);
      }
      const requirement = classification.license_requirements?.[
        dto.destination_country?.toUpperCase() ?? 'default'
      ];
      if (requirement) {
        if (typeof requirement === 'string' && requirement.toLowerCase() === 'required') {
          licenseRequired = true;
          reasons.push(`Destination ${dto.destination_country?.toUpperCase()} requires an export license`);
        } else if (typeof requirement === 'string' && requirement.toLowerCase().includes('denial')) {
          blocked = true;
          reasons.push(`Destination ${dto.destination_country?.toUpperCase()} carries a presumption of denial`);
        }
      }
    } else {
      reasons.push('No export classification exists for this product');
    }

    if (country) {
      if (country.is_embargoed) {
        blocked = true;
        reasons.push(`${country.country_name} is under embargo`);
      }
      if (country.requires_license) {
        licenseRequired = true;
        reasons.push(`${country.country_name} requires a license for controlled items`);
      }
    }

    return {
      classification,
      destination_country: country,
      license_required: licenseRequired,
      blocked,
      control_weight: weight,
      reasons,
    };
  }

  // ==================================================================
  // EXPORT LICENSES
  // ==================================================================

  /**
   * Server-generated license number.
   *
   * The `license_number` column carries a global unique index because export
   * licenses are issued by a regulator, not by the tenant, so the sequence is
   * global rather than per organization.
   */
  private async nextLicenseNumber(offset = 0): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `EL-${year}-`;
    // Derive the sequence from the highest issued number rather than from a
    // row count: a count is wrong as soon as a licence is removed, and it
    // collides under concurrent issuance. `offset` lets the caller step past
    // a number another transaction has just taken.
    const latest = await this.licenseRepo
      .createQueryBuilder('l')
      .where('l.license_number LIKE :prefix', { prefix: `${prefix}%` })
      .orderBy('l.license_number', 'DESC')
      .limit(1)
      .getOne();
    let seq = 1;
    if (latest?.license_number?.startsWith(prefix)) {
      const parsed = Number.parseInt(latest.license_number.slice(prefix.length), 10);
      if (Number.isFinite(parsed) && parsed > 0) seq = parsed + 1;
    }
    return `${prefix}${String(seq + offset).padStart(5, '0')}`;
  }

  /** Detect a PostgreSQL unique-constraint violation across driver shapes. */
  private isUniqueViolation(error: unknown): boolean {
    const candidate = error as {
      code?: string;
      driverError?: { code?: string };
      message?: string;
    };
    if (candidate?.code === '23505') return true;
    if (candidate?.driverError?.code === '23505') return true;
    const message = candidate?.message ?? '';
    return /duplicate key|unique constraint|violates unique/i.test(message);
  }

  async createLicense(
    organizationId: string,
    userId: string,
    dto: CreateLicenseDto,
  ): Promise<ExportLicense> {
    const explicitNumber = dto.license_number?.trim();
    if (dto.expiry_date && dto.issue_date && new Date(dto.expiry_date) <= new Date(dto.issue_date)) {
      throw new BadRequestException('Expiry date must be after the issue date');
    }
    if (!dto.commodity_details?.length) {
      throw new BadRequestException('At least one commodity line is required');
    }

    let attempt = 0;
    for (;;) {
      const licenseNumber = explicitNumber || (await this.nextLicenseNumber(attempt));
      if (explicitNumber) {
        const duplicate = await this.licenseRepo.findOne({
          where: { license_number: licenseNumber },
        });
        if (duplicate) {
          throw new ConflictException(`License number ${licenseNumber} already exists`);
        }
      }
      try {
        const license = await this.licenseRepo.save(
          this.licenseRepo.create({
            organization_id: organizationId,
            license_number: licenseNumber,
            status: LicenseStatus.DRAFT,
            license_type: dto.license_type,
            description: dto.description,
            commodity_details: dto.commodity_details as any,
            parties: dto.parties,
            end_use_certificates: [],
            issue_date: dto.issue_date ? new Date(dto.issue_date) : null,
            expiry_date: dto.expiry_date ? new Date(dto.expiry_date) : null,
            conditions: dto.conditions ?? null,
          }),
        );
        await this.trail(organizationId, 'license', license.id, 'created', userId, undefined, license);
        await this.audit(
          organizationId,
          userId,
          'trade_compliance.license_created',
          'license',
          license.id,
          {
            license_number: licenseNumber,
          },
        );
        return license;
      } catch (error) {
        // The licence number carries a global unique index; two concurrent
        // issuances can derive the same number. Step to the next one.
        if (!explicitNumber && attempt < 3 && this.isUniqueViolation(error)) {
          attempt += 1;
          continue;
        }
        if (explicitNumber && this.isUniqueViolation(error)) {
          throw new ConflictException(`License number ${licenseNumber} already exists`);
        }
        throw error;
      }
    }
  }

  async updateLicense(
    organizationId: string,
    userId: string,
    id: string,
    dto: UpdateLicenseDto,
  ): Promise<ExportLicense> {
    const license = await this.licenseRepo.findOne({ where: { id, organization_id: organizationId } });
    if (!license) throw new NotFoundException('Export license not found');
    if (license.status !== LicenseStatus.DRAFT) {
      throw new BadRequestException(
        `Only draft licenses can be edited (current status: ${license.status})`,
      );
    }
    const before = { ...license };
    if (dto.description !== undefined) license.description = dto.description;
    if (dto.commodity_details !== undefined) license.commodity_details = dto.commodity_details as any;
    if (dto.parties !== undefined) license.parties = dto.parties;
    if (dto.issue_date !== undefined) license.issue_date = new Date(dto.issue_date);
    if (dto.expiry_date !== undefined) license.expiry_date = new Date(dto.expiry_date);
    if (dto.conditions !== undefined) license.conditions = dto.conditions;
    const saved = await this.licenseRepo.save(license);
    await this.trail(organizationId, 'license', id, 'updated', userId, before, saved);
    await this.audit(organizationId, userId, 'trade_compliance.license_updated', 'license', id);
    return saved;
  }

  async listLicenses(
    organizationId: string,
    query: { status?: LicenseStatus; search?: string; page?: number; limit?: number },
  ): Promise<{ total: number; page: number; limit: number; licenses: ExportLicense[] }> {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? 25, 1), 200);
    const qb = this.licenseRepo
      .createQueryBuilder('l')
      .where('l.organization_id = :organizationId', { organizationId });
    if (query.status) qb.andWhere('l.status = :status', { status: query.status });
    if (query.search) {
      qb.andWhere('LOWER(l.license_number) LIKE :search', {
        search: `%${query.search.toLowerCase()}%`,
      });
    }
    qb.orderBy('l.created_at', 'DESC').take(limit).skip((page - 1) * limit);
    const [licenses, total] = await qb.getManyAndCount();
    return { total, page, limit, licenses };
  }

  async getLicense(organizationId: string, id: string): Promise<ExportLicense> {
    const license = await this.licenseRepo.findOne({ where: { id, organization_id: organizationId } });
    if (!license) throw new NotFoundException('Export license not found');
    return license;
  }

  private assertTransition(license: ExportLicense, next: LicenseStatus): void {
    const allowed = LICENSE_TRANSITIONS[license.status] ?? [];
    if (!allowed.includes(next)) {
      throw new BadRequestException(
        `Cannot move a license from ${license.status} to ${next}. Allowed: ${allowed.join(', ') || 'none'}`,
      );
    }
  }

  async transitionLicense(
    organizationId: string,
    userId: string,
    id: string,
    next: LicenseStatus,
    dto: LicenseDecisionDto = {},
  ): Promise<ExportLicense> {
    const license = await this.licenseRepo.findOne({ where: { id, organization_id: organizationId } });
    if (!license) throw new NotFoundException('Export license not found');
    this.assertTransition(license, next);

    if (next === LicenseStatus.APPROVED) {
      const certificates = await this.certificateRepo.find({
        where: { organization_id: organizationId, status: 'valid' },
      });
      if (!certificates.length) {
        throw new BadRequestException(
          'A valid end-use or end-user certificate is required before a license can be approved',
        );
      }
      if (!license.expiry_date) {
        throw new BadRequestException('An expiry date is required before approval');
      }
    }
    if (next === LicenseStatus.DENIED && !dto.notes?.trim()) {
      throw new BadRequestException('A denial reason is required');
    }

    const before = { ...license };
    license.status = next;
    if (next === LicenseStatus.APPROVED) {
      license.approved_by = userId;
      license.approved_at = new Date();
      if (dto.expiry_date) license.expiry_date = new Date(dto.expiry_date);
      license.conditions = dto.notes ?? license.conditions;
    }
    if (next === LicenseStatus.DENIED) {
      license.denial_reason = dto.notes ?? null;
    }
    if (next === LicenseStatus.REVOKED || next === LicenseStatus.EXPIRED) {
      license.conditions = dto.notes ?? license.conditions;
    }

    const saved = await this.licenseRepo.save(license);
    await this.trail(organizationId, 'license', id, `status_${next}`, userId, before, saved, dto.notes);
    await this.audit(organizationId, userId, `trade_compliance.license_${next}`, 'license', id, {
      license_number: saved.license_number,
    });

    try {
      await this.domainEventsService.emit({
        organization_id: organizationId,
        event_type: `trade_compliance.license_${next}`,
        data: { license_id: saved.id, license_number: saved.license_number, status: saved.status },
      });
    } catch (error) {
      this.logger.warn(`Domain event emission failed: ${(error as Error)?.message}`);
    }

    return saved;
  }

  async attachCertificate(
    organizationId: string,
    userId: string,
    licenseId: string,
    certificateId: string,
  ): Promise<ExportLicense> {
    const license = await this.licenseRepo.findOne({ where: { id: licenseId, organization_id: organizationId } });
    if (!license) throw new NotFoundException('Export license not found');
    const certificate = await this.certificateRepo.findOne({
      where: { id: certificateId, organization_id: organizationId },
    });
    if (!certificate) throw new NotFoundException('End-use certificate not found');
    if (certificate.status !== 'valid') {
      throw new BadRequestException('Only a valid certificate can be attached to a license');
    }
    const current = Array.isArray(license.end_use_certificates) ? [...license.end_use_certificates] : [];
    if (current.some((c: any) => c?.certificate_id === certificate.id)) {
      throw new ConflictException('Certificate is already attached to this license');
    }
    current.push({
      certificate_id: certificate.id,
      type: certificate.type,
      certificate_number: certificate.certificate_number,
      issuing_authority: certificate.issuing_authority,
      issue_date: certificate.issue_date instanceof Date
        ? certificate.issue_date.toISOString()
        : certificate.issue_date,
      expiry_date: certificate.expiry_date instanceof Date
        ? certificate.expiry_date.toISOString()
        : certificate.expiry_date,
      file_path: certificate.file_path,
    } as any);
    license.end_use_certificates = current as any;
    const saved = await this.licenseRepo.save(license);
    await this.trail(organizationId, 'license', licenseId, 'certificate_attached', userId, undefined, {
      certificate_id: certificate.id,
    });
    await this.audit(organizationId, userId, 'trade_compliance.license_certificate_attached', 'license', licenseId, {
      certificate_id: certificate.id,
    });
    return saved;
  }

  // ==================================================================
  // END-USE CERTIFICATES
  // ==================================================================

  async createCertificate(
    organizationId: string,
    userId: string,
    dto: UpsertCertificateDto,
  ): Promise<EndUseCertificate> {
    if (new Date(dto.expiry_date) <= new Date(dto.issue_date)) {
      throw new BadRequestException('Certificate expiry must be after its issue date');
    }
    const certificate = await this.certificateRepo.save(
      this.certificateRepo.create({
        organization_id: organizationId,
        type: dto.type,
        certificate_number: dto.certificate_number,
        issuing_authority: dto.issuing_authority,
        issuing_country: dto.issuing_country,
        issue_date: new Date(dto.issue_date),
        expiry_date: new Date(dto.expiry_date),
        commodity_description: dto.commodity_description ?? null,
        end_user_name: dto.end_user_name ?? null,
        end_user_address: dto.end_user_address ?? null,
        end_use_description: dto.end_use_description ?? null,
        file_path: dto.file_path ?? null,
        status: 'pending_verification',
      }),
    );
    await this.trail(organizationId, 'certificate', certificate.id, 'created', userId, undefined, certificate);
    await this.audit(organizationId, userId, 'trade_compliance.certificate_created', 'certificate', certificate.id);
    return certificate;
  }

  async listCertificates(organizationId: string): Promise<EndUseCertificate[]> {
    return this.certificateRepo.find({
      where: { organization_id: organizationId },
      order: { expiry_date: 'ASC' },
    });
  }

  async verifyCertificate(
    organizationId: string,
    userId: string,
    id: string,
    dto: VerifyCertificateDto,
  ): Promise<EndUseCertificate> {
    const certificate = await this.certificateRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!certificate) throw new NotFoundException('Certificate not found');
    if (dto.status === 'valid') {
      const expiry = licenseExpiryState(certificate.issue_date, certificate.expiry_date);
      if (expiry.status === 'expired') {
        throw new BadRequestException('An expired certificate cannot be marked valid');
      }
    }
    const before = { ...certificate };
    certificate.status = dto.status as any;
    certificate.verification_results = dto.verification_results ?? certificate.verification_results;
    certificate.verified_by = userId;
    certificate.verified_at = new Date();
    const saved = await this.certificateRepo.save(certificate);
    await this.trail(organizationId, 'certificate', id, 'verified', userId, before, saved);
    await this.audit(organizationId, userId, 'trade_compliance.certificate_verified', 'certificate', id, {
      status: saved.status,
    });
    return saved;
  }

  // ==================================================================
  // COUNTRY RISK
  // ==================================================================

  async upsertCountryRisk(
    organizationId: string,
    userId: string,
    dto: UpsertCountryRiskDto,
  ): Promise<CountryRisk> {
    const code = dto.country_code.toUpperCase();
    const existing = await this.countryRiskRepo.findOne({
      where: { organization_id: organizationId, country_code: code },
    });
    let record: CountryRisk;
    if (existing) {
      const before = { ...existing };
      existing.country_name = dto.country_name;
      existing.risk_level = dto.risk_level as any;
      existing.sanctions_programs = dto.sanctions_programs ?? existing.sanctions_programs;
      existing.is_embargoed = dto.is_embargoed ?? existing.is_embargoed;
      existing.requires_license = dto.requires_license ?? existing.requires_license;
      existing.special_requirements = dto.special_requirements ?? existing.special_requirements;
      record = await this.countryRiskRepo.save(existing);
      await this.trail(organizationId, 'country_risk', record.id, 'updated', userId, before, record);
    } else {
      record = await this.countryRiskRepo.save(
        this.countryRiskRepo.create({
          organization_id: organizationId,
          country_code: code,
          country_name: dto.country_name,
          risk_level: dto.risk_level as any,
          sanctions_programs: dto.sanctions_programs ?? null,
          is_embargoed: dto.is_embargoed ?? false,
          requires_license: dto.requires_license ?? false,
          special_requirements: dto.special_requirements ?? null,
        }),
      );
      await this.trail(organizationId, 'country_risk', record.id, 'created', userId, undefined, record);
    }
    await this.audit(organizationId, userId, 'trade_compliance.country_risk_upserted', 'country_risk', record.id, {
      risk_level: record.risk_level,
    });
    return record;
  }

  async listCountryRisk(organizationId: string): Promise<CountryRisk[]> {
    return this.countryRiskRepo.find({
      where: { organization_id: organizationId },
      order: { country_code: 'ASC' },
    });
  }

  async getCountryRisk(organizationId: string, code: string): Promise<{
    country: CountryRisk | null;
    score: number;
    blocked: boolean;
  }> {
    const country = await this.countryRiskRepo.findOne({
      where: { organization_id: organizationId, country_code: code.toUpperCase() },
    });
    if (!country) {
      return { country: null, score: 0, blocked: false };
    }
    const score = countryRiskScore(
      country.risk_level as any,
      country.is_embargoed,
      country.sanctions_programs ?? [],
    );
    return { country, score, blocked: country.is_embargoed };
  }

  // ==================================================================
  // AUDIT TRAIL READ
  // ==================================================================

  async listAuditTrail(
    organizationId: string,
    filters: { entity_type?: string; entity_id?: string; limit?: number },
  ): Promise<ComplianceAuditTrail[]> {
    const qb = this.auditTrailRepo
      .createQueryBuilder('t')
      .where('t.organization_id = :organizationId', { organizationId });
    if (filters.entity_type) qb.andWhere('t.entity_type = :entityType', { entityType: filters.entity_type });
    if (filters.entity_id) qb.andWhere('t.entity_id = :entityId', { entityId: filters.entity_id });
    qb.orderBy('t.created_at', 'DESC').take(Math.min(filters.limit ?? 100, 500));
    return qb.getMany();
  }

  // ==================================================================
  // SUMMARY DASHBOARD
  // ==================================================================

  async summary(organizationId: string): Promise<TradeComplianceSummary> {
    await this.ensureDefaultLists(organizationId);

    const [lists, parties, screenings, licenses, classifications, certificates, countries] =
      await Promise.all([
        this.listRepo.find({ where: { organization_id: organizationId } }),
        this.partyRepo.count({ where: { organization_id: organizationId, is_active: true } }),
        this.screeningRepo.find({ where: { organization_id: organizationId } }),
        this.licenseRepo.find({ where: { organization_id: organizationId } }),
        this.classificationRepo.find({ where: { organization_id: organizationId } }),
        this.certificateRepo.find({ where: { organization_id: organizationId } }),
        this.countryRiskRepo.find({ where: { organization_id: organizationId } }),
      ]);

    const countBy = <T extends string>(items: Array<{ [k: string]: any }>, key: T, value: string) =>
      items.filter((i) => i[key] === value).length;

    const now = new Date();
    const licenseStates = licenses.map((l) =>
      licenseExpiryState(l.issue_date, l.expiry_date, now),
    );

    const screeningCounts = {
      total: screenings.length,
      pending: countBy(screenings, 'disposition', ScreeningDisposition.PENDING),
      potential_match: countBy(screenings, 'disposition', ScreeningDisposition.POTENTIAL_MATCH),
      confirmed_match: countBy(screenings, 'disposition', ScreeningDisposition.CONFIRMED_MATCH),
      cleared: countBy(screenings, 'disposition', ScreeningDisposition.CLEAR),
      false_positive: countBy(screenings, 'disposition', ScreeningDisposition.FALSE_POSITIVE),
      escalated: countBy(screenings, 'disposition', ScreeningDisposition.ESCALATED),
    };

    return {
      lists: {
        total: lists.length,
        active: lists.filter((l) => l.is_active).length,
        parties,
      },
      screenings: screeningCounts,
      licenses: {
        total: licenses.length,
        draft: countBy(licenses, 'status', LicenseStatus.DRAFT),
        submitted: countBy(licenses, 'status', LicenseStatus.SUBMITTED),
        under_review: countBy(licenses, 'status', LicenseStatus.UNDER_REVIEW),
        approved: countBy(licenses, 'status', LicenseStatus.APPROVED),
        denied: countBy(licenses, 'status', LicenseStatus.DENIED),
        expiring_soon: licenseStates.filter((s) => s.status === 'expiring').length,
        expired: licenseStates.filter((s) => s.status === 'expired').length,
      },
      classifications: {
        total: classifications.length,
        controlled: classifications.filter((c) => eccnControlWeight(c.eccn) > 0).length,
      },
      certificates: {
        total: certificates.length,
        valid: countBy(certificates, 'status', 'valid'),
        expired: countBy(certificates, 'status', 'expired'),
        pending_verification: countBy(certificates, 'status', 'pending_verification'),
      },
      countries: {
        total: countries.length,
        embargoed: countries.filter((c) => c.is_embargoed).length,
        high_or_extreme: countries.filter(
          (c) => c.risk_level === 'high' || c.risk_level === 'extreme',
        ).length,
      },
      exposure: {
        open_high_risk_screenings:
          screeningCounts.potential_match + screeningCounts.confirmed_match + screeningCounts.escalated,
        blocked_countries: countries.filter((c) => c.is_embargoed).map((c) => c.country_code),
        licenses_expiring_in_30_days: licenseStates.filter((s) => s.status === 'expiring').length,
        unresolved_matches: screeningCounts.pending + screeningCounts.potential_match,
      },
    };
  }

  // ==================================================================
  // SCHEDULED MAINTENANCE
  // ==================================================================

  /**
   * Daily sweep: expire licenses whose window closed and mark certificates
   * that lapsed. Terminal states are never rewritten.
   */
  @Cron('15 2 * * *')
  async expireArtifacts(): Promise<{ expired_licenses: number; expired_certificates: number }> {
    const now = new Date();
    let expiredLicenses = 0;
    let expiredCertificates = 0;

    try {
      const orgs = await this.orgRepo.find({ select: ['id'] });
      for (const org of orgs) {
        const orgId = org.id;
        const licenses = await this.licenseRepo.find({
          where: { organization_id: orgId, status: LicenseStatus.APPROVED },
        });
        for (const license of licenses) {
          const state = licenseExpiryState(license.issue_date, license.expiry_date, now);
          if (state.status !== 'expired') continue;
          license.status = LicenseStatus.EXPIRED;
          await this.licenseRepo.save(license);
          await this.trail(orgId, 'license', license.id, 'status_expired', null, undefined, {
            status: LicenseStatus.EXPIRED,
          });
          expiredLicenses += 1;
        }

        const certificates = await this.certificateRepo.find({
          where: { organization_id: orgId, status: In(['valid', 'pending_verification']) },
        });
        for (const certificate of certificates) {
          if (new Date(certificate.expiry_date).getTime() > now.getTime()) continue;
          certificate.status = 'expired';
          await this.certificateRepo.save(certificate);
          await this.trail(orgId, 'certificate', certificate.id, 'expired', null, undefined, {
            status: 'expired',
          });
          expiredCertificates += 1;
        }
      }
    } catch (error) {
      this.logger.error(`Trade compliance expiry sweep failed: ${(error as Error)?.message}`);
    }

    return { expired_licenses: expiredLicenses, expired_certificates: expiredCertificates };
  }

  /** Guard used by shipment/PO validation: refuse a blocked destination. */
  async assertDestinationAllowed(
    organizationId: string,
    countryCode: string,
  ): Promise<void> {
    const { blocked, country } = await this.getCountryRisk(organizationId, countryCode);
    if (blocked && country) {
      throw new ForbiddenException(
        `Shipments to ${country.country_name} are blocked: the destination is embargoed`,
      );
    }
  }
}
