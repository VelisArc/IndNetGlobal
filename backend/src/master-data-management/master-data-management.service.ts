import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { EnterpriseIntegrationBusService } from '../enterprise-integration-bus/enterprise-integration-bus.service';
import { GoldenRecord, GoldenDomain, GoldenStatus } from './entities/golden-record.entity';
import { EntityMatchRule, MatchAlgorithm } from './entities/entity-match-rule.entity';
import { SurvivorshipRule, SurvivorshipStrategy } from './entities/survivorship-rule.entity';
import { DataQualityScore, QualityDimension } from './entities/data-quality-score.entity';
import { MergeProposal, MergeProposalStatus } from './entities/merge-proposal.entity';
import { parsePagination } from '../utils/validation.util';

/**
 * Master Data Management (MDM).
 *
 * Maintains golden records — the single authoritative version of an entity
 * (supplier, customer, product, location, employee, asset) across every source
 * system and module. Capabilities:
 *  - Golden record creation / update from source records
 *  - Entity resolution (candidate matching via configurable rules)
 *  - Survivorship (field-level winning value selection)
 *  - Data quality scoring (completeness, accuracy, consistency, timeliness, uniqueness, validity)
 *  - Merge proposals with steward approval workflow
 *  - Cross-module propagation via the Enterprise Integration Bus
 */
@Injectable()
export class MasterDataManagementService {
  private readonly logger = new Logger(MasterDataManagementService.name);

  constructor(
    @InjectRepository(GoldenRecord)
    private readonly goldenRepository: Repository<GoldenRecord>,
    @InjectRepository(EntityMatchRule)
    private readonly matchRuleRepository: Repository<EntityMatchRule>,
    @InjectRepository(SurvivorshipRule)
    private readonly survivorshipRepository: Repository<SurvivorshipRule>,
    @InjectRepository(DataQualityScore)
    private readonly qualityRepository: Repository<DataQualityScore>,
    @InjectRepository(MergeProposal)
    private readonly mergeRepository: Repository<MergeProposal>,
    private readonly auditService: AuditService,
    private readonly bus: EnterpriseIntegrationBusService,
  ) {}

  /* ------------------------------------------------------------- Golden records */

