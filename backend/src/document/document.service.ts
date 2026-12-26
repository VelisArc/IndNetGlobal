import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan, In, Not } from 'typeorm';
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
import { DocumentHold } from './entities/document-hold.entity';
import { withWorkspaceQuotaLock } from '../utils/workspace-quota-lock';
import {
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
  optionalDate,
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
    return withWorkspaceQuotaLock(this.docRepo.manager, dto.organization_id, async manager => {
      await this.entitlements.assertStorageAvailable(dto.organization_id, Number(dto.file_size_mb || 0), manager);
      const repo = manager.getRepository(Document);
      const saved = await repo.save(repo.create({
        ...dto,
        version: dto.version || 1,
        status: dto.status || 'active',
      }));
      if (actorId) await this.auditService.log({
        organization_id: dto.organization_id,
        actor_user_id: actorId,
        action: 'document.upload',
        resource_type: 'document',
        resource_id: saved.id,
      }, manager);
      return saved;
    });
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
    if (!orgId) throw new BadRequestException('Workspace required');
    await this.docRepo.manager.transaction(async manager => {
      const query = manager.getRepository(Document).createQueryBuilder('d')
        .where('d.id = :docId AND d.organization_id = :orgId', { docId, orgId });
      if (manager.connection.options.type === 'postgres') query.setLock('pessimistic_write');
      const doc = await query.getOne();
      if (!doc) throw new NotFoundException('Document not found');
      const held = await manager.getRepository(DocumentHold).createQueryBuilder('h')
        .where('h.document_id = :docId AND h.organization_id = :orgId AND h.released_at IS NULL', { docId, orgId })
        .getCount();
      if (held) throw new ConflictException('Document has active legal holds');
      doc.is_active = false;
      doc.status = 'deleted';
      await manager.getRepository(Document).save(doc);
      await manager.getRepository(DocumentSignatureRequest).update({ document_id: docId, status: 'pending' }, { status: 'cancelled' });
      if (actorId) await this.auditService.log({
        organization_id: orgId, actor_user_id: actorId, action: 'document.delete',
        resource_type: 'document', resource_id: docId,
      }, manager);
    });

    return { message: 'Document deleted' };
  }

  async getDocumentById(orgId: string, docId: string): Promise<Document> {
    if (!orgId) throw new BadRequestException('Organization is required');
    const doc = await this.docRepo.findOne({
      where: { id: docId, organization_id: orgId, is_active: true },
    });
    if (!doc) throw new NotFoundException('Document not found');
    return doc;
  }

  async getDownloadRecord(orgId: string, docId: string, version?: number) {
    const doc = await this.getDocumentById(orgId, docId);
    if (doc.status === 'quarantined') throw new NotFoundException('Document file not found');
    const url = version === undefined ? doc.url : (await this.getVersion(docId, version, orgId)).url;
    if (!/^\/uploads\/documents\/[A-Za-z0-9][A-Za-z0-9._-]*$/.test(url))
      throw new NotFoundException('Document file not found');
    const [otherDocument, otherVersion] = await Promise.all([
      this.docRepo.findOne({ where: { url, id: Not(docId) }, select: ['id'] }),
      this.versionRepo.findOne({ where: { url, document_id: Not(docId) }, select: ['id'] }),
    ]);
    if (otherDocument || otherVersion) throw new NotFoundException('Document file not found');
    return { url, name: doc.name };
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
    if (data.file_size_mb !== undefined &&
        (!Number.isFinite(Number(data.file_size_mb)) || Number(data.file_size_mb) < 0 ||
         Number(data.file_size_mb) > 99999999.99)) {
      throw new BadRequestException('Invalid document file size');
    }
    if (data.notes !== undefined && (typeof data.notes !== 'string' || data.notes.length > 2000)) {
      throw new BadRequestException('Version notes must be at most 2000 characters');
    }
    const { version: savedVersion } = await this.appendVersion(
      docId, orgId, actorId || data.uploaded_by,
      { url: versionUrl, notes: data.notes }, actorId,
    );
    return savedVersion;
  }

  async uploadVersion(
    docId: string,
    file: { filename: string; size: number },
    notes: string | undefined,
    actorId: string,
    orgId: string,
    requestId?: string,
    fileSha256?: string,
    requireSharedEdit = false,
  ): Promise<DocumentVersion> {
    if (!/^[a-f0-9-]{36}\.[a-z0-9]+$/i.test(file.filename) ||
        !Number.isFinite(file.size) || file.size < 0) {
      throw new BadRequestException('Invalid uploaded document');
    }
    if (notes !== undefined && (typeof notes !== 'string' || notes.length > 2000))
      throw new BadRequestException('Version notes must be at most 2000 characters');
    if (requestId) requireUuid(requestId, 'client_request_id');
    if ((requestId || fileSha256) && !/^[a-f0-9]{64}$/.test(fileSha256 || ''))
      throw new BadRequestException('Invalid file checksum');
    const { version } = await this.appendVersion(docId, orgId, actorId, {
      url: `/uploads/documents/${file.filename}`,
      file_size_mb: Math.ceil(file.size / 1_048_576 * 100) / 100,
      notes,
      uploaded: true,
      client_request_id: requestId, file_sha256: fileSha256,
    }, actorId, requireSharedEdit);
    return version;
  }

  /** Serialize version changes on the document row and keep the original file
   * in history. A restore is another revision, so version numbers never rewind. */
  private async appendVersion(
    docId: string,
    orgId: string | undefined,
    actorId: string,
    change: { url: string; notes?: string; file_size_mb?: number; uploaded?: boolean; client_request_id?: string; file_sha256?: string } | { restore: number },
    auditActorId?: string,
    requireSharedEdit = false,
  ): Promise<{ doc: Document; version: DocumentVersion }> {
    if (!orgId) throw new BadRequestException('Organization is required');
    return withWorkspaceQuotaLock(this.docRepo.manager, orgId, async (manager) => {
      const query = manager.getRepository(Document).createQueryBuilder('d')
        .where('d.id = :docId AND d.organization_id = :orgId', { docId, orgId });
      if (manager.connection.options.type === 'postgres') {
        query.setLock('pessimistic_write');
      }
      const doc = await query.getOne();
      if (!doc || !doc.is_active) throw new NotFoundException('Document not found');
      if (requireSharedEdit) {
        const member = await manager.getRepository(User).findOneBy({ id: actorId, organization_id: orgId, status: 'active' });
        const access = await manager.getRepository(DocumentAccess).findOneBy({
          document_id: docId, user_id: actorId, is_active: true, permission: 'edit',
        });
        if (!member || !access || doc.status === 'quarantined') throw new NotFoundException('Shared document not found');
      }
      const versions = manager.getRepository(DocumentVersion);
      if (!('restore' in change) && change.client_request_id) {
        const previous = await versions.findOneBy({ document_id: docId, client_request_id: change.client_request_id });
        if (previous) {
          if (previous.file_sha256 !== change.file_sha256 || (previous.notes || '') !== (change.notes || '') || previous.created_by !== actorId)
            throw new ConflictException('Request ID was used for a different revision');
          return { doc, version: previous };
        }
      }
      const current = doc.version || 1;
      const latest = await versions.findOne({ where: { document_id: docId }, order: { version: 'DESC' } });
      const highest = Math.max(current, latest?.version || 0);
      let url: string;
      let size: number;
      let notes: string | undefined;
      let fileSha256: string | undefined;
      if ('restore' in change) {
        const previous = await versions.findOne({ where: { document_id: docId, version: change.restore } });
        if (!previous) throw new NotFoundException('Version not found');
        url = previous.url;
        size = Number(previous.file_size_mb || 0);
        fileSha256 = previous.file_sha256 || undefined;
        notes = `Restored from version ${change.restore}`;
      } else {
        url = change.url;
        size = Number(change.file_size_mb || 0);
        notes = change.notes;
        const conflict = await versions.findOne({ where: { url } });
        const currentConflict = await manager.getRepository(Document).findOne({ where: { url } });
        if ((conflict && conflict.document_id !== docId) ||
            (currentConflict && currentConflict.id !== docId)) {
          throw new BadRequestException('This file is already attached to another document');
        }
      }
      const retained = await versions.findOne({ where: { document_id: docId, url } });
      const alreadyStored = doc.url === url || !!retained;
      if (!alreadyStored && !('uploaded' in change && change.uploaded))
        throw new BadRequestException('Upload a new version or restore a version of this document');
      if (alreadyStored) size = Number(retained?.file_size_mb ?? doc.file_size_mb ?? 0);
      await this.entitlements.assertStorageAvailable(orgId, alreadyStored ? 0 : size, manager);
      const original = await versions.findOne({ where: { document_id: docId, version: current } });
      if (!original) {
        await versions.save(versions.create({
          document_id: docId, version: current, url: doc.url,
          file_size_mb: Number(doc.file_size_mb || 0), created_by: actorId,
          notes: 'Original document',
        }));
      }
      const version = await versions.save(versions.create({
        document_id: docId, version: highest + 1, url,
        file_size_mb: size, notes, created_by: actorId,
        ...(fileSha256 ? { file_sha256: fileSha256 } : {}),
        ...(!('restore' in change) && change.client_request_id ? { client_request_id: change.client_request_id } : {}),
        ...(!('restore' in change) && change.file_sha256 ? { file_sha256: change.file_sha256 } : {}),
      }));
      doc.version = version.version;
      doc.url = url;
      doc.file_size_mb = size;
      await manager.getRepository(Document).save(doc);
      // OCR belongs to the previous file and pending signatures must be renewed.
      await manager.getRepository(DocumentOcr).delete({ document_id: docId });
      await manager.getRepository(DocumentSignatureRequest).update(
        { document_id: docId, status: 'pending' }, { status: 'cancelled' },
      );
      if (auditActorId) await this.auditService.log({
        organization_id: orgId,
        actor_user_id: auditActorId,
        action: 'restore' in change ? 'document.version_restore' : 'document.version_create',
        resource_type: 'document',
        resource_id: docId,
        metadata: { version: 'restore' in change ? change.restore : version.version },
      }, manager);
      return { doc, version };
    });
  }

  async getVersions(docId: string, orgId?: string): Promise<DocumentVersion[]> {
    if (!orgId) throw new BadRequestException('Organization is required');
    await this.requireDocument(docId, orgId);
    return this.versionRepo.find({
      where: { document_id: docId },
      order: { version: 'DESC' },
    });
  }

  /** Preserve a file if a commit succeeded but its acknowledgement was lost. */
  async isFileReferenced(url: string): Promise<boolean> {
    const [document, version] = await Promise.all([
      this.docRepo.findOne({ where: { url }, select: ['id'] }),
      this.versionRepo.findOne({ where: { url }, select: ['id'] }),
    ]);
    return !!(document || version);
  }

  async getVersion(
    docId: string,
    versionNumber: number,
    orgId?: string,
  ): Promise<DocumentVersion> {
    if (!orgId) throw new BadRequestException('Organization is required');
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
    const { doc } = await this.appendVersion(
      docId, orgId, actorId || 'system', { restore: versionNumber }, actorId,
    );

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
  }, actorId?: string): Promise<ComplianceChecklist> {
    if (!data.organization_id) throw new BadRequestException('Workspace required');
    const name = requireString(data.name, 'name', { required: true, min: 1, max: 300 });
    if (!Array.isArray(data.items) || !data.items.length || data.items.length > 100) {
      throw new BadRequestException('A checklist must contain between 1 and 100 items');
    }
    const items = data.items.map((item) => {
      const input = typeof item === 'string' ? { text: item } : item;
      if (!input || typeof input !== 'object' || Array.isArray(input) ||
          (input.required !== undefined && typeof input.required !== 'boolean')) {
        throw new BadRequestException('Each checklist item must have text and an optional required flag');
      }
      return {
        id: crypto.randomUUID(),
        text: requireString(input.text ?? input.label ?? input.name, 'item text', { required: true, min: 1, max: 500 }),
        required: input.required !== false,
      };
    });
    if (!items.some((item) => item.required)) {
      throw new BadRequestException('At least one checklist item must be required');
    }
    if (data.assigned_to) {
      requireUuid(data.assigned_to, 'assigned_to');
      const assignee = await this.userRepo.findOne({
        where: { id: data.assigned_to, organization_id: data.organization_id, status: 'active' },
      });
      if (!assignee) throw new BadRequestException('Assignee must be an active workspace member');
    }
    const due = optionalDate(data.due_date, 'due_date');
    return this.checklistRepo.manager.transaction(async (manager) => {
      const repo = manager.getRepository(ComplianceChecklist);
      const saved = await repo.save(repo.create({
        organization_id: data.organization_id, name, items,
        assigned_to: data.assigned_to || null, due_date: due || null, status: 'in_progress',
      }));
      if (actorId) await this.auditService.log({
        organization_id: data.organization_id, actor_user_id: actorId,
        action: 'compliance.create', resource_type: 'compliance_checklist', resource_id: saved.id,
      }, manager);
      return saved;
    });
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
      result?: string;
      next_review_date?: Date;
    },
    orgId?: string,
  ): Promise<ComplianceReview> {
    if (!orgId) throw new BadRequestException('Workspace required');
    return this.checklistRepo.manager.transaction(async (manager) => {
      const repo = manager.getRepository(ComplianceChecklist);
      const query = repo.createQueryBuilder('c')
        .where('c.id = :id AND c.organization_id = :org', { id: checklistId, org: orgId });
      if (manager.connection.options.type === 'postgres') query.setLock('pessimistic_write');
      const checklist = await query.getOne();
      if (!checklist) throw new NotFoundException('Checklist not found');
      if (checklist.status === 'completed') {
        throw new BadRequestException('Reopen the completed checklist before reviewing it');
      }
      if (!Array.isArray(data.review_data) || !data.review_data.length) {
        throw new BadRequestException('Provide item review results');
      }
      // Older checklists may contain plain strings or objects without IDs.
      const ids = new Set(checklist.items.map((item, index) => item?.id || `legacy-${index}`));
      const seen = new Set<string>();
      const reviewData = data.review_data.map((item) => {
        if (!item || !ids.has(item.item_id) || seen.has(item.item_id) ||
            !['passed', 'failed', 'pending'].includes(item.outcome)) {
          throw new BadRequestException('Invalid or duplicate item review');
        }
        seen.add(item.item_id);
        return {
          item_id: item.item_id, outcome: item.outcome,
          notes: item.notes ? requireString(item.notes, 'item notes', { max: 2000 }) : undefined,
        };
      });
      const required = checklist.items.flatMap((item, index) =>
        item?.required === false ? [] : [item?.id || `legacy-${index}`]);
      const result = reviewData.some((item) => item.outcome === 'failed') ? 'failed'
        : required.length > 0 && required.every((id) => reviewData.some((item) => item.item_id === id && item.outcome === 'passed'))
          ? 'passed' : 'partial';
      if (data.result && data.result !== result) {
        throw new BadRequestException('Result does not match the item reviews');
      }
      const reviews = manager.getRepository(ComplianceReview);
      const saved = await reviews.save(reviews.create({
        checklist_id: checklistId, reviewed_by: data.reviewed_by, review_data: reviewData,
        notes: data.notes ? requireString(data.notes, 'notes', { max: 4000 }) : null,
        result, next_review_date: optionalDate(data.next_review_date, 'next_review_date') || null,
      }));
      checklist.status = result === 'passed' ? 'completed' : result === 'failed' ? 'failed' : 'in_progress';
      checklist.completed_at = result === 'passed' ? new Date() : null;
      await repo.save(checklist);
      await this.auditService.log({
        organization_id: orgId, actor_user_id: data.reviewed_by, action: 'compliance.review',
        resource_type: 'compliance_checklist', resource_id: checklistId,
        metadata: { review_id: saved.id, result },
      }, manager);
      return saved;
    });
  }

  async complianceReviews(checklistId: string, orgId: string) {
    if (!orgId || !await this.checklistRepo.findOneBy({ id: checklistId, organization_id: orgId })) {
      throw new NotFoundException('Checklist not found');
    }
    return this.reviewRepo.find({
      where: { checklist_id: checklistId }, order: { created_at: 'DESC', id: 'DESC' },
    });
  }

  async reopenCompliance(id: string, orgId: string, actorId: string, reason: string) {
    const note = requireString(reason, 'reason', { required: true, min: 1, max: 2000 });
    if (!orgId) throw new BadRequestException('Workspace required');
    return this.checklistRepo.manager.transaction(async (manager) => {
      const repo = manager.getRepository(ComplianceChecklist);
      const query = repo.createQueryBuilder('c')
        .where('c.id = :id AND c.organization_id = :org', { id, org: orgId });
      if (manager.connection.options.type === 'postgres') query.setLock('pessimistic_write');
      const checklist = await query.getOne();
      if (!checklist) throw new NotFoundException('Checklist not found');
      if (checklist.status !== 'completed') throw new BadRequestException('Only completed checklists can be reopened');
      checklist.status = 'in_progress';
      checklist.completed_at = null;
      const saved = await repo.save(checklist);
      await this.auditService.log({
        organization_id: orgId, actor_user_id: actorId, action: 'compliance.reopen',
        resource_type: 'compliance_checklist', resource_id: id, metadata: { reason: note },
      }, manager);
      return saved;
    });
  }

  // ============================================================
  // Virus Scanning
  // ============================================================

  async scanForVirus(
    docId: string,
    orgId?: string,
    actorId?: string,
  ): Promise<{
    document_id: string;
    is_clean: boolean;
    scanned: boolean;
    scanner: 'clamav' | 'heuristic';
    threats_found: string[];
    scanned_at: Date;
    warning?: string;
  }> {
    if (!orgId) throw new BadRequestException('Organization is required');
    const doc = await this.requireDocument(docId, orgId);
    if (!doc.is_active) throw new NotFoundException('Document not found');

    let threatDetected = false;
    let scanner: 'clamav' | 'heuristic' = 'heuristic';
    let scanned = false;
    let threats: string[] = [];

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
        if (typeof payload?.clean !== 'boolean') throw new Error('Invalid antivirus response');
        scanner = 'clamav';
        scanned = true;
        threatDetected = payload?.clean === false;
        if (threatDetected) threats = Array.isArray(payload.threats)
          ? payload.threats.filter((t: unknown): t is string => typeof t === 'string').slice(0, 20).map((t: string) => t.slice(0, 200)) : [];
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
      threats_found: threatDetected ? (threats.length ? threats : [scanned ? 'Unspecified scanner threat' : 'Filename signature']) : [],
      scanned_at: new Date(),
      ...(scanned
        ? {}
        : {
            warning:
              'No antivirus provider is configured (VIRUS_SCAN_SERVICE_URL). Result is a filename heuristic only.',
          }),
    };

    // Never save the stale entity loaded before the external scan. A new
    // revision may have been uploaded while the scanner was working.
    await this.docRepo.manager.transaction(async manager => {
      const query = manager.getRepository(Document).createQueryBuilder('d')
        .where('d.id = :docId AND d.organization_id = :orgId', { docId, orgId });
      if (manager.connection.options.type === 'postgres') query.setLock('pessimistic_write');
      const current = await query.getOne();
      if (!current || !current.is_active || current.version !== doc.version || current.url !== doc.url || current.status !== doc.status)
        throw new ConflictException('Document changed during scan. Scan the current revision.');
      if (threatDetected) {
        current.status = 'quarantined';
        await manager.getRepository(Document).save(current);
        await manager.getRepository(DocumentOcr).delete({ document_id: docId });
        await manager.getRepository(DocumentSignatureRequest).update(
          { document_id: docId, status: 'pending' }, { status: 'cancelled' });
      } else if (scanned && current.status === 'quarantined') {
        current.status = 'active';
        await manager.getRepository(Document).save(current);
      }
      if (actorId) await this.auditService.log({ organization_id: orgId, actor_user_id: actorId,
        action: 'document.scan', resource_type: 'document', resource_id: docId,
        metadata: { version: doc.version, scanner, scanned, clean: result.is_clean, threats: result.threats_found } }, manager);
    });
    return result;
  }

  async bulkScan(orgId: string, actorId?: string, cursor?: string, limit = 50): Promise<{
    total: number;
    clean: number;
    infected: number;
    unscanned: number;
    failed: number;
    next_cursor: string | null;
    results: any[];
  }> {
    if (!orgId) throw new BadRequestException('Organization is required');
    if (cursor) requireUuid(cursor, 'cursor');
    if (!Number.isInteger(limit) || limit < 1 || limit > 20) throw new BadRequestException('Invalid scan limit');
    const docs = await this.docRepo.find({
      where: { organization_id: orgId, is_active: true, status: In(['active', 'quarantined']),
        ...(cursor ? { id: MoreThan(cursor) } : {}) },
      order: { id: 'ASC' }, take: limit + 1,
    });
    const next = docs.length > limit ? docs[limit - 1].id : null;
    const batch = docs.slice(0, limit);
    const results: any[] = [];
    let clean = 0, infected = 0, unscanned = 0, failed = 0;
    for (let offset = 0; offset < batch.length; offset += 4) {
      const outcomes = await Promise.all(batch.slice(offset, offset + 4).map(async doc => {
        try { return await this.scanForVirus(doc.id, orgId, actorId); }
        catch { return { document_id: doc.id, error: 'Scan failed or document changed' }; }
      }));
      for (const r of outcomes) {
        results.push(r);
        if ('error' in r) failed++;
        else if (!r.is_clean) infected++;
        else if (r.scanned) clean++;
        else unscanned++;
      }
    }
    return { total: batch.length, clean, infected, unscanned, failed, next_cursor: next, results };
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
    if (!orgId) throw new BadRequestException('Organization is required');
    const doc = await this.requireDocument(docId, orgId);
    if (!doc.is_active || doc.status === 'quarantined') throw new NotFoundException('Document not found');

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
      const rawConfidence = Number(payload?.confidence ?? 0);
      const rawPageCount = Number(payload?.page_count || 1);
      confidence = Number.isFinite(rawConfidence) ? Math.min(100, Math.max(0, rawConfidence)) : 0;
      pageCount = Number.isFinite(rawPageCount) && rawPageCount >= 1 ? Math.trunc(rawPageCount) : 1;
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

    // Extraction happens outside the transaction. A revision may have been
    // appended while the provider was working, so serialize the cache write
    // with revision changes and discard results for an obsolete file.
    const saved = await this.docRepo.manager.transaction(async manager => {
      const query = manager.getRepository(Document).createQueryBuilder('d')
        .where('d.id = :docId AND d.organization_id = :orgId', { docId, orgId });
      if (manager.connection.options.type === 'postgres') query.setLock('pessimistic_write');
      const current = await query.getOne();
      if (!current || !current.is_active || current.status === 'quarantined' ||
          current.version !== doc.version || current.url !== doc.url)
        throw new ConflictException('Document changed during extraction. Retry on the current revision.');
      const repo = manager.getRepository(DocumentOcr);
      const ocr = await repo.findOne({ where: { document_id: docId } }) || repo.create({ document_id: docId });
      ocr.text = text;
      ocr.confidence = confidence;
      ocr.page_count = pageCount;
      return repo.save(ocr);
    });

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
    if (!Number.isInteger(days) || days < 1 || days > 3650) {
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
      .andWhere('NOT EXISTS (SELECT 1 FROM document_holds h WHERE h.document_id = documents.id AND h.released_at IS NULL)')
      .execute();

    const archivedResult = await this.docRepo
      .createQueryBuilder()
      .update(Document)
      .set({ status: 'archived' })
      .where('organization_id = :orgId', { orgId })
      .andWhere('created_at >= :deleteCutoff', { deleteCutoff })
      .andWhere('created_at < :archiveCutoff', { archiveCutoff })
      .andWhere("status NOT IN ('deleted', 'archived')")
      .andWhere('NOT EXISTS (SELECT 1 FROM document_holds h WHERE h.document_id = documents.id AND h.released_at IS NULL)')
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
      .andWhere('d.is_active = :active', { active: true })
      .andWhere('d.expires_at IS NOT NULL')
      .andWhere('d.expires_at <= :cutoff', { cutoff })
      .orderBy('d.expires_at', 'ASC')
      .take(200)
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
    if (!orgId) throw new BadRequestException('Organization is required');
    return this.docRepo.manager.transaction(async manager => {
      const doc = await this.lockSigningDocument(manager, docId, orgId);
      await this.signableDocumentFile(manager, doc);
      const saved = await this.createSigningRequest(manager, doc.id, signerEmail, signerName, expiresInDays);
      if (actorId) await this.auditService.log({
        organization_id: orgId, actor_user_id: actorId, action: 'document.signature_request',
        resource_type: 'document', resource_id: docId, metadata: { request_id: saved.id, document_version: doc.version || 1 },
      }, manager);
      return saved;
    });
  }

  private async lockSigningDocument(manager: import('typeorm').EntityManager, docId: string, orgId: string) {
    if (!orgId) throw new BadRequestException('Organization is required');
    const doc = await manager.getRepository(Document).findOne({
      where: { id: docId, organization_id: orgId },
      ...(manager.connection.options.type === 'postgres' ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    });
    if (!doc || !doc.is_active) throw new NotFoundException('Document not found');
    return doc;
  }

  private createSigningRequest(manager: import('typeorm').EntityManager, docId: string,
    email: string, name: string, days: number) {
    const token = crypto.randomBytes(32).toString('hex');
    const repo = manager.getRepository(DocumentSignatureRequest);
    return repo.save(repo.create({
      document_id: docId, signer_email: email, signer_name: name, token, status: 'pending',
      expires_at: new Date(Date.now() + days * 86400000),
      signing_url: (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '') + '/sign/' + token,
    }));
  }

  async listSignatureRequests(docId: string, orgId: string, page = 1) {
    if (!orgId) throw new BadRequestException('Organization is required');
    await this.requireDocument(docId, orgId);
    const limit = 25;
    const [rows, total] = await this.signatureRepo.findAndCount({
      where: { document_id: docId },
      select: ['id', 'signer_name', 'signer_email', 'status', 'expires_at', 'signed_at', 'created_at'],
      order: { created_at: 'DESC', id: 'DESC' }, skip: (page - 1) * limit, take: limit,
    });
    const now = Date.now();
    return { items: rows.map(row => ({
      id: row.id, signer_name: row.signer_name, signer_email: row.signer_email,
      status: row.status === 'pending' && row.expires_at && new Date(row.expires_at).getTime() < now ? 'expired' : row.status,
      expires_at: row.expires_at, signed_at: row.signed_at, created_at: row.created_at,
    })), total, page, total_pages: Math.max(1, Math.ceil(total / limit)) };
  }

  async manageSignatureRequest(docId: string, requestId: string, orgId: string, actorId: string,
    action: 'cancel' | 'reissue') {
    if (!actorId) throw new BadRequestException('An authenticated actor is required');
    return this.docRepo.manager.transaction(async manager => {
      const doc = await this.lockSigningDocument(manager, docId, orgId);
      if (action === 'reissue') await this.signableDocumentFile(manager, doc);
      const repo = manager.getRepository(DocumentSignatureRequest);
      const request = await repo.findOne({ where: { id: requestId, document_id: docId } });
      if (!request) throw new NotFoundException('Signature request not found');
      if (!['pending', 'expired'].includes(request.status)) {
        throw new ConflictException('Only pending or expired signing requests can be managed');
      }
      // The conditional update also protects against a signer submitting concurrently.
      const result = await repo.update({ id: request.id, status: request.status }, { status: 'cancelled' });
      if (result.affected !== 1) throw new ConflictException('Signature request changed; refresh and retry');
      const replacement = action === 'reissue'
        ? await this.createSigningRequest(manager, docId, request.signer_email, request.signer_name, 7) : null;
      await this.auditService.log({
        organization_id: orgId, actor_user_id: actorId,
        action: action === 'cancel' ? 'document.signature_cancel' : 'document.signature_reissue',
        resource_type: 'document', resource_id: docId,
        metadata: { request_id: request.id, replacement_id: replacement?.id || null },
      }, manager);
      return replacement || { id: request.id, status: 'cancelled' };
    });
  }

  private async signableDocumentFile(manager: import('typeorm').EntityManager, doc: Document) {
    if (doc.status === 'quarantined' || !/^\/uploads\/documents\/[A-Za-z0-9][A-Za-z0-9._-]*$/.test(doc.url))
      throw new NotFoundException('Signing document is unavailable');
    const duplicate = await manager.getRepository(Document).findOne({ where: { url: doc.url, id: Not(doc.id) }, select: ['id'] });
    const duplicateVersion = await manager.getRepository(DocumentVersion).findOne({ where: { url: doc.url, document_id: Not(doc.id) }, select: ['id'] });
    if (duplicate || duplicateVersion) throw new NotFoundException('Signing document is unavailable');
    return { url: doc.url, name: doc.name };
  }

  async getSigningDownload(token: string) {
    if (!/^[0-9a-f]{64}$/i.test(token)) throw new NotFoundException('Signature request not found');
    return this.docRepo.manager.transaction(async manager => {
      const repo = manager.getRepository(DocumentSignatureRequest);
      const seed = await repo.findOne({ where: { token } });
      if (!seed) throw new NotFoundException('Signature request not found');
      const doc = await manager.getRepository(Document).findOne({
        where: { id: seed.document_id },
        ...(manager.connection.options.type === 'postgres' ? { lock: { mode: 'pessimistic_read' as const } } : {}),
      });
      const request = await repo.findOne({ where: { id: seed.id, token } });
      if (!doc?.is_active || doc.status === 'quarantined' || !request || request.status !== 'pending' ||
          (request.expires_at && new Date(request.expires_at).getTime() < Date.now())) {
        throw new NotFoundException('Signing document is unavailable');
      }
      return this.signableDocumentFile(manager, doc);
    });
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
    if (!/^[0-9a-f]{64}$/i.test(token)) throw new NotFoundException('Signature request not found');
    const request = await this.signatureRepo.findOne({ where: { token } });
    if (!request) throw new NotFoundException('Signature request not found');

    if (
      request.status === 'pending' &&
      request.expires_at &&
      request.expires_at < new Date()
    ) {
      await this.signatureRepo.update({ id: request.id, status: 'pending' }, { status: 'expired' });
      request.status = (await this.signatureRepo.findOne({ where: { id: request.id } }))?.status || 'expired';
    }

    const document = await this.docRepo.findOne({
      where: { id: request.document_id },
    });
    if (!document || !document.is_active || document.status === 'quarantined' || document.status === 'deleted') {
      throw new NotFoundException('Signing document is unavailable');
    }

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

  async signDocument(token: string, data: { signature_data: string; ip_address: string; user_agent: string }) {
    if (!/^[0-9a-f]{64}$/i.test(token)) throw new NotFoundException('Signature request not found');
    if (typeof data.signature_data !== 'string' || data.signature_data.trim().length < 2 || data.signature_data.length > 5000)
      throw new BadRequestException('A valid signature is required');
    return this.docRepo.manager.transaction(async manager => {
      const requests = manager.getRepository(DocumentSignatureRequest);
      const seed = await requests.findOne({ where: { token } });
      if (!seed) throw new NotFoundException('Signature request not found');
      const doc = await manager.getRepository(Document).findOne({
        where: { id: seed.document_id },
        ...(manager.connection.options.type === 'postgres' ? { lock: { mode: 'pessimistic_write' as const } } : {}),
      });
      const request = await requests.findOne({ where: { id: seed.id, token } });
      if (!doc?.is_active || doc.status === 'quarantined' || !request || request.status !== 'pending')
        throw new ConflictException('Signature request is no longer available');
      await this.signableDocumentFile(manager, doc);
      const signedAt = new Date();
      if (request.expires_at && new Date(request.expires_at).getTime() < signedAt.getTime())
        throw new ConflictException('Signature request has expired');
      // Signing must enforce the same private-file ownership checks as downloading.
      await this.signableDocumentFile(manager, doc);
      const signatureHash = crypto.createHash('sha256').update(data.signature_data).digest('hex');
      const result = await requests.update({ id: request.id, status: 'pending' }, {
        status: 'signed', signed_at: signedAt, signature_hash: signatureHash,
        ip_address: String(data.ip_address || '').slice(0, 200), user_agent: String(data.user_agent || '').slice(0, 500),
      });
      if (result.affected !== 1) throw new ConflictException('Signature request changed');
      await this.auditService.log({
        organization_id: doc.organization_id, action: 'document.signature_signed',
        resource_type: 'document', resource_id: doc.id,
        metadata: { request_id: request.id, document_version: doc.version || 1, signature_hash: signatureHash },
      }, manager);
      return { id: request.id, status: 'signed', signed_at: signedAt };
    });
  }
}
