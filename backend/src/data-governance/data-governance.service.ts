import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Product } from '../catalog/entities/product.entity';
import { CrmContact } from '../crm/entities/crm-contact.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';

import { AuditService } from '../audit/audit.service';
import {
  requireEnum,
  requireString,
} from '../utils/validation.util';
import { MERGE_PRECEDENCE, MergePrecedence } from './entities/governance-merge.entity';
import { CANDIDATE_STATUSES, CandidateStatus } from './entities/governance-duplicate-candidate.entity';
import { GovernanceAssessment } from './entities/governance-assessment.entity';
import { GovernanceDuplicateCandidate } from './entities/governance-duplicate-candidate.entity';
import { GovernanceRule } from './entities/governance-rule.entity';
import { GovernanceMerge } from './entities/governance-merge.entity';
import { GOVERNANCE_DOMAINS, isDomainKey, requireDomain, DomainDescriptor, DomainKey } from './governance-domains';
import { capExamples, computeQualityScore, GOVERNANCE_DIMENSIONS, isPresent, isSafePattern, normalizeKey, recordSimilarity, round, SEVERITY_WEIGHTS, ComparedField, RuleEvaluation } from './governance-math.util';

/** Bounded scan size. Keeps an assessment quick even on a large catalogue. */
const MAX_SCAN_RECORDS = 2000;
/** Maximum candidate pairs written by one detection run. */
const MAX_CANDIDATES_PER_RUN = 500;

interface Actor {
  id?: string;
  organization_id: string;
}

interface GovernanceRecord {
  id: string;
  label: string;
  /** Column name that identifies the tenant for this domain's table. */
  tenant_column: string;
  entity: any;
  /** `key -> value` for the governed fields. */
  values: Record<string, unknown>;
}

export interface DomainSummary {
  domain: DomainKey;
  label: string;
  description: string;
  record_label: string;
  fields: Array<{ key: string; label: string }>;
  latest_score: number | null;
  latest_grade: string | null;
  assessed_at: Date | null;
  open_duplicates: number;
  record_count: number;
}

/**
 * Master-data quality engine.
 *
 * Responsibilities:
 *  - read governed records out of the existing product/supplier/contact tables,
 *  - evaluate tenant-configurable completeness/validity/consistency/uniqueness rules,
 *  - surface near-duplicate pairs with an explanation of *why* they matched,
 *  - execute survivorship merges that keep an auditable before/after trail.
 *
 * Every operation is scoped by `organization_id`; nothing here crosses tenants.
 */
@Injectable()
export class DataGovernanceService {
  private readonly logger = new Logger(DataGovernanceService.name);

  constructor(
    @InjectRepository(GovernanceRule)
    private readonly ruleRepository: Repository<GovernanceRule>,
    @InjectRepository(GovernanceAssessment)
    private readonly assessmentRepository: Repository<GovernanceAssessment>,
    @InjectRepository(GovernanceDuplicateCandidate)
    private readonly candidateRepository: Repository<GovernanceDuplicateCandidate>,
    @InjectRepository(GovernanceMerge)
    private readonly mergeRepository: Repository<GovernanceMerge>,
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepository: Repository<SupplierProfile>,
    @InjectRepository(CrmContact)
    private readonly contactRepository: Repository<CrmContact>,
    private readonly auditService: AuditService,
  ) {}

  // ---------------------------------------------------------------- domains

  /** Domain descriptors enriched with the tenant's live records and rules. */
  async listDomains(organizationId: string): Promise<DomainSummary[]> {
    const summaries: DomainSummary[] = [];
    for (const descriptor of GOVERNANCE_DOMAINS) {
      const records = await this.loadRecords(organizationId, descriptor.domain);
      const latest = await this.assessmentRepository.findOne({
        where: { organization_id: organizationId, domain: descriptor.domain },
        order: { created_at: 'DESC' },
      });
      const openDuplicates = await this.candidateRepository.count({
        where: { organization_id: organizationId, domain: descriptor.domain, status: 'open' },
      });
      summaries.push({
        domain: descriptor.domain,
        label: descriptor.label,
        description: descriptor.description,
        record_label: descriptor.record_label,
        fields: descriptor.fields.map((field) => ({ key: field.key, label: field.label })),
        latest_score: latest ? Number(latest.score) : null,
        latest_grade: latest ? latest.grade : null,
        assessed_at: latest ? latest.created_at : null,
        open_duplicates: openDuplicates,
        record_count: records.length,
      });
    }
    return summaries;
  }