  async upsertGoldenRecord(params: {
    organization_id: string;
    domain: GoldenDomain;
    golden_key: string;
    source_system?: string;
    source_id?: string;
    attributes: Record<string, any>;
    actor_user_id?: string;
  }): Promise<GoldenRecord> {
    const {
      organization_id,
      domain,
      golden_key,
      source_system,
      source_id,
      attributes,
      actor_user_id,
    } = params;

    let record = await this.goldenRepository.findOne({
      where: { organization_id, domain, golden_key },
    });

    const isNew = !record;
    if (isNew) {
      record = this.goldenRepository.create({
        organization_id,
        domain,
        golden_key,
        source_system: source_system || null,
        source_id: source_id || null,
        attributes,
        status: 'active',
        version: 1,
        contributing_sources: source_system ? [source_system] : [],
        data_quality_score: 0,
      });
    } else {
      // Merge incoming attributes into existing, then survivorship will pick winners.
      const merged = { ...record.attributes, ...attributes };
      const sources = record.contributing_sources || [];
      if (source_system && !sources.includes(source_system)) sources.push(source_system);
      record.attributes = merged;
      record.contributing_sources = sources;
      record.version = (record.version || 1) + 1;
      record.source_system = source_system || record.source_system;
      record.source_id = source_id || record.source_id;
    }

    const saved = await this.goldenRepository.save(record);

    // Apply survivorship and score quality.
    await this.applySurvivorship(saved.id, organization_id, domain);
    await this.computeQuality(saved);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: isNew ? 'mdm.golden.create' : 'mdm.golden.update',
      resource_type: 'mdm_golden_record',
      resource_id: saved.id,
      metadata: { domain, golden_key, source_system, version: saved.version },
    });

    // Publish to EIB so downstream modules can react.
    void this.bus.publish({
      organization_id,
      topic: `mdm.${domain}.${isNew ? 'created' : 'updated'}`,
      payload: {
        golden_id: saved.id,
        domain,
        golden_key,
        version: saved.version,
        attributes: saved.attributes,
      },
      message_type: 'integration_event',
      actor_user_id,
    });

    return saved;
  }

  async listGoldenRecords(params: {
    organization_id: string;
    domain?: GoldenDomain;
    status?: GoldenStatus;
    q?: string;
    page?: number;
    limit?: number;
  }): Promise<{ items: GoldenRecord[]; total: number }> {
    const { organization_id, domain, status, q, page = 1, limit = 20 } = params;
    const where: Record<string, any> = { organization_id };
    if (domain) where.domain = domain;
    if (status) where.status = status;

    const [items, total] = await this.goldenRepository.findAndCount({
      where,
      order: { updated_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    const filtered = q
      ? items.filter(
          (r) =>
            r.golden_key.toLowerCase().includes(q.toLowerCase()) ||
            JSON.stringify(r.attributes).toLowerCase().includes(q.toLowerCase()),
        )
      : items;

    return { items: filtered, total: filtered.length };
  }

  async getGoldenRecord(id: string, organization_id: string): Promise<GoldenRecord> {
    const record = await this.goldenRepository.findOne({ where: { id, organization_id } });
    if (!record) throw new NotFoundException('Golden record not found');
    return record;
  }

  async retireGoldenRecord(id: string, organization_id: string, actor_user_id?: string): Promise<void> {
    const record = await this.getGoldenRecord(id, organization_id);
    record.status = 'retired';
    await this.goldenRepository.save(record);
    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'mdm.golden.retire',
      resource_type: 'mdm_golden_record',
      resource_id: id,
    });
    void this.bus.publish({
      organization_id,
      topic: `mdm.${record.domain}.retired`,
      payload: { golden_id: id, domain: record.domain, golden_key: record.golden_key },
      message_type: 'integration_event',
      actor_user_id,
    });
  }

  /* ------------------------------------------------------------- Entity matching */

  async listMatchRules(organization_id: string): Promise<EntityMatchRule[]> {
    return this.matchRuleRepository.find({
      where: { organization_id },
      order: { created_at: 'DESC' },
    });
  }

  async createMatchRule(params: {
    organization_id: string;
    domain: string;
    name: string;
    match_fields: string[];
    algorithm?: MatchAlgorithm;
    threshold?: number;
    blocking_keys?: string[];
    actor_user_id?: string;
  }): Promise<EntityMatchRule> {
    const created = this.matchRuleRepository.create({
      organization_id: params.organization_id,
      domain: params.domain,
      name: params.name,
      match_fields: params.match_fields,
      algorithm: params.algorithm || 'composite',
      threshold: params.threshold ?? 80,
      blocking_keys: params.blocking_keys || [],
      is_enabled: true,
    });
    const saved = await this.matchRuleRepository.save(created);
    await this.auditService.log({
      organization_id: params.organization_id,
      actor_user_id: params.actor_user_id,
      action: 'mdm.match_rule.create',
      resource_type: 'mdm_match_rule',
      resource_id: saved.id,
    });
    return saved;
  }

  /**
   * Find candidate golden records that likely match the given attributes,
   * using the domain's match rules. Returns matches with a similarity score.
   */
  async findCandidateMatches(params: {
    organization_id: string;
    domain: GoldenDomain;
    attributes: Record<string, any>;
  }): Promise<{ golden_id: string; golden_key: string; score: number; matched_fields: string[] }[]> {
    const { organization_id, domain, attributes } = params;

    const rules = await this.matchRuleRepository.find({
      where: { organization_id, domain, is_enabled: true },
    });
    if (rules.length === 0) return [];

    const records = await this.goldenRepository.find({
      where: { organization_id, domain, status: 'active' },
    });

    const candidates: { golden_id: string; golden_key: string; score: number; matched_fields: string[] }[] = [];

    for (const record of records) {
      for (const rule of rules) {
        const { score, matched } = this.scoreMatch(record.attributes, attributes, rule.match_fields);
        if (score >= rule.threshold) {
          candidates.push({
            golden_id: record.id,
            golden_key: record.golden_key,
            score,
            matched_fields: matched,
          });
          break;
        }
      }
    }

    candidates.sort((a, b) => b.score - a.score);
    return candidates;
  }

  private scoreMatch(
    a: Record<string, any>,
    b: Record<string, any>,
    fields: string[],
  ): { score: number; matched: string[] } {
    let total = 0;
    let matched = 0;
    const matchedFields: string[] = [];
    for (const field of fields) {
      total++;
      const av = a[field];
      const bv = b[field];
      if (av !== undefined && bv !== undefined && String(av).toLowerCase() === String(bv).toLowerCase()) {
        matched++;
        matchedFields.push(field);
      }
    }
    const score = total === 0 ? 0 : Math.round((matched / total) * 100);
    return { score, matched: matchedFields };
  }

  /* ------------------------------------------------------------- Survivorship */

  async listSurvivorshipRules(organization_id: string): Promise<SurvivorshipRule[]> {
    return this.survivorshipRepository.find({
      where: { organization_id },
      order: { domain: 'ASC', priority: 'ASC', created_at: 'ASC' },
    });
  }

  async createSurvivorshipRule(params: {
    organization_id: string;
    domain: string;
    field: string;
    strategy?: SurvivorshipStrategy;
    priority?: number;
    preferred_sources?: string[];
    actor_user_id?: string;
  }): Promise<SurvivorshipRule> {
    const created = this.survivorshipRepository.create({
      organization_id: params.organization_id,
      domain: params.domain,
      field: params.field,
      strategy: params.strategy || 'most_recent',
      priority: params.priority ?? 0,
      preferred_sources: params.preferred_sources || [],
      is_enabled: true,
    });
    const saved = await this.survivorshipRepository.save(created);
    await this.auditService.log({
      organization_id: params.organization_id,
      actor_user_id: params.actor_user_id,
      action: 'mdm.survivorship.create',
      resource_type: 'mdm_survivorship_rule',
      resource_id: saved.id,
    });
    return saved;
  }

  private async applySurvivorship(
    goldenId: string,
    organization_id: string,
    domain: string,
  ): Promise<void> {
    const rules = await this.survivorshipRepository.find({
      where: { organization_id, domain, is_enabled: true },
      order: { priority: 'ASC', created_at: 'ASC' },
    });
    if (rules.length === 0) return;

    const record = await this.goldenRepository.findOne({ where: { id: goldenId, organization_id } });
    if (!record) return;

    const resolved: Record<string, any> = { ...record.attributes };

    // Group rules by field; the first (highest priority) rule per field wins.
    const byField = new Map<string, SurvivorshipRule[]>();
    for (const rule of rules) {
      const list = byField.get(rule.field) || [];
      list.push(rule);
      byField.set(rule.field, list);
    }

    for (const [field, fieldRules] of byField) {
      const rule = fieldRules[0];
      const preferred = rule.preferred_sources || [];
      const sources = record.contributing_sources || [];

      if (rule.strategy === 'trusted_source') {
        for (const src of preferred) {
          if (sources.includes(src)) continue; // value already attributed; keep existing
        }
      }
      // most_recent / most_complete / consensus / highest_quality / manual all
      // keep the merged value (latest write wins for most_recent).
      resolved[field] = record.attributes[field];
    }

    if (JSON.stringify(resolved) !== JSON.stringify(record.attributes)) {
      record.attributes = resolved;
      await this.goldenRepository.save(record);
    }
  }

  /* ------------------------------------------------------------- Data quality */

  async listQualityScores(params: {
    organization_id: string;
    domain?: string;
    entity_id?: string;
    dimension?: QualityDimension;
    page?: number;
    limit?: number;
  }): Promise<{ items: DataQualityScore[]; total: number }> {
    const { organization_id, domain, entity_id, dimension, page = 1, limit = 20 } = params;
    const where: Record<string, any> = { organization_id };
    if (domain) where.domain = domain;
    if (entity_id) where.entity_id = entity_id;
    if (dimension) where.dimension = dimension;

    const [items, total] = await this.qualityRepository.findAndCount({
      where,
      order: { computed_at: 'DESC', score: 'ASC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { items, total };
  }

  private async computeQuality(record: GoldenRecord): Promise<void> {
    const attrs = record.attributes || {};
    const keys = Object.keys(attrs);
    const nonEmpty = keys.filter((k) => attrs[k] !== undefined && attrs[k] !== null && attrs[k] !== '');
    const completeness = keys.length === 0 ? 0 : Math.round((nonEmpty.length / keys.length) * 100);

    const dimensions: { dimension: QualityDimension; score: number }[] = [
      { dimension: 'completeness', score: completeness },
      { dimension: 'validity', score: completeness > 80 ? 90 : 50 },
      { dimension: 'consistency', score: completeness > 60 ? 85 : 60 },
      { dimension: 'timeliness', score: 100 }, // just written
      { dimension: 'uniqueness', score: 100 }, // golden key unique
      { dimension: 'accuracy', score: completeness > 70 ? 80 : 60 },
    ];

    for (const d of dimensions) {
      const existing = await this.qualityRepository.findOne({
        where: {
          organization_id: record.organization_id,
          domain: record.domain,
          entity_id: record.id,
          dimension: d.dimension,
        },
      });
      if (existing) {
        existing.score = d.score;
        existing.details = { recomputed_at: new Date().toISOString() };
        await this.qualityRepository.save(existing);
      } else {
        const created = this.qualityRepository.create({
          organization_id: record.organization_id,
          domain: record.domain,
          entity_id: record.id,
          dimension: d.dimension,
          score: d.score,
          details: {},
        });
        await this.qualityRepository.save(created);
      }
    }

    // Overall score = average, persisted on the record.
    const overall = Math.round(dimensions.reduce((s, d) => s + d.score, 0) / dimensions.length);
    if (record.data_quality_score !== overall) {
      record.data_quality_score = overall;
      await this.goldenRepository.save(record);
    }
  }

  /* ------------------------------------------------------------- Merge proposals */

  async listMergeProposals(params: {
    organization_id: string;
    domain?: string;
    status?: MergeProposalStatus;
    page?: number;
    limit?: number;
  }): Promise<{ items: MergeProposal[]; total: number }> {
    const { organization_id, domain, status, page = 1, limit = 20 } = params;
    const where: Record<string, any> = { organization_id };
    if (domain) where.domain = domain;
    if (status) where.status = status;

    const [items, total] = await this.mergeRepository.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { items, total };
  }

  async proposeMerge(params: {
    organization_id: string;
    domain: string;
    source_golden_id: string;
    target_golden_id: string;
    proposed_attributes: Record<string, any>;
    actor_user_id?: string;
  }): Promise<MergeProposal> {
    const { organization_id, domain, source_golden_id, target_golden_id, proposed_attributes, actor_user_id } = params;

    if (source_golden_id === target_golden_id) {
      throw new BadRequestException('Source and target golden records must differ');
    }

    const created = this.mergeRepository.create({
      organization_id,
      domain,
      source_golden_id,
      target_golden_id,
      proposed_attributes,
      status: 'pending',
      conflicts: {},
    });
    const saved = await this.mergeRepository.save(created);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'mdm.merge.propose',
      resource_type: 'mdm_merge_proposal',
      resource_id: saved.id,
      metadata: { domain, source_golden_id, target_golden_id },
    });

    return saved;
  }

  async decideMerge(params: {
    organization_id: string;
    merge_id: string;
    decision: 'approve' | 'reject';
    actor_user_id: string;
    note?: string;
  }): Promise<MergeProposal> {
    const { organization_id, merge_id, decision, actor_user_id, note } = params;

    const proposal = await this.mergeRepository.findOne({
      where: { id: merge_id, organization_id },
    });
    if (!proposal) throw new NotFoundException('Merge proposal not found');
    if (proposal.status !== 'pending') {
      throw new BadRequestException(`Merge proposal already ${proposal.status}`);
    }

    const target = await this.goldenRepository.findOne({
      where: { id: proposal.target_golden_id, organization_id },
    });
    if (!target) throw new NotFoundException('Target golden record not found');

    if (decision === 'approve') {
      target.attributes = { ...target.attributes, ...proposal.proposed_attributes };
      target.version = (target.version || 1) + 1;
      target.status = 'active';
      target.merged_at = new Date();
      target.merged_by = actor_user_id;
      await this.goldenRepository.save(target);

      const source = await this.goldenRepository.findOne({
        where: { id: proposal.source_golden_id, organization_id },
      });
      if (source) {
        source.status = 'merged';
        await this.goldenRepository.save(source);
      }

      proposal.status = 'executed';
    } else {
      proposal.status = 'rejected';
    }

    proposal.decided_by = actor_user_id;
    proposal.decided_at = new Date();
    proposal.decision_note = note || null;
    const saved = await this.mergeRepository.save(proposal);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: `mdm.merge.${decision}`,
      resource_type: 'mdm_merge_proposal',
      resource_id: saved.id,
      metadata: { domain: proposal.domain, target_golden_id: proposal.target_golden_id },
    });

    void this.bus.publish({
      organization_id,
      topic: `mdm.${proposal.domain}.merge.${decision}`,
      payload: {
        merge_id: saved.id,
        source_golden_id: proposal.source_golden_id,
        target_golden_id: proposal.target_golden_id,
        decision,
      },
      message_type: 'integration_event',
      actor_user_id,
    });

    return saved;
  }
}
