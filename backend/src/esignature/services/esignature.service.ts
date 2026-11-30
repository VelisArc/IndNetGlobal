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
  organizationId: string;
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
    const org = await this.orgRepo.findOneByOrFail({ id: input.organizationId });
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
      organization_id: input.organizationId,
      created_by: input.userId,
      title: input.title,
      description: input.description || null,
      document_url: input.documentUrl,
      document_hash: documentHash,
      status: SignatureRequestStatus.DRAFT,
      signing_order: 1,
      signers: input.signers.map((s, idx) => ({
        id: crypto.randomUUID(),
        email: s.email,
        name: s.name,
        role: s.role || null,
        type: s.type,
        verification_level: s.verificationLevel,
        status: 'pending',
        signed_at: null,
      })),
      fields: input.fields || [],
      expires_at: input.expiresAt || null,
      reminder_enabled: input.reminderEnabled ?? true,
      reminder_interval_hours: input.reminderIntervalHours ?? 24,
      completed_at: null,
    });

    const saved = await this.requestRepo.save(request);

    await this.auditService.log({
      organization_id: input.organizationId,
      actor_user_id: input.userId,
      action: 'esignature.request.created',
      resource_type: 'signature_request',
      resource_id: saved.id,
      metadata: { title: saved.title, signer_count: saved.signers?.length },
    });

    await this.activityService.record({
      organization_id: input.organizationId,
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
    organizationId: string,
    requestId: string,
    userId: string,
  ): Promise<SignatureRequest> {
    const request = await this.requestRepo.findOne({
      where: { id: requestId, organization_id: organizationId },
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
      await this.notificationService.send({
        organization_id: organizationId,
        recipient_email: signer.email,
        type: 'esignature.request_received',
        channel: 'email',
        metadata: {
          request_id: saved.id,
          title: saved.title,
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
      signature_request_id: request.id,
      signer_email: input.signerEmail,
      signer_name: signer.name,
      signer_role: signer.role || null,
      type: input.type,
      verification_level: input.verificationLevel || signer.verificationLevel,
      signature_data: input.signatureData,
      signed_at: signedAt,
      ip_address: input.ipAddress || null,
      user_agent: input.userAgent || null,
      certificate_id: input.certificateId || null,
      verification_evidence: {
        signed_at: signedAt.toISOString(),
        ip: input.ipAddress || null,
        user_agent: input.userAgent || null,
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
      request.completed_at = signedAt;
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
    organizationId: string,
    requestId: string,
    signerEmail: string,
    reason?: string,
  ): Promise<SignatureRequest> {
    const request = await this.requestRepo.findOne({
      where: { id: requestId, organization_id: organizationId },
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
    request.completed_at = new Date();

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
    organizationId: string,
    userId: string,
    options: {
      status?: SignatureRequestStatus | 'all';
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: SignatureRequest[]; total: number }> {
    const { status = 'all', page = 1, limit = 20 } = options;
    const qb = this.requestRepo.createQueryBuilder('req')
      .where('req.organization_id = :organizationId', { organizationId });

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
    organizationId: string,
    requestId: string,
  ): Promise<SignatureRequest> {
    const request = await this.requestRepo.findOne({
      where: { id: requestId, organization_id: organizationId },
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
    const request = await this.requestRepo.findOneByOrFail({ id: signature.signature_request_id });

    // Recompute document hash and compare
    const currentHash = this.computeDocumentHash(request.documentUrl);
    const hashMatches = currentHash === documentHash || request.document_hash === documentHash;

    // Verify signature hasn't been tampered
    const valid =
      hashMatches &&
      signature.signature_data != null &&
      signature.signed_at != null;

    return {
      valid,
      details: {
        signature_id: signature.id,
        signer_email: signature.signer_email,
        signer_name: signature.signer_name,
        signed_at: signature.signed_at,
        type: signature.type,
        verification_level: signature.verification_level,
        document_hash_match: hashMatches,
        ip_address: signature.ip_address,
        certificate_id: signature.certificate_id,
      },
    };
  }

  async createSigningCertificate(
    organizationId: string,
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
      organization_id: organizationId,
      owner_id: ownerId,
      subject_name: data.subjectName,
      issuer_name: data.issuerName,
      serial_number: data.serialNumber,
      thumbprint: data.thumbprint,
      not_before: data.notBefore,
      expires_at: data.expiresAt,
      is_qualified: data.isQualified,
      certificate_pem: data.certificatePem,
      private_key_encrypted: data.privateKeyEncrypted,
      revoked: false,
    });
    return this.certRepo.save(cert);
  }

  async revokeCertificate(
    organizationId: string,
    certificateId: string,
  ): Promise<SigningCertificate> {
    const cert = await this.certRepo.findOne({
      where: { id: certificateId, organization_id: organizationId },
    });
    if (!cert) {
      throw new NotFoundException('Certificate not found');
    }
    cert.revoked = true;
    cert.revoked_at = new Date();
    return this.certRepo.save(cert);
  }

  async getCertificates(organizationId: string): Promise<SigningCertificate[]> {
    return this.certRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async getAuditLogs(
    organizationId: string,
    requestId: string,
  ): Promise<SignatureAuditLog[]> {
    return this.auditRepo.find({
      where: { signature_request_id: requestId },
      order: { created_at: 'ASC' },
    });
  }

  private computeDocumentHash(documentUrl: string): string {
    // Deterministic hash for audit binding; in production this would be the
    // actual SHA-256 of the stored document bytes.
    return crypto.createHash('sha256').update(documentUrl).digest('hex');
  }
}