  /** Governance KPIs for the workspace overview cards. */
  async summarize(organizationId: string): Promise<Record<string, unknown>> {
    const domains = await this.listDomains(organizationId);
    const scored = domains.filter((domain) => domain.latest_score !== null);
    const averageScore =
      scored.length === 0
        ? null
        : round(
            scored.reduce((total, domain) => total + Number(domain.latest_score), 0) / scored.length,
            1,
          );
    const openCandidates = await this.candidateRepository.count({
      where: { organization_id: organizationId, status: 'open' },
    });
    const confirmedCandidates = await this.candidateRepository.count({
      where: { organization_id: organizationId, status: 'confirmed' },
    });
    const mergedCandidates = await this.candidateRepository.count({
      where: { organization_id: organizationId, status: 'merged' },
    });
    const mergesExecuted = await this.mergeRepository.count({
      where: { organization_id: organizationId },
    });
    const latestAssessments = await this.assessmentRepository.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
    const totalCost = latestAssessments.reduce(
      (total, assessment) => total + Number(assessment.total_cost || 0),
      0,
    );

    return {
      average_score: averageScore,
      grade: averageScore === null ? null : this.gradeForValue(averageScore),
      open_candidates: openCandidates,
      duplicate_candidates: {
        open: openCandidates,
        confirmed: confirmedCandidates,
        merged: mergedCandidates,
      },
      total_cost: round(totalCost, 1),
      golden_records: mergesExecuted,
      merges_executed: mergesExecuted,
      domains_governed: domains.length,
      domains_assessed: scored.length,
    };
  }

  private gradeForValue(score: number): string {
    if (score >= 90) return 'A';
    if (score >= 80) return 'B';
    if (score >= 70) return 'C';
    if (score >= 60) return 'D';
    return 'F';
  }

  // ------------------------------------------------------------------ rules

  /** Rules configured for a domain; default rules are created on first read. */
  async listRules(organizationId: string, domain: string): Promise<GovernanceRule[]> {
    const descriptor = requireDomain(domain);
    await this.ensureDefaultRules(organizationId, descriptor);
    return this.ruleRepository.find({
      where: { organization_id: organizationId, domain: descriptor.domain },
      order: { field_key: 'ASC', dimension: 'ASC' },
    });
  }

