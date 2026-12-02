import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { ProcurementPolicy } from './entities/procurement-policy.entity';
import { ApprovalMatrix } from './entities/approval-matrix.entity';
import { DelegationOfAuthority } from './entities/delegation-of-authority.entity';
import { PolicyEvaluation, PolicyEvaluationResult } from './entities/policy-evaluation.entity';
import {
  aggregateSeverity,
  bandForAmount,
  delegationCoversScope,
  escalationDueAt,
  isDelegationValid,
  normalizeCurrency,
  policyApplies,
  resolveApprovalChain,
  roundMoney,
  thresholdBreached,
  toNumber,
} from './procurement-policy-math.util';

export interface PpActor {
  id: string;
  organization_id: string;
}

export interface CreatePolicyInput {
  name?: unknown;
  description?: unknown;
  policy_type?: unknown;
  scope?: unknown;
  scope_ref?: unknown;
  threshold_amount?: unknown;
  currency?: unknown;
  condition?: unknown;
  action?: unknown;
  severity?: unknown;
  status?: unknown;
}

export interface CreateMatrixInput {
  name?: unknown;
  description?: unknown;
  currency?: unknown;
  min_amount?: unknown;
  max_amount?: unknown;
  approver_role?: unknown;
  approver_user_id?: unknown;
  sequence_order?: unknown;
  approval_type?: unknown;
  escalation_hours?: unknown;
  status?: unknown;
}

export interface CreateDelegationInput {
  delegator_id?: unknown;
  delegate_id?: unknown;
  max_amount?: unknown;
  currency?: unknown;
  scope?: unknown;
  scope_ref?: unknown;
  start_date?: unknown;
  end_date?: unknown;
  status?: unknown;
  reason?: unknown;
}

export interface EvaluateInput {
  entity_type?: unknown;
  entity_id?: unknown;
  entity_ref?: unknown;
  amount?: unknown;
  currency?: unknown;
  category?: unknown;
  supplier_ref?: unknown;
  department?: unknown;
  cost_center?: unknown;
}

const POLICY_TYPES = ['spend_threshold', 'category_restriction', 'supplier_restriction', 'approval_required', 'delegation', 'escalation'];
const SCOPES = ['global', 'category', 'supplier', 'department', 'cost_center'];
const ACTIONS = ['allow', 'block', 'require_approval', 'escalate', 'warn'];
const SEVERITIES = ['info', 'warning', 'critical'];
const STATUSES = ['draft', 'active', 'suspended', 'archived'];
const MATRIX_STATUSES = ['draft', 'active', 'suspended', 'archived'];
const DELEGATION_STATUSES = ['draft', 'active', 'expired', 'revoked'];
const MATRIX_TYPES = ['sequential', 'parallel', 'any_one'];

@Injectable()
export class ProcurementPolicyService {
  constructor(
    @InjectRepository(ProcurementPolicy) private readonly policyRepo: Repository<ProcurementPolicy>,
    @InjectRepository(ApprovalMatrix) private readonly matrixRepo: Repository<ApprovalMatrix>,
    @InjectRepository(DelegationOfAuthority) private readonly delegationRepo: Repository<DelegationOfAuthority>,
    @InjectRepository(PolicyEvaluation) private readonly evalRepo: Repository<PolicyEvaluation>,
    private readonly audit: AuditService,
  ) {}

  // ---- Policies ----
  async listPolicies(orgId: string, status?: string, type?: string) {
    const where: any = { organization_id: orgId };
    if (status) where.status = status;
    if (type) where.policy_type = type;
    return this.policyRepo.find({ where, order: { created_at: 'DESC' } });
  }

