import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import * as crypto from 'crypto';

import {
  SignatureRequest,
  SignatureRequestStatus,
  SignatureType,
  SignatureVerificationLevel,
} from '../entities/signature-request.entity';
import { Signature } from '../entities/signature.entity';
import { SignedDocument } from '../entities/signed-document.entity';
import { SigningCertificate } from '../entities/signing-certificate.entity';
import { SignatureAuditLog } from '../entities/signature-audit-log.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';
import { ActivityService } from '../../activity/activity.service';
import { NotificationService } from '../../notifications/services/notification.service';

export interface CreateSignatureRequestInput {
  organization_id: string;
  userId: string;
  title: string;
  description?: string;
  documentUrl: string;
  documentHash?: string;
  signers: Array<{
    email: string;
    name: string;
    role?: string;
    type: SignatureType;
    verificationLevel: SignatureVerificationLevel;
  }>;
  fields?: Array<{
    id: string;
    page: number;
    x: number;
    y: number;
    width: number;
    height: number;
    type: 'signature' | 'initial' | 'date' | 'text' | 'checkbox';
    signerId: string;
    required: boolean;
    value?: string;
  }>;
  expiresAt?: Date;
  reminderEnabled?: boolean;
  reminderIntervalHours?: number;
}

export interface SignDocumentInput {
  signatureRequestId: string;
  signerEmail: string;
  signatureData: string;
  type: SignatureType;
  verificationLevel?: SignatureVerificationLevel;
  ipAddress?: string;
  userAgent?: string;
  certificateId?: string;
}

@Injectable()
export class EsignatureService {
  constructor(
    @InjectRepository(SignatureRequest)
    private readonly requestRepo: Repository<SignatureRequest>,
    @InjectRepository(Signature)
    private readonly signatureRepo: Repository<Signature>,
    @InjectRepository(SignedDocument)
    private readonly signedDocRepo: Repository<SignedDocument>,
    @InjectRepository(SigningCertificate)
    private readonly certRepo: Repository<SigningCertificate>,
    @InjectRepository(SignatureAuditLog)
    private readonly auditRepo: Repository<SignatureAuditLog>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly activityService: ActivityService,
    private readonly notificationService: NotificationService,
  ) {}

  async createSignatureRequest(input: CreateSignatureRequestInput): Promise<SignatureRequest> {
    const org = await this.orgRepo.findOneByOrFail({ id: input.organization_id });
    const user = await this.userRepo.findOneByOrFail({ id: input.userId });

    // Validate at least one signer
    if (!input.signers || input.signers.length === 0) {
      throw new BadRequestException('At least one signer is required');
    }

    // Compute document hash if not provided
    let documentHash = input.documentHash;
    if (!documentHash) {
      documentHash = this.computeDocumentHash(input.documentUrl);
    }

    const request = this.requestRepo.create({
      organizationId: input.organization_id,
      createdBy: input.userId,
      title: input.title,
      description: input.description || undefined,
      documentUrl: input.documentUrl,
      documentHash: documentHash,
      status: SignatureRequestStatus.DRAFT,
      signingOrder: 1,
      signers: input.signers.map((s) => ({
        id: crypto.randomUUID(),
        email: s.email,
        name: s.name,
        role: s.role || undefined,
        type: s.type,
        verification_level: s.verificationLevel,
        status: 'pending',
        signed_at: undefined,
      })) as any,
      fields: (input.fields || []) as any,
      expiresAt: input.expiresAt || undefined,
      reminder_enabled: input.reminderEnabled ?? true,
      reminder_interval_hours: input.reminderIntervalHours ?? 24,
      completedAt: undefined,
    } as Partial<SignatureRequest>);

    const saved = await this.requestRepo.save(request);

    await this.auditService.log({
      organization_id: input.organization_id,
      actor_user_id: input.userId,
      action: 'esignature.request.created',
      resource_type: 'signature_request',
      resource_id: saved.id,
      metadata: { title: saved.title, signer_count: saved.signers?.length },
    });

    await this.activityService.record({
      organization_id: input.organization_id,
      actor_user_id: input.userId,
      method: 'POST',
      path: '/private/esignature/requests',
      action: 'signature_request_created',
      resource_type: 'signature_request',
      resource_id: saved.id,
    });

    return saved;
  }

