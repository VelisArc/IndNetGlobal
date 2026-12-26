import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { DocumentService } from './document.service';
import { DocumentHold } from './entities/document-hold.entity';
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
import { User } from '../iam/entities/user.entity';
import { Organization } from '../iam/entities/organization.entity';
import { AuditService } from '../audit/audit.service';
import { EntitlementsService } from '../entitlements/entitlements.service';

describe('DocumentService', () => {
  let service: DocumentService;
  let docRepo: any;
  let auditService: any;
  let entitlements: any;

  beforeEach(async () => {
    docRepo = {
      create: jest.fn((dto) => ({ id: 'doc-123', ...dto })),
      save: jest.fn(async (doc) => doc),
      find: jest.fn(async () => []),
      findOne: jest.fn(async () => null),
      delete: jest.fn(async () => undefined),
      update: jest.fn(async () => undefined),
      createQueryBuilder: jest.fn(() => ({
        where: () => ({ getOne: () => docRepo.findOne() }),
      })),
    };
    const manager = {
      connection: { options: { type: 'sqlite' } },
      getRepository: (entity: any) => entity === Organization
        ? { findOne: async () => ({ id: 'org-1' }) } : docRepo,
    };
    docRepo.manager = { transaction: async (fn: any) => fn(manager) };

    auditService = {
      log: jest.fn(async () => undefined),
    };

    entitlements = {
      assertStorageAvailable: jest.fn(async () => undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DocumentService,
        { provide: getRepositoryToken(Document), useValue: docRepo },
        { provide: getRepositoryToken(DocumentVersion), useValue: {} },
        { provide: getRepositoryToken(DocumentAccess), useValue: {} },
        { provide: getRepositoryToken(ComplianceChecklist), useValue: {} },
        { provide: getRepositoryToken(ComplianceReview), useValue: {} },
        { provide: getRepositoryToken(DocumentOcr), useValue: {} },
        { provide: getRepositoryToken(DocumentWatermark), useValue: {} },
        { provide: getRepositoryToken(DocumentSignatureRequest), useValue: {} },
        { provide: getRepositoryToken(User), useValue: {} },
        { provide: AuditService, useValue: auditService },
        { provide: EntitlementsService, useValue: entitlements },
      ],
    }).compile();

    service = module.get<DocumentService>(DocumentService);
  });

  it('uploads a document after checking entitlements', async () => {
    const doc = await service.uploadDocument(
      {
        organization_id: 'org-1',
        name: 'Spec.pdf',
        url: 'https://storage.indnet.in/spec.pdf',
        type: 'contract',
        file_size_mb: 2,
      },
      'user-1',
    );

    expect(entitlements.assertStorageAvailable).toHaveBeenCalledWith(
      'org-1',
      2,
      expect.anything(),
    );
    expect(docRepo.create).toHaveBeenCalled();
    expect(docRepo.save).toHaveBeenCalled();
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        organization_id: 'org-1',
        action: 'document.upload',
      }),
      expect.anything(),
    );
    expect(doc.name).toBe('Spec.pdf');
  });

  it('deletes a document and marks it inactive', async () => {
    const existing = {
      id: 'doc-1',
      organization_id: 'org-1',
      is_active: true,
      status: 'active',
    };
    docRepo.findOne.mockResolvedValueOnce(existing);
    const documentQuery = { where: jest.fn().mockReturnThis(), getOne: docRepo.findOne };
    docRepo.createQueryBuilder = jest.fn(() => documentQuery);
    const holdQuery = { where: jest.fn().mockReturnThis(), getCount: jest.fn(async () => 0) };
    const signatures = { update: jest.fn(async () => ({ affected: 0 })) };
    const manager = {
      connection: { options: { type: 'sqlite' } },
      getRepository: (entity: any) => entity === DocumentHold
        ? { createQueryBuilder: () => holdQuery }
        : entity === DocumentSignatureRequest ? signatures : docRepo,
    };
    docRepo.manager = { transaction: async (fn: any) => fn(manager) };

    const res = await service.deleteDocument('org-1', 'doc-1', 'user-1');

    expect(existing.is_active).toBe(false);
    expect(existing.status).toBe('deleted');
    expect(docRepo.save).toHaveBeenCalledWith(existing);
    expect(signatures.update).toHaveBeenCalledWith(
      { document_id: 'doc-1', status: 'pending' }, { status: 'cancelled' },
    );
    expect(res).toEqual({ message: 'Document deleted' });
  });

  it('quarantines a file when virus signature is detected by heuristic', async () => {
    const infected = {
      id: 'doc-bad',
      organization_id: 'org-1',
      is_active: true,
      name: 'eicar_test_file.txt',
      url: 'https://test.com/bad',
      status: 'active',
    };
    docRepo.findOne.mockResolvedValue(infected);

    const result = await service.scanForVirus('doc-bad', 'org-1');

    expect(result.is_clean).toBe(false);
    expect(infected.status).toBe('quarantined');
    expect(docRepo.save).toHaveBeenCalledWith(infected);
  });

  it('throws NotFoundException if document does not belong to organization', async () => {
    docRepo.findOne.mockResolvedValueOnce(null);

    await expect(
      service.getDocumentById('org-1', 'foreign-doc'),
    ).rejects.toThrow(NotFoundException);
  });

  it('preserves original history and restores as a new revision', async () => {
    const doc = { id: 'doc-1', organization_id: 'org-1', is_active: true,
      version: 1, url: '/uploads/documents/original.pdf', file_size_mb: 1 };
    const history: any[] = [];
    const query = { where: jest.fn().mockReturnThis(), setLock: jest.fn().mockReturnThis(),
      getOne: jest.fn(async () => doc) };
    const documents = { createQueryBuilder: () => query, findOne: async () => null,
      save: async () => doc };
    const versions = {
      findOne: async ({ where, order }: any) => {
        const matches = history.filter((v) => v.document_id === where.document_id &&
          (where.version === undefined || v.version === where.version) &&
          (where.url === undefined || v.url === where.url));
        return (order ? [...matches].sort((a, b) => b.version - a.version) : matches)[0] || null;
      },
      create: (value: any) => value,
      save: async (value: any) => { history.push(value); return value; },
    };
    const ocr = { delete: jest.fn(async () => undefined) };
    const signatures = { update: jest.fn(async () => undefined) };
    const manager = { connection: { options: { type: 'postgres' } },
      getRepository: (entity: any) => {
        if (entity === Organization) return { findOne: async () => ({ id: 'org-1' }) };
        if (entity === Document) return documents;
        if (entity === DocumentVersion) return versions;
        if (entity === DocumentOcr) return ocr;
        if (entity === DocumentSignatureRequest) return signatures;
        throw new Error('Unexpected repository');
      } };
    docRepo.manager = { transaction: async (fn: any) => fn(manager) };
    await expect(service.createNewVersion('doc-1', {
      url: '/uploads/documents/foreign.pdf', uploaded_by: 'user-1', file_size_mb: 2,
    }, 'user-1', 'org-1')).rejects.toThrow('Upload a new version');
    await service.uploadVersion('doc-1', {
      filename: '12345678-1234-1234-1234-123456789abc.pdf', size: 2 * 1024 * 1024,
    }, undefined, 'user-1', 'org-1');
    expect(history.map((v) => v.version)).toEqual([1, 2]);
    await service.restoreVersion('doc-1', 1, 'user-1', 'org-1');
    expect(doc.version).toBe(3);
    expect(doc.url).toBe('/uploads/documents/original.pdf');
    expect(history.map((v) => v.version)).toEqual([1, 2, 3]);
    expect(query.setLock).toHaveBeenCalledWith('pessimistic_write');
    expect(signatures.update).toHaveBeenCalledTimes(2);
  });
});
