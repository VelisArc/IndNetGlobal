import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SupplierDiversityProfileEntity, DiversityCategory, CertificationStatus } from '../entities/supplier-diversity-profile.entity';
import { CertificationEntity, CertifyingBody, CertificationCategory, CertificationStatus as CertStatus } from '../entities/certification.entity';
import { EventEmitter2 } from '@nestjs/event-emitter';

interface CertificationRequest {
  organizationId: string;
  category: CertificationCategory;
  certifyingBody: CertifyingBody;
  certificateNumber: string;
  certificateName?: string;
  issuedAt?: Date;
  expiresAt?: Date;
  scope?: CertificationEntity['scope'];
}

@Injectable()
export class CertificationService {
  private readonly logger = new Logger(CertificationService.name);

  constructor(
    @InjectRepository(SupplierDiversityProfileEntity)
    private readonly profileRepo: Repository<SupplierDiversityProfileEntity>,
    @InjectRepository(CertificationEntity)
    private readonly certRepo: Repository<CertificationEntity>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async getOrCreateProfile(organizationId: string): Promise<SupplierDiversityProfileEntity> {
    let profile = await this.profileRepo.findOne({ where: { organization_id: organizationId } });

    if (!profile) {
      profile = this.profileRepo.create({
        organization_id: organizationId,
        diversity_categories: [],
        certification_status: CertificationStatus.PENDING,
        certifications: [],
      });
      profile = await this.profileRepo.save(profile);
    }

    return profile;
  }

  async updateProfile(
    organizationId: string,
    updates: Partial<SupplierDiversityProfileEntity>
  ): Promise<SupplierDiversityProfileEntity> {
    const profile = await this.getOrCreateProfile(organizationId);
    Object.assign(profile, updates);
    return this.profileRepo.save(profile);
  }

  async addCertification(request: CertificationRequest): Promise<CertificationEntity> {
    const profile = await this.getOrCreateProfile(request.organizationId);

    // Check for duplicate
    const existing = await this.certRepo.findOne({
      where: {
        certifying_body: request.certifyingBody,
        certificate_number: request.certificateNumber,
      },
    });

    if (existing) {
      throw new Error(`Certification ${request.certificateNumber} from ${request.certifyingBody} already exists`);
    }

    const certification = this.certRepo.create({
      profile_id: profile.id,
      category: request.category,
      certifying_body: request.certifyingBody,
      certificate_number: request.certificateNumber,
      certificate_name: request.certificateName,
      issued_at: request.issuedAt,
      expires_at: request.expiresAt,
      status: CertStatus.ACTIVE,
      scope: request.scope,
    });

    const saved = await this.certRepo.save(certification);

    // Update profile
    await this.updateProfileCertifications(profile.id);

    this.eventEmitter.emit('supplier_diversity.certification_added', {
      certificationId: saved.id,
      organizationId: request.organizationId,
      category: request.category,
    });

    return saved;
  }

  async updateCertification(
    certificationId: string,
    updates: Partial<CertificationEntity>
  ): Promise<CertificationEntity> {
    const cert = await this.certRepo.findOne({ where: { id: certificationId } });
    if (!cert) throw new Error(`Certification ${certificationId} not found`);

    Object.assign(cert, updates);
    const saved = await this.certRepo.save(cert);

    // Update profile
    await this.updateProfileCertifications(cert.profile_id);

    return saved;
  }

  async renewCertification(certificationId: string, data: {
    newExpiryDate: Date;
    renewalFee?: number;
    verifiedBy: string;
  }): Promise<CertificationEntity> {
    const cert = await this.certRepo.findOne({ where: { id: certificationId } });
    if (!cert) throw new Error(`Certification ${certificationId} not found`);

    cert.expires_at = data.newExpiryDate;
    cert.status = CertStatus.ACTIVE;
    cert.verification = {
      ...cert.verification,
      verified_at: new Date(),
      verified_by: data.verifiedBy,
      verification_method: 'document_review',
    };
    cert.renewal = {
      ...cert.renewal,
      last_renewal_date: new Date(),
      next_renewal_date: data.newExpiryDate,
      renewal_fee_usd: data.renewalFee,
    };

    const saved = await this.certRepo.save(cert);
    await this.updateProfileCertifications(cert.profile_id);

    this.eventEmitter.emit('supplier_diversity.certification_renewed', {
      certificationId: cert.id,
      newExpiryDate: data.newExpiryDate,
    });

    return saved;
  }

  async revokeCertification(certificationId: string, reason: string): Promise<CertificationEntity> {
    const cert = await this.certRepo.findOne({ where: { id: certificationId } });
    if (!cert) throw new Error(`Certification ${certificationId} not found`);

    cert.status = CertStatus.REVOKED;
    cert.notes = `${cert.notes || ''}\nRevoked: ${reason} (${new Date().toISOString()})`;
    await this.certRepo.save(cert);

    await this.updateProfileCertifications(cert.profile_id);

    this.eventEmitter.emit('supplier_diversity.certification_revoked', {
      certificationId: cert.id,
      reason,
    });

    return cert;
  }

  async getCertifications(organizationId: string, filters?: {
    category?: CertificationCategory;
    status?: CertStatus;
    certifyingBody?: CertifyingBody;
  }): Promise<CertificationEntity[]> {
    const profile = await this.getOrCreateProfile(organizationId);

    const query = this.certRepo.createQueryBuilder('c')
      .where('c.profile_id = :profileId', { profileId: profile.id });

    if (filters?.category) {
      query.andWhere('c.category = :category', { category: filters.category });
    }
    if (filters?.status) {
      query.andWhere('c.status = :status', { status: filters.status });
    }
    if (filters?.certifyingBody) {
      query.andWhere('c.certifying_body = :body', { body: filters.certifyingBody });
    }

    return query.orderBy('c.issued_at', 'DESC').getMany();
  }

  async getExpiringCertifications(days = 90): Promise<CertificationEntity[]> {
    const cutoff = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    return this.certRepo.find({
      where: {
        status: CertStatus.ACTIVE,
        expires_at: { $lte: cutoff } as any,
      },
      relations: ['profile'],
    });
  }

  async getCertificationStats(organizationId: string): Promise<{
    total: number;
    active: number;
    expiring: number;
    expired: number;
    byCategory: Record<CertificationCategory, number>;
    byBody: Record<CertifyingBody, number>;
    byStatus: Record<CertStatus, number>;
  }> {
    const profile = await this.getOrCreateProfile(organizationId);
    const certs = await this.certRepo.find({ where: { profile_id: profile.id } });

    const byCategory: Record<CertificationCategory, number> = {} as any;
    const byBody: Record<CertifyingBody, number> = {} as any;
    const byStatus: Record<CertStatus, number> = {} as any;

    let active = 0;
    let expiring = 0;
    let expired = 0;
    const soon = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);

    for (const cert of certs) {
      byCategory[cert.category] = (byCategory[cert.category] || 0) + 1;
      byBody[cert.certifying_body] = (byBody[cert.certifying_body] || 0) + 1;
      byStatus[cert.status] = (byStatus[cert.status] || 0) + 1;

      if (cert.status === CertStatus.ACTIVE) {
        active++;
        if (cert.expires_at && cert.expires_at <= soon) {
          expiring++;
        }
      } else if (cert.status === CertStatus.EXPIRED) {
        expired++;
      }
    }

    return {
      total: certs.length,
      active,
      expiring,
      expired,
      byCategory,
      byBody,
      byStatus,
    };
  }

