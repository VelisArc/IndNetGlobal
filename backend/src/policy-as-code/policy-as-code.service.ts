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
  EXCEPTION_STATUS,
  POLICY_DECISION,
  POLICY_EFFECT,
  POLICY_ENFORCEMENT,
  POLICY_OPERATOR,
  POLICY_STATUS,
  PolicyDefinition,
  PolicyEvaluation,
  PolicyException,
  PolicyRule,
} from './entities';

/** Truncate the stored evaluation input so a 5 MB context cannot bloat the DB. */
const MAX_INPUT_BYTES = 16 * 1024;

@Injectable()
export class PolicyAsCodeService {
  private readonly logger = new Logger(PolicyAsCodeService.name);

  constructor(
    @InjectRepository(PolicyDefinition)
    private readonly policyRepo: Repository<PolicyDefinition>,
    @InjectRepository(PolicyRule)
    private readonly ruleRepo: Repository<PolicyRule>,
    @InjectRepository(PolicyEvaluation)
    private readonly evaluationRepo: Repository<PolicyEvaluation>,
    @InjectRepository(PolicyException)
    private readonly exceptionRepo: Repository<PolicyException>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
    @Optional() private readonly decisions?: DecisionRegisterService,
  ) {}

  // -------------------------------------------------------------------- policies

