import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { WebhooksService } from '../webhooks/webhooks.service';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AiContentGenerationService } from './ai-content-generation.service';
import { AiContentTemplate } from './entities/ai-content-template.entity';
import { AiContentGeneration } from './entities/ai-content-generation.entity';

const mockRepo = () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn((v) => v),
  save: jest.fn(async (v) => ({ id: v?.id || 'mock-id', ...v })),
  remove: jest.fn(),
  createQueryBuilder: jest.fn(() => ({
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    getMany: jest.fn(),
  })),
});

const mockAuditService = {
  log: jest.fn().mockResolvedValue({ id: 'audit-1' }),
};

const mockWebhooks = {
  dispatchEvent: jest.fn().mockResolvedValue(undefined),
};

let testingModule: TestingModule;

describe('AiContentGenerationService', () => {
  let service: AiContentGenerationService;
  let templateRepo: Repository<AiContentTemplate>;
  let generationRepo: Repository<AiContentGeneration>;

  beforeEach(async () => {
    testingModule = await Test.createTestingModule({
      providers: [
        AiContentGenerationService,
        // Services wrap multi-table writes in dataSource.transaction();
        // the mock proxies repositories out of the compiled module so
        // assertions still observe the repository mocks.
        {
          provide: DataSource,
          useValue: {
            // Multi-table writes run inside dataSource.transaction(); the
            // mock proxies repositories out of the compiled module so
            // assertions still observe the repository mocks.
            transaction: (fn: any) =>
              fn({
                getRepository: (entity: any) =>
                  testingModule.get(getRepositoryToken(entity)),
              }),
          },
        },
        { provide: getRepositoryToken(AiContentTemplate), useFactory: mockRepo },
        { provide: getRepositoryToken(AiContentGeneration), useFactory: mockRepo },
        { provide: AuditService, useValue: mockAuditService },
        { provide: WebhooksService, useValue: mockWebhooks },
      ],
    }).compile();

    service = testingModule.get(AiContentGenerationService);
    templateRepo = testingModule.get(getRepositoryToken(AiContentTemplate));
    generationRepo = testingModule.get(getRepositoryToken(AiContentGeneration));
  });

  describe('getSummary', () => {
    it('should return aggregated AI content stats', async () => {
      const orgId = 'org-1';
      (templateRepo.find as jest.Mock).mockResolvedValue([
        { organization_id: orgId, status: 'published', content_type: 'rfp' },
        { organization_id: orgId, status: 'draft', content_type: 'contract' },
      ]);
      (generationRepo.find as jest.Mock).mockResolvedValue([
        {
          organization_id: orgId,
          status: 'completed',
          output: { tokens_used: 1000, cost_usd: 0.02 },
          reviews: [{ decision: 'approved' }],
        },
        {
          organization_id: orgId,
          status: 'failed',
          output: { tokens_used: 0, cost_usd: 0 },
          reviews: [],
        },
      ]);

      const result = await service.getSummary(orgId);

      expect(result.total_templates).toBe(2);
      expect(result.published_templates).toBe(1);
      expect(result.total_generations).toBe(2);
      expect(result.completed_generations).toBe(1);
      expect(result.failed_generations).toBe(1);
      expect(result.approved_generations).toBe(1);
      expect(result.total_tokens_used).toBe(1000);
    });
  });

  describe('createTemplate', () => {
    it('should create a template', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      (templateRepo.findOne as jest.Mock).mockResolvedValue(null);
      (templateRepo.save as jest.Mock).mockImplementation((entity) =>
        Promise.resolve({ ...entity, id: 'tmpl-1' }),
      );

      const result = await service.createTemplate(actor, {
        name: 'RFP Template',
        content_type: 'rfp',
        tone: 'professional',
      });

      expect(result.name).toBe('RFP Template');
      expect(result.content_type).toBe('rfp');
      expect(mockAuditService.log).toHaveBeenCalled();
    });

    it('should throw ConflictException on duplicate name', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      (templateRepo.findOne as jest.Mock).mockResolvedValue({
        id: 'existing',
        organization_id: orgId,
        name: 'RFP Template',
      });

      await expect(
        service.createTemplate(actor, { name: 'RFP Template', content_type: 'rfp' }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('generateContent', () => {
    it('should generate content from a template', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      const template = {
        id: 'tmpl-1',
        organization_id: orgId,
        name: 'RFP Template',
        content_type: 'rfp',
        tone: 'professional',
        generation_count: 0,
        ai_prompt_template: { template: 'Create an RFP for {{organization_id}}' },
        sections: [],
        save: jest.fn().mockResolvedValue({}),
      };
      (templateRepo.findOne as jest.Mock).mockResolvedValue(template);
      (generationRepo.save as jest.Mock).mockImplementation((entity) =>
        Promise.resolve({ ...entity, id: 'gen-1' }),
      );

      const result = await service.generateContent(orgId, 'tmpl-1', actor, {
        variables: { organization_id: 'Acme Corp' },
      });

      expect(result.status).toBe('completed');
      expect(result.output.content).toContain('Acme Corp');
      expect(mockAuditService.log).toHaveBeenCalled();
    });

    it('should throw NotFoundException for unknown template', async () => {
      (templateRepo.findOne as jest.Mock).mockResolvedValue(null);

      await expect(
        service.generateContent('org-1', 'unknown', { id: 'user-1', organization_id: 'org-1' }, {}),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('reviewGeneration', () => {
    it('should approve a generation', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      const generation = {
        id: 'gen-1',
        organization_id: orgId,
        template_id: 'tmpl-1',
        status: 'generated',
        reviews: [],
        version: 1,
        save: jest.fn().mockResolvedValue({}),
      };
      (generationRepo.findOne as jest.Mock).mockResolvedValue(generation);

      const result = await service.reviewGeneration(orgId, 'gen-1', actor, {
        decision: 'approved',
        comments: 'Looks good',
      });

      expect(result.approved_by).toBe('user-1');
      expect(result.rejection_reason).toBe('');
      expect(mockAuditService.log).toHaveBeenCalled();
    });

    it('should reject a generation', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      const generation = {
        id: 'gen-1',
        organization_id: orgId,
        template_id: 'tmpl-1',
        status: 'generated',
        reviews: [],
        version: 1,
        save: jest.fn().mockResolvedValue({}),
      };
      (generationRepo.findOne as jest.Mock).mockResolvedValue(generation);

      const result = await service.reviewGeneration(orgId, 'gen-1', actor, {
        decision: 'rejected',
        comments: 'Needs work',
      });

      expect(result.status).toBe('rejected');
      expect(result.rejection_reason).toBe('Needs work');
    });
  });

  describe('getModels', () => {
    it('should return available AI models', async () => {
      const models = await service.getModels();
      expect(Array.isArray(models)).toBe(true);
      expect(models.length).toBeGreaterThan(0);
      expect(models[0].is_default).toBe(true);
    });
  });
});
