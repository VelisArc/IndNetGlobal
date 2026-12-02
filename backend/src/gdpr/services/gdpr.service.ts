import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { DataSubjectRequest, ConsentRecord, DataExportRecord } from '../entities/gdpr-entities';
import { AuditService } from '../../audit/audit.service';

export interface DataSubjectRequestDto {
  type: 'access' | 'rectification' | 'erasure' | 'portability' | 'objection' | 'restriction';
  description: string;
  data_categories?: Record<string, any>;
}

export interface ConsentRecordDto {
  purpose: string;
  legal_basis?: Record<string, any>;
  privacy_policy_version?: string;
  terms_version?: string;
  processing_activities?: Record<string, any>;
  expires_at?: Date;
}

@Injectable()
export class GdprService {
  private readonly logger = new Logger(GdprService.name);

  constructor(
    @InjectRepository(DataSubjectRequest)
    private readonly requestRepo: Repository<DataSubjectRequest>,
    @InjectRepository(ConsentRecord)
    private readonly consentRepo: Repository<ConsentRecord>,
    @InjectRepository(DataExportRecord)
    private readonly exportRepo: Repository<DataExportRecord>,
    @Inject(forwardRef(() => AuditService))
    private readonly auditService: AuditService,
  ) {}

  async listRequests(organizationId: string, { page, limit }: { page?: number; limit?: number }) {
    const p = Math.max(page ?? 1, 1);
    const l = Math.min(limit ?? 20, 100);
    const [items, total] = await this.requestRepo.findAndCount({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
      skip: (p - 1) * l,
      take: l,
    });
    return { items, total, page: p, limit: l };
  }

  async createRequest(organizationId: string, userId: string, actorId: string, dto: DataSubjectRequestDto): Promise<DataSubjectRequest> {
    const request = this.requestRepo.create({
      organization_id: organizationId,
      user_id: userId,
      type: dto.type,
      status: 'pending',
      description: dto.description,
      data_categories: dto.data_categories || {},
      requested_at: new Date(),
    });
    const saved = await this.requestRepo.save(request);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'gdpr.request.create',
      resource_type: 'gdpr_data_subject_request',
      resource_id: saved.id,
      metadata: { type: dto.type, user_id: userId },
    });

    return saved;
  }

  async getRequest(organizationId: string, id: string): Promise<DataSubjectRequest> {
    const request = await this.requestRepo.findOne({ where: { id, organization_id: organizationId } });
    if (!request) throw new NotFoundException('Data subject request not found');
    return request;
  }

  async updateRequestStatus(
    organizationId: string,
    id: string,
    actorId: string,
    status: DataSubjectRequest['status'],
    rejectionReason?: string,
  ): Promise<DataSubjectRequest> {
    const request = await this.getRequest(organizationId, id);
    request.status = status;
    if (rejectionReason) request.rejection_reason = rejectionReason;
    if (status === 'completed') {
      request.completed_at = new Date();
      request.processed_by = actorId;
    }
    const saved = await this.requestRepo.save(request);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'gdpr.request.update_status',
      resource_type: 'gdpr_data_subject_request',
      resource_id: saved.id,
      metadata: { status, rejection_reason: rejectionReason },
    });

    return saved;
  }

  async listConsents(organizationId: string, userId?: string) {
    const where: any = { organization_id: organizationId };
    if (userId) where.user_id = userId;
    return this.consentRepo.find({ where, order: { created_at: 'DESC' } });
  }

  async recordConsent(organizationId: string, userId: string, actorId: string, dto: ConsentRecordDto): Promise<ConsentRecord> {
    const consent = this.consentRepo.create({
      organization_id: organizationId,
      user_id: userId,
      purpose: dto.purpose,
      status: 'given',
      legal_basis: dto.legal_basis || {},
      privacy_policy_version: dto.privacy_policy_version ?? null,
      terms_version: dto.terms_version ?? null,
      processing_activities: dto.processing_activities || {},
      given_at: new Date(),
      expires_at: dto.expires_at ?? null,
    });
    const saved = await this.consentRepo.save(consent);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'gdpr.consent.record',
      resource_type: 'gdpr_consent_record',
      resource_id: saved.id,
      metadata: { purpose: dto.purpose, user_id: userId },
    });

    return saved;
  }

  async withdrawConsent(organizationId: string, userId: string, consentId: string, actorId: string): Promise<ConsentRecord> {
    const consent = await this.consentRepo.findOne({ where: { id: consentId, organization_id: organizationId } });
    if (!consent) throw new NotFoundException('Consent record not found');
    if (consent.user_id !== userId) throw new Error('Not your consent record');

    consent.status = 'withdrawn';
    consent.withdrawn_at = new Date();
    const saved = await this.consentRepo.save(consent);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'gdpr.consent.withdraw',
      resource_type: 'gdpr_consent_record',
      resource_id: saved.id,
      metadata: { purpose: consent.purpose },
    });

    return saved;
  }

  async createDataExport(organizationId: string, userId: string, actorId: string): Promise<DataExportRecord> {
    const exportId = `export_${Date.now()}_${userId}`;
    const exportRecord = this.exportRepo.create({
      organization_id: organizationId,
      user_id: userId,
      export_id: exportId,
      status: 'pending',
      expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });
    const saved = await this.exportRepo.save(exportRecord);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'gdpr.export.create',
      resource_type: 'gdpr_data_export',
      resource_id: saved.id,
      metadata: { export_id: exportId, user_id: userId },
    });

    return saved;
  }

  async listDataExports(organizationId: string, { page, limit }: { page?: number; limit?: number }) {
    const p = Math.max(page ?? 1, 1);
    const l = Math.min(limit ?? 20, 100);
    const [items, total] = await this.exportRepo.findAndCount({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
      skip: (p - 1) * l,
      take: l,
    });
    return { items, total, page: p, limit: l };
  }

  async getPrivacySummary(organizationId: string) {
    const totalRequests = await this.requestRepo.count({ where: { organization_id: organizationId } });
    const pendingRequests = await this.requestRepo.count({ where: { organization_id: organizationId, status: 'pending' } });
    const totalConsents = await this.consentRepo.count({ where: { organization_id: organizationId } });
    const activeConsents = await this.consentRepo.count({ where: { organization_id: organizationId, status: 'given' } });
    return {
      total_requests: totalRequests,
      pending_requests: pendingRequests,
      total_consents: totalConsents,
      active_consents: activeConsents,
    };
  }
}
