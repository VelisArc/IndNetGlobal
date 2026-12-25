import { BadRequestException, Injectable, NotFoundException, PayloadTooLargeException } from '@nestjs/common';
import { createHash } from 'crypto';
import { constants, promises as fs } from 'fs';
import { isAbsolute, join, resolve } from 'path';
import { DataSource } from 'typeorm';
import { appConfig } from '../config/app.config';
import { AuditService } from '../audit/audit.service';
import { Document, DocumentVersion, DocumentSignatureRequest } from './entities';
import { DocumentHold } from './entities/document-hold.entity';

type FileEvidence = { status: 'verified' | 'unavailable' | 'changed' | 'unsupported' | 'limit_exceeded' | 'restricted'; sha256?: string; bytes?: number };

/** Produces a bounded metadata manifest. File contents and signing tokens never leave storage. */
@Injectable()
export class DocumentEvidenceService {
  constructor(private readonly db: DataSource, private readonly audit: AuditService) {}

  private async fileEvidence(url: string, remaining: number): Promise<FileEvidence> {
    if (!/^\/uploads\/documents\/[A-Za-z0-9][A-Za-z0-9._-]*$/.test(url || '')) return { status: 'unsupported' };
    const name = url.slice('/uploads/documents/'.length);
    const base = isAbsolute(appConfig.uploadDir) ? appConfig.uploadDir : resolve(process.cwd(), appConfig.uploadDir);
    let file: Awaited<ReturnType<typeof fs.open>> | undefined;
    try {
      const root = await fs.realpath(join(base, 'documents'));
      const path = join(root, name);
      if (await fs.realpath(path) !== path) return { status: 'unavailable' };
      file = await fs.open(path, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
      const before = await file.stat();
      if (!before.isFile()) return { status: 'unavailable' };
      if (before.size > 256 * 1024 * 1024 || before.size > remaining) return { status: 'limit_exceeded' };
      const hash = createHash('sha256');
      const buffer = Buffer.allocUnsafe(64 * 1024);
      let position = 0;
      while (position < before.size) {
        const { bytesRead } = await file.read(buffer, 0, Math.min(buffer.length, before.size - position), position);
        if (!bytesRead) return { status: 'changed' };
        hash.update(buffer.subarray(0, bytesRead));
        position += bytesRead;
      }
      const after = await file.stat();
      if (before.size !== after.size || before.mtimeMs !== after.mtimeMs || before.ctimeMs !== after.ctimeMs) return { status: 'changed' };
      return { status: 'verified', sha256: hash.digest('hex'), bytes: position };
    } catch { return { status: 'unavailable' }; }
    finally { if (file) await file.close().catch(() => undefined); }
  }

  async export(org: string, actor: string, id: string) {
    if (!org || !actor) throw new BadRequestException('Workspace and actor required');
    const snapshot = await this.db.transaction(async manager => {
      const query = manager.getRepository(Document).createQueryBuilder('d')
        .where('d.id = :id AND d.organization_id = :org', { id, org });
      if (this.db.options.type === 'postgres') query.setLock('pessimistic_read');
      const doc = await query.getOne();
      if (!doc) throw new NotFoundException('Document not found');
      const holds = await manager.getRepository(DocumentHold).find({ where: { organization_id: org, document_id: id }, order: { created_at: 'ASC', id: 'ASC' }, take: 501 });
      if (!holds.length) throw new NotFoundException('No hold history for this document');
      const versions = await manager.getRepository(DocumentVersion).find({ where: { document_id: id }, order: { version: 'ASC', id: 'ASC' }, take: 501 });
      const signatures = await manager.getRepository(DocumentSignatureRequest).find({ where: { document_id: id }, order: { created_at: 'ASC', id: 'ASC' }, take: 501 });
      if ([holds, versions, signatures].some(rows => rows.length > 500)) throw new PayloadTooLargeException('Document evidence exceeds the 500-record export limit');
      const urls = [...new Set([doc.url, ...versions.map(v => v.url)].filter(Boolean))];
      const [otherDocs, otherVersions] = urls.length ? await Promise.all([
        manager.getRepository(Document).createQueryBuilder('d').select('d.url', 'url').distinct(true)
          .where('d.url IN (:...urls) AND d.id <> :id', { urls, id }).getRawMany<{ url: string }>(),
        manager.getRepository(DocumentVersion).createQueryBuilder('v').select('v.url', 'url').distinct(true)
          .where('v.url IN (:...urls) AND v.document_id <> :id', { urls, id }).getRawMany<{ url: string }>(),
      ]) : [[], []];
      return { doc, holds, versions, signatures, restricted: new Set([...otherDocs, ...otherVersions].map(row => row.url)) };
    });
    const files = new Map<string, FileEvidence>();
    let remaining = 1024 * 1024 * 1024;
    const evidenceFor = async (url: string) => {
      if (snapshot.doc.status === 'quarantined' || snapshot.restricted.has(url)) return { status: 'restricted' } as FileEvidence;
      if (!files.has(url)) {
        const result = await this.fileEvidence(url, remaining);
        remaining -= result.bytes || 0;
        files.set(url, result);
      }
      return files.get(url)!;
    };
    const revisions = [];
    for (const version of snapshot.versions) {
      const file = await evidenceFor(version.url);
      revisions.push({ id: version.id, version: version.version, created_at: version.created_at,
        created_by: version.created_by, notes: version.notes, recorded_sha256: version.file_sha256 || null,
        matches_recorded_sha256: version.file_sha256 && file.sha256 ? version.file_sha256 === file.sha256 : null, file });
    }
    const manifest = {
      format: 'document-hold-evidence-v1', organization_id: org, document_id: id,
      generated_at: new Date().toISOString(),
      document: { name: snapshot.doc.name, type: snapshot.doc.type, status: snapshot.doc.status,
        version: snapshot.doc.version, file: await evidenceFor(snapshot.doc.url) },
      holds: snapshot.holds,
      revisions,
      signatures: snapshot.signatures.map(s => ({ id: s.id, status: s.status, created_at: s.created_at,
        signed_at: s.signed_at, signature_hash: s.signature_hash })),
    };
    const sha256 = createHash('sha256').update(JSON.stringify(manifest)).digest('hex');
    await this.audit.log({ organization_id: org, actor_user_id: actor, action: 'document.hold.evidence_export',
      resource_type: 'document', resource_id: id, metadata: { manifest_sha256: sha256 } });
    return { manifest, sha256 };
  }
}
