import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AuditService } from '../audit/audit.service';
import {
  optionalDate,
  optionalUuid,
  requireDate,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import { DataSource, Repository } from 'typeorm';
import {
  ClmContract,
  ClmContractVersion,
  ClmContractAmendment,
  ClmContractAlert,
  CONTRACT_STATUS,
  CONTRACT_TYPE,
} from './entities/index';

type Actor = { id?: string; user_id?: string; organization_id: string };

const CONTRACT_TRANSITIONS: Record<string, string[]> = {
  draft: ['under_review', 'cancelled'],
  under_review: ['pending_approval', 'draft', 'rejected'],
  pending_approval: ['active', 'rejected'],
  active: ['expired', 'terminated', 'suspended', 'renewed'],
  expired: ['renewed', 'terminated'],
  terminated: [],
  renewed: ['active', 'expired', 'terminated'],
  suspended: ['active', 'terminated'],
};

@Injectable()
export class ContractManagementService {
  constructor(
    @InjectRepository(ClmContract) private readonly contracts: Repository<ClmContract>,
    @InjectRepository(ClmContractVersion)
    private readonly versions: Repository<ClmContractVersion>,
    @InjectRepository(ClmContractAmendment)
    private readonly amendments: Repository<ClmContractAmendment>,
    @InjectRepository(ClmContractAlert)
    private readonly alerts: Repository<ClmContractAlert>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private async writeAudit(
    actor: Actor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata: Record<string, unknown> = {},
  ): Promise<void> {
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id || actor.user_id,
      action,
      resource_type: resourceType,
      resource_id: resourceId,
      metadata,
    });
  }

  private emit(orgId: string, topic: string, data: Record<string, unknown>): void {
    try {
      this.webhooks?.dispatchEvent(orgId, topic, data);
    } catch {
      // Event delivery must never roll back a contract operation.
    }
  }

  private async nextNumber(
    prefix: string,
    orgId: string,
    repo: Repository<any>,
    field: string,
  ): Promise<string> {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const stamp = `${start.getFullYear()}${String(start.getMonth() + 1).padStart(2, '0')}${String(start.getDate()).padStart(2, '0')}`;
    let sequence = (await repo.count({ where: { organization_id: orgId } })) + 1;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const number = `${prefix}-${stamp}-${String(sequence).padStart(4, '0')}`;
      const existing = await repo
        .createQueryBuilder('doc')
        .where('doc.organization_id = :orgId', { orgId })
        .andWhere(`doc.${field} = :number`, { number })
        .getOne();
      if (!existing) return number;
      sequence += 1;
    }
    throw new ConflictException('Unable to allocate a unique document number');
  }

  private async getContract(orgId: string, id: string): Promise<ClmContract> {
    const contract = await this.contracts.findOne({ where: { id, organization_id: orgId } });
    if (!contract) throw new NotFoundException('Contract not found');
    return contract;
  }

  private round2(value: number): number {
    return Math.round(value * 100) / 100;
  }

  private providedUuid(value: unknown, field: string): boolean {
    if (value === undefined || value === null || value === '') return false;
    try {
      optionalUuid(value, field);
      return true;
    } catch {
      return false;
    }
  }

  // ---------------------------------------------------------------------
  // Contracts
  // ---------------------------------------------------------------------

  async createContract(actor: Actor, body: any): Promise<ClmContract> {
    requireFields(body, ['title', 'type', 'total_value']);
    const contract = this.contracts.create({
      organization_id: actor.organization_id,
      contract_number: await this.nextNumber('CTR', actor.organization_id, this.contracts, 'contract_number'),
      title: requireString(body.title, 'title', { required: true, max: 240 }),
      description: requireString(body.description ?? '', 'description', { max: 4000 }),
      type: requireEnum(body.type, 'type', CONTRACT_TYPE),
      status: 'draft',
      parties: Array.isArray(body.parties) ? body.parties.map((p: any) => ({
        id: requireString(p.id ?? `party-${Date.now()}`, 'party.id', { max: 100 }),
        name: requireString(p.name, 'party.name', { required: true, max: 160 }),
        role: requireEnum(p.role ?? 'buyer', 'party.role', ['buyer', 'seller', 'service_provider', 'licensee', 'licensor'] as const),
        contact_name: requireString(p.contact_name ?? '', 'party.contact_name', { max: 160 }),
        contact_email: requireString(p.contact_email ?? '', 'party.contact_email', { max: 240 }),
        contact_phone: requireString(p.contact_phone ?? '', 'party.contact_phone', { max: 40 }),
        address: requireString(p.address ?? '', 'party.address', { max: 500 }),
        tax_id: requireString(p.tax_id ?? '', 'party.tax_id', { max: 80 }),
      })) : [],
      total_value: this.round2(
        requireNumber(body.total_value ?? body.total_amount, 'total_value', {
          required: true,
          min: 0,
        }),
      ),
      currency: requireString(body.currency ?? 'USD', 'currency', { max: 10 }),
      effective_date: body.effective_date ? requireDate(body.effective_date, 'effective_date') : null,
      expires_at: body.expires_at ? requireDate(body.expires_at, 'expires_at') : null,
      milestones: Array.isArray(body.milestones) ? body.milestones.map((m: any) => ({
        id: requireString(m.id ?? `mile-${Date.now()}`, 'milestone.id', { max: 100 }),
        title: requireString(m.title, 'milestone.title', { required: true, max: 200 }),
        description: requireString(m.description ?? '', 'milestone.description', { max: 1000 }),
        due_date: requireString(m.due_date, 'milestone.due_date', { max: 40 }),
        status: requireEnum(m.status ?? 'pending', 'milestone.status', ['pending', 'completed', 'overdue', 'cancelled'] as const),
        owner: requireString(m.owner ?? '', 'milestone.owner', { max: 160 }),
      })) : [],
      obligations: Array.isArray(body.obligations) ? body.obligations.map((o: any) => ({
        id: requireString(o.id ?? `obl-${Date.now()}`, 'obligation.id', { max: 100 }),
        title: requireString(o.title, 'obligation.title', { required: true, max: 200 }),
        description: requireString(o.description ?? '', 'obligation.description', { max: 1000 }),
        due_date: requireString(o.due_date, 'obligation.due_date', { max: 40 }),
        status: requireEnum(o.status ?? 'pending', 'obligation.status', ['pending', 'fulfilled', 'overdue', 'waived'] as const),
        owner: requireString(o.owner ?? '', 'obligation.owner', { max: 160 }),
        evidence_url: requireString(o.evidence_url ?? '', 'obligation.evidence_url', { max: 500 }),
      })) : [],
      terms: Array.isArray(body.terms) ? body.terms.map((t: any) => ({
        id: requireString(t.id ?? `term-${Date.now()}`, 'term.id', { max: 100 }),
        title: requireString(t.title, 'term.title', { required: true, max: 200 }),
        description: requireString(t.description ?? '', 'term.description', { max: 1000 }),
        clause_type: requireString(t.clause_type ?? '', 'term.clause_type', { max: 100 }),
        value: requireString(t.value ?? '', 'term.value', { max: 500 }),
        risk_level: requireEnum(t.risk_level ?? 'medium', 'term.risk_level', ['low', 'medium', 'high', 'critical'] as const),
      })) : [],
      renewal: {
        auto_renew: Boolean(body.auto_renew),
        renewal_notice_days: requireNumber(body.renewal_notice_days ?? 30, 'renewal_notice_days', { min: 1, max: 365 }) ?? 30,
        renewal_term_months: requireNumber(body.renewal_term_months ?? 12, 'renewal_term_months', { min: 1, max: 360 }) ?? 12,
        renewal_price_change_percent: this.round2(requireNumber(body.renewal_price_change_percent ?? 0, 'renewal_price_change_percent', { min: -100, max: 100 })),
        last_reviewed: null,
        next_review_due: body.next_review_due ? requireDate(body.next_review_due, 'next_review_due').toISOString() : null,
      },
      documents: Array.isArray(body.documents) ? body.documents.map((d: any) => ({
        id: requireString(d.id ?? `doc-${Date.now()}`, 'document.id', { max: 100 }),
        file_name: requireString(d.file_name, 'document.file_name', { required: true, max: 240 }),
        file_url: requireString(d.file_url, 'document.file_url', { required: true, max: 500 }),
        file_size: requireNumber(d.file_size ?? 0, 'document.file_size', { min: 0 }),
        uploaded_at: new Date().toISOString(),
        uploaded_by: actor.id || actor.user_id || 'system',
      })) : [],
      notes: requireString(body.notes ?? '', 'notes', { max: 4000 }),
      internal_notes: requireString(body.internal_notes ?? '', 'internal_notes', { max: 4000 }),
      owner_id: this.providedUuid(body.owner_id, 'owner_id') ? body.owner_id : null,
      approver_id: this.providedUuid(body.approver_id, 'approver_id') ? body.approver_id : null,
      is_auto_renew: Boolean(body.auto_renew),
      renewal_notice_days: requireNumber(body.renewal_notice_days ?? 30, 'renewal_notice_days', { min: 1, max: 365 }) ?? 30,
      last_reviewed_at: null,
      next_review_due_at: body.next_review_due ? requireDate(body.next_review_due, 'next_review_due') : null,
      created_by: actor.id || actor.user_id || null,
    });
    const saved = await this.contracts.save(contract);

    await this.createVersion(actor, saved.id, 'Initial version', saved);

    await this.writeAudit(actor, 'clm.contract.created', 'clm_contract', saved.id, {
      contract_number: saved.contract_number,
      type: saved.type,
      total_value: saved.total_value,
    });
    this.emit(actor.organization_id, 'clm.contract.created', { id: saved.id, contract_number: saved.contract_number });
    return saved;
  }

  async listContracts(orgId: string, filters: {
    status?: string;
    type?: string;
    owner_id?: string;
    from?: string;
    to?: string;
    q?: string;
  } = {}): Promise<ClmContract[]> {
    const qb = this.contracts.createQueryBuilder('ctr').where('ctr.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('ctr.status = :status', { status: filters.status });
    if (filters.type) qb.andWhere('ctr.type = :type', { type: filters.type });
    if (filters.owner_id) qb.andWhere('ctr.owner_id = :ownerId', { ownerId: filters.owner_id });
    if (filters.from) qb.andWhere('ctr.created_at >= :from', { from: optionalDate(filters.from, 'from') });
    if (filters.to) qb.andWhere('ctr.created_at <= :to', { to: optionalDate(filters.to, 'to') });
    if (filters.q) qb.andWhere('(ctr.contract_number ILIKE :q OR ctr.title ILIKE :q OR ctr.description ILIKE :q)', { q: `%${filters.q}%` });
    return qb.orderBy('ctr.created_at', 'DESC').getMany();
  }

  async getContractDetail(orgId: string, id: string): Promise<{
    contract: ClmContract;
    versions: ClmContractVersion[];
    amendments: ClmContractAmendment[];
    alerts: ClmContractAlert[];
  }> {
    const contract = await this.getContract(orgId, id);
    const [versions, amendments, alerts] = await Promise.all([
      this.versions.find({ where: { organization_id: orgId, contract_id: id }, order: { created_at: 'DESC' } }),
      this.amendments.find({ where: { organization_id: orgId, contract_id: id }, order: { created_at: 'DESC' } }),
      this.alerts.find({ where: { organization_id: orgId, contract_id: id }, order: { created_at: 'DESC' } }),
    ]);
    return { contract, versions, amendments, alerts };
  }

  private async createVersion(actor: Actor, contractId: string, summary: string, snapshot: ClmContract): Promise<ClmContractVersion> {
    const latest = await this.versions.findOne({
      where: { organization_id: actor.organization_id, contract_id: contractId },
      order: { created_at: 'DESC' },
    });
    const nextVersion = latest ? `v${Number(latest.version_number.replace('v', '')) + 1}` : 'v1';
    const version = this.versions.create({
      organization_id: actor.organization_id,
      contract_id: contractId,
      version_number: nextVersion,
      change_summary: summary,
      snapshot: snapshot as any,
      created_by: actor.id || actor.user_id || null,
    });
    return this.versions.save(version);
  }

  async updateContract(actor: Actor, id: string, body: any): Promise<ClmContract> {
    const contract = await this.getContract(actor.organization_id, id);
    if (contract.status !== 'draft') throw new ConflictException('Only draft contracts can be updated');

    const allowed: Array<keyof ClmContract> = [
      'title', 'description', 'type', 'total_value', 'currency', 'effective_date',
      'expires_at', 'notes', 'internal_notes', 'owner_id', 'approver_id',
      'is_auto_renew', 'renewal_notice_days', 'next_review_due_at',
    ];
    for (const key of allowed) {
      if (body?.[key] === undefined) continue;
      (contract as any)[key] = body[key];
    }

    if (body.parties) contract.parties = body.parties;
    if (body.milestones) contract.milestones = body.milestones;
    if (body.obligations) contract.obligations = body.obligations;
    if (body.terms) contract.terms = body.terms;
    if (body.documents) contract.documents = body.documents;

    const saved = await this.contracts.save(contract);
    await this.createVersion(actor, saved.id, 'Contract updated', saved);

    await this.writeAudit(actor, 'clm.contract.updated', 'clm_contract', saved.id, {});
    this.emit(actor.organization_id, 'clm.contract.updated', { id: saved.id });
    return saved;
  }

  async submitForReview(actor: Actor, id: string): Promise<ClmContract> {
    const contract = await this.getContract(actor.organization_id, id);
    if (contract.status !== 'draft') throw new ConflictException('Only a draft contract can be submitted for review');
    contract.status = 'under_review';
    const saved = await this.contracts.save(contract);
    await this.writeAudit(actor, 'clm.contract.submitted_for_review', 'clm_contract', saved.id, {});
    this.emit(actor.organization_id, 'clm.contract.submitted_for_review', { id: saved.id });
    return saved;
  }

  async approveContract(actor: Actor, id: string): Promise<ClmContract> {
    const contract = await this.getContract(actor.organization_id, id);
    if (contract.status !== 'pending_approval') throw new ConflictException('Only a pending approval contract can be approved');
    contract.status = 'active';
    contract.approver_id = actor.id || actor.user_id || null;
    contract.approved_at = new Date();
    const saved = await this.contracts.save(contract);
    await this.writeAudit(actor, 'clm.contract.approved', 'clm_contract', saved.id, {});
    this.emit(actor.organization_id, 'clm.contract.approved', { id: saved.id });
    return saved;
  }

  async rejectContract(actor: Actor, id: string, body: any): Promise<ClmContract> {
    const contract = await this.getContract(actor.organization_id, id);
    if (!['under_review', 'pending_approval'].includes(contract.status)) {
      throw new ConflictException('Only a review or pending approval contract can be rejected');
    }
    contract.status = 'draft';
    const saved = await this.contracts.save(contract);
    await this.writeAudit(actor, 'clm.contract.rejected', 'clm_contract', saved.id, {
      reason: requireString(body?.reason ?? '', 'reason', { max: 1000 }),
    });
    this.emit(actor.organization_id, 'clm.contract.rejected', { id: saved.id });
    return saved;
  }

  async signContract(actor: Actor, id: string): Promise<ClmContract> {
    const contract = await this.getContract(actor.organization_id, id);
    if (contract.status !== 'active') throw new ConflictException('Only an active contract can be signed');
    contract.signed_at = new Date();
    const saved = await this.contracts.save(contract);
    await this.writeAudit(actor, 'clm.contract.signed', 'clm_contract', saved.id, {});
    this.emit(actor.organization_id, 'clm.contract.signed', { id: saved.id });
    return saved;
  }

  async renewContract(actor: Actor, id: string, body: any): Promise<ClmContract> {
    const contract = await this.getContract(actor.organization_id, id);
    if (!['active', 'expired', 'renewed'].includes(contract.status)) {
      throw new ConflictException('Only an active, expired, or renewed contract can be renewed');
    }
    contract.status = 'renewed';
    const renewal = contract.renewal as any;
    if (renewal.next_review_due) {
      const nextReview = new Date(renewal.next_review_due);
      nextReview.setMonth(nextReview.getMonth() + (renewal.renewal_term_months || 12));
      renewal.next_review_due = nextReview.toISOString();
    }
    renewal.last_reviewed = new Date().toISOString();
    contract.renewal = renewal;
    const saved = await this.contracts.save(contract);
    await this.writeAudit(actor, 'clm.contract.renewed', 'clm_contract', saved.id, {
      renewal_term_months: renewal.renewal_term_months,
    });
    this.emit(actor.organization_id, 'clm.contract.renewed', { id: saved.id });
    return saved;
  }

  async terminateContract(actor: Actor, id: string, body: any): Promise<ClmContract> {
    const contract = await this.getContract(actor.organization_id, id);
    if (!['active', 'suspended', 'renewed'].includes(contract.status)) {
      throw new ConflictException('Only an active, suspended, or renewed contract can be terminated');
    }
    contract.status = 'terminated';
    contract.terminated_at = new Date();
    contract.termination_reason = requireString(body?.reason ?? '', 'reason', { max: 1000 });
    const saved = await this.contracts.save(contract);
    await this.writeAudit(actor, 'clm.contract.terminated', 'clm_contract', saved.id, {
      reason: saved.termination_reason,
    });
    this.emit(actor.organization_id, 'clm.contract.terminated', { id: saved.id });
    return saved;
  }

  async suspendContract(actor: Actor, id: string): Promise<ClmContract> {
    const contract = await this.getContract(actor.organization_id, id);
    if (contract.status !== 'active') throw new ConflictException('Only an active contract can be suspended');
    contract.status = 'suspended';
    const saved = await this.contracts.save(contract);
    await this.writeAudit(actor, 'clm.contract.suspended', 'clm_contract', saved.id, {});
    this.emit(actor.organization_id, 'clm.contract.suspended', { id: saved.id });
    return saved;
  }

  async createAmendment(actor: Actor, id: string, body: any): Promise<ClmContractAmendment> {
    const contract = await this.getContract(actor.organization_id, id);
    requireFields(body, ['title', 'description']);
    const amendment = this.amendments.create({
      organization_id: actor.organization_id,
      contract_id: contract.id,
      amendment_number: await this.nextNumber('CTR-AMD', actor.organization_id, this.amendments, 'amendment_number'),
      title: requireString(body.title, 'title', { required: true, max: 200 }),
      description: requireString(body.description, 'description', { required: true, max: 2000 }),
      status: 'draft',
      value_change: this.round2(requireNumber(body.value_change ?? 0, 'value_change', { min: -100000000, max: 100000000 })),
      effective_date: body.effective_date ? requireDate(body.effective_date, 'effective_date') : null,
      created_by: actor.id || actor.user_id || null,
    });
    const saved = await this.amendments.save(amendment);
    await this.writeAudit(actor, 'clm.contract.amendment.created', 'clm_contract_amendment', saved.id, {
      contract_id: contract.id,
      value_change: saved.value_change,
    });
    this.emit(actor.organization_id, 'clm.contract.amendment.created', { id: saved.id, contract_id: contract.id });
    return saved;
  }

  async createAlert(actor: Actor, id: string, body: any): Promise<ClmContractAlert> {
    const contract = await this.getContract(actor.organization_id, id);
    requireFields(body, ['type', 'title', 'due_at']);
    const alert = this.alerts.create({
      organization_id: actor.organization_id,
      contract_id: contract.id,
      type: requireEnum(body.type, 'type', ['expiry', 'renewal', 'review', 'milestone', 'obligation', 'termination'] as const),
      severity: requireEnum(body.severity ?? 'medium', 'severity', ['low', 'medium', 'high', 'critical'] as const),
      title: requireString(body.title, 'title', { required: true, max: 200 }),
      message: requireString(body.message ?? '', 'message', { max: 2000 }),
      due_at: requireDate(body.due_at, 'due_at'),
      acknowledged: false,
      resolved: false,
      created_by: actor.id || actor.user_id || null,
    });
    const saved = await this.alerts.save(alert);
    await this.writeAudit(actor, 'clm.contract.alert.created', 'clm_contract_alert', saved.id, {
      contract_id: contract.id,
      type: saved.type,
    });
    this.emit(actor.organization_id, 'clm.contract.alert.created', { id: saved.id, contract_id: contract.id });
    return saved;
  }

  async acknowledgeAlert(actor: Actor, id: string): Promise<ClmContractAlert> {
    const alert = await this.alerts.findOne({ where: { id, organization_id: actor.organization_id } });
    if (!alert) throw new NotFoundException('Alert not found');
    alert.acknowledged = true;
    alert.acknowledged_by = actor.id || actor.user_id || null;
    alert.acknowledged_at = new Date();
    const saved = await this.alerts.save(alert);
    await this.writeAudit(actor, 'clm.contract.alert.acknowledged', 'clm_contract_alert', saved.id, {});
    return saved;
  }

  async checkExpirations(orgId: string): Promise<{ expiring: number; expired: number; contracts: ClmContract[] }> {
    const now = new Date();
    const thirtyDays = new Date(now.getTime() + 30 * 86_400_000);
    const contracts = await this.contracts.find({
      where: { organization_id: orgId, status: 'active' },
    });
    let expiring = 0;
    let expired = 0;
    for (const contract of contracts) {
      const expiresAt = contract.expires_at ? new Date(contract.expires_at as any) : null;
      if (expiresAt && Number.isFinite(expiresAt.getTime()) && expiresAt < now) {
        expired += 1;
        contract.status = 'expired';
        await this.contracts.save(contract);
      } else if (expiresAt && Number.isFinite(expiresAt.getTime()) && expiresAt <= thirtyDays) {
        expiring += 1;
        this.emit(orgId, 'clm.contract.expiring_soon', {
          contract_id: contract.id,
          contract_number: contract.contract_number,
          expires_at: contract.expires_at,
        });
      }
    }
    return { expiring, expired, contracts };
  }

  async getSummary(orgId: string): Promise<Record<string, unknown>> {
    const all = await this.contracts.find({ where: { organization_id: orgId } });
    const byStatus = all.reduce<Record<string, number>>((acc, c) => {
      acc[c.status] = (acc[c.status] || 0) + 1;
      return acc;
    }, {});
    const byType = all.reduce<Record<string, number>>((acc, c) => {
      acc[c.type] = (acc[c.type] || 0) + 1;
      return acc;
    }, {});
    const totalValue = all.reduce((sum, c) => sum + Number(c.total_value), 0);
    const now = new Date();
    const thirtyDays = new Date(now.getTime() + 30 * 86_400_000);
    const expiringSoon = all.filter((c) => {
      const exp = c.expires_at ? new Date(c.expires_at as any) : null;
      return c.status === 'active' && exp && Number.isFinite(exp.getTime()) && exp <= thirtyDays && exp >= now;
    }).length;
    const expired = all.filter((c) => {
      const exp = c.expires_at ? new Date(c.expires_at as any) : null;
      return c.status === 'active' && exp && Number.isFinite(exp.getTime()) && exp < now;
    }).length;
    return {
      total_contracts: all.length,
      by_status: byStatus,
      by_type: byType,
      total_value: this.round2(totalValue),
      active_contracts: all.filter((c) => c.status === 'active').length,
      draft_contracts: all.filter((c) => c.status === 'draft').length,
      expiring_soon: expiringSoon,
      expired,
      renewals_due: all.filter((c) => c.next_review_due_at && c.next_review_due_at <= thirtyDays && c.next_review_due_at >= now).length,
    };
  }
}
