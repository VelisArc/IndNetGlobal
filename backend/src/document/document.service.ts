import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan, In } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { EntitlementsService } from '../entitlements/entitlements.service';
import { User } from '../iam/entities/user.entity';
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
import { mkdir, readFile, writeFile } from 'fs/promises';
import { basename, extname, isAbsolute, join, resolve } from 'path';
import { appConfig } from '../config/app.config';
import {
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';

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
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly auditService: AuditService,
    private readonly entitlements: EntitlementsService,
  ) {}

  async uploadDocument(
    dto: UploadDocumentDto,
    actorId?: string,
  ): Promise<Document> {
    await this.entitlements.assertStorageAvailable(
      dto.organization_id,
      Number(dto.file_size_mb || 0),
    );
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

  /** Store file bytes for modules that maintain their own document metadata. */
  async storeUploadedFile(
    organizationId: string,
    originalName: string,
    buffer: Buffer,
  ): Promise<{ path: string; checksum: string; fileSize: number }> {
    requireString(organizationId, 'organizationId');
    requireString(originalName, 'originalName');
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      throw new BadRequestException('A non-empty file is required');
    }

    await this.entitlements.assertStorageAvailable(
      organizationId,
      buffer.length / (1024 * 1024),
    );

    const uploadDir = isAbsolute(appConfig.uploadDir)
      ? join(appConfig.uploadDir, 'documents')
      : join(process.cwd(), appConfig.uploadDir, 'documents');
    await mkdir(uploadDir, { recursive: true });

    const extension = extname(basename(originalName))
      .toLowerCase()
      .replace(/[^.a-z0-9]/g, '')
      .slice(0, 16);
    const storedName = `${crypto.randomUUID()}${extension}`;
    const physicalPath = join(uploadDir, storedName);
    await writeFile(physicalPath, buffer, { flag: 'wx' });

    return {
      path: `/uploads/documents/${storedName}`,
      checksum: crypto.createHash('sha256').update(buffer).digest('hex'),
      fileSize: buffer.length,
    };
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

  /** Return the bytes for a tenant-owned document stored by the upload endpoint. */
  async getDocumentContent(orgId: string, docId: string): Promise<Buffer> {
    const document = await this.getDocumentById(orgId, docId);
    return this.readStoredUploadedFile(document.url);
  }

  /** Read only a generated file under the private documents upload directory. */
  async readStoredUploadedFile(storedPath: string): Promise<Buffer> {
    const match = /^\/uploads\/documents\/([A-Za-z0-9][A-Za-z0-9._-]*)$/.exec(
      String(storedPath || ''),
    );
    if (!match || basename(match[1]) !== match[1]) {
      throw new NotFoundException('Stored document file not found');
    }

    const uploadDir = isAbsolute(appConfig.uploadDir)
      ? join(appConfig.uploadDir, 'documents')
      : join(process.cwd(), appConfig.uploadDir, 'documents');
    const physicalPath = resolve(uploadDir, match[1]);
    if (!physicalPath.startsWith(`${resolve(uploadDir)}\\`) && !physicalPath.startsWith(`${resolve(uploadDir)}/`)) {
      throw new NotFoundException('Stored document file not found');
    }

    try {
      return await readFile(physicalPath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new NotFoundException('Stored document file not found');
      }
      throw error;
    }
  }

  /**
   * Load a document while enforcing tenant ownership. Every public service
   * method that accepts a document id from the client must use this helper,
   * otherwise ids from another tenant can be operated on.
   */
  private async requireDocument(
    docId: string,
    orgId?: string,
  ): Promise<Document> {
    const doc = await this.docRepo.findOne({
      where: orgId ? { id: docId, organization_id: orgId } : { id: docId },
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
    orgId?: string,
  ): Promise<DocumentVersion> {
    const doc = await this.requireDocument(docId, orgId);

    // A version may only point at a file this platform stored for the tenant.
    // Accepting arbitrary URLs let a tenant reference (and later download)
    // another tenant's upload, or serve an external document under our origin.
    const versionUrl = String(data?.url || '').trim();
    if (
      !/^\/uploads\/documents\/[A-Za-z0-9][A-Za-z0-9._-]*$/.test(versionUrl)
    ) {
      throw new BadRequestException(
        'Version URL must point to an uploaded document file',
      );
    }
    const conflicting = await this.docRepo.findOne({
      where: { url: versionUrl },
    });
    if (conflicting && conflicting.id !== docId) {
      throw new BadRequestException(
        'This file is already attached to another document',
      );
    }
    data.url = versionUrl;

    // A new version replaces the stored file; count only the growth.
    const growthMb = Math.max(
      0,
      Number(data.file_size_mb || 0) - Number(doc.file_size_mb || 0),
    );
    await this.entitlements.assertStorageAvailable(
      doc.organization_id,
      growthMb,
    );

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

  async getVersions(docId: string, orgId?: string): Promise<DocumentVersion[]> {
    await this.requireDocument(docId, orgId);
    return this.versionRepo.find({
      where: { document_id: docId },
      order: { version: 'DESC' },
    });
  }

  async getVersion(
    docId: string,
    versionNumber: number,
    orgId?: string,
  ): Promise<DocumentVersion> {
    await this.requireDocument(docId, orgId);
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
    orgId?: string,
  ): Promise<Document> {
    const doc = await this.requireDocument(docId, orgId);

    const version = await this.getVersion(docId, versionNumber, orgId);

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
    orgId?: string,
  ): Promise<DocumentAccess[]> {
    const doc = await this.requireDocument(dto.document_id, orgId);

    const recipientIds = Array.from(new Set(dto.user_ids || []));
    if (recipientIds.length === 0) {
      throw new BadRequestException('Select at least one recipient');
    }
    const allowedPermissions = ['view', 'download', 'edit'];
    const permission = allowedPermissions.includes(dto.permission || 'view')
      ? dto.permission || 'view'
      : 'view';

    // Documents are tenant-private. Sharing to arbitrary global user ids used
    // to create dangling access rows that could later be used to cross the
    // organisation boundary, so restrict recipients to active members of the
    // document's own organisation.
    const recipients = await this.userRepo.find({
      where: {
        id: In(recipientIds),
        organization_id: doc.organization_id,
        status: 'active',
      },
    });
    if (recipients.length !== recipientIds.length) {
      throw new BadRequestException(
        'All recipients must be active members of your organization',
      );
    }

    const accessRecords: DocumentAccess[] = [];
    for (const userId of recipientIds) {
      let access = await this.accessRepo.findOne({
        where: { document_id: dto.document_id, user_id: userId },
      });
      if (access) {
        access.permission = permission;
        access.is_active = true;
      } else {
        access = this.accessRepo.create({
          document_id: dto.document_id,
          user_id: userId,
          permission,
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
    orgId?: string,
  ): Promise<ComplianceReview> {
    const checklist = await this.checklistRepo.findOne({
      where: orgId
        ? { id: checklistId, organization_id: orgId }
        : { id: checklistId },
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

  async scanForVirus(
    docId: string,
    orgId?: string,
  ): Promise<{
    document_id: string;
    is_clean: boolean;
    scanned: boolean;
    scanner: 'clamav' | 'heuristic';
    threats_found: string[];
    scanned_at: Date;
    warning?: string;
  }> {
    const doc = await this.requireDocument(docId, orgId);

    let threatDetected = false;
    let scanner: 'clamav' | 'heuristic' = 'heuristic';
    let scanned = false;

    const scanUrl = process.env.VIRUS_SCAN_SERVICE_URL;
    if (scanUrl) {
      // Optional real antivirus adapter (e.g. ClamAV REST). The contract is
      // deliberately small: POST {url,name} -> {clean:boolean,threats?:string[]}
      try {
        const response = await fetch(scanUrl, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            ...(process.env.VIRUS_SCAN_SERVICE_TOKEN
              ? {
                  authorization: `Bearer ${process.env.VIRUS_SCAN_SERVICE_TOKEN}`,
                }
              : {}),
          },
          body: JSON.stringify({ url: doc.url, name: doc.name }),
          signal: AbortSignal.timeout(15000),
        });
        if (!response.ok) {
          throw new Error(`scanner responded ${response.status}`);
        }
        const payload: any = await response.json();
        scanner = 'clamav';
        scanned = true;
        threatDetected = payload?.clean === false;
      } catch (err) {
        this.logger.error(
          `Antivirus provider failed for ${docId}: ${(err as Error).message}`,
        );
        throw new ServiceUnavailableException(
          'Antivirus service is temporarily unavailable. Try again later.',
        );
      }
    } else {
      // No AV provider configured. Keep the EICAR filename heuristic as a
      // smoke check, but clearly report that a real scan did not happen so
      // callers cannot mistake this for an antivirus verdict.
      for (const signature of this.virusSignatures) {
        if (doc.name.includes(signature) || doc.url.includes(signature)) {
          threatDetected = true;
          break;
        }
      }
    }

    const result = {
      document_id: docId,
      is_clean: !threatDetected,
      scanned,
      scanner,
      threats_found: threatDetected ? ['EICAR-Test-Signature'] : [],
      scanned_at: new Date(),
      ...(scanned
        ? {}
        : {
            warning:
              'No antivirus provider is configured (VIRUS_SCAN_SERVICE_URL). Result is a filename heuristic only.',
          }),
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
    orgId?: string,
  ): Promise<{
    document_id: string;
    text: string;
    confidence: number;
    extracted_at: Date;
    page_count: number;
  }> {
    // Ownership must be verified before returning any cached OCR text.
    const doc = await this.requireDocument(docId, orgId);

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
    const ocrUrl = process.env.OCR_SERVICE_URL;
    if (!ocrUrl) {
      throw new ServiceUnavailableException(
        'OCR provider is not configured. Set OCR_SERVICE_URL to a service that accepts {url,name} and returns {text,confidence,page_count}.',
      );
    }

    let text: string;
    let confidence: number;
    let pageCount: number;
    try {
      const response = await fetch(ocrUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(process.env.OCR_SERVICE_TOKEN
            ? { authorization: `Bearer ${process.env.OCR_SERVICE_TOKEN}` }
            : {}),
        },
        body: JSON.stringify({ url: doc.url, name: doc.name }),
        signal: AbortSignal.timeout(30000),
      });
      if (!response.ok) {
        throw new Error(`OCR provider responded ${response.status}`);
      }
      const payload: any = await response.json();
      text = String(payload?.text || '');
      confidence = Number(payload?.confidence ?? 0);
      pageCount = Number(payload?.page_count || 1);
      if (!text) {
        throw new Error('OCR provider returned no text');
      }
    } catch (err) {
      this.logger.error(
        `OCR provider failed for ${docId}: ${(err as Error).message}`,
      );
      throw new ServiceUnavailableException(
        'OCR provider failed to process this document. Try again later.',
      );
    }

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
    orgId?: string,
  ): Promise<any> {
    await this.requireDocument(docId, orgId);
    const text = typeof config?.text === 'string' ? config.text.trim() : '';
    if (!text) {
      throw new BadRequestException('Watermark text is required');
    }
    if (text.length > 120) {
      throw new BadRequestException(
        'Watermark text must be 120 characters or fewer',
      );
    }
    const opacity =
      config.opacity === undefined || config.opacity === null
        ? 0.5
        : Number(config.opacity);
    if (!Number.isFinite(opacity) || opacity < 0 || opacity > 1) {
      throw new BadRequestException(
        'Watermark opacity must be between 0 and 1',
      );
    }
    const allowedPositions = [
      'top-left',
      'top-right',
      'bottom-left',
      'bottom-right',
      'center',
    ];
    const position = config.position || 'bottom-right';
    if (!allowedPositions.includes(position)) {
      throw new BadRequestException(
        `Watermark position must be one of: ${allowedPositions.join(', ')}`,
      );
    }
    let wm = await this.watermarkRepo.findOne({
      where: { document_id: docId },
    });
    if (!wm) {
      wm = this.watermarkRepo.create({
        document_id: docId,
        text,
        opacity,
        position,
      });
    } else {
      wm.text = text;
      wm.opacity = opacity;
      wm.position = position;
    }
    const saved = await this.watermarkRepo.save(wm);
    return {
      document_id: docId,
      text: saved.text,
      opacity: Number(saved.opacity),
      position: saved.position,
    };
  }

  async getWatermarkedUrl(
    docId: string,
    orgId?: string,
  ): Promise<{
    document_id: string;
    original_url: string;
    watermarked_url: string;
    applied: boolean;
    warning?: string;
    config: any;
  }> {
    const doc = await this.requireDocument(docId, orgId);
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
    // A query-string flag does not watermark anything. Only return a
    // watermarked URL when a real renderer is configured; otherwise be honest
    // and let the caller decide what to display.
    const watermarkBase = process.env.WATERMARK_SERVICE_URL;
    if (!watermarkBase) {
      return {
        document_id: docId,
        original_url: doc.url,
        watermarked_url: doc.url,
        applied: false,
        warning:
          'No watermark renderer is configured (WATERMARK_SERVICE_URL). Serving the original file.',
        config,
      };
    }

    const separator = watermarkBase.includes('?') ? '&' : '?';
    return {
      document_id: docId,
      original_url: doc.url,
      watermarked_url: `${watermarkBase}${separator}src=${encodeURIComponent(doc.url)}&text=${encodeURIComponent(config.text)}&opacity=${config.opacity}&position=${config.position}`,
      applied: true,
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
    orgId?: string,
  ): Promise<Document> {
    const doc = await this.requireDocument(docId, orgId);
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
    const days = Number(retentionDays);
    if (!Number.isFinite(days) || days < 1 || days > 3650) {
      throw new BadRequestException(
        'retention_days must be a whole number between 1 and 3650',
      );
    }
    // Two set-based updates replace a per-document save loop. On a workspace
    // with thousands of documents the loop held one connection per row and
    // made this action stall for tens of seconds.
    const deleteCutoff = new Date(Date.now() - days * 86400000);
    const archiveCutoff = new Date(Date.now() - days * 0.8 * 86400000);

    const deletedResult = await this.docRepo
      .createQueryBuilder()
      .update(Document)
      .set({ status: 'deleted', is_active: false })
      .where('organization_id = :orgId', { orgId })
      .andWhere('created_at < :cutoff', { cutoff: deleteCutoff })
      .andWhere("status <> 'deleted'")
      .execute();

    const archivedResult = await this.docRepo
      .createQueryBuilder()
      .update(Document)
      .set({ status: 'archived' })
      .where('organization_id = :orgId', { orgId })
      .andWhere('created_at >= :deleteCutoff', { deleteCutoff })
      .andWhere('created_at < :archiveCutoff', { archiveCutoff })
      .andWhere("status NOT IN ('deleted', 'archived')")
      .execute();

    return {
      deleted: deletedResult.affected || 0,
      archived: archivedResult.affected || 0,
    };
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
    orgId?: string,
  ): Promise<any> {
    requireFields(data, ['signer_email', 'signer_name']);
    const signerEmail = requireString(data.signer_email, 'signer_email', {
      max: 255,
    });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(signerEmail)) {
      throw new BadRequestException('A valid signer_email is required');
    }
    const signerName = requireString(data.signer_name, 'signer_name', {
      min: 2,
      max: 200,
    });
    const expiresInDays =
      requireNumber(data.expires_in_days, 'expires_in_days', {
        min: 1,
        max: 365,
      }) ?? 7;
    const doc = await this.requireDocument(docId, orgId);
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + expiresInDays * 86400000);
    const signatureRequest = this.signatureRepo.create({
      document_id: docId,
      signer_email: signerEmail,
      signer_name: signerName,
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
        metadata: { signer_email: signerEmail },
      });
    }
    return saved;
  }

  async getSignatureRequest(token: string): Promise<{
    id: string;
    document_id: string;
    document_name: string | null;
    document_type: string | null;
    signer_name: string;
    signer_email: string;
    status: string;
    expires_at: Date | null;
    signed_at: Date | null;
  }> {
    const request = await this.signatureRepo.findOne({ where: { token } });
    if (!request) throw new NotFoundException('Signature request not found');

    if (
      request.status === 'pending' &&
      request.expires_at &&
      request.expires_at < new Date()
    ) {
      request.status = 'expired';
      await this.signatureRepo.save(request);
    }

    const document = await this.docRepo.findOne({
      where: { id: request.document_id },
    });

    return {
      id: request.id,
      document_id: request.document_id,
      document_name: document?.name || null,
      document_type: document?.type || null,
      signer_name: request.signer_name,
      signer_email: request.signer_email,
      status: request.status,
      expires_at: request.expires_at || null,
      signed_at: request.signed_at || null,
    };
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
