import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThanOrEqual } from 'typeorm';
import { QualityCertification } from '../entities/quality-certification.entity';
import { CreateCertificationDto } from '../dto/create-certification.dto';
import { AuditService } from '../../audit/audit.service';
import { WebhooksService } from '../../webhooks/webhooks.service';
import { requireString } from '../../utils/validation.util';

@Injectable()
export class QualityCertificationService {
  private readonly logger = new Logger(QualityCertificationService.name);

  constructor(
    @InjectRepository(QualityCertification)
    private readonly certRepo: Repository<QualityCertification>,
    private readonly auditService: AuditService,
    private readonly webhooks: WebhooksService,
  ) {}

  async create(
    organizationId: string,
    user: any,
    dto: CreateCertificationDto,
  ): Promise<QualityCertification> {
    const certName = requireString(dto.certification_name, 'certification_name', { min: 1, max: 100 });
    const certNumber = requireString(dto.certificate_number, 'certificate_number', { min: 1, max: 100 });

    const cert = this.certRepo.create({
      organization_id: organizationId,
      supplier_id: dto.supplier_id || null,
      supplier_name: dto.supplier_name || null,
      certification_name: certName,
      certification_type: dto.certification_type || 'iso',
      certificate_number: certNumber,
      issue_date: dto.issue_date || null,
      expiry_date: dto.expiry_date || null,
      renewal_due_date: dto.expiry_date ? new Date(new Date(dto.expiry_date).setMonth(new Date(dto.expiry_date).getMonth() - 6)) : null,
      issuing_authority: dto.issuing_authority || '',
      scope: dto.scope || {},
      scope_codes: dto.scope_codes || [],
      audit_results: dto.audit_results || {},
      status: 'valid',
    });

    const saved = await this.certRepo.save(cert);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'quality.certification_create',
      resource_type: 'quality_certification',
      resource_id: saved.id,
      metadata: { certification_name: saved.certification_name, certificate_number: saved.certificate_number },
    });

    await this.webhooks.dispatchEvent(organizationId, 'quality.certification_created', {
      certification_id: saved.id,
      certification_name: saved.certification_name,
      certificate_number: saved.certificate_number,
    });

    return saved;
  }

  async findAll(
    organizationId: string,
    filters: { status?: string; certification_type?: string; supplier_id?: string; expiring_soon?: boolean } = {},
  ): Promise<QualityCertification[]> {
    const qb = this.certRepo
      .createQueryBuilder('qc')
      .where('qc.organization_id = :orgId', { orgId: organizationId });

    if (filters.status) {
      qb.andWhere('qc.status = :status', { status: filters.status });
    }
    if (filters.certification_type) {
      qb.andWhere('qc.certification_type = :type', { type: filters.certification_type });
    }
    if (filters.supplier_id) {
      qb.andWhere('qc.supplier_id = :supplierId', { supplierId: filters.supplier_id });
    }
    if (filters.expiring_soon) {
      const sixMonthsFromNow = new Date();
      sixMonthsFromNow.setMonth(sixMonthsFromNow.getMonth() + 6);
      qb.andWhere('qc.expiry_date <= :date AND qc.status = :status', {
        date: sixMonthsFromNow,
        status: 'valid',
      });
    }

    return qb.orderBy('qc.expiry_date', 'ASC').take(100).getMany();
  }

  async findOne(organizationId: string, id: string): Promise<QualityCertification> {
    const cert = await this.certRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!cert) {
      throw new NotFoundException('Certification not found');
    }

    return cert;
  }

  async update(
    organizationId: string,
    user: any,
    id: string,
    dto: Partial<CreateCertificationDto>,
  ): Promise<QualityCertification> {
    const cert = await this.certRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!cert) {
      throw new NotFoundException('Certification not found');
    }

    if (dto.certification_name) cert.certification_name = dto.certification_name;
    if (dto.certificate_number) cert.certificate_number = dto.certificate_number;
    if (dto.certification_type) cert.certification_type = dto.certification_type;
    if (dto.supplier_id !== undefined) cert.supplier_id = dto.supplier_id || null;
    if (dto.supplier_name !== undefined) cert.supplier_name = dto.supplier_name || null;
    if (dto.issue_date) cert.issue_date = dto.issue_date;
    if (dto.expiry_date) {
      cert.expiry_date = dto.expiry_date;
      cert.renewal_due_date = new Date(dto.expiry_date.setMonth(dto.expiry_date.getMonth() - 6));
    }
    if (dto.issuing_authority) cert.issuing_authority = dto.issuing_authority;
    if (dto.scope) cert.scope = dto.scope;
    if (dto.audit_results) cert.audit_results = dto.audit_results;

    const saved = await this.certRepo.save(cert);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'quality.certification_update',
      resource_type: 'quality_certification',
      resource_id: saved.id,
      metadata: { certificate_number: saved.certificate_number },
    });

    return saved;
  }

  async updateStatus(
    organizationId: string,
    id: string,
    user: any,
    status: string,
  ): Promise<QualityCertification> {
    const cert = await this.certRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!cert) {
      throw new NotFoundException('Certification not found');
    }

    const validStatuses = ['valid', 'expired', 'revoked', 'suspended', 'pending'];
    if (!validStatuses.includes(status)) {
      throw new BadRequestException(`Invalid status. Must be one of: ${validStatuses.join(', ')}`);
    }

    const oldStatus = cert.status;
    cert.status = status as any;

    const saved = await this.certRepo.save(cert);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'quality.certification_status_change',
      resource_type: 'quality_certification',
      resource_id: saved.id,
      metadata: { old_status: oldStatus, new_status: status },
    });

    await this.webhooks.dispatchEvent(organizationId, 'quality.certification_status_changed', {
      certification_id: saved.id,
      certificate_number: saved.certificate_number,
      old_status: oldStatus,
      new_status: status,
    });

    return saved;
  }

  async getExpiredCertificates(organizationId: string): Promise<QualityCertification[]> {
    const now = new Date();
    return this.certRepo.find({
      where: {
        organization_id: organizationId,
        status: 'valid',
        expiry_date: MoreThanOrEqual(now),
      },
      order: { expiry_date: 'ASC' },
    });
  }

  async getExpiringSoonCertificates(organizationId: string, days: number = 90): Promise<QualityCertification[]> {
    const now = new Date();
    const future = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

    return this.certRepo
      .createQueryBuilder('qc')
      .where('qc.organization_id = :orgId', { orgId: organizationId })
      .andWhere('qc.expiry_date BETWEEN :now AND :future', { now, future })
      .andWhere('qc.status = :status', { status: 'valid' })
      .orderBy('qc.expiry_date', 'ASC')
      .getMany();
  }

  async delete(organizationId: string, id: string): Promise<void> {
    const cert = await this.certRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!cert) {
      throw new NotFoundException('Certification not found');
    }

    await this.certRepo.remove(cert);

    await this.auditService.log({
      organization_id: organizationId,
      action: 'quality.certification_delete',
      resource_type: 'quality_certification',
      resource_id: id,
    });
  }
}