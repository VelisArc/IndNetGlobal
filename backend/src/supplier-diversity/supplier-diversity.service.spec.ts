import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { SupplierDiversityService } from './supplier-diversity.service';
import {
  DiversitySupplierProfile,
  DiversityCertification,
  DiversitySpendGoal,
  DiversityTenderRequirement,
  DiversityAssessment,
  DiversityProgramConfig,
} from './entities/supplier-diversity.entity';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { DataSource } from 'typeorm';

describe('SupplierDiversityService', () => {
  let service: SupplierDiversityService;

  const mockProfileRepo = {
    findOne: jest.fn(),
    find: jest.fn(),
    save: jest.fn(),
    create: jest.fn(),
    count: jest.fn(),
    remove: jest.fn(),
  };

  const mockCertRepo = {
    find: jest.fn(),
    save: jest.fn(),
    create: jest.fn(),
    remove: jest.fn(),
    findOne: jest.fn(),
  };

  const mockDataSource = {
    getRepository: jest.fn(),
  };

  const mockAuditService = {
    log: jest.fn(),
  };

  const mockWebhooksService = {
    dispatchEvent: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SupplierDiversityService,
        {
          provide: getRepositoryToken(DiversitySupplierProfile),
          useValue: mockProfileRepo,
        },
        {
          provide: getRepositoryToken(DiversityCertification),
          useValue: mockCertRepo,
        },
        {
          provide: getRepositoryToken(DiversitySpendGoal),
          useValue: mockDataSource.getRepository(),
        },
        {
          provide: getRepositoryToken(DiversityTenderRequirement),
          useValue: mockDataSource.getRepository(),
        },
        {
          provide: getRepositoryToken(DiversityAssessment),
          useValue: mockDataSource.getRepository(),
        },
        {
          provide: getRepositoryToken(DiversityProgramConfig),
          useValue: mockDataSource.getRepository(),
        },
        {
          provide: getRepositoryToken(PurchaseOrder),
          useValue: mockDataSource.getRepository(),
        },
        {
          provide: DataSource,
          useValue: mockDataSource,
        },
        {
          provide: AuditService,
          useValue: mockAuditService,
        },
        {
          provide: WebhooksService,
          useValue: mockWebhooksService,
        },
      ],
    }).compile();

    service = module.get<SupplierDiversityService>(SupplierDiversityService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('getSummary', () => {
    it('should return summary statistics', async () => {
      mockProfileRepo.find.mockResolvedValue([
        { id: '1', verification_status: 'verified', status: 'active', diversity_score: 80 },
        { id: '2', verification_status: 'pending', status: 'active', diversity_score: 50 },
      ]);
      mockProfileRepo.count.mockResolvedValue(2);
      mockCertRepo.find.mockResolvedValue([]);
      mockDataSource.getRepository().find.mockResolvedValue([]);

      const result = await service.getSummary('org-123');

      expect(result.total_profiles).toBe(2);
      expect(result.verified_profiles).toBe(1);
      expect(result.active_profiles).toBe(2);
    });
  });

  describe('createProfile', () => {
    it('should create a diversity profile', async () => {
      const user = { organization_id: 'org-123', id: 'user-1' };
      const body = {
        supplier_name: 'Test Supplier',
        categories: ['minority_owned'],
        own_percentage: 50,
      };

      mockProfileRepo.findOne.mockResolvedValue(null);
      mockProfileRepo.create.mockReturnValue(body);
      mockProfileRepo.save.mockResolvedValue({ id: 'profile-1', ...body });
      mockProfileRepo.count.mockResolvedValue(0);
      mockDataSource.getRepository().save.mockResolvedValue({});

      const result = await service.createProfile(user, body);

      expect(result).toBeDefined();
      expect(result.supplier_name).toBe('Test Supplier');
    });

    it('should reject duplicate supplier links', async () => {
      mockProfileRepo.findOne.mockResolvedValue({ id: 'existing' });

      await expect(
        service.createProfile({ organization_id: 'org-123', id: 'user-1' }, { supplier_id: 'existing-supplier' }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('verifyProfile', () => {
    it('should reject self-verification', async () => {
      mockProfileRepo.findOne.mockResolvedValue({
        id: 'profile-1',
        verification_status: 'pending',
        created_by: 'user-1',
      });

      await expect(
        service.verifyProfile({ organization_id: 'org-123', id: 'user-1' }, 'profile-1', { status: 'verified' }),
      ).rejects.toThrow(ConflictException);
    });

    it('should reject invalid status transitions', async () => {
      mockProfileRepo.findOne.mockResolvedValue({
        id: 'profile-1',
        verification_status: 'verified',
        created_by: 'user-2',
      });

      await expect(
        service.verifyProfile({ organization_id: 'org-123', id: 'user-1' }, 'profile-1', { status: 'pending' }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('bulkVerifyProfiles', () => {
    it('should verify multiple profiles', async () => {
      const user = { organization_id: 'org-123', id: 'user-1' };
      const body = {
        profile_ids: ['profile-1', 'profile-2'],
        status: 'verified',
        evidence_reference: 'doc-ref',
      };

      mockProfileRepo.findOne
        .mockResolvedValueOnce({ id: 'profile-1', verification_status: 'pending' })
        .mockResolvedValueOnce({ id: 'profile-2', verification_status: 'pending' });
      mockProfileRepo.save.mockResolvedValue({});
      mockProfileRepo.count.mockResolvedValue(2);
      mockDataSource.getRepository().save.mockResolvedValue({});
      mockAuditService.log.mockResolvedValue(undefined);

      const result = await service.bulkVerifyProfiles(user, body);

      expect(result.processed).toBe(2);
      expect(result.successful).toBe(2);
    });
  });

  describe('getSpendByCategory', () => {
    it('should calculate spend by category', async () => {
      mockDataSource.getRepository().createQueryBuilder().where().andWhere().andWhere().getMany.mockResolvedValue([]);

      const result = await service.getSpendByCategory('org-123');

      expect(Array.isArray(result)).toBe(true);
    });
  });

  describe('getProgramMetrics', () => {
    it('should return program metrics', async () => {
      mockProfileRepo.find.mockResolvedValue([
        { verification_status: 'verified', status: 'active', diversity_score: 80 },
        { verification_status: 'pending', status: 'active', diversity_score: 50 },
      ]);
      mockCertRepo.find.mockResolvedValue([]);
      mockDataSource.getRepository().find.mockResolvedValue([]);

      const result = await service.getProgramMetrics('org-123');

      expect(result.profiles).toBeDefined();
      expect(result.profiles.total).toBe(2);
      expect(result.profiles.verified).toBe(1);
    });
  });

  describe('bulkExport', () => {
    it('should export profiles as CSV', async () => {
      mockProfileRepo.find.mockResolvedValue([]);

      const result = await service.bulkExport('org-123', {});

      expect(typeof result).toBe('string');
      expect(result).toContain('profile_code,supplier_name');
    });
  });
});