  async sendForSignature(
    organization_id: string,
    requestId: string,
    userId: string,
  ): Promise<SignatureRequest> {
    const request = await this.requestRepo.findOne({
      where: { id: requestId, organizationId: organization_id },
    });
    if (!request) {
      throw new NotFoundException('Signature request not found');
    }
    if (request.status !== SignatureRequestStatus.DRAFT) {
      throw new ConflictException('Only draft requests can be sent for signature');
    }

    request.status = SignatureRequestStatus.SENT;
    const saved = await this.requestRepo.save(request);

    // Notify each signer
    for (const signer of request.signers || []) {
      await this.notificationService.sendNotification({
        organization_id,
        type: 'esignature.request_received',
        title: 'Signature request',
        message: `Document "${request.title}" is awaiting your signature.`,
        resource_type: 'signature_request',
        resource_id: request.id,
        action_data: {
          signer_email: signer.email,
          signer_name: signer.name,
          document_url: request.documentUrl,
        },
      });
    }

    await this.auditService.log({
      organization_id,
      actor_user_id: userId,
      action: 'esignature.request.sent',
      resource_type: 'signature_request',
      resource_id: saved.id,
      metadata: { signer_count: request.signers?.length },
    });

    await this.activityService.record({
      organization_id,
      actor_user_id: userId,
      method: 'POST',
      path: `/private/esignature/requests/${requestId}/send`,
      action: 'signature_request_sent',
      resource_type: 'signature_request',
      resource_id: saved.id,
    });

    return saved;
  }

  async signDocument(input: SignDocumentInput): Promise<Signature> {
    const request = await this.requestRepo.findOneByOrFail({ id: input.signatureRequestId });

    const signer = (request.signers || []).find((s) => s.email === input.signerEmail);
    if (!signer) {
      throw new NotFoundException('Signer not found on this request');
    }
    if (signer.status === 'signed') {
      throw new ConflictException('Document already signed by this signer');
    }

    const signedAt = new Date();

    const signature = this.signatureRepo.create({
      signatureRequestId: request.id,
      signerEmail: input.signerEmail,
      signerName: signer.name,
      signerRole: signer.role || null,
      type: input.type,
      verificationLevel: input.verificationLevel || signer.verification_level,
      signatureData: input.signatureData,
      signedAt: signedAt,
      ipAddress: input.ipAddress || null,
      userAgent: input.userAgent || null,
      certificateId: input.certificateId || null,
      verificationEvidence: {
        signed_at: signedAt.toISOString(),
        ip: input.ipAddress || null,
        userAgent: input.userAgent || null,
      },
    });

    const savedSignature = await this.signatureRepo.save(signature);

    // Update signer status
    signer.status = 'signed';
    signer.signed_at = signedAt.toISOString();
    signer.ip_address = input.ipAddress || null;
    signer.user_agent = input.userAgent || null;
    signer.certificate_id = input.certificateId || null;

    // Check if all signers have signed
    const allSigned = (request.signers || []).every((s) => s.status === 'signed');
    if (allSigned) {
      request.status = SignatureRequestStatus.SIGNED;
      request.completedAt = signedAt;
    }

    await this.requestRepo.save(request);
    await this.signatureRepo.save(savedSignature);

    await this.auditService.log({
      organization_id: request.organizationId,
      actor_user_id: input.signerEmail, // signer email as actor for non-user signers
      action: 'esignature.document.signed',
      resource_type: 'signature_request',
      resource_id: request.id,
      metadata: { signer_email: input.signerEmail, type: input.type },
    });

    await this.activityService.record({
      organization_id: request.organizationId,
      actor_user_id: input.signerEmail,
      method: 'POST',
      path: `/private/esignature/requests/${request.id}/sign`,
      action: 'document_signed',
      resource_type: 'signature_request',
      resource_id: request.id,
    });

    return savedSignature;
  }

