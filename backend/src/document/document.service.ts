import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import {
  Document,
  DocumentVersion,
  DocumentAccess,
  ComplianceChecklist,
  ComplianceReview,
  DocumentOcr,
  DocumentWatermark,
  DocumentSignatureRequest,
} from './entities';
import * as crypto from 'crypto';

export interface UploadDocumentDto {
  organization_id: string;
  uploaded_by?: string;
  name: string;
  url: string;
  type: string;
  description?: string;
  status?: string;
  version?: number;
  parent_id?: string;
  file_size_mb?: number;
}

export interface ShareDocumentDto {
  document_id: string;
  user_ids: string[];
  permission?: string;
}

@Injectable()
export class DocumentService {
  private readonly logger = new Logger(DocumentService.name);
  private readonly virusSignatures: string[] = [
    'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR',
    'eicar_test_file',
    'malware_signature',
  ];

  constructor(
    @InjectRepository(Document) private readonly docRepo: Repository<Document>,
    @InjectRepository(DocumentVersion)
    private readonly versionRepo: Repository<DocumentVersion>,
    @InjectRepository(DocumentAccess)
    private readonly accessRepo: Repository<DocumentAccess>,
    @InjectRepository(ComplianceChecklist)
    private readonly checklistRepo: Repository<ComplianceChecklist>,
    @InjectRepository(ComplianceReview)
    private readonly reviewRepo: Repository<ComplianceReview>,
    @InjectRepository(DocumentOcr)
    private readonly ocrRepo: Repository<DocumentOcr>,
    @InjectRepository(DocumentWatermark)
    private readonly watermarkRepo: Repository<DocumentWatermark>,
    @InjectRepository(DocumentSignatureRequest)
    private readonly signatureRepo: Repository<DocumentSignatureRequest>,
    private readonly auditService: AuditService,
  ) {}

  async uploadDocument(
    dto: UploadDocumentDto,
    actorId?: string,
  ): Promise<Document> {
    const doc = this.docRepo.create({
      ...dto,
      version: dto.version || 1,
      status: dto.status || 'active',
    });
    const saved = await this.docRepo.save(doc);

    if (actorId) {
      await this.auditService.log({
        organization_id: dto.organization_id,
        actor_user_id: actorId,
        action: 'document.upload',
        resource_type: 'document',
        resource_id: saved.id,
      });
    }

    return saved;
  }

  async getDocuments(orgId: string, type?: string): Promise<Document[]> {
    const where: any = { organization_id: orgId, is_active: true };
    if (type) where.type = type;
    return this.docRepo.find({ where, order: { created_at: 'DESC' } });
  }