  async createRule(
    actor: Actor,
    body: Record<string, unknown>,
  ): Promise<GovernanceRule> {
    const domain = requireDomain(body?.domain);
    const field = domain.fields.find((entry) => entry.key === body?.field_key);
    if (!field) {
      throw new BadRequestException(
        `field_key must be one of: ${domain.fields.map((entry) => entry.key).join(', ')}`,
      );
    }
    const dimension = requireEnum(
      body?.dimension,
      'dimension',
      GOVERNANCE_DIMENSIONS,
    );
    const severity = requireEnum(body?.severity, 'severity', ['low', 'medium', 'high', 'critical']);
    const weight = Number(body?.weight ?? 5);
    if (!Number.isFinite(weight) || weight <= 0 || weight > 100) {
      throw new BadRequestException('weight must be between 1 and 100');
    }
    const minLength = Number(body?.min_length ?? 0);
    const maxLength = Number(body?.max_length ?? 0);
    if (!Number.isInteger(minLength) || minLength < 0 || minLength > 500) {
      throw new BadRequestException('min_length must be an integer between 0 and 500');
    }
    if (!Number.isInteger(maxLength) || maxLength < 0 || maxLength > 500) {
      throw new BadRequestException('max_length must be an integer between 0 and 500');
    }
    if (minLength > 0 && maxLength > 0 && minLength > maxLength) {
      throw new BadRequestException('min_length cannot exceed max_length');
    }
    const pattern = this.readPattern(body?.pattern);

    const rule = this.ruleRepository.create({
      organization_id: actor.organization_id,
      domain: domain.domain,
      field_key: body?.field_key as string,
      dimension,
      severity,
      weight: Math.trunc(weight),
      min_length: Math.trunc(minLength),
      max_length: Math.trunc(maxLength),
      pattern,
      description: requireString(body?.description, 'description', { max: 500 }) ?? '',
      is_active: body?.is_active === undefined ? true : Boolean(body?.is_active),
      created_by: actor.id ?? null,
    });
    const saved = await this.ruleRepository.save(rule);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'governance.rule_created',
      resource_type: 'governance_rule',
      resource_id: saved.id,
      metadata: { domain: domain.domain, field_key: saved.field_key, dimension },
    });
    return saved;
  }

  /** Toggle a rule on/off. Rules are never hard-deleted on pause. */
  async setRuleActive(
    actor: Actor,
    ruleId: string,
    isActive: boolean,
  ): Promise<GovernanceRule> {
    const rule = await this.ruleRepository.findOne({
      where: { id: ruleId, organization_id: actor.organization_id },
    });
    if (!rule) throw new NotFoundException('Quality rule not found');
    rule.is_active = Boolean(isActive);
    const saved = await this.ruleRepository.save(rule);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'governance.rule_updated',
      resource_type: 'governance_rule',
      resource_id: saved.id,
      metadata: { is_active: saved.is_active },
    });
    return saved;
  }

  async deleteRule(actor: Actor, ruleId: string): Promise<{ deleted: true }> {
    const rule = await this.ruleRepository.findOne({
      where: { id: ruleId, organization_id: actor.organization_id },
    });
    if (!rule) throw new NotFoundException('Quality rule not found');
    await this.ruleRepository.remove(rule);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'governance.rule_deleted',
      resource_type: 'governance_rule',
      resource_id: rule.id,
      metadata: { domain: rule.domain, field_key: rule.field_key, dimension: rule.dimension },
    });
    return { deleted: true };
  }

  private readPattern(value: unknown): string | null {
    if (value === undefined || value === null || String(value).trim() === '') return null;
    const pattern = String(value).trim();
    if (!isSafePattern(pattern)) {
      throw new BadRequestException('pattern must be a valid regular expression');
    }
    return pattern;
  }

  // ------------------------------------------------------------ assessments

  async listAssessments(
    organizationId: string,
    domain: string,
    limit = 20,
  ): Promise<GovernanceAssessment[]> {
    requireDomain(domain);
    return this.assessmentRepository.find({
      where: { organization_id: organizationId, domain },
      order: { created_at: 'DESC' },
      take: Math.min(Math.max(Math.trunc(limit) || 20, 1), 100),
    });
  }

  /**
   * Run a quality assessment for one domain and persist the snapshot.
   *
   * The run is intentionally synchronous and bounded: it scans at most
   * `MAX_SCAN_RECORDS` records so a single click can never monopolise the API.
   */
  async runAssessment(
    actor: Actor,
    domain: string,
  ): Promise<GovernanceAssessment & { records_passed: number }> {
    const descriptor = requireDomain(domain);
    const organizationId = actor.organization_id;
    await this.ensureDefaultRules(organizationId, descriptor);
    const rules = await this.ruleRepository.find({
      where: { organization_id: organizationId, domain: descriptor.domain, is_active: true },
    });
    const records = await this.loadRecords(organizationId, descriptor.domain);

    const evaluations: RuleEvaluation[] = [];
    const ruleResults: Array<Record<string, unknown>> = [];
    const issueCountPerRecord = new Map<string, number>();
    const valueFrequency = this.buildFrequencyIndex(records, rules);

    for (const rule of rules) {
      const failures: string[] = [];
      const examples: string[] = [];
      for (const record of records) {
        if (!this.evaluateRule(record, rule, valueFrequency, records.length)) {
          failures.push(record.id);
          issueCountPerRecord.set(record.id, (issueCountPerRecord.get(record.id) ?? 0) + 1);
          if (examples.length < 5) {
            examples.push(`${record.label}: ${this.describeFailure(record, rule)}`);
          }
        }
      }
      const capped = capExamples(examples);
      const evaluation: RuleEvaluation = {
        rule_id: rule.id,
        field_key: rule.field_key,
        dimension: rule.dimension,
        severity: rule.severity,
        weight: rule.weight,
        evaluated: records.length,
        passed: Math.max(records.length - failures.length, 0),
        failed: failures.length,
        examples: capped,
      };
      evaluations.push(evaluation);
      ruleResults.push({
        rule_id: rule.id,
        field_key: rule.field_key,
        dimension: rule.dimension,
        severity: rule.severity,
        weight: rule.weight,
        passed: evaluation.passed,
        failed: failures.length,
        failure_rate: records.length === 0 ? 0 : round(failures.length / records.length, 4),
        examples: capped,
      });
    }

    const recordsPassed = records.filter((record) => !issueCountPerRecord.has(record.id)).length;
    const result = computeQualityScore(evaluations, {
      records_evaluated: records.length,
      records_passed: recordsPassed,
    });

    const assessment = this.assessmentRepository.create({
      organization_id: organizationId,
      domain: descriptor.domain,
      score: result.score,
      grade: result.grade,
      records_evaluated: result.records_evaluated,
      records_passed: result.records_passed,
      total_issues: result.total_issues,
      total_cost: result.total_cost,
      dimension_scores: result.dimension_scores,
      rule_results: ruleResults,
      created_by: actor.id ?? null,
    });
    const saved = await this.assessmentRepository.save(assessment);
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actor.id,
      action: 'governance.assessment_run',
      resource_type: 'governance_assessment',
      resource_id: saved.id,
      metadata: {
        domain: descriptor.domain,
        score: result.score,
        grade: result.grade,
        records_evaluated: result.records_evaluated,
        total_issues: result.total_issues,
      },
    });

    return {
      ...saved,
      records_passed: result.records_passed,
    } as GovernanceAssessment & { records_passed: number };
  }

  // -------------------------------------------------------------- duplicates

  async listCandidates(
    organizationId: string,
    domain: string,
    limit = 50,
  ): Promise<GovernanceDuplicateCandidate[]> {
    requireDomain(domain);
    return this.candidateRepository.find({
      where: { organization_id: organizationId, domain },
      order: { created_at: 'DESC' },
      take: Math.min(Math.max(Math.trunc(limit) || 50, 1), 200),
    });
  }

  /**
   * Detect near-duplicate records for a domain.
   *
   * Comparison is pairwise over the governed match fields; pairs that clear the
   * threshold and are not already recorded (or already dismissed/merged) become
   * `open` candidates. Existing `open` or `confirmed` pairs are refreshed with
   * the latest similarity so the list never goes stale.
   */
  async detectDuplicates(
    actor: Actor,
    domain: string,
    threshold = 0.8,
  ): Promise<{ detected: number; scanned: number }> {
    const descriptor = requireDomain(domain);
    const organizationId = actor.organization_id;
    if (!Number.isFinite(threshold) || threshold <= 0 || threshold > 1) {
      throw new BadRequestException('threshold must be between 0 and 1');
    }
    const records = await this.loadRecords(organizationId, descriptor.domain);
    const comparedFields = this.comparedFields(descriptor);
    const existing = await this.candidateRepository.find({
      where: { organization_id: organizationId, domain: descriptor.domain },
    });
    const existingByPair = new Map<string, GovernanceDuplicateCandidate>();
    for (const candidate of existing) {
      existingByPair.set(this.pairKey(candidate.record_a_id, candidate.record_b_id), candidate);
    }

    let detected = 0;
    let written = 0;

    for (let i = 0; i < records.length && written < MAX_CANDIDATES_PER_RUN; i += 1) {
      for (let j = i + 1; j < records.length && written < MAX_CANDIDATES_PER_RUN; j += 1) {
        const left = records[i];
        const right = records[j];
        const pairKey = this.pairKey(left.id, right.id);
        const outcome = recordSimilarity(left.values, right.values, comparedFields);
        if (outcome.score < threshold) continue;
        if (outcome.reasons.length === 0) continue;

        const known = existingByPair.get(pairKey);
        if (known) {
          if (known.status === 'open' || known.status === 'confirmed') {
            // Refresh the score/explanation without dropping operator state.
            known.similarity_score = outcome.score;
            known.reasons = outcome.reasons;
            known.record_a_label = left.label;
            known.record_b_label = right.label;
            await this.candidateRepository.save(known);
            written += 1;
          }
          continue;
        }

        const candidate = this.candidateRepository.create({
          organization_id: organizationId,
          domain: descriptor.domain,
          record_a_id: left.id,
          record_a_label: left.label,
          record_b_id: right.id,
          record_b_label: right.label,
          similarity_score: outcome.score,
          reasons: outcome.reasons,
          status: 'open',
        });
        const savedCandidate = await this.candidateRepository.save(candidate);
        existingByPair.set(pairKey, savedCandidate);
        detected += 1;
        written += 1;
      }
    }

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actor.id,
      action: 'governance.duplicate_detection',
      resource_type: 'governance_duplicate_candidate',
      resource_id: descriptor.domain,
      metadata: {
        domain: descriptor.domain,
        threshold,
        scanned: records.length,
        detected,
      },
    });

    return { detected, scanned: records.length };
  }

  /** Confirm or dismiss a duplicate candidate. */
  async resolveCandidate(
    actor: Actor,
    candidateId: string,
    decision: 'confirm' | 'dismiss',
  ): Promise<GovernanceDuplicateCandidate> {
    const candidate = await this.candidateRepository.findOne({
      where: { id: candidateId, organization_id: actor.organization_id },
    });
    if (!candidate) throw new NotFoundException('Duplicate candidate not found');
    if (candidate.status === 'merged') {
      throw new BadRequestException('A merged candidate can no longer be resolved');
    }
    const nextStatus = decision === 'confirm' ? 'confirmed' : 'dismissed';
    if (candidate.status === nextStatus) {
      return candidate;
    }
    candidate.status = nextStatus;
    candidate.resolved_at = new Date();
    candidate.resolved_by = actor.id ?? null;
    const saved = await this.candidateRepository.save(candidate);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'governance.duplicate_resolved',
      resource_type: 'governance_duplicate_candidate',
      resource_id: saved.id,
      metadata: { decision, domain: saved.domain },
    });
    return saved;
  }

  // ----------------------------------------------------------------- merges

  /**
   * Apply survivorship between two records and write an auditable merge record.
   *
   * The golden record keeps its identity (id, tenant, primary key) and receives
   * the winning field values. The losing record is left in place because order
   * and procurement history references it; the full before/after snapshot is
   * stored so the change is reversible manually.
   */
  async mergeRecords(
    actor: Actor,
    body: Record<string, unknown>,
  ): Promise<GovernanceMerge & { fields_changed: number }> {
    const domain = requireDomain(body?.domain);
    const organizationId = actor.organization_id;
    const primaryRecordId = requireString(body?.primary_record_id, 'primary_record_id', {
      required: true,
    }) as string;
    const mergedRecordId = requireString(body?.merged_record_id, 'merged_record_id', {
      required: true,
    }) as string;
    if (primaryRecordId === mergedRecordId) {
      throw new BadRequestException('primary_record_id and merged_record_id must differ');
    }
    const precedence = requireEnum(body?.precedence, 'precedence', MERGE_PRECEDENCE);

    const records = await this.loadRecords(organizationId, domain.domain);
    const primary = records.find((record) => record.id === primaryRecordId);
    const secondary = records.find((record) => record.id === mergedRecordId);
    if (!primary || !secondary) {
      throw new BadRequestException(
        'Both records must belong to this organization and the selected domain',
      );
    }

    const changes: Array<{ field: string; before: unknown; after: unknown }> = [];
    const writableFields = domain.fields.map((field) => field.key);
    for (const fieldKey of writableFields) {
      const before = primary.entity?.[fieldKey];
      const chosen = this.applySurvivorship(
        primary.entity?.[fieldKey],
        secondary.entity?.[fieldKey],
        precedence,
      );
      if (chosen === undefined) continue;
      if (normalizeKey(chosen) === normalizeKey(before)) continue;
      primary.entity[fieldKey] = chosen;
      changes.push({ field: fieldKey, before: before ?? null, after: chosen ?? null });
    }

    if (changes.length > 0) {
      await this.repositoryFor(domain.domain).save(primary.entity);
    }

    const candidateId = body?.candidate_id ? String(body.candidate_id) : null;
    const merge = this.mergeRepository.create({
      organization_id: organizationId,
      domain: domain.domain,
      primary_record_id: primaryRecordId,
      merged_record_id: mergedRecordId,
      precedence,
      fields_changed: changes.length,
      changes,
      candidate_id: candidateId,
      notes: requireString(body?.notes, 'notes', { max: 1000 }) ?? '',
      created_by: actor.id ?? null,
    });
    const saved = await this.mergeRepository.save(merge);

    if (candidateId) {
      const candidate = await this.candidateRepository.findOne({
        where: { id: candidateId, organization_id: organizationId },
      });
      if (candidate) {
        candidate.status = 'merged';
        candidate.resolved_at = new Date();
        candidate.resolved_by = actor.id ?? null;
        await this.candidateRepository.save(candidate);
      }
    }

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actor.id,
      action: 'governance.merge_executed',
      resource_type: 'governance_merge',
      resource_id: saved.id,
      metadata: {
        domain: domain.domain,
        primary_record_id: primaryRecordId,
        merged_record_id: mergedRecordId,
        precedence,
        fields_changed: changes.length,
      },
    });

    return {
      ...saved,
      fields_changed: changes.length,
    } as GovernanceMerge & { fields_changed: number };
  }

  async listMerges(organizationId: string, domain?: string): Promise<GovernanceMerge[]> {
    if (domain) requireDomain(domain);
    return this.mergeRepository.find({
      where: domain ? { organization_id: organizationId, domain } : { organization_id: organizationId },
      order: { created_at: 'DESC' },
      take: 100,
    });
  }

  // ------------------------------------------------------------- internals

  private applySurvivorship(primaryValue: unknown, secondaryValue: unknown, precedence: MergePrecedence): unknown {
    const primaryPresent = isPresent(primaryValue);
    const secondaryPresent = isPresent(secondaryValue);
    if (precedence === 'prefer_secondary') {
      return secondaryPresent ? secondaryValue : primaryPresent ? primaryValue : undefined;
    }
    if (precedence === 'richest') {
      if (!primaryPresent && !secondaryPresent) return undefined;
      if (!primaryPresent) return secondaryValue;
      if (!secondaryPresent) return primaryValue;
      return this.richness(secondaryValue) > this.richness(primaryValue) ? secondaryValue : primaryValue;
    }
    // prefer_primary
    return primaryPresent ? primaryValue : secondaryPresent ? secondaryValue : undefined;
  }

  /** Heuristic "how much information does this value carry?". */
  private richness(value: unknown): number {
    if (Array.isArray(value)) return value.length * 10 + value.join('').length;
    if (value && typeof value === 'object') return Object.keys(value).length * 10 + JSON.stringify(value).length;
    return String(value ?? '').length;
  }

  private pairKey(a: string, b: string): string {
    return [a, b].sort().join('|');
  }

  private comparedFields(descriptor: DomainDescriptor): ComparedField[] {
    return descriptor.fields.map((field) => ({
      key: field.key,
      label: field.label,
      weight: field.match_weight,
      kind: field.match_kind,
    }));
  }

  private repositoryFor(domain: DomainKey): Repository<any> {
    if (domain === 'product') return this.productRepository;
    if (domain === 'supplier') return this.supplierRepository;
    return this.contactRepository;
  }

  /**
   * Load the governed records for a domain.
   *
   * Column names differ per table (`organization_id` vs `org_id`), so each
   * domain declares its tenant column. The read is bounded and ordered so the
   * result set is deterministic across runs.
   */
  private async loadRecords(organizationId: string, domain: DomainKey): Promise<GovernanceRecord[]> {
    const descriptor = requireDomain(domain);
    const repository = this.repositoryFor(domain);
    const tenantColumn = domain === 'supplier' ? 'org_id' : 'organization_id';

    let rows: any[] = [];
    try {
      rows = await repository.find({
        where: { [tenantColumn]: organizationId },
        order: { created_at: 'DESC' },
        take: MAX_SCAN_RECORDS,
      });
    } catch (error: any) {
      // A tenant with no columns of that name (fresh database, partial
      // migration) should produce an empty domain rather than a 500.
      this.logger.warn(
        `Governance scan for "${domain}" fell back to an empty result set: ${error?.message ?? error}`,
      );
      rows = [];
    }

    return rows.map((row) => {
      const values: Record<string, unknown> = {};
      for (const field of descriptor.fields) {
        values[field.key] = row?.[field.key];
      }
      return {
        id: String(row.id),
        label: this.recordLabel(descriptor, row),
        tenant_column: tenantColumn,
        entity: row,
        values,
      };
    });
  }

  private recordLabel(descriptor: DomainDescriptor, row: any): string {
    const primary = descriptor.fields.find((field) => field.match_weight >= 6);
    const fallback = descriptor.fields.find((field) => field.key === 'name');
    const field = primary ?? fallback ?? descriptor.fields[0];
    const value = row?.[field?.key];
    const text = isPresent(value) ? String(value) : '';
    return text.length > 0 ? text.slice(0, 500) : `#${String(row?.id ?? '').slice(0, 8)}`;
  }

  /** Frequency index used by uniqueness rules. */
  private buildFrequencyIndex(
    records: readonly GovernanceRecord[],
    rules: readonly GovernanceRule[],
  ): Map<string, Map<string, number>> {
    const needed = new Set(
      rules.filter((rule) => rule.dimension === 'uniqueness').map((rule) => rule.field_key),
    );
    const index = new Map<string, Map<string, number>>();
    if (needed.size === 0) return index;
    for (const record of records) {
      for (const fieldKey of needed) {
        const value = normalizeKey(record.values[fieldKey]);
        if (!value) continue;
        const bucket = index.get(fieldKey) ?? new Map<string, number>();
        bucket.set(value, (bucket.get(value) ?? 0) + 1);
        index.set(fieldKey, bucket);
      }
    }
    return index;
  }

  private evaluateRule(
    record: GovernanceRecord,
    rule: GovernanceRule,
    frequency: Map<string, Map<string, number>>,
    totalRecords: number,
  ): boolean {
    const raw = record.values[rule.field_key];
    const text = typeof raw === 'string' ? raw.trim() : raw;

    if (rule.dimension === 'uniqueness') {
      if (!isPresent(raw)) return true; // emptiness is reported by a completeness rule
      const bucket = frequency.get(rule.field_key);
      const occurrences = bucket?.get(normalizeKey(raw)) ?? 1;
      if (occurrences <= 1) return true;
      // A shared value is only a defect when more than one record exists at all:
      // a single-row table cannot violate uniqueness.
      return totalRecords <= 1 || occurrences === 1;
    }

    if (!isPresent(raw)) return false;

    if (rule.min_length > 0 && String(text ?? '').length < rule.min_length) return false;
    if (rule.max_length > 0 && String(text ?? '').length > rule.max_length) return false;

    if (rule.dimension === 'validity' && rule.pattern) {
      const regex = new RegExp(rule.pattern, 'i');
      if (!regex.test(String(text))) return false;
    }

    if (rule.dimension === 'consistency' && rule.pattern) {
      const regex = new RegExp(rule.pattern);
      // Case-sensitive on purpose: `IN` is a valid ISO country code, `in` is not.
      if (!regex.test(String(text))) return false;
    }

    return true;
  }

  private describeFailure(record: GovernanceRecord, rule: GovernanceRule): string {
    const value = record.values[rule.field_key];
    if (rule.dimension === 'uniqueness') return `duplicate value "${String(value)}"`;
    if (!isPresent(value)) return 'missing value';
    if (rule.min_length > 0 && String(value).length < rule.min_length) {
      return `"${String(value)}" is shorter than ${rule.min_length} characters`;
    }
    if (rule.max_length > 0 && String(value).length > rule.max_length) {
      return `"${String(value)}" is longer than ${rule.max_length} characters`;
    }
    if (rule.pattern) return `"${String(value)}" does not match ${rule.pattern}`;
    return `"${String(value)}" failed the ${rule.dimension} check`;
  }

  /**
   * Seed the domain's default rules — but only once.
   *
   * Defaults are a starting point for a tenant that has never curated the
   * domain. As soon as *any* rule row exists the curated set wins, so a rule the
   * tenant deletes is never silently re-added; otherwise "delete" would appear
   * not to work. Insertion is row-by-row so a concurrently created rule (the
   * unique index rejects it) cannot abort the whole batch.
   */
  private async ensureDefaultRules(
    organizationId: string,
    descriptor: DomainDescriptor,
  ): Promise<void> {
    const existing = await this.ruleRepository.find({
      where: { organization_id: organizationId, domain: descriptor.domain },
    });
    if (existing.length > 0) return;

    for (const field of descriptor.fields) {
      // A field may be compared for duplicates without shipping any rule.
      for (const rule of field.default_rules ?? []) {
        try {
          await this.ruleRepository.save(
            this.ruleRepository.create({
              organization_id: organizationId,
              domain: descriptor.domain,
              field_key: field.key,
              dimension: rule.dimension,
              severity: rule.severity,
              weight: rule.weight,
              pattern: rule.pattern ?? null,
              description: rule.description,
              is_active: true,
            }),
          );
        } catch (error: any) {
          this.logger.debug(
            `Skipped default rule ${field.key}/${rule.dimension}: ${error?.message ?? error}`,
          );
        }
      }
    }
  }
}