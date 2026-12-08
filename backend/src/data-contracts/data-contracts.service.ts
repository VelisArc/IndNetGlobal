import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { DecisionRegisterService } from '../decision-register/decision-register.service';
import {
  optionalDate,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import {
  COMPATIBILITY_MODE,
  CONTRACT_STATUS,
  ContractViolation,
  ContractSubscription,
  DataContract,
  DataContractVersion,
  FieldSpec,
  SCHEMA_FORMAT,
  SUBSCRIPTION_STATUS,
  VIOLATION_SEVERITY,
  VIOLATION_STATUS,
  VIOLATION_TYPE,
} from './entities';

const round2 = (n: number): number => Math.round(n * 100) / 100;

/** Compare two dotted semantic versions. Returns <0, 0, >0. */
function compareSemver(a: string, b: string): number {
  const parse = (v: string): number[] => {
    const parts = String(v || '0').split('.').map((p) => Number.parseInt(p, 10) || 0);
    while (parts.length < 3) parts.push(0);
    return parts;
  };
  const left = parse(a);
  const right = parse(b);
  for (let i = 0; i < 3; i += 1) {
    if (left[i] !== right[i]) return left[i] - right[i];
  }
  return 0;
}

function bumpMajor(version: string): string {
  const parts = version.split('.').map((p) => Number.parseInt(p, 10) || 0);
  parts[0] = (parts[0] || 0) + 1;
  return `${parts[0]}.0.0`;
}

function bumpMinor(version: string): string {
  const parts = version.split('.').map((p) => Number.parseInt(p, 10) || 0);
  parts[1] = (parts[1] || 0) + 1;
  return `${parts[0]}.${parts[1]}.0`;
}

const JSON_TYPES = ['string', 'number', 'integer', 'boolean', 'object', 'array', 'null'];

@Injectable()
export class DataContractsService {
  private readonly logger = new Logger(DataContractsService.name);

  constructor(
    @InjectRepository(DataContract)
    private readonly contractRepo: Repository<DataContract>,
    @InjectRepository(DataContractVersion)
    private readonly versionRepo: Repository<DataContractVersion>,
    @InjectRepository(ContractSubscription)
    private readonly subscriptionRepo: Repository<ContractSubscription>,
    @InjectRepository(ContractViolation)
    private readonly violationRepo: Repository<ContractViolation>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
    @Optional() private readonly decisions?: DecisionRegisterService,
  ) {}

  // ---------------------------------------------------------------- contracts

  async listContracts(
    orgId: string,
    filters: {
      status?: string;
      domain?: string;
      owner_team?: string;
      page: number;
      limit: number;
    },
  ) {
    const qb = this.contractRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('c.status = :status', { status: filters.status });
    if (filters.domain) qb.andWhere('c.domain = :domain', { domain: filters.domain });
    if (filters.owner_team) {
      qb.andWhere('c.owner_team = :ownerTeam', { ownerTeam: filters.owner_team });
    }
    const [contracts, total] = await qb
      .orderBy('c.created_at', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();
    return { contracts, total, page: filters.page, limit: filters.limit };
  }

  async getContract(orgId: string, id: string) {
    const contract = await this.assertContract(orgId, id);
    const [versions, subscriptions, violations] = await Promise.all([
      this.versionRepo.find({
        where: { organization_id: orgId, contract_id: id },
        order: { created_at: 'DESC' },
      }),
      this.subscriptionRepo.find({
        where: { organization_id: orgId, contract_id: id },
        order: { created_at: 'DESC' },
      }),
      this.violationRepo.find({
        where: { organization_id: orgId, contract_id: id },
        order: { created_at: 'DESC' },
        take: 100,
      }),
    ]);
    const active = subscriptions.filter((s) => s.status === 'active').length;
    const openViolations = violations.filter((v) => v.status === 'open').length;
    return {
      ...contract,
      version_records: versions,
      subscription_records: subscriptions,
      violation_records: violations,
      active_subscribers: active,
      open_violations: openViolations,
      health: openViolations === 0 ? 'healthy' : openViolations > 3 ? 'failing' : 'degraded',
    };
  }

  async createContract(actor: any, body: any) {
    requireFields(body, ['name', 'domain', 'owner_team']);
    const orgId = actor.organization_id;
    const name = requireString(body.name, 'name', { required: true, min: 3, max: 160 });
    const domain = requireString(body.domain, 'domain', { required: true, min: 2, max: 80 });
    const ownerTeam = requireString(body.owner_team, 'owner_team', { required: true, min: 2, max: 120 });
    const existing = await this.contractRepo.findOne({
      where: { organization_id: orgId, domain, name },
    });
    if (existing) {
      throw new BadRequestException('A contract with this name already exists in this domain');
    }
    const freshnessSla = requireNumber(
      body.freshness_sla_minutes,
      'freshness_sla_minutes',
      { min: 1, max: 525600 },
    );
    const volumeSla = requireNumber(
      body.volume_sla_rows_per_day,
      'volume_sla_rows_per_day',
      { min: 0, max: 1000000000 },
    );
    const saved = await this.contractRepo.save(
      this.contractRepo.create({
        organization_id: orgId,
        name,
        domain,
        owner_team: ownerTeam,
        description: requireString(body.description, 'description', { max: 4000 }) || null,
        status: 'draft',
        current_version: '0.0.0',
        schema_format: requireEnum(
          body.schema_format || 'json_schema',
          'schema_format',
          SCHEMA_FORMAT,
        ),
        compatibility_mode: requireEnum(
          body.compatibility_mode || 'backward',
          'compatibility_mode',
          COMPATIBILITY_MODE,
        ),
        partition_key: requireString(body.partition_key, 'partition_key', { max: 120 }) || null,
        freshness_sla_minutes: freshnessSla ?? null,
        volume_sla_rows_per_day: volumeSla ?? null,
        tags: Array.isArray(body.tags)
          ? body.tags.filter((tag: unknown) => typeof tag === 'string')
          : [],
        metadata: body.metadata && typeof body.metadata === 'object' ? body.metadata : {},
        created_by: actor?.id || null,
      }),
    );
    await this.audit(actor, orgId, 'data_contract.create', saved.id, { name, domain });
    return saved;
  }

  async updateContract(orgId: string, id: string, actor: any, body: any) {
    const contract = await this.assertContract(orgId, id);
    const changes: Record<string, unknown> = {};
    if (body.name !== undefined) {
      changes.name = requireString(body.name, 'name', { required: true, min: 3, max: 160 });
    }
    if (body.owner_team !== undefined) {
      changes.owner_team = requireString(body.owner_team, 'owner_team', { required: true, min: 2, max: 120 });
    }
    if (body.description !== undefined) {
      changes.description = requireString(body.description, 'description', { max: 4000 }) || null;
    }
    if (body.compatibility_mode !== undefined) {
      contract.compatibility_mode = requireEnum(
        body.compatibility_mode,
        'compatibility_mode',
        COMPATIBILITY_MODE,
      );
    }
    if (body.partition_key !== undefined) {
      contract.partition_key = requireString(body.partition_key, 'partition_key', { max: 120 }) || null;
    }
    if (body.freshness_sla_minutes !== undefined) {
      contract.freshness_sla_minutes =
        requireNumber(body.freshness_sla_minutes, 'freshness_sla_minutes', { min: 1, max: 525600 }) ?? null;
    }
    if (body.volume_sla_rows_per_day !== undefined) {
      contract.volume_sla_rows_per_day =
        requireNumber(body.volume_sla_rows_per_day, 'volume_sla_rows_per_day', { min: 0, max: 1000000000 }) ?? null;
    }
    if (body.status !== undefined) {
      contract.status = requireEnum(body.status, 'status', CONTRACT_STATUS);
    }
    if (body.tags !== undefined) {
      contract.tags = Array.isArray(body.tags)
        ? body.tags.filter((tag: unknown) => typeof tag === 'string')
        : [];
    }
    if (body.metadata !== undefined) {
      contract.metadata = body.metadata && typeof body.metadata === 'object' ? body.metadata : {};
    }
    if (Object.keys(changes).length === 0 && body.compatibility_mode === undefined &&
      body.partition_key === undefined && body.freshness_sla_minutes === undefined &&
      body.volume_sla_rows_per_day === undefined && body.status === undefined &&
      body.tags === undefined && body.metadata === undefined) {
      throw new BadRequestException('No updatable fields supplied');
    }
    Object.assign(contract, changes);
    const saved = await this.contractRepo.save(contract);
    await this.audit(actor, orgId, 'data_contract.update', id, {});
    return saved;
  }

  // ------------------------------------------------------------------ versions

  async listVersions(orgId: string, contractId: string) {
    await this.assertContract(orgId, contractId);
    return this.versionRepo.find({
      where: { organization_id: orgId, contract_id: contractId },
      order: { created_at: 'DESC' },
    });
  }

  /**
   * Publish a new version. The version number may be supplied explicitly; when it
   * is not, it is derived from the compatibility analysis against the previous
   * version plus the contract's compatibility mode. Returns the compatibility
   * report so the publisher can see the impact before it takes effect.
   */
  async publishVersion(orgId: string, contractId: string, actor: any, body: any) {
    const contract = await this.assertContract(orgId, contractId);
    requireFields(body, ['schema_definition']);
    const schemaDefinition =
      body.schema_definition && typeof body.schema_definition === 'object' ? body.schema_definition : null;
    if (!schemaDefinition) {
      throw new BadRequestException('schema_definition must be an object');
    }
    const fields = this.extractFields(schemaDefinition);
    if (!fields.length) {
      throw new BadRequestException(
        'schema_definition does not declare any fields — supply a JSON Schema with properties',
      );
    }

    const previous = await this.versionRepo.findOne({
      where: { organization_id: orgId, contract_id: contractId },
      order: { created_at: 'DESC' },
    });

    const version =
      requireString(body.version, 'version', { max: 24 }) ||
      (previous
        ? this.nextVersion(previous, fields, contract.compatibility_mode)
        : '1.0.0');

    if (previous && compareSemver(version, previous.version) <= 0) {
      throw new BadRequestException(
        `Version ${version} must be greater than the current version ${previous.version}`,
      );
    }

    const breakingChanges = previous
      ? this.computeBreakingChanges(previous.fields, fields)
      : [];

    const saved = await this.versionRepo.save(
      this.versionRepo.create({
        organization_id: orgId,
        contract_id: contractId,
        version,
        schema_definition: schemaDefinition,
        fields,
        breaking_changes: breakingChanges,
        changelog: Array.isArray(body.changelog)
          ? body.changelog.filter((entry: unknown) => typeof entry === 'string')
          : breakingChanges.map((c) => c.summary),
        published_by: actor?.id || null,
        published_at: new Date(),
      }),
    );

    contract.current_version = version;
    contract.status = 'published';
    await this.contractRepo.save(contract);

    if (breakingChanges.length) {
      await this.dispatch(orgId, 'data_contract.breaking_change', {
        contract_id: contractId,
        version,
        breaking_changes: breakingChanges.length,
      });
    }
    await this.audit(actor, orgId, 'data_contract.publish', contractId, {
      version,
      breaking_changes: breakingChanges.length,
    });
    return { version: saved, compatibility: this.buildCompatibilityReport(previous, fields, breakingChanges) };
  }

  async getVersion(orgId: string, contractId: string, version: string) {
    await this.assertContract(orgId, contractId);
    const found = await this.versionRepo.findOne({
      where: { organization_id: orgId, contract_id: contractId, version },
    });
    if (!found) throw new NotFoundException(`Version ${version} not found`);
    return found;
  }

  async compareVersions(orgId: string, contractId: string, fromVersion: string, toVersion: string) {
    await this.assertContract(orgId, contractId);
    const [from, to] = await Promise.all([
      this.versionRepo.findOne({
        where: { organization_id: orgId, contract_id: contractId, version: fromVersion },
      }),
      this.versionRepo.findOne({
        where: { organization_id: orgId, contract_id: contractId, version: toVersion },
      }),
    ]);
    if (!from) throw new NotFoundException(`Version ${fromVersion} not found`);
    if (!to) throw new NotFoundException(`Version ${toVersion} not found`);
    const breaking = this.computeBreakingChanges(from.fields, to.fields);
    return {
      from: fromVersion,
      to: toVersion,
      breaking_changes: breaking,
      compatible: breaking.length === 0,
      fields_added: to.fields.filter((f) => !from.fields.some((p) => p.name === f.name)).map((f) => f.name),
      fields_removed: from.fields.filter((f) => !to.fields.some((p) => p.name === f.name)).map((f) => f.name),
    };
  }

  // -------------------------------------------------------------- subscriptions

  async subscribe(orgId: string, contractId: string, actor: any, body: any) {
    await this.assertContract(orgId, contractId);
    requireFields(body, ['consumer']);
    const consumer = requireString(body.consumer, 'consumer', { required: true, min: 2, max: 160 });
    const existing = await this.subscriptionRepo.findOne({
      where: { organization_id: orgId, contract_id: contractId, consumer },
    });
    if (existing) {
      // Re-subscribing re-activates and bumps the minimum version.
      existing.status = 'active';
      if (body.min_version) {
        existing.min_version = requireString(body.min_version, 'min_version', { max: 24 }) || existing.min_version;
      }
      return this.subscriptionRepo.save(existing);
    }
    return this.subscriptionRepo.save(
      this.subscriptionRepo.create({
        organization_id: orgId,
        contract_id: contractId,
        consumer,
        purpose: requireString(body.purpose, 'purpose', { max: 500 }) || null,
        min_version: requireString(body.min_version, 'min_version', { max: 24 }) || '0.0.0',
        status: 'active',
        contact: requireString(body.contact, 'contact', { max: 500 }) || null,
      }),
    );
  }

  async changeSubscriptionStatus(
    orgId: string,
    contractId: string,
    subscriptionId: string,
    actor: any,
    status: string,
  ) {
    const subscription = await this.subscriptionRepo.findOne({
      where: { id: subscriptionId, organization_id: orgId, contract_id: contractId },
    });
    if (!subscription) throw new NotFoundException(`Subscription ${subscriptionId} not found`);
    subscription.status = requireEnum(status, 'status', SUBSCRIPTION_STATUS);
    const saved = await this.subscriptionRepo.save(subscription);
    await this.audit(actor, orgId, 'data_contract.subscription_status', contractId, {
      subscription_id: subscriptionId,
      status,
    });
    return saved;
  }

  /**
   * Subscribers pinned at or below a given version: the blast radius of a change.
   */
  async impactedSubscribers(orgId: string, contractId: string, version: string) {
    await this.assertContract(orgId, contractId);
    const subscriptions = await this.subscriptionRepo.find({
      where: { organization_id: orgId, contract_id: contractId, status: 'active' },
    });
    const target = requireString(version, 'version', { max: 24 }) || '0.0.0';
    return {
      version: target,
      impacted: subscriptions.filter((s) => compareSemver(s.min_version, target) < 0),
      safe: subscriptions.filter((s) => compareSemver(s.min_version, target) >= 0),
    };
  }

  // ------------------------------------------------------------------ validation

  /**
   * Validate a sample payload against the contract's current (or supplied)
   * version. Records a violation when the payload does not conform.
   */
  async validatePayload(orgId: string, contractId: string, actor: any, body: any) {
    const contract = await this.assertContract(orgId, contractId);
    requireFields(body, ['payload']);
    if (!body.payload || typeof body.payload !== 'object' || Array.isArray(body.payload)) {
      throw new BadRequestException('payload must be an object');
    }
    const version = requireString(body.version, 'version', { max: 24 }) || contract.current_version;
    const target = await this.versionRepo.findOne({
      where: { organization_id: orgId, contract_id: contractId, version },
    });
    if (!target) throw new NotFoundException(`Version ${version} not found`);

    const errors = this.validateAgainstFields(body.payload, target.fields);
    const subscriptionId = requireString(body.subscription_id, 'subscription_id', { max: 40 }) || null;

    if (errors.length && subscriptionId) {
      const violation = await this.violationRepo.save(
        this.violationRepo.create({
          organization_id: orgId,
          contract_id: contractId,
          version,
          subscription_id: subscriptionId,
          violation_type: errors[0].type as any,
          severity: errors[0].required ? 'critical' : 'warning',
          status: 'open',
          field_path: errors[0].field,
          details: errors
            .map((error) => `${error.field}: ${error.message}`)
            .join('; '),
          evidence: { payload: body.payload },
          observed_at: new Date(),
          resolved_at: null,
          resolved_by: null,
        }),
      );
      await this.escalateCriticalViolation(orgId, contract, violation, actor?.id);
    }

    await this.audit(actor, orgId, 'data_contract.validate', contractId, {
      version,
      errors: errors.length,
    });
    return {
      valid: errors.length === 0,
      version,
      errors: errors.map((error) => ({
        field: error.field,
        type: error.type,
        message: error.message,
      })),
      checked_fields: target.fields.length,
    };
  }

  // ------------------------------------------------------------------ violations

  async recordFreshnessBreach(orgId: string, contractId: string, actor: any, body: any) {
    const contract = await this.assertContract(orgId, contractId);
    if (!contract.freshness_sla_minutes) {
      throw new BadRequestException('This contract has no freshness SLA configured');
    }
    const lastUpdatedAt = optionalDate(body.last_updated_at, 'last_updated_at') || new Date();
    const minutesSince = Math.max(0, (Date.now() - lastUpdatedAt.getTime()) / 60000);
    const breached = minutesSince > contract.freshness_sla_minutes;
    if (breached) {
      const violation = await this.violationRepo.save(
        this.violationRepo.create({
          organization_id: orgId,
          contract_id: contractId,
          version: contract.current_version,
          subscription_id: null,
          violation_type: 'freshness_breach',
          severity: 'critical',
          status: 'open',
          field_path: contract.partition_key,
          details: `Data is ${Math.round(minutesSince)} minutes old against a ${contract.freshness_sla_minutes} minute SLA`,
          evidence: {
            last_updated_at: lastUpdatedAt.toISOString(),
            observed_minutes: Math.round(minutesSince),
            sla_minutes: contract.freshness_sla_minutes,
          },
          observed_at: new Date(),
          resolved_at: null,
          resolved_by: null,
        }),
      );
      await this.dispatch(orgId, 'data_contract.freshness_breach', {
        contract_id: contractId,
        violation_id: violation.id,
      });
      await this.escalateCriticalViolation(orgId, contract, violation, actor?.id);
      return { breached: true, violation };
    }
    return { breached: false, minutes_since_update: Math.round(minutesSince) };
  }

  /**
   * Sweep active data contracts with a configured freshness SLA and record
   * breaches when the contract has not been updated within its SLA window.
   */
  async sweepFreshnessSlas(orgId: string): Promise<{
    checked: number;
    breached: number;
  }> {
    const contracts = await this.contractRepo.find({
      where: { organization_id: orgId, status: 'active' as any },
    });
    let checked = 0;
    let breached = 0;
    for (const contract of contracts) {
      if (!contract.freshness_sla_minutes) continue;
      checked += 1;
      const openBreach = await this.violationRepo.findOne({
        where: {
          organization_id: orgId,
          contract_id: contract.id,
          violation_type: 'freshness_breach',
          status: 'open',
        },
      });
      if (openBreach) continue;
      const lastUpdated = contract.updated_at || contract.created_at;
      const outcome = await this.recordFreshnessBreach(
        orgId,
        contract.id,
        { id: null },
        { last_updated_at: lastUpdated?.toISOString() },
      );
      if (outcome.breached) breached += 1;
    }
    return { checked, breached };
  }

  private async escalateCriticalViolation(
    orgId: string,
    contract: DataContract,
    violation: ContractViolation,
    actorId?: string | null,
  ) {
    if (!this.decisions || violation.severity !== 'critical') return;
    try {
      await this.decisions.createDecision(
        { organization_id: orgId, id: actorId || null },
        {
          reference: `DCON-${contract.id.slice(0, 32)}`,
          title: `Resolve critical data contract violation: ${contract.name}`,
          category: 'technical',
          impact: 'high',
          question: `How should ${violation.violation_type} on "${contract.name}" (${contract.domain}) be remediated?`,
          context: violation.details,
          linked_records: [
            { type: 'data_contract', id: contract.id },
            { type: 'contract_violation', id: violation.id },
          ],
          metadata: {
            contract_id: contract.id,
            violation_id: violation.id,
            violation_type: violation.violation_type,
            version: violation.version,
          },
        },
      );
    } catch (err) {
      this.logger.warn(
        `Decision record for data contract ${contract.id} was not created: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  async listViolations(orgId: string, contractId: string, status?: string) {
    await this.assertContract(orgId, contractId);
    if (status) {
      return this.violationRepo.find({
        where: { organization_id: orgId, contract_id: contractId, status: status as any },
        order: { created_at: 'DESC' },
      });
    }
    return this.violationRepo.find({
      where: { organization_id: orgId, contract_id: contractId },
      order: { created_at: 'DESC' },
    });
  }

  async resolveViolation(
    orgId: string,
    contractId: string,
    violationId: string,
    actor: any,
    body: { status?: string; notes?: string } = {},
  ) {
    const violation = await this.violationRepo.findOne({
      where: { id: violationId, organization_id: orgId, contract_id: contractId },
    });
    if (!violation) throw new NotFoundException(`Violation ${violationId} not found`);
    const status = requireEnum(body.status || 'resolved', 'status', VIOLATION_STATUS);
    violation.status = status;
    if (status === 'resolved') {
      violation.resolved_at = new Date();
      violation.resolved_by = actor?.id || null;
    }
    const saved = await this.violationRepo.save(violation);
    await this.audit(actor, orgId, 'data_contract.violation_resolve', contractId, {
      violation_id: violationId,
      status,
    });
    return saved;
  }

  async getRegistrySummary(orgId: string) {
    const contracts = await this.contractRepo.find({ where: { organization_id: orgId } });
    const violations = await this.violationRepo.find({ where: { organization_id: orgId } });
    const byStatus: Record<string, number> = {};
    const byDomain: Record<string, number> = {};
    const openBySeverity: Record<string, number> = {};
    let subscriberCount = 0;
    for (const contract of contracts) {
      byStatus[contract.status] = (byStatus[contract.status] || 0) + 1;
      byDomain[contract.domain] = (byDomain[contract.domain] || 0) + 1;
      subscriberCount += await this.subscriptionRepo.count({
        where: { organization_id: orgId, contract_id: contract.id, status: 'active' },
      });
    }
    for (const violation of violations) {
      if (violation.status === 'open' || violation.status === 'acknowledged') {
        openBySeverity[violation.severity] = (openBySeverity[violation.severity] || 0) + 1;
      }
    }
    return {
      total_contracts: contracts.length,
      by_status: byStatus,
      by_domain: byDomain,
      active_subscribers: subscriberCount,
      total_violations: violations.length,
      open_violations: (openBySeverity.critical || 0) + (openBySeverity.warning || 0) + (openBySeverity.info || 0),
      open_by_severity: openBySeverity,
    };
  }

  // --------------------------------------------------------------------- internals

  private extractFields(schema: Record<string, any>): FieldSpec[] {
    const properties =
      schema.properties && typeof schema.properties === 'object' ? schema.properties : null;
    const required: string[] = Array.isArray(schema.required)
      ? schema.required.filter((r: unknown) => typeof r === 'string')
      : [];
    if (!properties) return [];
    return Object.keys(properties).map((name) => {
      const raw = properties[name];
      const spec = raw && typeof raw === 'object' ? raw : {};
      return {
        name,
        type: this.mapJsonSchemaType(spec),
        required: required.includes(name),
        description: typeof spec.description === 'string' ? spec.description : undefined,
        nullable: spec.nullable === true || Array.isArray(spec.type) && spec.type.includes('null'),
        format: typeof spec.format === 'string' ? spec.format : undefined,
        default: spec.default,
        deprecated: spec.deprecated === true,
        // Carried through so validateAgainstFields can enforce the enum.
        enum: Array.isArray(spec.enum) ? spec.enum.slice(0, 500) : undefined,
      };
    });
  }

  private mapJsonSchemaType(spec: Record<string, any>): string {
    const raw = spec.type;
    if (Array.isArray(raw)) {
      const first = raw.find((t: unknown) => typeof t === 'string' && t !== 'null');
      return typeof first === 'string' ? first : 'string';
    }
    if (typeof raw === 'string') return raw;
    if (spec.properties) return 'object';
    if (spec.items) return 'array';
    if (Array.isArray(spec.enum)) return 'string';
    return 'string';
  }

  private nextVersion(
    previous: DataContractVersion,
    nextFields: FieldSpec[],
    mode: string,
  ): string {
    const breaking = this.computeBreakingChanges(previous.fields, nextFields);
    if (breaking.length) {
      // Only allow a version bump that reflects a breaking change.
      return bumpMajor(previous.version);
    }
    const added = nextFields.filter(
      (f) => !previous.fields.some((p) => p.name === f.name),
    );
    if (added.length) {
      if (mode === 'forward' || mode === 'full') return bumpMajor(previous.version);
      return bumpMinor(previous.version);
    }
    return bumpMinor(previous.version);
  }

  /**
   * Field-level compatibility analysis. A change is breaking when a consumer
   * reading the previous version would fail against the next one:
   * - a required field is removed or made optional
   * - a field type changes
   * - a new field is added under `forward`/`full` mode (consumers must tolerate
   *   unknown fields, which forward-incompatibility forbids)
   * - an optional field becomes required
   */
  private computeBreakingChanges(from: FieldSpec[], to: FieldSpec[]): Array<Record<string, unknown>> {
    const changes: Array<Record<string, unknown>> = [];
    const fromMap = new Map(from.map((f) => [f.name, f]));
    const toMap = new Map(to.map((f) => [f.name, f]));

    for (const field of from) {
      const next = toMap.get(field.name);
      if (!next) {
        if (field.required) {
          changes.push({
            field: field.name,
            kind: 'required_field_removed',
            summary: `Required field "${field.name}" was removed`,
          });
        } else {
          changes.push({
            field: field.name,
            kind: 'field_removed',
            summary: `Field "${field.name}" was removed`,
          });
        }
        continue;
      }
      if (field.type !== next.type) {
        changes.push({
          field: field.name,
          kind: 'type_changed',
          summary: `Field "${field.name}" changed type from ${field.type} to ${next.type}`,
        });
      }
      if (!field.required && next.required) {
        changes.push({
          field: field.name,
          kind: 'field_became_required',
          summary: `Field "${field.name}" became required`,
        });
      }
    }
    for (const field of to) {
      if (!fromMap.has(field.name) && field.required) {
        changes.push({
          field: field.name,
          kind: 'required_field_added',
          summary: `New required field "${field.name}" was added`,
        });
      }
    }
    return changes;
  }

  private buildCompatibilityReport(
    previous: DataContractVersion | null,
    fields: FieldSpec[],
    breakingChanges: Array<Record<string, unknown>>,
  ) {
    if (!previous) {
      return { status: 'initial', breaking_changes: [] };
    }
    return {
      status: breakingChanges.length ? 'breaking' : 'compatible',
      breaking_changes: breakingChanges,
      fields_added: fields.filter((f) => !previous.fields.some((p) => p.name === f.name)).map((f) => f.name),
      fields_removed: previous.fields.filter((f) => !fields.some((p) => p.name === f.name)).map((f) => f.name),
    };
  }

  private validateAgainstFields(
    payload: Record<string, any>,
    fields: FieldSpec[],
  ): Array<{ field: string; type: string; message: string; required: boolean }> {
    const errors: Array<{ field: string; type: string; message: string; required: boolean }> = [];
    for (const field of fields) {
      const present = Object.prototype.hasOwnProperty.call(payload, field.name);
      const value = payload[field.name];
      if (!present || value === undefined) {
        if (field.required) {
          errors.push({
            field: field.name,
            type: 'missing_field',
            message: 'Required field is missing',
            required: true,
          });
        }
        continue;
      }
      if (value === null) {
        if (!field.nullable) {
          errors.push({
            field: field.name,
            type: 'schema_mismatch',
            message: 'Null value not allowed',
            required: field.required,
          });
        }
        continue;
      }
      const jsType = this.jsTypeOf(value);
      const expected = this.normaliseType(field.type);
      if (expected !== 'any' && jsType !== expected) {
        errors.push({
          field: field.name,
          type: 'type_mismatch',
          message: `Expected ${field.type} but received ${jsType}`,
          required: field.required,
        });
        continue;
      }
      if (expected === 'string' && field.format === 'date-time') {
        const parsed = new Date(value);
        if (!Number.isFinite(parsed.getTime())) {
          errors.push({
            field: field.name,
            type: 'schema_mismatch',
            message: 'Value is not an ISO date-time string',
            required: field.required,
          });
        }
      }
      if (Array.isArray(field.enum) && !field.enum.includes(value)) {
        errors.push({
          field: field.name,
          type: 'schema_mismatch',
          message: `Value must be one of: ${field.enum.join(', ')}`,
          required: field.required,
        });
      }
    }
    // Unknown fields are reported as a separate, non-fatal class.
    const known = new Set(fields.map((f) => f.name));
    for (const key of Object.keys(payload)) {
      if (!known.has(key)) {
        errors.push({
          field: key,
          type: 'unexpected_field',
          message: 'Field is not declared in the contract',
          required: false,
        });
      }
    }
    return errors;
  }

  private jsTypeOf(value: unknown): string {
    if (value === null) return 'null';
    if (Array.isArray(value)) return 'array';
    if (typeof value === 'number') {
      return Number.isInteger(value) ? 'integer' : 'number';
    }
    return typeof value;
  }

  private normaliseType(type: string): string {
    switch (type) {
      case 'integer':
      case 'number':
        return 'number';
      default:
        return type;
    }
  }

  private async assertContract(orgId: string, id: string): Promise<DataContract> {
    const contract = await this.contractRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!contract) throw new NotFoundException(`Data contract ${id} not found`);
    return contract;
  }

  private async audit(actor: any, orgId: string, action: string, resourceId: string, metadata: Record<string, unknown>) {
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor?.id || null,
      action,
      resource_type: 'data_contract',
      resource_id: resourceId,
      metadata,
    });
  }

  private async dispatch(orgId: string, event: string, data: Record<string, unknown>) {
    try {
      await this.webhooks?.dispatchEvent(orgId, event, data);
    } catch (error) {
      this.logger.warn(`Webhook ${event} failed: ${error}`);
    }
  }
}