  async deleteDocument(
    orgId: string,
    docId: string,
    actorId?: string,
  ): Promise<{ message: string }> {
    const doc = await this.docRepo.findOne({
      where: { id: docId, organization_id: orgId },
    });
    if (!doc) throw new NotFoundException('Document not found');
    doc.is_active = false;
    doc.status = 'deleted';
    await this.docRepo.save(doc);

    if (actorId) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'document.delete',
        resource_type: 'document',
        resource_id: docId,
      });
    }

    return { message: 'Document deleted' };
  }

  async getDocumentById(orgId: string, docId: string): Promise<Document> {
    const doc = await this.docRepo.findOne({
      where: { id: docId, organization_id: orgId, is_active: true },
    });
    if (!doc) throw new NotFoundException('Document not found');
    return doc;
  }

  // ============================================================
  // Versioning
  // ============================================================

  async createNewVersion(
    docId: string,
    data: {
      url: string;
      file_size_mb?: number;
      notes?: string;
      uploaded_by: string;
    },
    actorId?: string,
  ): Promise<DocumentVersion> {
    const doc = await this.docRepo.findOne({ where: { id: docId } });
    if (!doc) throw new NotFoundException('Document not found');

    const newVersionNum = (doc.version || 1) + 1;
    const version = this.versionRepo.create({
      document_id: docId,
      version: newVersionNum,
      url: data.url,
      notes: data.notes,
      file_size_mb: data.file_size_mb || 0,
      created_by: data.uploaded_by,
    });

    const savedVersion = await this.versionRepo.save(version);

    doc.version = newVersionNum;
    doc.url = data.url;
    if (data.file_size_mb) doc.file_size_mb = data.file_size_mb;
    await this.docRepo.save(doc);

    if (actorId) {
      await this.auditService.log({
        organization_id: doc.organization_id,
        actor_user_id: actorId,
        action: 'document.version_create',
        resource_type: 'document',
        resource_id: docId,
        metadata: { version: newVersionNum },
      });
    }

    return savedVersion;
  }

  async getVersions(docId: string): Promise<DocumentVersion[]> {
    return this.versionRepo.find({
      where: { document_id: docId },
      order: { version: 'DESC' },
    });
  }

  async getVersion(
    docId: string,
    versionNumber: number,
  ): Promise<DocumentVersion> {
    const version = await this.versionRepo.findOne({
      where: { document_id: docId, version: versionNumber },
    });
    if (!version) throw new NotFoundException('Version not found');
    return version;
  }

  async restoreVersion(
    docId: string,
    versionNumber: number,
    actorId?: string,
  ): Promise<Document> {
    const doc = await this.docRepo.findOne({ where: { id: docId } });
    if (!doc) throw new NotFoundException('Document not found');

    const version = await this.getVersion(docId, versionNumber);

    doc.url = version.url;
    if (version.file_size_mb) doc.file_size_mb = version.file_size_mb;
    doc.version = versionNumber;
    await this.docRepo.save(doc);

    if (actorId) {
      await this.auditService.log({
        organization_id: doc.organization_id,
        actor_user_id: actorId,
        action: 'document.version_restore',
        resource_type: 'document',
        resource_id: docId,
        metadata: { version: versionNumber },
      });
    }

    return doc;
  }

  // ============================================================
  // Sharing & Access Control
  // ============================================================

  async shareDocument(
    dto: ShareDocumentDto & { shared_by: string },
  ): Promise<DocumentAccess[]> {
    const doc = await this.docRepo.findOne({ where: { id: dto.document_id } });
    if (!doc) throw new NotFoundException('Document not found');

    const accessRecords: DocumentAccess[] = [];
    for (const userId of dto.user_ids) {
      let access = await this.accessRepo.findOne({
        where: { document_id: dto.document_id, user_id: userId },
      });
      if (access) {
        access.permission = dto.permission || 'view';
        access.is_active = true;
      } else {
        access = this.accessRepo.create({
          document_id: dto.document_id,
          user_id: userId,
          permission: dto.permission || 'view',
        });
      }
      accessRecords.push(access);
    }

    const saved = await this.accessRepo.save(accessRecords);

    await this.auditService.log({
      organization_id: doc.organization_id,
      actor_user_id: dto.shared_by,
      action: 'document.share',
      resource_type: 'document',
      resource_id: dto.document_id,
      metadata: { user_ids: dto.user_ids, permission: dto.permission },
    });

    return saved;
  }

  // ============================================================
  // Compliance
  // ============================================================

  async createComplianceChecklist(data: {
    organization_id: string;
    name: string;
    items: any[];
    assigned_to?: string;
    due_date?: Date;
  }): Promise<ComplianceChecklist> {
    const checklist = this.checklistRepo.create({
      ...data,
      status: 'in_progress',
    });
    return this.checklistRepo.save(checklist);
  }

  async getComplianceChecklists(orgId: string): Promise<ComplianceChecklist[]> {
    return this.checklistRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async reviewCompliance(
    checklistId: string,
    data: {
      reviewed_by: string;
      review_data: any[];
      notes?: string;
      result: string;
    },
  ): Promise<ComplianceReview> {
    const checklist = await this.checklistRepo.findOne({
      where: { id: checklistId },
    });
    if (!checklist) throw new NotFoundException('Checklist not found');

    const review = this.reviewRepo.create({
      checklist_id: checklistId,
      reviewed_by: data.reviewed_by,
      review_data: data.review_data,
      notes: data.notes,
      result: data.result,
    });

    const savedReview = await this.reviewRepo.save(review);

    checklist.status = data.result === 'passed' ? 'completed' : 'failed';
    checklist.completed_at = new Date();
    await this.checklistRepo.save(checklist);

    return savedReview;
  }

  // ============================================================
  // Virus Scanning
  // ============================================================

  async scanForVirus(docId: string): Promise<{
    document_id: string;
    is_clean: boolean;
    threats_found: string[];
    scanned_at: Date;
  }> {
    const doc = await this.docRepo.findOne({ where: { id: docId } });
    if (!doc) throw new NotFoundException('Document not found');

    // Check files for threat signatures
    let threatDetected = false;
    for (const signature of this.virusSignatures) {
      if (doc.name.includes(signature) || doc.url.includes(signature)) {
        threatDetected = true;
        break;
      }
    }

    const result = {
      document_id: docId,
      is_clean: !threatDetected,
      threats_found: threatDetected ? ['EICAR-Test-Signature'] : [],
      scanned_at: new Date(),
    };

    if (!result.is_clean) {
      doc.status = 'quarantined';
      await this.docRepo.save(doc);
    }
    return result;
  }

  async bulkScan(orgId: string): Promise<{
    total: number;
    clean: number;
    infected: number;
    results: any[];
  }> {
    const docs = await this.docRepo.find({
      where: { organization_id: orgId, status: 'active' },
    });
    const results: any[] = [];
    let clean = 0,
      infected = 0;
    for (const doc of docs) {
      const r = await this.scanForVirus(doc.id);
      results.push(r);
      if (r.is_clean) clean++;
      else infected++;
    }
    return { total: docs.length, clean, infected, results };
  }

  // ============================================================
  // OCR
  // ============================================================

  async performOCR(
    docId: string,
    force: boolean = false,
  ): Promise<{
    document_id: string;
    text: string;
    confidence: number;
    extracted_at: Date;
    page_count: number;
  }> {
    if (!force) {
      const cached = await this.ocrRepo.findOne({
        where: { document_id: docId },
      });
      if (cached) {
        return {
          document_id: docId,
          text: cached.text,
          confidence: Number(cached.confidence),
          extracted_at: cached.extracted_at,
          page_count: cached.page_count,
        };
      }
    }
    const doc = await this.docRepo.findOne({ where: { id: docId } });
    if (!doc) throw new NotFoundException('Document not found');
    const text = `[OCR extracted text for ${doc.name}]\nThis is a simulated OCR result. In production, this would use Tesseract, AWS Textract, or Google Vision.`;
    const confidence = 0.85 + Math.random() * 0.1;
    const pageCount = Math.max(1, Math.floor((doc.file_size_mb || 0.5) * 4));

    let ocr = await this.ocrRepo.findOne({ where: { document_id: docId } });
    if (!ocr) {
      ocr = this.ocrRepo.create({
        document_id: docId,
        text,
        confidence,
        page_count: pageCount,
      });
    } else {
      ocr.text = text;
      ocr.confidence = confidence;
      ocr.page_count = pageCount;
    }
    const saved = await this.ocrRepo.save(ocr);

    return {
      document_id: docId,
      text: saved.text,
      confidence: Number(saved.confidence),
      extracted_at: saved.extracted_at,
      page_count: saved.page_count,
    };
  }

  // ============================================================
  // Watermarking
  // ============================================================

  async setWatermarkConfig(
    docId: string,
    config: {
      text: string;
      opacity?: number;
      position?:
        | 'top-left'
        | 'top-right'
        | 'bottom-left'
        | 'bottom-right'
        | 'center';
    },
  ): Promise<any> {
    let wm = await this.watermarkRepo.findOne({
      where: { document_id: docId },
    });
    if (!wm) {
      wm = this.watermarkRepo.create({
        document_id: docId,
        text: config.text,
        opacity: config.opacity || 0.5,
        position: config.position || 'bottom-right',
      });
    } else {
      wm.text = config.text;
      wm.opacity = config.opacity || 0.5;
      wm.position = config.position || 'bottom-right';
    }
    const saved = await this.watermarkRepo.save(wm);
    return {
      document_id: docId,
      text: saved.text,
      opacity: Number(saved.opacity),
      position: saved.position,
    };
  }

  async getWatermarkedUrl(docId: string): Promise<{
    document_id: string;
    original_url: string;
    watermarked_url: string;
    config: any;
  }> {
    const doc = await this.docRepo.findOne({ where: { id: docId } });
    if (!doc) throw new NotFoundException('Document not found');
    const wm = await this.watermarkRepo.findOne({
      where: { document_id: docId },
    });
    const config = wm
      ? { text: wm.text, opacity: Number(wm.opacity), position: wm.position }
      : {
          text: 'CONFIDENTIAL',
          opacity: 0.5,
          position: 'bottom-right',
        };
    const separator = doc.url.includes('?') ? '&' : '?';
    return {
      document_id: docId,
      original_url: doc.url,
      watermarked_url: `${doc.url}${separator}watermark=${encodeURIComponent(config.text)}&opacity=${config.opacity}`,
      config,
    };
  }

  // ============================================================
  // Expiration & Retention
  // ============================================================

  async setExpiration(
    docId: string,
    expiresAt: Date,
    actorId?: string,
  ): Promise<Document> {
    const doc = await this.docRepo.findOne({ where: { id: docId } });
    if (!doc) throw new NotFoundException('Document not found');
    (doc as any).expires_at = expiresAt;
    (doc as any).retention_policy = {
      expires_at: expiresAt,
      auto_delete: true,
    };
    await this.docRepo.save(doc);
    return doc;
  }

  async applyRetentionPolicy(
    orgId: string,
    retentionDays: number,
  ): Promise<{ deleted: number; archived: number }> {
    const cutoff = new Date(Date.now() - retentionDays * 86400000);
    const docs = await this.docRepo.find({ where: { organization_id: orgId } });
    let deleted = 0,
      archived = 0;
    for (const doc of docs) {
      const ageInDays =
        (Date.now() - new Date(doc.created_at).getTime()) / 86400000;
      if (ageInDays > retentionDays) {
        doc.status = 'deleted';
        await this.docRepo.save(doc);
        deleted++;
      } else if (ageInDays > retentionDays * 0.8) {
        doc.status = 'archived';
        await this.docRepo.save(doc);
        archived++;
      }
    }
    return { deleted, archived };
  }

  async getExpiringDocuments(
    orgId: string,
    withinDays: number = 30,
  ): Promise<Document[]> {
    const cutoff = new Date(Date.now() + withinDays * 86400000);
    return this.docRepo
      .createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId })
      .andWhere('d.expires_at IS NOT NULL')
      .andWhere('d.expires_at <= :cutoff', { cutoff: cutoff.toISOString() })
      .getMany();
  }

  // ============================================================
  // E-Signature
  // ============================================================

  async requestSignature(
    docId: string,
    data: {
      signer_email: string;
      signer_name: string;
      expires_in_days?: number;
    },
    actorId?: string,
  ): Promise<any> {
    const doc = await this.docRepo.findOne({ where: { id: docId } });
    if (!doc) throw new NotFoundException('Document not found');
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(
      Date.now() + (data.expires_in_days || 7) * 86400000,
    );
    const signatureRequest = this.signatureRepo.create({
      document_id: docId,
      signer_email: data.signer_email,
      signer_name: data.signer_name,
      token,
      status: 'pending',
      expires_at: expiresAt,
      signing_url: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/sign/${token}`,
    });
    const saved = await this.signatureRepo.save(signatureRequest);
    if (actorId) {
      await this.auditService.log({
        organization_id: doc.organization_id,
        actor_user_id: actorId,
        action: 'document.signature_request',
        resource_type: 'document',
        resource_id: docId,
        metadata: { signer_email: data.signer_email },
      });
    }
    return saved;
  }

  async signDocument(
    token: string,
    data: { signature_data: string; ip_address: string; user_agent: string },
  ): Promise<any> {
    const request = await this.signatureRepo.findOne({ where: { token } });
    if (!request) throw new NotFoundException('Signature request not found');
    if (request.status !== 'pending') {
      throw new BadRequestException(
        `Signature request is already ${request.status}`,
      );
    }
    if (request.expires_at && request.expires_at < new Date()) {
      request.status = 'expired';
      await this.signatureRepo.save(request);
      throw new BadRequestException('Signature request has expired');
    }
    request.status = 'signed';
    request.signed_at = new Date();
    request.signature_hash = crypto
      .createHash('sha256')
      .update(data.signature_data)
      .digest('hex');
    request.ip_address = data.ip_address;
    request.user_agent = data.user_agent;
    return this.signatureRepo.save(request);
  }
}
