import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  GdprConsent,
  DataSubjectRequest,
  DataRetentionPolicy,
  ComplianceAuditLog,
  ConsentStatus,
  DsrStatus,
  RetentionStatus,
} from './entities';

@Injectable()
export class ComplianceService {
  constructor(
    @InjectRepository(GdprConsent)
    private readonly consentRepo: Repository<GdprConsent>,
    @InjectRepository(DataSubjectRequest)
    private readonly dsrRepo: Repository<DataSubjectRequest>,
    @InjectRepository(DataRetentionPolicy)
    private readonly retentionRepo: Repository<DataRetentionPolicy>,
    @InjectRepository(ComplianceAuditLog)
    private readonly auditRepo: Repository<ComplianceAuditLog>,
  ) {}

  async listConsents(organizationId: string, userId: string): Promise<GdprConsent[]> {
    return this.consentRepo.find({
      where: { organization_id: organizationId, user_id: userId },
      order: { created_at: 'DESC' },
    });
  }

  async grantConsent(
    organizationId: string,
    userId: string,
    data: any,
  ): Promise<GdprConsent> {
    const consent = this.consentRepo.create({
      organization_id: organizationId,
      user_id: userId,
      consent_type: data.consent_type,
      status: 'granted' as ConsentStatus,
      purpose: data.purpose,
      legal_basis: data.legal_basis ?? null,
      metadata: data.metadata ?? {},
      granted_at: new Date(),
      ip_address: data.ip_address ?? null,
      user_agent: data.user_agent ?? null,
    });
    return this.consentRepo.save(consent);
  }

  async withdrawConsent(
    id: string,
    organizationId: string,
    userId: string,
  ): Promise<GdprConsent> {
    const consent = await this.consentRepo.findOne({
      where: { id, organization_id: organizationId, user_id: userId },
    });
    if (!consent) throw new NotFoundException('Consent not found');
    consent.status = 'withdrawn' as ConsentStatus;
    consent.withdrawn_at = new Date();
    return this.consentRepo.save(consent);
  }

  async listDsrs(organizationId: string): Promise<DataSubjectRequest[]> {
    return this.dsrRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async createDsr(
    organizationId: string,
    userId: string,
    data: any,
  ): Promise<DataSubjectRequest> {
    const dsr = this.dsrRepo.create({
      organization_id: organizationId,
      user_id: userId,
      request_type: data.request_type,
      status: 'pending' as DsrStatus,
      description: data.description ?? null,
      due_at: data.due_at ?? null,
    });
    return this.dsrRepo.save(dsr);
  }

  async listRetentionPolicies(organizationId: string): Promise<DataRetentionPolicy[]> {
    return this.retentionRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async createRetentionPolicy(
    organizationId: string,
    actorId: string,
    data: any,
  ): Promise<DataRetentionPolicy> {
    const policy = this.retentionRepo.create({
      organization_id: organizationId,
      name: data.name,
      data_category: data.data_category,
      retention_days: data.retention_days,
      status: 'active' as RetentionStatus,
      description: data.description ?? null,
      auto_delete: data.auto_delete ?? false,
      created_by: actorId,
    });
    return this.retentionRepo.save(policy);
  }

  async logEvent(
    organizationId: string,
    data: any,
  ): Promise<ComplianceAuditLog> {
    const log = this.auditRepo.create({
      organization_id: organizationId,
      user_id: data.user_id ?? null,
      event_type: data.event_type,
      description: data.description,
      metadata: data.metadata ?? {},
      ip_address: data.ip_address ?? null,
    });
    return this.auditRepo.save(log);
  }

  async listAuditLogs(organizationId: string, limit = 100): Promise<ComplianceAuditLog[]> {
    return this.auditRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
      take: limit,
    });
  }
}