  async verifyCertification(certificationId: string, data: {
    verifiedBy: string;
    method: 'document_review' | 'site_visit' | 'interview' | 'third_party_audit';
    documentsReviewed: string[];
  }): Promise<CertificationEntity> {
    const cert = await this.certRepo.findOne({ where: { id: certificationId } });
    if (!cert) throw new Error(`Certification ${certificationId} not found`);

    cert.verification = {
      verified_at: new Date(),
      verified_by: data.verifiedBy,
      verification_method: data.method,
      documents_reviewed: data.documentsReviewed,
    };
    cert.status = CertStatus.ACTIVE;

    return this.certRepo.save(cert);
  }

  private async updateProfileCertifications(profileId: string): Promise<void> {
    const certs = await this.certRepo.find({ where: { profile_id: profileId } });

    const categories = [...new Set(certs.map(c => c.category))];
    const status = certs.some(c => c.status === CertStatus.ACTIVE)
      ? CertificationStatus.ACTIVE
      : CertificationStatus.PENDING;

    const certSummary = certs.map(c => ({
      category: this.mapCategoryToDiversity(c.category),
      certifying_body: c.certifying_body,
      certificate_number: c.certificate_number,
      issued_at: c.issued_at,
      expires_at: c.expires_at,
      status: c.status as CertificationStatus,
    }));

    await this.profileRepo.update(profileId, {
      diversity_categories: categories.map(c => this.mapCategoryToDiversity(c)),
      certification_status: status,
      certifications: certSummary,
      last_verified_at: new Date(),
    });
  }

  private mapCategoryToDiversity(category: CertificationCategory): DiversityCategory {
    const mapping: Record<CertificationCategory, DiversityCategory> = {
      mbe: DiversityCategory.MINORITY_OWNED,
      wbe: DiversityCategory.WOMEN_OWNED,
      vbe: DiversityCategory.VETERAN_OWNED,
      sdvosb: DiversityCategory.SDVOSB,
      vosb: DiversityCategory.VETERAN_OWNED,
      wosb: DiversityCategory.WOMEN_OWNED,
      edwosb: DiversityCategory.EDWOSB,
      hubzone: DiversityCategory.HUBZONE,
      sdb: DiversityCategory.SDB,
      lgbtbe: DiversityCategory.LGBT_OWNED,
      dobe: DiversityCategory.DISABLED_OWNED,
      acdbe: DiversityCategory.MINORITY_OWNED,
      dbe: DiversityCategory.MINORITY_OWNED,
      sbe: DiversityCategory.SMALL_BUSINESS,
      other: DiversityCategory.OTHER,
    };
    return mapping[category] || DiversityCategory.OTHER;
  }
}