  async listPolicies(
    orgId: string,
    filters: {
      status?: string;
      subject_type?: string;
      enforcement?: string;
      page: number;
      limit: number;
    },
  ) {
    const qb = this.policyRepo
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('p.status = :status', { status: filters.status });
    if (filters.subject_type) {
      qb.andWhere('p.subject_type = :subjectType', { subjectType: filters.subject_type });
    }
    if (filters.enforcement) {
      qb.andWhere('p.enforcement = :enforcement', { enforcement: filters.enforcement });
    }
    const [policies, total] = await qb
      .orderBy('p.priority', 'ASC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();
    return { policies, total, page: filters.page, limit: filters.limit };
  }

  async getPolicy(orgId: string, id: string) {
    const policy = await this.assertPolicy(orgId, id);
    const [rules, exceptions] = await Promise.all([
      this.ruleRepo.find({
        where: { organization_id: orgId, policy_id: id },
        order: { priority: 'ASC' },
      }),
      this.exceptionRepo.find({
        where: { organization_id: orgId, policy_id: id },
        order: { created_at: 'DESC' },
      }),
    ]);
    return {
      ...policy,
      rule_records: rules,
      exception_records: exceptions,
      active_rules: rules.filter((r) => r.enabled).length,
    };
  }

  async createPolicy(actor: any, body: any) {
    requireFields(body, ['key', 'name', 'subject_type']);
    const orgId = actor.organization_id;
    const key = requireString(body.key, 'key', { required: true, min: 2, max: 120 });
    const existing = await this.policyRepo.findOne({
      where: { organization_id: orgId, key },
    });
    if (existing) {
      throw new BadRequestException(`A policy with key ${key} already exists`);
    }
    const saved = await this.policyRepo.save(
      this.policyRepo.create({
        organization_id: orgId,
        key,
        name: requireString(body.name, 'name', { required: true, min: 3, max: 200 }),
        description: requireString(body.description, 'description', { max: 4000 }) || null,
        status: 'draft',
        enforcement: requireEnum(
          body.enforcement || 'enforce',
          'enforcement',
          POLICY_ENFORCEMENT,
        ),
        default_decision: requireEnum(
          body.default_decision || 'deny',
          'default_decision',
          POLICY_DECISION,
        ),
        priority:
          requireNumber(body.priority, 'priority', { min: 0, max: 100000 }) ?? 100,
        subject_type: requireString(body.subject_type, 'subject_type', {
          required: true,
          min: 2,
          max: 120,
        }),
        version: '1.0.0',
        tags: Array.isArray(body.tags)
          ? body.tags.filter((t: unknown) => typeof t === 'string').slice(0, 30)
          : [],
        metadata: body.metadata && typeof body.metadata === 'object' ? body.metadata : {},
        created_by: actor?.id || null,
      }),
    );
    await this.audit(actor, orgId, 'policy.create', saved.id, { key: saved.key });
    return saved;
  }

  async updatePolicy(orgId: string, id: string, actor: any, body: any) {
    const policy = await this.assertPolicy(orgId, id);
    if (body.name !== undefined) {
      policy.name = requireString(body.name, 'name', { required: true, min: 3, max: 200 });
    }
    if (body.description !== undefined) {
      policy.description = requireString(body.description, 'description', { max: 4000 }) || null;
    }
    if (body.default_decision !== undefined) {
      policy.default_decision = requireEnum(
        body.default_decision,
        'default_decision',
        POLICY_DECISION,
      );
    }
    if (body.enforcement !== undefined) {
      policy.enforcement = requireEnum(body.enforcement, 'enforcement', POLICY_ENFORCEMENT);
    }
    if (body.priority !== undefined) {
      policy.priority = requireNumber(body.priority, 'priority', { min: 0, max: 100000 }) ?? 100;
    }
    if (body.tags !== undefined) {
      policy.tags = Array.isArray(body.tags)
        ? body.tags.filter((t: unknown) => typeof t === 'string').slice(0, 30)
        : [];
    }
    if (body.status !== undefined) {
      policy.status = requireEnum(body.status, 'status', POLICY_STATUS);
    }
    const saved = await this.policyRepo.save(policy);
    await this.audit(actor, orgId, 'policy.update', id, {});
    return saved;
  }

  async publishPolicy(orgId: string, id: string, actor: any) {
    const policy = await this.assertPolicy(orgId, id);
    const ruleCount = await this.ruleRepo.count({
      where: { organization_id: orgId, policy_id: id },
    });
    if (!ruleCount) {
      throw new BadRequestException(
        'Cannot publish a policy without at least one rule — add a rule first',
      );
    }
    policy.status = 'active';
    const saved = await this.policyRepo.save(policy);
    await this.audit(actor, orgId, 'policy.publish', id, { rules: ruleCount });
    return saved;
  }

  // ----------------------------------------------------------------------- rules

  async addRule(orgId: string, id: string, actor: any, body: any) {
    await this.assertPolicy(orgId, id);
    requireFields(body, ['name', 'field']);
    const operator = requireEnum(body.operator || 'eq', 'operator', POLICY_OPERATOR);
    const effect = requireEnum(body.effect || 'deny', 'effect', POLICY_EFFECT);
    const field = requireString(body.field, 'field', { required: true, min: 1, max: 200 });
    this.validateOperatorOperand(operator, body.value);
    const saved = await this.ruleRepo.save(
      this.ruleRepo.create({
        organization_id: orgId,
        policy_id: id,
        name: requireString(body.name, 'name', { required: true, min: 2, max: 200 }),
        field,
        operator,
        value: body.value === undefined ? null : body.value,
        effect,
        priority: requireNumber(body.priority, 'priority', { min: 0, max: 100000 }) ?? 100,
        enabled: body.enabled === false ? false : true,
        explanation: requireString(body.explanation, 'explanation', { max: 500 }) || null,
        version: '1.0.0',
      }),
    );
    await this.audit(actor, orgId, 'policy.rule_add', id, { rule_id: saved.id });
    return saved;
  }

  async updateRule(
    orgId: string,
    id: string,
    ruleId: string,
    actor: any,
    body: any,
  ) {
    await this.assertPolicy(orgId, id);
    const rule = await this.assertRule(orgId, id, ruleId);
    if (body.operator !== undefined) {
      rule.operator = requireEnum(body.operator, 'operator', POLICY_OPERATOR);
    }
    if (body.value !== undefined) {
      this.validateOperatorOperand(rule.operator, body.value);
      rule.value = body.value;
    }
    if (body.effect !== undefined) {
      rule.effect = requireEnum(body.effect, 'effect', POLICY_EFFECT);
    }
    if (body.priority !== undefined) {
      rule.priority = requireNumber(body.priority, 'priority', { min: 0, max: 100000 }) ?? 100;
    }
    if (body.enabled !== undefined) {
      rule.enabled = body.enabled !== false;
    }
    if (body.explanation !== undefined) {
      rule.explanation = requireString(body.explanation, 'explanation', { max: 500 }) || null;
    }
    if (body.name !== undefined) {
      rule.name = requireString(body.name, 'name', { required: true, min: 2, max: 200 });
    }
    // The resolved operator must still accept the (possibly unchanged) operand.
    this.validateOperatorOperand(rule.operator, rule.value);
    const saved = await this.ruleRepo.save(rule);
    await this.audit(actor, orgId, 'policy.rule_update', id, { rule_id: ruleId });
    return saved;
  }

  async deleteRule(orgId: string, id: string, ruleId: string, actor: any) {
    await this.assertPolicy(orgId, id);
    const rule = await this.assertRule(orgId, id, ruleId);
    await this.ruleRepo.remove(rule);
    await this.audit(actor, orgId, 'policy.rule_delete', id, { rule_id: ruleId });
    return { removed: true, rule_id: ruleId };
  }

  // ------------------------------------------------------------------- evaluation

  /**
   * Evaluate a policy against an arbitrary context.
   *
   * Composition order: rules are evaluated in ascending `priority`; the first
   * `deny` wins over any `allow` (deny-overrides); with no matching rule the
   * policy's `default_decision` applies. `audit` enforcement downgrades a deny to
   * a warn so the change rolls out without breaking callers.
   */
  async evaluate(orgId: string, actor: any, body: any, options: { persist?: boolean } = {}) {
    requireFields(body, ['policy_id']);
    const policyId = String(body.policy_id);
    const policy = await this.assertPolicy(orgId, policyId);
    const rules = await this.ruleRepo.find({
      where: { organization_id: orgId, policy_id: policyId, enabled: true },
      order: { priority: 'ASC' },
    });
    const payload = body.context && typeof body.context === 'object' ? body.context : {};
    const subjectType = requireString(
      body.subject_type || policy.subject_type,
      'subject_type',
      { min: 1, max: 120 },
    );
    const subjectId = requireString(body.subject_id, 'subject_id', { max: 120 }) || null;

    const startedAt = Date.now();
    const ruleResults: Array<Record<string, unknown>> = [];
    const matchedRules: string[] = [];
    // `decision` starts at the policy default, so an allow/warn rule must be able to
// override it. Deny-overrides is about *matched rules* beating other matched
// rules, which is what `deniedByRule` tracks — comparing against the default
// instead would make an allow rule unreachable whenever default_decision is deny.
    let decision: string = policy.default_decision as string;
    let decidedBy: string | null = null;
    let deniedByRule = false;

    for (const rule of rules) {
      const resolved = this.resolvePath(payload, rule.field);
      const conditionHolds = this.matches(resolved, rule.operator, rule.value);
      ruleResults.push({
        rule_id: rule.id,
        rule: rule.name,
        field: rule.field,
        operator: rule.operator,
        effect: rule.effect,
        matched: conditionHolds,
      });
      if (!conditionHolds) continue;
      matchedRules.push(rule.id);
      if (rule.effect === 'deny') {
        deniedByRule = true;
        decision = 'deny';
        decidedBy = rule.id;
        break;
      }
      if (!deniedByRule && (rule.effect === 'allow' || rule.effect === 'warn')) {
        decision = rule.effect;
        decidedBy = rule.id;
      }
    }

    const exception = await this.findActiveException(
      orgId,
      policyId,
      subjectType,
      subjectId,
    );
    let exceptionId: string | null = null;
    if (exception && decision === 'deny') {
      exceptionId = exception.id;
      decision = 'warn';
      decidedBy = `exception:${exception.id}`;
    }

    if (policy.enforcement === 'audit' && decision === 'deny') {
      decision = 'warn';
    }

    const evaluationMs = Math.max(0, Date.now() - startedAt);
    const evaluation = await this.evaluationRepo.save(
      this.evaluationRepo.create({
        organization_id: orgId,
        policy_id: policyId,
        subject_type: subjectType,
        subject_id: subjectId,
        input: this.truncate(payload),
        decision: decision as any,
        decided_by: decidedBy,
        matched_rules: matchedRules,
        rule_results: ruleResults,
        exception_id: exceptionId,
        simulated: !options.persist,
        evaluation_ms: evaluationMs,
        evaluated_by: actor?.id || null,
      }),
    );

    await this.audit(actor, orgId, 'policy.evaluate', policyId, {
      decision,
      matched: matchedRules.length,
      exception_id: exceptionId,
      simulated: !options.persist ? true : false,
    });
    if (options.persist && decision === 'deny' && policy.enforcement === 'enforce') {
      await this.dispatch(orgId, 'policy.evaluation_denied', {
        policy_id: policyId,
        policy_key: policy.key,
        evaluation_id: evaluation.id,
        subject_type: subjectType,
        subject_id: subjectId,
        matched_rules: matchedRules,
      });
      if (this.decisions) {
        try {
          const refKey = subjectId
            ? `POL-${policyId.slice(0, 14)}-${subjectId.slice(0, 16)}`
            : `POL-${evaluation.id.slice(0, 32)}`;
          await this.decisions.createDecision(
            { organization_id: orgId, id: actor?.id || null },
            {
              reference: refKey.slice(0, 40),
              title: `Policy enforcement deny: ${policy.name} (${subjectType})`,
              category: 'compliance',
              impact: 'high',
              question: `Should an exception or remediation be approved for policy "${policy.key}" on ${subjectType}${subjectId ? `:${subjectId}` : ''}?`,
              context: `Evaluation ${evaluation.id} denied by ${decidedBy || 'default_decision'} with ${matchedRules.length} matched rule(s).`,
              linked_records: [
                { type: 'policy_definition', id: policyId },
                { type: 'policy_evaluation', id: evaluation.id },
              ],
              metadata: {
                policy_id: policyId,
                policy_key: policy.key,
                evaluation_id: evaluation.id,
                subject_type: subjectType,
                subject_id: subjectId,
              },
            },
          );
        } catch (err) {
          this.logger.warn(
            `Decision record for denied policy ${policyId} was not created: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        }
      }
    }
    return {
      evaluation_id: evaluation.id,
      policy_id: policyId,
      policy_key: policy.key,
      decision,
      decided_by: decidedBy,
      matched_rules: matchedRules,
      rule_results: ruleResults,
      exception_id: exceptionId,
      enforcement: policy.enforcement,
      evaluation_ms: evaluationMs,
    };
  }

  async simulate(orgId: string, actor: any, body: any) {
    return this.evaluate(orgId, actor, body, { persist: false });
  }

  // ------------------------------------------------------------------- exceptions

  async requestException(orgId: string, actor: any, body: any) {
    requireFields(body, ['policy_id', 'reason']);
    const policyId = String(body.policy_id);
    await this.assertPolicy(orgId, policyId);
    const subjectId = requireString(body.subject_id, 'subject_id', { max: 120 }) || null;
    const existing = await this.exceptionRepo.findOne({
      where: { organization_id: orgId, policy_id: policyId, subject_type: body.subject_type || 'any', subject_id: subjectId, status: 'pending' },
    });
    if (existing) {
      throw new BadRequestException('A pending exception already exists for this subject');
    }
    return this.exceptionRepo.save(
      this.exceptionRepo.create({
        organization_id: orgId,
        policy_id: policyId,
        subject_type: requireString(body.subject_type || 'any', 'subject_type', { max: 120 }) || 'any',
        subject_id: subjectId,
        reason: requireString(body.reason, 'reason', { required: true, min: 3, max: 4000 }),
        rule_ids: Array.isArray(body.rule_ids)
          ? body.rule_ids.filter((r: unknown) => typeof r === 'string')
          : [],
        status: 'pending',
        valid_from: body.valid_from ? optionalDate(body.valid_from, 'valid_from') : null,
        valid_until: body.valid_until ? optionalDate(body.valid_until, 'valid_until') : null,
        requested_by: actor?.id || null,
        granted_by: null,
      }),
    );
  }

  async grantException(orgId: string, exceptionId: string, actor: any, body: any = {}) {
    const exception = await this.assertException(orgId, exceptionId);
    if (exception.status !== 'pending') {
      throw new BadRequestException(`Only pending exceptions can be granted`);
    }
    const days = requireNumber(body.days, 'days', { min: 1, max: 365 }) ?? 30;
    exception.status = 'active';
    exception.granted_by = actor?.id || null;
    exception.valid_from = new Date();
    const until = new Date();
    until.setUTCDate(until.getUTCDate() + days);
    exception.valid_until = until;
    const saved = await this.exceptionRepo.save(exception);
    await this.audit(actor, orgId, 'policy.exception_grant', exceptionId, { days });
    return saved;
  }

  async revokeException(orgId: string, exceptionId: string, actor: any, reason?: string) {
    const exception = await this.assertException(orgId, exceptionId);
    exception.status = 'revoked';
    const saved = await this.exceptionRepo.save(exception);
    await this.audit(actor, orgId, 'policy.exception_revoke', exceptionId, { reason });
    return saved;
  }

  /**
   * Expire every exception whose validity window has closed. Intended to be run
   * on a schedule; idempotent and tenant-scoped.
   */
  async expireExceptions(orgId: string) {
    const now = new Date();
    const result = await this.exceptionRepo
      .createQueryBuilder()
      .update()
      .set({ status: 'expired' })
      .where('organization_id = :orgId', { orgId })
      .andWhere('status = :status', { status: 'active' })
      .andWhere('valid_until IS NOT NULL')
      .andWhere('valid_until < :now', { now })
      .returning('id')
      .execute();
    const affected = result.raw?.length || 0;
    if (affected) {
      this.logger.log(`Expired ${affected} policy exception(s) for org ${orgId}`);
    }
    return { expired: affected };
  }

  async listEvaluations(
    orgId: string,
    filters: { policy_id?: string; decision?: string; page: number; limit: number },
  ) {
    const qb = this.evaluationRepo
      .createQueryBuilder('e')
      .where('e.organization_id = :orgId', { orgId });
    if (filters.policy_id) {
      qb.andWhere('e.policy_id = :policyId', { policyId: filters.policy_id });
    }
    if (filters.decision) {
      qb.andWhere('e.decision = :decision', { decision: filters.decision });
    }
    const [evaluations, total] = await qb
      .orderBy('e.created_at', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();
    return { evaluations, total, page: filters.page, limit: filters.limit };
  }

  async getPolicySummary(orgId: string) {
    const policies = await this.policyRepo.find({ where: { organization_id: orgId } });
    const evaluations = await this.evaluationRepo.find({ where: { organization_id: orgId } });
    const exceptions = await this.exceptionRepo.find({ where: { organization_id: orgId } });
    const decisions: Record<string, number> = {};
    for (const evaluation of evaluations) {
      decisions[evaluation.decision] = (decisions[evaluation.decision] || 0) + 1;
    }
    const exceptionsByStatus: Record<string, number> = {};
    for (const exception of exceptions) {
      exceptionsByStatus[exception.status] = (exceptionsByStatus[exception.status] || 0) + 1;
    }
    return {
      total_policies: policies.length,
      active_policies: policies.filter((p) => p.status === 'active').length,
      draft_policies: policies.filter((p) => p.status === 'draft').length,
      total_evaluations: evaluations.length,
      decisions,
      exceptions_by_status: exceptionsByStatus,
      active_exceptions: exceptionsByStatus.active || 0,
    };
  }

  // --------------------------------------------------------------------- internals

  private async findActiveException(
    orgId: string,
    policyId: string,
    subjectType: string,
    subjectId: string | null,
  ) {
    const candidates = await this.exceptionRepo
      .createQueryBuilder('ex')
      .where('ex.organization_id = :orgId', { orgId })
      .andWhere('ex.policy_id = :policyId', { policyId })
      .andWhere('ex.status = :status', { status: 'active' })
      .andWhere('(ex.valid_from IS NULL OR ex.valid_from <= :now)', { now: new Date() })
      .andWhere('(ex.valid_until IS NULL OR ex.valid_until >= :now)', { now: new Date() })
      .getMany();
    return (
      candidates.find(
        (candidate) =>
          (candidate.subject_id === subjectId || candidate.subject_id === null) &&
          (candidate.subject_type === subjectType || candidate.subject_type === 'any'),
      ) || null
    );
  }

  /** Resolve a dotted path ("line.item.qty", "supplier.country") against a context. */
  private resolvePath(context: Record<string, any>, path: string): unknown {
    const segments = path.split('.');
    let current: any = context;
    for (const segment of segments) {
      if (current === null || current === undefined) return undefined;
      if (typeof current !== 'object') return undefined;
      current = current[segment];
    }
    return current;
  }

  private matches(
    actual: unknown,
    operator: string,
    expected: unknown,
  ): boolean {
    switch (operator) {
      case 'exists':
        return actual !== undefined && actual !== null;
      case 'not_exists':
        return actual === undefined || actual === null;
      case 'eq':
        return this.looseEquals(actual, expected);
      case 'ne':
        return !this.looseEquals(actual, expected);
      case 'gt':
        return this.asNumber(actual) > this.asNumber(expected);
      case 'gte':
        return this.asNumber(actual) >= this.asNumber(expected);
      case 'lt':
        return this.asNumber(actual) < this.asNumber(expected);
      case 'lte':
        return this.asNumber(actual) <= this.asNumber(expected);
      case 'in':
        return Array.isArray(expected) && expected.includes(actual as never);
      case 'not_in':
        return Array.isArray(expected) && !expected.includes(actual as never);
      case 'contains':
        if (Array.isArray(actual)) return actual.includes(expected as never);
        if (typeof actual === 'string') return actual.includes(String(expected));
        return false;
      case 'not_contains':
        if (Array.isArray(actual)) return !actual.includes(expected as never);
        if (typeof actual === 'string') return !actual.includes(String(expected));
        return true;
      case 'starts_with':
        return typeof actual === 'string' && actual.startsWith(String(expected));
      case 'regex':
        if (typeof actual !== 'string' || typeof expected !== 'string') return false;
        try {
          // Guard against catastrophic backtracking on pathological patterns.
          if (expected.length > 200) return false;
          return new RegExp(expected).test(actual);
        } catch {
          return false;
        }
      case 'between': {
        if (!Array.isArray(expected) || expected.length !== 2) return false;
        const value = this.asNumber(actual);
        return value >= this.asNumber(expected[0]) && value <= this.asNumber(expected[1]);
      }
      default:
        return false;
    }
  }

  private looseEquals(actual: unknown, expected: unknown): boolean {
    if (actual === expected) return true;
    if (actual === null || actual === undefined) return false;
    // Numeric comparison for decimal columns that arrive back as strings.
    if (typeof actual === 'number' && typeof expected === 'string') {
      return actual === Number(expected);
    }
    if (typeof expected === 'number' && typeof actual === 'string') {
      return Number(actual) === expected;
    }
    return String(actual) === String(expected);
  }

  private asNumber(value: unknown): number {
    if (typeof value === 'number') return value;
    if (typeof value === 'string') return Number(value);
    if (value === true) return 1;
    if (value === false) return 0;
    return Number.NaN;
  }

  private validateOperatorOperand(operator: string, value: unknown) {
    const needsArray = ['in', 'not_in', 'between'];
    if (needsArray.includes(operator) && !Array.isArray(value)) {
      throw new BadRequestException(`operator ${operator} requires an array value`);
    }
    if (operator === 'between' && (!Array.isArray(value) || value.length !== 2)) {
      throw new BadRequestException('operator between requires exactly two values');
    }
    const needsPrimitive = ['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'starts_with'];
    if (needsPrimitive.includes(operator) && (value === undefined || value === null)) {
      throw new BadRequestException(`operator ${operator} requires a comparison value`);
    }
    const freeOperators = ['exists', 'not_exists'];
    if (freeOperators.includes(operator) && value !== undefined && value !== null) {
      throw new BadRequestException(`operator ${operator} must not have a comparison value`);
    }
  }

  /**
   * Bound the size of the context persisted with an evaluation.
   *
   * A raw `slice` of the JSON almost always cuts inside a string literal or an
   * escape, so the result is unparseable. Walk back from the largest position
   * that still fits the budget and accept the first cut that completes to valid
   * JSON; fall back to a marker object when no safe cut exists. Scanning from
   * the budget boundary downwards (rather than from the end) is what guarantees
   * the returned value is actually smaller than the input.
   */
  private truncate<T>(value: T): T {
    let serialized: string;
    try {
      serialized = JSON.stringify(value) || '{}';
    } catch {
      return { truncated: true } as unknown as T;
    }
    if (serialized.length <= MAX_INPUT_BYTES) return value;

    for (let end = Math.min(serialized.length, MAX_INPUT_BYTES - 1); end > 0; end -= 1) {
      for (const closer of ['}', ']', '"']) {
        try {
          return JSON.parse(serialized.slice(0, end) + closer);
        } catch {
          // Not a valid boundary here; step back and try again.
        }
      }
    }
    return { truncated: true } as unknown as T;
  }

  private async assertPolicy(orgId: string, id: string): Promise<PolicyDefinition> {
    const policy = await this.policyRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!policy) throw new NotFoundException(`Policy ${id} not found`);
    return policy;
  }

  private async assertRule(
    orgId: string,
    policyId: string,
    ruleId: string,
  ): Promise<PolicyRule> {
    const rule = await this.ruleRepo.findOne({
      where: { id: ruleId, organization_id: orgId, policy_id: policyId },
    });
    if (!rule) throw new NotFoundException(`Rule ${ruleId} not found`);
    return rule;
  }

  private async assertException(orgId: string, id: string): Promise<PolicyException> {
    const exception = await this.exceptionRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!exception) throw new NotFoundException(`Exception ${id} not found`);
    return exception;
  }

  private async audit(actor: any, orgId: string, action: string, resourceId: string, metadata: Record<string, unknown>) {
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor?.id || null,
      action,
      resource_type: 'policy',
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