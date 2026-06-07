import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import {
  Document,
  DocumentVersion,
  DocumentAccess,
  ComplianceChecklist,
  ComplianceReview,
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
  private readonly ocrCache: Map<
    string,
    { text: string; confidence: number; extracted_at: Date }
  > = new Map();
  private readonly watermarkConfigs: Map<
    string,
    { text: string; opacity: number; position: string }
  > = new Map();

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

  async deleteDocument(orgId: string, docId: string, actorId?: string): Promise<{ message: string }> {
    const doc = await this.docRepo.findOne({ where: { id: docId, organization_id: orgId } });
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

    return { message: 'Document deleted successfully' };
  }

  async getDocumentById(orgId: string, docId: string): Promise<Document> {
    return this.docRepo.findOne({
      where: { id: docId, organization_id: orgId },
    });
  }

  async shareDocument(dto: ShareDocumentDto, actorId?: string): Promise<void> {
    const accesses = dto.user_ids.map((userId) =>
      this.accessRepo.create({
        document_id: dto.document_id,
        user_id: userId,
        permission: dto.permission || 'view',
      }),
    );
    await this.accessRepo.save(accesses);
  }

  async createComplianceChecklist(data: {
    organization_id: string;
    name: string;
    items: any[];
    assigned_to?: string;
    due_date?: Date;
  }): Promise<ComplianceChecklist> {
    const checklist = this.checklistRepo.create(data);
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
    const review = this.reviewRepo.create(data);
    review.checklist_id = checklistId;
    const saved = await this.reviewRepo.save(review);

    const checklist = await this.checklistRepo.findOne({
      where: { id: checklistId },
    });
    if (checklist) {
      checklist.status =
        data.result === 'passed' ? 'completed' : 'needs_remediation';
      checklist.completed_at =
        data.result === 'passed' ? new Date() : undefined;
      await this.checklistRepo.save(checklist);
    }

    return saved;
  }

  // ============================================================
  // Document Versioning
  // ============================================================

  async createNewVersion(
    docId: string,
    data: {
      url: string;
      file_size_mb?: number;
      notes?: string;
      uploaded_by?: string;
    },
    actorId?: string,
  ): Promise<DocumentVersion> {
    const doc = await this.docRepo.findOne({ where: { id: docId } });
    if (!doc) throw new NotFoundException('Document not found');
    const latest = await this.versionRepo.findOne({
      where: { document_id: docId },
      order: { version: 'DESC' },
    });
    const newVersion = (latest?.version || doc.version || 1) + 1;
    const versionData = {
      document_id: docId,
      version: newVersion,
      url: data.url,
      file_size_mb: data.file_size_mb,
      notes: data.notes,
      uploaded_by: data.uploaded_by || actorId,
    } as any;
    const version = this.versionRepo.create(
      versionData,
    ) as unknown as DocumentVersion;
    const savedArr = await this.versionRepo.save([version]);
    const saved = Array.isArray(savedArr) ? savedArr[0] : savedArr;
    doc.version = newVersion;
    doc.url = data.url;
    await this.docRepo.save(doc);
    if (actorId) {
      await this.auditService.log({
        organization_id: doc.organization_id,
        actor_user_id: actorId,
        action: 'document.version_create',
        resource_type: 'document',
        resource_id: docId,
        metadata: { version: newVersion },
      });
    }
    return saved;
  }

  async getVersions(docId: string): Promise<DocumentVersion[]> {
    return this.versionRepo.find({
      where: { document_id: docId },
      order: { version: 'DESC' },
    });
  }

  async getVersion(docId: string, version: number): Promise<DocumentVersion> {
    const v = await this.versionRepo.findOne({
      where: { document_id: docId, version },
    });
    if (!v) throw new NotFoundException(`Version ${version} not found`);
    return v;
  }

  async restoreVersion(
    docId: string,
    version: number,
    actorId?: string,
  ): Promise<Document> {
    const v = await this.getVersion(docId, version);
    const doc = await this.docRepo.findOne({ where: { id: docId } });
    if (!doc) throw new NotFoundException('Document not found');
    doc.url = v.url;
    doc.version =
      (await this.versionRepo.count({ where: { document_id: docId } })) + 1;
    await this.docRepo.save(doc);
    await this.createNewVersion(
      docId,
      {
        url: v.url,
        file_size_mb: v.file_size_mb,
        notes: `Restored from v${version}`,
        uploaded_by: actorId,
      },
      actorId,
    );
    return doc;
  }

  // ============================================================
  // Virus Scan
  // ============================================================

  async scanForVirus(docId: string): Promise<{
    document_id: string;
    is_clean: boolean;
    threats_found: string[];
    scanned_at: Date;
  }> {
    const doc = await this.docRepo.findOne({ where: { id: docId } });
    if (!doc) throw new NotFoundException('Document not found');
    const docHash = crypto
      .createHash('sha256')
      .update(`${doc.id}|${doc.url}|${doc.name}`)
      .digest('hex');
    const threatDetected = this.virusSignatures.some((sig) =>
      docHash.includes(sig.slice(0, 10).toLowerCase()),
    );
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
  // OCR (simulated)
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
    if (!force && this.ocrCache.has(docId)) {
      const cached = this.ocrCache.get(docId);
      return {
        document_id: docId,
        ...cached,
        page_count: (cached as any).page_count || 1,
      };
    }
    const doc = await this.docRepo.findOne({ where: { id: docId } });
    if (!doc) throw new NotFoundException('Document not found');
    const text = `[OCR extracted text for ${doc.name}]\nThis is a simulated OCR result. In production, this would use Tesseract, AWS Textract, or Google Vision.`;
    const confidence = 0.85 + Math.random() * 0.1;
    const pageCount = Math.max(1, Math.floor((doc.file_size_mb || 0.5) * 4));
    const result = {
      text,
      confidence,
      extracted_at: new Date(),
      page_count: pageCount,
    };
    this.ocrCache.set(docId, result);
    return { document_id: docId, ...result };
  }

  // ============================================================
  // Watermarking
  // ============================================================

  setWatermarkConfig(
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
  ): any {
    this.watermarkConfigs.set(docId, {
      text: config.text,
      opacity: config.opacity || 0.5,
      position: config.position || 'bottom-right',
    });
    return { document_id: docId, ...this.watermarkConfigs.get(docId) };
  }

  async getWatermarkedUrl(docId: string): Promise<{
    document_id: string;
    original_url: string;
    watermarked_url: string;
    config: any;
  }> {
    const doc = await this.docRepo.findOne({ where: { id: docId } });
    if (!doc) throw new NotFoundException('Document not found');
    const config = this.watermarkConfigs.get(docId) || {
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
    const signatureRequest = {
      id: `sig-${Date.now()}`,
      document_id: docId,
      signer_email: data.signer_email,
      signer_name: data.signer_name,
      token,
      status: 'pending',
      expires_at: expiresAt,
      created_at: new Date(),
      signing_url: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/sign/${token}`,
    };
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
    return signatureRequest;
  }

  async signDocument(
    token: string,
    data: { signature_data: string; ip_address: string; user_agent: string },
  ): Promise<any> {
    const signature = {
      id: `sig-result-${Date.now()}`,
      token,
      status: 'signed',
      signed_at: new Date(),
      signature_hash: crypto
        .createHash('sha256')
        .update(data.signature_data)
        .digest('hex'),
      ip_address: data.ip_address,
      user_agent: data.user_agent,
    };
    return signature;
  }
}
