import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  diceCoefficient,
  recordSimilarity,
  computeCompleteness,
  rankSurvivorshipCandidates,
  pickSurvivingValue,
  buildMergeDiff,
} from './mdm-math.util';
import {
  MdmDomain,
  MdmRecord,
  MdmGoldenRecord,
  MdmDuplicateGroup,
  MdmSurvivorshipRule,
} from './entities';
import {
  CreateMdmDomainDto,
  UpdateMdmDomainDto,
  CreateMdmRecordDto,
  UpdateMdmRecordDto,
  CreateMdmGoldenRecordDto,
  UpdateMdmGoldenRecordDto,
  CreateMdmDuplicateGroupDto,
  UpdateMdmDuplicateGroupDto,
  CreateMdmSurvivorshipRuleDto,
  UpdateMdmSurvivorshipRuleDto,
} from './dto';

interface Actor {
  id: string;
  organization_id: string;
}

@Injectable()
export class MdmService {
  private readonly logger = new Logger(MdmService.name);

  constructor(
    @InjectRepository(MdmDomain)
    private readonly domains: Repository<MdmDomain>,
    @InjectRepository(MdmRecord)
    private readonly records: Repository<MdmRecord>,
    @InjectRepository(MdmGoldenRecord)
    private readonly goldenRecords: Repository<MdmGoldenRecord>,
    @InjectRepository(MdmDuplicateGroup)
    private readonly duplicateGroups: Repository<MdmDuplicateGroup>,
    @InjectRepository(MdmSurvivorshipRule)
    private readonly survivorshipRules: Repository<MdmSurvivorshipRule>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    private readonly webhooks?: WebhooksService,
  ) {}

  // ------------------------------------------------------------- internal helpers