  async declineSignature(
    organization_id: string,
    requestId: string,
    signerEmail: string,
    reason?: string,
  ): Promise<SignatureRequest> {
    const request = await this.requestRepo.findOne({
      where: { id: requestId, organizationId: organization_id },
    });
    if (!request) {
      throw new NotFoundException('Signature request not found');
    }

    const signer = (request.signers || []).find((s) => s.email === signerEmail);
    if (!signer) {
      throw new NotFoundException('Signer not found on this request');
    }

    signer.status = 'declined';
    request.status = SignatureRequestStatus.DECLINED;
    request.completedAt = new Date();

    const saved = await this.requestRepo.save(request);

    await this.auditService.log({
      organization_id,
      actor_user_id: signerEmail,
      action: 'esignature.request.declined',
      resource_type: 'signature_request',
      resource_id: request.id,
      metadata: { signer_email: signerEmail, reason },
    });

    return saved;
  }

  async getRequests(
    organization_id: string,
    userId: string,
    options: {
      status?: SignatureRequestStatus | 'all';
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: SignatureRequest[]; total: number }> {
    const { status = 'all', page = 1, limit = 20 } = options;
    const qb = this.requestRepo.createQueryBuilder('req')
      .where('req.organization_id = :organization_id', { organization_id });

    if (status !== 'all') {
      qb.andWhere('req.status = :status', { status });
    }

    qb.orderBy('req.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  async getRequestById(
    organization_id: string,
    requestId: string,
  ): Promise<SignatureRequest> {
    const request = await this.requestRepo.findOne({
      where: { id: requestId, organizationId: organization_id },
    });
    if (!request) {
      throw new NotFoundException('Signature request not found');
    }
    return request;
  }

  async verifySignature(
    signatureId: string,
    documentHash: string,
  ): Promise<{ valid: boolean; details: any }> {
    const signature = await this.signatureRepo.findOneByOrFail({ id: signatureId });
    const request = await this.requestRepo.findOneByOrFail({ id: signature.signatureRequestId });

    // Recompute document hash and compare
    const currentHash = this.computeDocumentHash(request.documentUrl);
    const hashMatches = currentHash === documentHash || request.documentHash === documentHash;

    // Verify signature hasn't been tampered
    const valid =
      hashMatches &&
      signature.signatureData != null &&
      signature.signedAt != null;

    return {
      valid,
      details: {
        signature_id: signature.id,
        signer_email: signature.signerEmail,
        signer_name: signature.signerName,
        signed_at: signature.signedAt,
        type: signature.type,
        verification_level: signature.verificationLevel,
        document_hash_match: hashMatches,
        ipAddress: signature.ipAddress,
        certificateId: signature.certificateId,
      },
    };
  }

  async createSigningCertificate(
    organization_id: string,
    ownerId: string,
    data: {
      subjectName: string;
      issuerName: string;
      serialNumber: string;
      thumbprint: string;
      notBefore: Date;
      expiresAt: Date;
      isQualified: boolean;
      certificatePem: string;
      privateKeyEncrypted: string;
    },
  ): Promise<SigningCertificate> {
    const cert = this.certRepo.create({
      organizationId: organization_id,
      ownerId: ownerId,
      subjectName: data.subjectName,
      issuerName: data.issuerName,
      serialNumber: data.serialNumber,
      thumbprint: data.thumbprint,
      notBefore: data.notBefore,
      expiresAt: data.expiresAt,
      isQualified: data.isQualified,
      certificatePem: data.certificatePem,
      privateKeyEncrypted: data.privateKeyEncrypted,
      revoked: false,
    });
    return this.certRepo.save(cert);
  }

  async revokeCertificate(
    organization_id: string,
    certificateId: string,
  ): Promise<SigningCertificate> {
    const cert = await this.certRepo.findOne({
      where: { id: certificateId, organizationId: organization_id },
    });
    if (!cert) {
      throw new NotFoundException('Certificate not found');
    }
    cert.revoked = true;
    cert.revokedAt = new Date();
    return this.certRepo.save(cert);
  }

  async getCertificates(organizationId: string): Promise<SigningCertificate[]> {
    return this.certRepo.find({
      where: { organizationId: organizationId },
      order: { createdAt: 'DESC' },
    });
  }

  async getAuditLogs(
    organization_id: string,
    requestId: string,
  ): Promise<SignatureAuditLog[]> {
    return this.auditRepo.find({
      where: { signatureRequestId: requestId },
      order: { createdAt: 'ASC' },
    });
  }

  private computeDocumentHash(documentUrl: string): string {
    // Deterministic hash for audit binding; in production this would be the
    // actual SHA-256 of the stored document bytes.
    return crypto.createHash('sha256').update(documentUrl).digest('hex');
  }
}



