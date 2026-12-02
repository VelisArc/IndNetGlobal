import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Contract } from './entities/contract.entity';
import { AuditService } from '../audit/audit.service';

export type ContractStatus = 'draft' | 'active' | 'expired' | 'terminated' | 'renewed';
const CONTRACT_TYPES = ['supplier', 'customer', 'service', 'partnership', 'nda', 'other'] as const;

@Injectable()
export class ContractsService {
  private readonly logger = new Logger(ContractsService.name);

  constructor(
    @InjectRepository(Contract)
    private readonly contractRepo: Repository<Contract>,
    private readonly auditService: AuditService,
  ) {}

  async listContracts(
    organizationId: string,
    filters: { status?: string; type?: string; q?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, Math.trunc(Number(filters.page) || 1));
    const limit = Math.min(200, Math.max(1, Math.trunc(Number(filters.limit) || 50)));
    const qb = this.contractRepo
      .createQueryBuilder('contract')
      .where('contract.organization_id = :organizationId', { organizationId });

    if (filters.status) qb.andWhere('contract.status = :status', { status: filters.status });
    if (filters.type) qb.andWhere('contract.type = :type', { type: filters.type });
    const query = filters.q?.trim().slice(0, 120).toLowerCase();
    if (query) {
      qb.andWhere('LOWER(contract.title) LIKE :query', { query: `%${query}%` });
    }

    const [items, total] = await qb
      .orderBy('contract.created_at', 'DESC')
      .addOrderBy('contract.id', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async createContract(actor: { id: string; organization_id: string }, body: any) {
    const orgId = actor.organization_id;
    const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 300) : '';
    if (!title) throw new BadRequestException('title is required');
    const value = body.value === undefined || body.value === '' ? 0 : Number(body.value);
    if (!Number.isFinite(value) || value < 0) {
      throw new BadRequestException('value must be a non-negative number');
    }
    const type = body.type || 'other';
    if (!CONTRACT_TYPES.includes(type)) throw new BadRequestException('Unsupported contract type');
    const meta: Record<string, any> = body.meta && typeof body.meta === 'object' && !Array.isArray(body.meta)
      ? { ...body.meta }
      : {};
    for (const field of [
      'party_name', 'party_type', 'internal_notes', 'renewal_terms',
      'terms_and_conditions', 'auto_renew', 'notice_period_days', 'renewal_alert_days',
    ]) {
      if (body[field] !== undefined) meta[field] = body[field];
    }
    const contract = this.contractRepo.create({
      organization_id: orgId,
      counterparty_org_id: body.counterparty_org_id || null,
      created_by: actor.id,
      title,
      description: body.description ?? body.terms_and_conditions ?? null,
      type,
      status: 'draft',
      content: body.content || null,
      file_url: body.file_url || null,
      starts_at: body.starts_at || body.effective_date || undefined,
      expires_at: body.expires_at || body.expiry_date || undefined,
      value,
      currency: body.currency || 'INR',
      tags: Array.isArray(body.tags) ? body.tags.filter((tag: unknown) => typeof tag === 'string') : [],
      meta,
    });
    const saved = await this.contractRepo.save(contract);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'contract.create',
      resource_type: 'contract',
      resource_id: saved.id,
      metadata: { title: saved.title, type: saved.type, value: saved.value },
    });
    return saved;
  }

  async getContract(organizationId: string, contractId: string) {
    const contract = await this.contractRepo.findOne({
      where: { id: contractId, organization_id: organizationId },
    });
    if (!contract) throw new NotFoundException('Contract not found');
    return contract;
  }

  async updateContract(organizationId: string, contractId: string, body: any) {
    const contract = await this.contractRepo.findOne({
      where: { id: contractId, organization_id: organizationId },
    });
    if (!contract) throw new NotFoundException('Contract not found');
    const title = body.title === undefined
      ? contract.title
      : typeof body.title === 'string'
        ? body.title.trim().slice(0, 300)
        : '';
    if (!title) throw new BadRequestException('title is required');
    const value = body.value === undefined ? Number(contract.value) : Number(body.value);
    if (!Number.isFinite(value) || value < 0) {
      throw new BadRequestException('value must be a non-negative number');
    }
    const type = body.type === undefined ? contract.type : body.type;
    if (!CONTRACT_TYPES.includes(type)) throw new BadRequestException('Unsupported contract type');
    Object.assign(contract, {
      title,
      description: body.description !== undefined ? body.description : contract.description,
      type,
      content: body.content !== undefined ? body.content : contract.content,
      file_url: body.file_url !== undefined ? body.file_url : contract.file_url,
      starts_at: body.starts_at || body.effective_date || contract.starts_at,
      expires_at: body.expires_at || body.expiry_date || contract.expires_at,
      value,
      currency: body.currency || contract.currency,
      tags: body.tags !== undefined ? body.tags : contract.tags,
    });
    const meta = { ...(contract.meta || {}) };
    for (const field of [
      'party_name', 'party_type', 'internal_notes', 'renewal_terms',
      'terms_and_conditions', 'auto_renew', 'notice_period_days', 'renewal_alert_days',
    ]) {
      if (body[field] !== undefined) meta[field] = body[field];
      else if (body.meta?.[field] !== undefined) meta[field] = body.meta[field];
    }
    contract.meta = meta;
    return this.contractRepo.save(contract);
  }

  async activateContract(organizationId: string, contractId: string, actorId: string | null) {
    const contract = await this.contractRepo.findOne({
      where: { id: contractId, organization_id: organizationId },
    });
    if (!contract) throw new NotFoundException('Contract not found');
    if (contract.status !== 'draft') throw new BadRequestException('Only draft contracts can be activated');
    contract.status = 'active';
    const saved = await this.contractRepo.save(contract);
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'contract.activate',
      resource_type: 'contract',
      resource_id: saved.id,
      metadata: { title: saved.title },
    });
    return saved;
  }

  async terminateContract(organizationId: string, contractId: string, actorId: string | null) {
    const contract = await this.contractRepo.findOne({
      where: { id: contractId, organization_id: organizationId },
    });
    if (!contract) throw new NotFoundException('Contract not found');
    contract.status = 'terminated';
    const saved = await this.contractRepo.save(contract);
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'contract.terminate',
      resource_type: 'contract',
      resource_id: saved.id,
      metadata: { title: saved.title },
    });
    return saved;
  }

  async deleteContract(organizationId: string, contractId: string) {
    const contract = await this.contractRepo.findOne({
      where: { id: contractId, organization_id: organizationId },
    });
    if (!contract) throw new NotFoundException('Contract not found');
    await this.contractRepo.remove(contract);
    return { deleted: true };
  }

  async summary(organizationId: string) {
    const now = new Date();
    const horizon = new Date(now.getTime() + 45 * 86400000);
    const countForStatus = (status: ContractStatus) =>
      this.contractRepo.count({ where: { organization_id: organizationId, status } });
    const [total, active, draft, expired, terminated, activeValues, expiringSoon] = await Promise.all([
      this.contractRepo.count({ where: { organization_id: organizationId } }),
      countForStatus('active'),
      countForStatus('draft'),
      countForStatus('expired'),
      countForStatus('terminated'),
      this.contractRepo
        .createQueryBuilder('contract')
        .select('contract.currency', 'currency')
        .addSelect('SUM(contract.value)', 'total')
        .where('contract.organization_id = :organizationId', { organizationId })
        .andWhere('contract.status = :status', { status: 'active' })
        .groupBy('contract.currency')
        .orderBy('contract.currency', 'ASC')
        .getRawMany(),
      this.contractRepo
        .createQueryBuilder('contract')
        .where('contract.organization_id = :organizationId', { organizationId })
        .andWhere('contract.status = :status', { status: 'active' })
        .andWhere('contract.expires_at >= :now AND contract.expires_at <= :horizon', { now, horizon })
        .getCount(),
    ]);
    return {
      total,
      active,
      draft,
      expired,
      terminated,
      total_value_by_currency: activeValues.map((row: { currency: string; total: string | number }) => ({
        currency: row.currency,
        total: Number(row.total) || 0,
      })),
      expiring_soon: expiringSoon,
    };
  }
}