  async createPolicy(actor: PpActor, input: CreatePolicyInput) {
    const name = String(input.name || '').trim();
    if (!name) throw new Error('name is required');
    const policyType = POLICY_TYPES.includes(String(input.policy_type)) ? String(input.policy_type) : 'spend_threshold';
    const scope = SCOPES.includes(String(input.scope)) ? String(input.scope) : 'global';
    const action = ACTIONS.includes(String(input.action)) ? String(input.action) : 'require_approval';
    const severity = SEVERITIES.includes(String(input.severity)) ? String(input.severity) : 'warning';
    const status = STATUSES.includes(String(input.status)) ? String(input.status) : 'draft';
    const currency = normalizeCurrency(input.currency);
    const entity = this.policyRepo.create({
      organization_id: actor.organization_id,
      name,
      description: input.description ? String(input.description) : null,
      policy_type: policyType as any,
      scope: scope as any,
      scope_ref: input.scope_ref ? String(input.scope_ref) : null,
      threshold_amount: input.threshold_amount !== undefined ? roundMoney(toNumber(input.threshold_amount)) : null,
      currency,
      condition: input.condition ? String(input.condition) : null,
      action: action as any,
      severity: severity as any,
      status: status as any,
      created_by: actor.id,
    });
    const saved = await this.policyRepo.save(entity);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'procurement_policy.created',
      resource_type: 'procurement_policy',
      resource_id: saved.id,
      metadata: { name, policy_type: policyType, scope },
    });
    return saved;
  }

  async updatePolicy(actor: PpActor, id: string, input: CreatePolicyInput) {
    const existing = await this.policyRepo.findOne({ where: { id, organization_id: actor.organization_id } });
    if (!existing) throw new NotFoundException('policy not found');
    if (input.name !== undefined) existing.name = String(input.name || '').trim() || existing.name;
    if (input.description !== undefined) existing.description = input.description ? String(input.description) : null;
    if (input.policy_type !== undefined && POLICY_TYPES.includes(String(input.policy_type))) existing.policy_type = String(input.policy_type) as any;
    if (input.scope !== undefined && SCOPES.includes(String(input.scope))) existing.scope = String(input.scope) as any;
    if (input.scope_ref !== undefined) existing.scope_ref = input.scope_ref ? String(input.scope_ref) : null;
    if (input.threshold_amount !== undefined) existing.threshold_amount = roundMoney(toNumber(input.threshold_amount));
    if (input.currency !== undefined) existing.currency = normalizeCurrency(input.currency);
    if (input.condition !== undefined) existing.condition = input.condition ? String(input.condition) : null;
    if (input.action !== undefined && ACTIONS.includes(String(input.action))) existing.action = String(input.action) as any;
    if (input.severity !== undefined && SEVERITIES.includes(String(input.severity))) existing.severity = String(input.severity) as any;
    if (input.status !== undefined && STATUSES.includes(String(input.status))) existing.status = String(input.status) as any;
    const saved = await this.policyRepo.save(existing);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'procurement_policy.updated',
      resource_type: 'procurement_policy',
      resource_id: saved.id,
      metadata: { status: saved.status },
    });
    return saved;
  }

  async deletePolicy(actor: PpActor, id: string) {
    const existing = await this.policyRepo.findOne({ where: { id, organization_id: actor.organization_id } });
    if (!existing) throw new NotFoundException('policy not found');
    await this.policyRepo.remove(existing);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'procurement_policy.deleted',
      resource_type: 'procurement_policy',
      resource_id: id,
      metadata: {},
    });
    return { id, deleted: true };
  }

  // ---- Approval matrices ----
  async listMatrices(orgId: string, status?: string) {
    const where: any = { organization_id: orgId };
    if (status) where.status = status;
    return this.matrixRepo.find({ where, order: { min_amount: 'ASC', sequence_order: 'ASC' } });
  }

  async createMatrix(actor: PpActor, input: CreateMatrixInput) {
    const name = String(input.name || '').trim();
    if (!name) throw new Error('name is required');
    const status = MATRIX_STATUSES.includes(String(input.status)) ? String(input.status) : 'draft';
    const approvalType = MATRIX_TYPES.includes(String(input.approval_type)) ? String(input.approval_type) : 'sequential';
    const currency = normalizeCurrency(input.currency);
    const entity = this.matrixRepo.create({
      organization_id: actor.organization_id,
      name,
      description: input.description ? String(input.description) : null,
      currency,
      min_amount: roundMoney(toNumber(input.min_amount)),
      max_amount: input.max_amount === undefined || input.max_amount === null || input.max_amount === '' ? null : roundMoney(toNumber(input.max_amount)),
      approver_role: input.approver_role ? String(input.approver_role) : null,
      approver_user_id: input.approver_user_id ? String(input.approver_user_id) : null,
      sequence_order: Math.max(1, Math.trunc(toNumber(input.sequence_order) || 1)),
      approval_type: approvalType as any,
      escalation_hours: Math.max(1, Math.trunc(toNumber(input.escalation_hours) || 48)),
      status: status as any,
      created_by: actor.id,
    });
    const saved = await this.matrixRepo.save(entity);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'approval_matrix.created',
      resource_type: 'approval_matrix',
      resource_id: saved.id,
      metadata: { name, min_amount: saved.min_amount, max_amount: saved.max_amount },
    });
    return saved;
  }

  async updateMatrix(actor: PpActor, id: string, input: CreateMatrixInput) {
    const existing = await this.matrixRepo.findOne({ where: { id, organization_id: actor.organization_id } });
    if (!existing) throw new NotFoundException('matrix not found');
    if (input.name !== undefined) existing.name = String(input.name || '').trim() || existing.name;
    if (input.description !== undefined) existing.description = input.description ? String(input.description) : null;
    if (input.currency !== undefined) existing.currency = normalizeCurrency(input.currency);
    if (input.min_amount !== undefined) existing.min_amount = roundMoney(toNumber(input.min_amount));
    if (input.max_amount !== undefined) existing.max_amount = input.max_amount === null || input.max_amount === '' ? null : roundMoney(toNumber(input.max_amount));
    if (input.approver_role !== undefined) existing.approver_role = input.approver_role ? String(input.approver_role) : null;
    if (input.approver_user_id !== undefined) existing.approver_user_id = input.approver_user_id ? String(input.approver_user_id) : null;
    if (input.sequence_order !== undefined) existing.sequence_order = Math.max(1, Math.trunc(toNumber(input.sequence_order) || 1));
    if (input.approval_type !== undefined && MATRIX_TYPES.includes(String(input.approval_type))) existing.approval_type = String(input.approval_type) as any;
    if (input.escalation_hours !== undefined) existing.escalation_hours = Math.max(1, Math.trunc(toNumber(input.escalation_hours) || 48));
    if (input.status !== undefined && MATRIX_STATUSES.includes(String(input.status))) existing.status = String(input.status) as any;
    const saved = await this.matrixRepo.save(existing);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'approval_matrix.updated',
      resource_type: 'approval_matrix',
      resource_id: saved.id,
      metadata: { status: saved.status },
    });
    return saved;
  }

  async deleteMatrix(actor: PpActor, id: string) {
    const existing = await this.matrixRepo.findOne({ where: { id, organization_id: actor.organization_id } });
    if (!existing) throw new NotFoundException('matrix not found');
    await this.matrixRepo.remove(existing);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'approval_matrix.deleted',
      resource_type: 'approval_matrix',
      resource_id: id,
      metadata: {},
    });
    return { id, deleted: true };
  }

  // ---- Delegations ----
  async listDelegations(orgId: string, status?: string) {
    const where: any = { organization_id: orgId };
    if (status) where.status = status;
    return this.delegationRepo.find({ where, order: { created_at: 'DESC' } });
  }

  async createDelegation(actor: PpActor, input: CreateDelegationInput) {
    const delegator = String(input.delegator_id || '').trim();
    const delegate = String(input.delegate_id || '').trim();
    if (!delegator || !delegate) throw new Error('delegator_id and delegate_id are required');
    if (delegator === delegate) throw new Error('delegator and delegate must differ');
    const status = DELEGATION_STATUSES.includes(String(input.status)) ? String(input.status) : 'draft';
    const scope = SCOPES.includes(String(input.scope)) ? String(input.scope) : 'global';
    const currency = normalizeCurrency(input.currency);
    const start = String(input.start_date || '').trim();
    const end = String(input.end_date || '').trim();
    if (!start || !end) throw new Error('start_date and end_date are required');
    const entity = this.delegationRepo.create({
      organization_id: actor.organization_id,
      delegator_id: delegator,
      delegate_id: delegate,
      max_amount: roundMoney(toNumber(input.max_amount)),
      currency,
      scope: scope as any,
      scope_ref: input.scope_ref ? String(input.scope_ref) : null,
      start_date: start,
      end_date: end,
      status: status as any,
      reason: input.reason ? String(input.reason) : null,
      created_by: actor.id,
    });
    const saved = await this.delegationRepo.save(entity);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'delegation.created',
      resource_type: 'delegation_of_authority',
      resource_id: saved.id,
      metadata: { delegator, delegate, max_amount: saved.max_amount },
    });
    return saved;
  }

  async revokeDelegation(actor: PpActor, id: string) {
    const existing = await this.delegationRepo.findOne({ where: { id, organization_id: actor.organization_id } });
    if (!existing) throw new NotFoundException('delegation not found');
    existing.status = 'revoked' as any;
    const saved = await this.delegationRepo.save(existing);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'delegation.revoked',
      resource_type: 'delegation_of_authority',
      resource_id: saved.id,
      metadata: {},
    });
    return saved;
  }

  // ---- Evaluation ----
  async evaluate(actor: PpActor, input: EvaluateInput) {
    const entityType = String(input.entity_type || 'purchase_order').trim();
    const entityId = String(input.entity_id || '').trim();
    if (!entityId) throw new Error('entity_id is required');
    const amount = roundMoney(toNumber(input.amount));
    const currency = normalizeCurrency(input.currency);
    const scope = input.category ? 'category' : input.supplier_ref ? 'supplier' : input.department ? 'department' : input.cost_center ? 'cost_center' : 'global';
    const scopeRef = (input.category || input.supplier_ref || input.department || input.cost_center || null) as string | null;

    const policies = await this.policyRepo.find({ where: { organization_id: actor.organization_id, status: 'active' } });
    const applicablePolicies = policies.filter((p) => policyApplies(p, scope, scopeRef));

    const violations: any[] = [];
    let result: PolicyEvaluationResult = 'allowed';
    for (const p of applicablePolicies) {
      if (p.policy_type === 'spend_threshold' && p.threshold_amount !== null && p.threshold_amount !== undefined) {
        const breached = thresholdBreached(amount, Number(p.threshold_amount), 'gt');
        if (breached && (p.action === 'block' || p.action === 'require_approval' || p.action === 'escalate' || p.action === 'warn')) {
          violations.push({
            policy_id: p.id,
            policy_name: p.name,
            policy_type: p.policy_type,
            severity: p.severity,
            action: p.action,
            message: `Amount ${amount} exceeds threshold ${p.threshold_amount} ${p.currency}`,
          });
        }
      }
      if (p.policy_type === 'category_restriction' && p.scope_ref && scope === 'category' && p.scope_ref === scopeRef) {
        if (p.action === 'block') {
          violations.push({ policy_id: p.id, policy_name: p.name, policy_type: p.policy_type, severity: p.severity, action: 'block', message: `Category ${scopeRef} is restricted` });
        }
      }
      if (p.policy_type === 'supplier_restriction' && p.scope_ref && scope === 'supplier' && p.scope_ref === scopeRef) {
        if (p.action === 'block') {
          violations.push({ policy_id: p.id, policy_name: p.name, policy_type: p.policy_type, severity: p.severity, action: 'block', message: `Supplier ${scopeRef} is restricted` });
        }
      }
    }

    // Determine result from violations + actions
    const hasBlock = violations.some((v) => v.action === 'block');
    const hasEscalate = violations.some((v) => v.action === 'escalate');
    const hasRequire = violations.some((v) => v.action === 'require_approval');
    const hasWarn = violations.some((v) => v.action === 'warn');

    if (hasBlock) result = 'blocked';
    else if (hasEscalate) result = 'escalated';
    else if (hasRequire) result = 'approval_required';
    else if (hasWarn) result = 'warned';
    else result = 'allowed';

    // Approval chain resolution from matrices
    const matrices = await this.matrixRepo.find({ where: { organization_id: actor.organization_id, status: 'active' } });
    const applicableMatrices = matrices.filter((m) => normalizeCurrency(m.currency) === currency);
    const chain = resolveApprovalChain(
      applicableMatrices.map((m) => ({
        id: m.id,
        min_amount: Number(m.min_amount),
        max_amount: m.max_amount === null ? null : Number(m.max_amount),
        approver_role: m.approver_role,
        approver_user_id: m.approver_user_id,
        sequence_order: m.sequence_order,
        approval_type: m.approval_type,
        escalation_hours: m.escalation_hours,
      })),
      amount,
    );

    const requiredApprovals = chain.map((b) => ({
      matrix_id: b.id,
      approver_role: b.approver_role,
      approver_user_id: b.approver_user_id,
      approval_type: b.approval_type,
      escalation_hours: b.escalation_hours,
      escalation_due_at: escalationDueAt(new Date(), b.escalation_hours).toISOString(),
    }));

    if (requiredApprovals.length && result === 'allowed') {
      result = 'approval_required';
    }

    // Delegations: if a delegation covers this, note it
    const delegations = await this.delegationRepo.find({ where: { organization_id: actor.organization_id, status: 'active' } });
    const validDelegations = delegations.filter((d) =>
      isDelegationValid(d, amount, currency, new Date()) && delegationCoversScope(d, scope, scopeRef),
    );

    const evalEntity = this.evalRepo.create({
      organization_id: actor.organization_id,
      entity_type: entityType,
      entity_id: entityId,
      entity_ref: input.entity_ref ? String(input.entity_ref) : null,
      amount,
      currency,
      result: result as any,
      violations: violations.length ? JSON.stringify(violations) : null,
      required_approvals: requiredApprovals.length ? JSON.stringify(requiredApprovals) : null,
      evaluated_by: actor.id,
      evaluated_at: new Date(),
    });
    const savedEval = await this.evalRepo.save(evalEntity);

    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'procurement_policy.evaluated',
      resource_type: 'policy_evaluation',
      resource_id: savedEval.id,
      metadata: { entity_type: entityType, entity_id: entityId, result, violations: violations.length },
    });

    return {
      evaluation_id: savedEval.id,
      result,
      severity: aggregateSeverity(violations),
      violations,
      required_approvals: requiredApprovals,
      valid_delegations: validDelegations.map((d) => ({ id: d.id, delegate_id: d.delegate_id, max_amount: d.max_amount })),
      evaluated_at: savedEval.evaluated_at,
    };
  }

  async listEvaluations(orgId: string, entityType?: string, result?: string) {
    const where: any = { organization_id: orgId };
    if (entityType) where.entity_type = entityType;
    if (result) where.result = result;
    return this.evalRepo.find({ where, order: { evaluated_at: 'DESC' }, take: 200 });
  }

  async summary(orgId: string) {
    const policies = await this.policyRepo.find({ where: { organization_id: orgId } });
    const matrices = await this.matrixRepo.find({ where: { organization_id: orgId } });
    const delegations = await this.delegationRepo.find({ where: { organization_id: orgId } });
    const evals = await this.evalRepo.find({ where: { organization_id: orgId } });
    const byResult: Record<string, number> = {};
    for (const e of evals) byResult[e.result] = (byResult[e.result] || 0) + 1;
    return {
      policies: {
        total: policies.length,
        active: policies.filter((p) => p.status === 'active').length,
        by_type: policies.reduce((acc: any, p) => {
          acc[p.policy_type] = (acc[p.policy_type] || 0) + 1;
          return acc;
        }, {}),
      },
      matrices: {
        total: matrices.length,
        active: matrices.filter((m) => m.status === 'active').length,
      },
      delegations: {
        total: delegations.length,
        active: delegations.filter((d) => d.status === 'active').length,
      },
      evaluations: {
        total: evals.length,
        by_result: byResult,
      },
    };
  }
}
