import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { DocumentService } from './document.service';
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
    };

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
    );
    expect(docRepo.create).toHaveBeenCalled();
    expect(docRepo.save).toHaveBeenCalled();
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        organization_id: 'org-1',
        action: 'document.upload',
      }),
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

    const res = await service.deleteDocument('org-1', 'doc-1', 'user-1');

    expect(existing.is_active).toBe(false);
    expect(existing.status).toBe('deleted');
    expect(docRepo.save).toHaveBeenCalledWith(existing);
    expect(res).toEqual({ message: 'Document deleted' });
  });

  it('quarantines a file when virus signature is detected by heuristic', async () => {
    const infected = {
      id: 'doc-bad',
      organization_id: 'org-1',
      name: 'eicar_test_file.txt',
      url: 'https://test.com/bad',
      status: 'active',
    };
    docRepo.findOne.mockResolvedValueOnce(infected);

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
});