  private async emit(org: string, topic: string, data: Record<string, unknown>): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(org, topic, data);
    } catch (error) {
      this.logger.warn(`MDM event ${topic} could not be dispatched: ${String(error)}`);
    }
  }

  private async log(
    actor: Actor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: actor.organization_id,
        actor_user_id: actor.id,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`MDM audit ${action} failed: ${String(error)}`);
    }
  }

  // ------------------------------------------------------------- domains

  async listDomains(actor: Actor, query: any) {
    const qb = this.domains.createQueryBuilder('d').where('d.organization_id = :org', {
      org: actor.organization_id,
    });
    if (query.status) qb.andWhere('d.status = :status', { status: query.status });
    if (query.search) {
      qb.andWhere('(d.name ILIKE :search OR d.code ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }
    const page = Math.max(parseInt(query.page || '1', 10), 1);
    const limit = Math.min(Math.max(parseInt(query.limit || '20', 10), 1), 100);
    qb.skip((page - 1) * limit).take(limit).orderBy('d.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async createDomain(actor: Actor, dto: CreateMdmDomainDto) {
    const existing = await this.domains.findOne({
      where: { organization_id: actor.organization_id, code: dto.code },
    });
    if (existing) throw new ConflictException('MDM domain code already exists');

    const domain = this.domains.create({
      organization_id: actor.organization_id,
      name: dto.name,
      code: dto.code,
      description: dto.description || '',
      attribute_schema: dto.attribute_schema || {},
      tenant_column: dto.tenant_column || 'organization_id',
      status: dto.status || 'active',
      record_count: 0,
      golden_record_count: 0,
      duplicate_group_count: 0,
    });
    const saved = await this.domains.save(domain);
    await this.log(actor, 'mdm.domain.create', 'mdm_domain', saved.id, { code: dto.code });
    await this.emit(actor.organization_id, 'mdm.domain.created', {
      domain_id: saved.id,
      code: dto.code,
    });
    return saved;
  }

  async updateDomain(actor: Actor, id: string, dto: UpdateMdmDomainDto) {
    const domain = await this.domains.findOne({
      where: { id, organization_id: actor.organization_id },
    });
    if (!domain) throw new NotFoundException('MDM domain not found');

    if (dto.code && dto.code !== domain.code) {
      const dup = await this.domains.findOne({
        where: { organization_id: actor.organization_id, code: dto.code },
      });
      if (dup) throw new ConflictException('MDM domain code already exists');
    }

    Object.assign(domain, dto);
    const saved = await this.domains.save(domain);
    await this.log(actor, 'mdm.domain.update', 'mdm_domain', id, { ...dto });
    return saved;
  }

  async deleteDomain(actor: Actor, id: string) {
    const domain = await this.domains.findOne({
      where: { id, organization_id: actor.organization_id },
    });
    if (!domain) throw new NotFoundException('MDM domain not found');
    await this.domains.remove(domain);
    await this.log(actor, 'mdm.domain.delete', 'mdm_domain', id);
    return { deleted: true };
  }

  // ------------------------------------------------------------- records

  async listRecords(actor: Actor, domainId: string, query: any) {
    const qb = this.records.createQueryBuilder('r').where(
      'r.organization_id = :org AND r.domain_id = :domain',
      { org: actor.organization_id, domain: domainId },
    );
    if (query.status) qb.andWhere('r.status = :status', { status: query.status });
    const page = Math.max(parseInt(query.page || '1', 10), 1);
    const limit = Math.min(Math.max(parseInt(query.limit || '20', 10), 1), 100);
    qb.skip((page - 1) * limit).take(limit).orderBy('r.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async listAllRecords(actor: Actor, query: any) {
    const qb = this.records.createQueryBuilder('r').where(
      'r.organization_id = :org',
      { org: actor.organization_id },
    );
    if (query?.domain_id) qb.andWhere('r.domain_id = :domain', { domain: query.domain_id });
    if (query?.status) qb.andWhere('r.status = :status', { status: query.status });
    const page = Math.max(parseInt(query?.page || '1', 10), 1);
    const limit = Math.min(Math.max(parseInt(query?.limit || '50', 10), 1), 100);
    qb.skip((page - 1) * limit).take(limit).orderBy('r.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async createRecordFlat(actor: Actor, dto: any) {
    const domainId = dto.domain_id || dto.domainId;
    if (!domainId) throw new BadRequestException('domain_id is required');
    return this.createRecord(actor, domainId, dto);
  }

  async listAllGoldenRecords(actor: Actor, query: any) {
    const qb = this.goldenRecords.createQueryBuilder('g').where(
      'g.organization_id = :org',
      { org: actor.organization_id },
    );
    if (query?.domain_id) qb.andWhere('g.domain_id = :domain', { domain: query.domain_id });
    if (query?.status) qb.andWhere('g.status = :status', { status: query.status });
    const page = Math.max(parseInt(query?.page || '1', 10), 1);
    const limit = Math.min(Math.max(parseInt(query?.limit || '50', 10), 1), 100);
    qb.skip((page - 1) * limit).take(limit).orderBy('g.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async listAllDuplicateGroups(actor: Actor, query: any) {
    const qb = this.duplicateGroups.createQueryBuilder('d').where(
      'd.organization_id = :org',
      { org: actor.organization_id },
    );
    if (query?.domain_id) qb.andWhere('d.domain_id = :domain', { domain: query.domain_id });
    if (query?.status) qb.andWhere('d.status = :status', { status: query.status });
    const page = Math.max(parseInt(query?.page || '1', 10), 1);
    const limit = Math.min(Math.max(parseInt(query?.limit || '50', 10), 1), 100);
    qb.skip((page - 1) * limit).take(limit).orderBy('d.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async listAllSurvivorshipRules(actor: Actor, query: any) {
    const qb = this.survivorshipRules.createQueryBuilder('s').where(
      's.organization_id = :org',
      { org: actor.organization_id },
    );
    if (query?.domain_id) qb.andWhere('s.domain_id = :domain', { domain: query.domain_id });
    const page = Math.max(parseInt(query?.page || '1', 10), 1);
    const limit = Math.min(Math.max(parseInt(query?.limit || '50', 10), 1), 100);
    qb.skip((page - 1) * limit).take(limit).orderBy('s.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async createRecord(actor: Actor, domainId: string, dto: CreateMdmRecordDto) {
    const domain = await this.domains.findOne({
      where: { id: domainId, organization_id: actor.organization_id },
    });
    if (!domain) throw new NotFoundException('MDM domain not found');

    const existing = await this.records.findOne({
      where: {
        organization_id: actor.organization_id,
        domain_id: domainId,
        source_table: dto.source_table,
        source_id: dto.source_id,
      },
    });
    if (existing) throw new ConflictException('Source record already exists in this domain');

    const completeness = computeCompleteness(
      dto.attributes,
      Object.keys(domain.attribute_schema || {}),
    );

    const record = this.records.create({
      organization_id: actor.organization_id,
      domain_id: domainId,
      source_table: dto.source_table,
      source_id: dto.source_id,
      attributes: dto.attributes,
      normalized_attributes: dto.normalized_attributes || {},
      status: dto.status || 'candidate',
      quality_score: completeness.score,
      completeness_score: completeness.score,
      golden_record_id: null,
      match_reason: '',
    });
    const saved = await this.records.save(record);
    await this.log(actor, 'mdm.record.create', 'mdm_record', saved.id, {
      source_table: dto.source_table,
      source_id: dto.source_id,
    });
    await this.emit(actor.organization_id, 'mdm.record.created', {
      record_id: saved.id,
      domain_id: domainId,
    });
    return saved;
  }

  async updateRecord(actor: Actor, id: string, dto: UpdateMdmRecordDto) {
    const record = await this.records.findOne({
      where: { id, organization_id: actor.organization_id },
    });
    if (!record) throw new NotFoundException('MDM record not found');

    const completeness = computeCompleteness(
      { ...record.attributes, ...dto.attributes },
      Object.keys((await this.domains.findOne({ where: { id: record.domain_id } }))
        ?.attribute_schema || {}),
    );

    Object.assign(record, dto);
    record.completeness_score = completeness.score;
    record.quality_score = completeness.score;
    const saved = await this.records.save(record);
    await this.log(actor, 'mdm.record.update', 'mdm_record', id, dto as unknown as Record<string, unknown>);
    return saved;
  }

  // ------------------------------------------------------------- duplicate detection

  async detectDuplicates(actor: Actor, domainId: string, threshold = 70) {
    const domain = await this.domains.findOne({
      where: { id: domainId, organization_id: actor.organization_id },
    });
    if (!domain) throw new NotFoundException('MDM domain not found');

    const attrs = Object.keys(domain.attribute_schema || {});
    if (attrs.length === 0) {
      throw new BadRequestException('Domain has no attributes configured for matching');
    }

    const candidates = await this.records.find({
      where: {
        organization_id: actor.organization_id,
        domain_id: domainId,
        status: 'candidate',
      },
    });

    const groups: Array<{ member_record_ids: string[]; similarity_score: number; match_reason: string }> = [];
    const visited = new Set<string>();

    for (let i = 0; i < candidates.length; i++) {
      if (visited.has(candidates[i].id)) continue;
      const group: string[] = [candidates[i].id];
      visited.add(candidates[i].id);
      let bestScore = 0;
      let bestReason = '';

      for (let j = i + 1; j < candidates.length; j++) {
        if (visited.has(candidates[j].id)) continue;
        const sim = recordSimilarity(candidates[i].attributes, candidates[j].attributes, attrs);
        if (sim.score >= threshold) {
          group.push(candidates[j].id);
          visited.add(candidates[j].id);
          if (sim.score > bestScore) {
            bestScore = sim.score;
            bestReason = sim.matchedAttributes.join(', ');
          }
        }
      }

      if (group.length > 1) {
        groups.push({
          member_record_ids: group,
          similarity_score: bestScore,
          match_reason: bestReason || 'attribute similarity match',
        });
      }
    }

    // Persist groups
    const savedGroups = await this.dataSource.transaction(async (em) => {
      const created = groups.map((g) =>
        em.create(MdmDuplicateGroup, {
          organization_id: actor.organization_id,
          domain_id: domainId,
          group_code: `DUP-${Date.now().toString(36).toUpperCase()}`,
          status: 'open',
          similarity_score: g.similarity_score,
          member_record_ids: g.member_record_ids,
          match_reason: g.match_reason,
          merged_into_golden_id: null,
          resolved_by: null,
          resolved_at: null,
        }),
      );
      return em.save(MdmDuplicateGroup, created);
    });

    await this.log(actor, 'mdm.duplicate.detect', 'mdm_domain', domainId, {
      group_count: savedGroups.length,
    });
    await this.emit(actor.organization_id, 'mdm.duplicates.detected', {
      domain_id: domainId,
      group_count: savedGroups.length,
    });
    return savedGroups;
  }

  // ------------------------------------------------------------- golden records & survivorship

  async listGoldenRecords(actor: Actor, domainId: string, query: any) {
    const qb = this.goldenRecords.createQueryBuilder('g').where(
      'g.organization_id = :org AND g.domain_id = :domain',
      { org: actor.organization_id, domain: domainId },
    );
    if (query.status) qb.andWhere('g.status = :status', { status: query.status });
    const page = Math.max(parseInt(query.page || '1', 10), 1);
    const limit = Math.min(Math.max(parseInt(query.limit || '20', 10), 1), 100);
    qb.skip((page - 1) * limit).take(limit).orderBy('g.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async createGoldenRecord(actor: Actor, domainId: string, dto: CreateMdmGoldenRecordDto) {
    const domain = await this.domains.findOne({
      where: { id: domainId, organization_id: actor.organization_id },
    });
    if (!domain) throw new NotFoundException('MDM domain not found');

    const existing = await this.goldenRecords.findOne({
      where: {
        organization_id: actor.organization_id,
        domain_id: domainId,
        golden_code: dto.golden_code,
      },
    });
    if (existing) throw new ConflictException('Golden code already exists');

    const completeness = computeCompleteness(
      dto.attributes,
      Object.keys(domain.attribute_schema || {}),
    );

    const golden = this.goldenRecords.create({
      organization_id: actor.organization_id,
      domain_id: domainId,
      golden_code: dto.golden_code,
      golden_name: dto.golden_name,
      attributes: dto.attributes,
      status: dto.status || 'proposed',
      source_count: 0,
      confidence_score: completeness.score,
      approved_by: null,
      approved_at: null,
      merge_note: dto.merge_note || '',
    });
    const saved = await this.goldenRecords.save(golden);
    await this.log(actor, 'mdm.golden.create', 'mdm_golden_record', saved.id, {
      golden_code: dto.golden_code,
    });
    await this.emit(actor.organization_id, 'mdm.golden.created', {
      golden_record_id: saved.id,
      domain_id: domainId,
    });
    return saved;
  }

  async mergeDuplicateGroup(
    actor: Actor,
    groupId: string,
    strategy: string = 'richest',
    preferredSourceTable: string | null = null,
  ) {
    const group = await this.duplicateGroups.findOne({
      where: { id: groupId, organization_id: actor.organization_id },
    });
    if (!group) throw new NotFoundException('Duplicate group not found');
    if (group.status !== 'open') {
      throw new BadRequestException('Only open duplicate groups can be merged');
    }

    const memberRecords = await this.records.findByIds(group.member_record_ids);
    if (memberRecords.length === 0) {
      throw new BadRequestException('No member records found');
    }

    const domain = await this.domains.findOne({
      where: { id: group.domain_id, organization_id: actor.organization_id },
    });

    const attrs = Object.keys(domain?.attribute_schema || {});
    const ranked = rankSurvivorshipCandidates(
      memberRecords.map((r) => ({
        id: r.id,
        quality_score: r.quality_score,
        completeness_score: r.completeness_score,
        updated_at: r.updated_at,
      })),
    );

    const survived: Record<string, any> = {};
    for (const attr of attrs) {
      const candidates = memberRecords
        .filter((r) => r.attributes[attr] != null && r.attributes[attr] !== '')
        .map((r) => ({
          recordId: r.id,
          value: r.attributes[attr],
          updated_at: r.updated_at,
        }));
      if (candidates.length === 0) continue;
      const pick = pickSurvivingValue(strategy, candidates, preferredSourceTable);
      if (pick) survived[pick.attribute || attr] = pick.value;
    }

    const completeness = computeCompleteness(survived, attrs);

    const goldenCode = `GOLD-${domain?.code.toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;
    const golden = this.goldenRecords.create({
      organization_id: actor.organization_id,
      domain_id: group.domain_id,
      golden_code: goldenCode,
      golden_name: survived.name || `Merged ${memberRecords.length} records`,
      attributes: survived,
      status: 'proposed',
      source_count: memberRecords.length,
      confidence_score: completeness.score,
      approved_by: null,
      approved_at: null,
      merge_note: `Merged from group ${group.group_code} using ${strategy}`,
    });

    const result = await this.dataSource.transaction(async (em) => {
      const savedGolden = await em.save(MdmGoldenRecord, golden);
      // retire member records
      await em.update(
        MdmRecord,
        { id: group.member_record_ids },
        { status: 'merged', golden_record_id: savedGolden.id },
      );
      // resolve group
      await em.update(MdmDuplicateGroup, { id: groupId }, {
        status: 'resolved',
        merged_into_golden_id: savedGolden.id,
        resolved_by: actor.id,
        resolved_at: new Date(),
      });
      return savedGolden;
    });

    await this.log(actor, 'mdm.duplicate.merge', 'mdm_duplicate_group', groupId, {
      golden_record_id: result.id,
      source_count: memberRecords.length,
      strategy,
    });
    await this.emit(actor.organization_id, 'mdm.golden.merged', {
      golden_record_id: result.id,
      duplicate_group_id: groupId,
      source_count: memberRecords.length,
    });
    return result;
  }

  // ------------------------------------------------------------- survivorship rules

  async listSurvivorshipRules(actor: Actor, domainId: string) {
    return this.survivorshipRules.find({
      where: { organization_id: actor.organization_id, domain_id: domainId, is_active: true },
      order: { created_at: 'ASC' },
    });
  }

  async createSurvivorshipRule(
    actor: Actor,
    domainId: string,
    dto: CreateMdmSurvivorshipRuleDto,
  ) {
    const domain = await this.domains.findOne({
      where: { id: domainId, organization_id: actor.organization_id },
    });
    if (!domain) throw new NotFoundException('MDM domain not found');

    const existing = await this.survivorshipRules.findOne({
      where: {
        organization_id: actor.organization_id,
        domain_id: domainId,
        attribute_name: dto.attribute_name,
      },
    });
    if (existing) throw new ConflictException('Survivorship rule already exists for attribute');

    const rule = this.survivorshipRules.create({
      organization_id: actor.organization_id,
      domain_id: domainId,
      attribute_name: dto.attribute_name,
      strategy: dto.strategy,
      preferred_source_table: dto.preferred_source_table || null,
      is_active: dto.is_active !== 'false',
    });
    const saved = await this.survivorshipRules.save(rule);
    await this.log(actor, 'mdm.survivorship.create', 'mdm_survivorship_rule', saved.id, {
      attribute_name: dto.attribute_name,
    });
    return saved;
  }

  // ------------------------------------------------------------- summary

  async summary(actor: Actor) {
    const domainCount = await this.domains.count({
      where: { organization_id: actor.organization_id },
    });
    const recordCount = await this.records.count({
      where: { organization_id: actor.organization_id },
    });
    const goldenCount = await this.goldenRecords.count({
      where: { organization_id: actor.organization_id },
    });
    const dupCount = await this.duplicateGroups.count({
      where: { organization_id: actor.organization_id },
    });
    return {
      domains: domainCount,
      records: recordCount,
      golden_records: goldenCount,
      duplicate_groups: dupCount,
    };
  }
}
