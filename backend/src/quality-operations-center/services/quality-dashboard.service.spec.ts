import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { QualityDashboardService } from './quality-dashboard.service';
import { QualityDashboard } from '../entities/quality-dashboard.entity';
import { AuditService } from '../../audit/audit.service';
import { WebhooksService } from '../../webhooks/webhooks.service';

describe('QualityDashboardService', () => {
  let service: QualityDashboardService;
  let repo: Repository<QualityDashboard>;

  const mockAuditService = {
    log: jest.fn(),
  };
  const mockWebhooksService = {
    dispatchEvent: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        QualityDashboardService,
        {
          provide: getRepositoryToken(QualityDashboard),
          useClass: Repository,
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

    service = module.get<QualityDashboardService>(QualityDashboardService);
    repo = module.get<Repository<QualityDashboard>>(getRepositoryToken(QualityDashboard));
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should create a dashboard', async () => {
      const dto = { name: 'Quality Overview', layout_config: {}, filters: [] };
      const user = { id: 'user-123', organization_id: 'org-456' };
      const mockDashboard = { ...dto, id: 'dashboard-789', organization_id: 'org-456' };

      jest.spyOn(repo, 'create').mockReturnValue(mockDashboard);
      jest.spyOn(repo, 'save').mockResolvedValue(mockDashboard);

      const result = await service.create('org-456', user, dto);

      expect(repo.create).toHaveBeenCalled();
      expect(repo.save).toHaveBeenCalled();
      expect(result).toBeDefined();
    });
  });

  describe('findAll', () => {
    it('should return an array of dashboards', async () => {
      const mockDashboards = [
        { id: '1', name: 'Dashboard 1', organization_id: 'org-456' },
        { id: '2', name: 'Dashboard 2', organization_id: 'org-456' },
      ];

      jest.spyOn(repo, 'find').mockResolvedValue(mockDashboards as any);

      const result = await service.findAll('org-456');

      expect(repo.find).toHaveBeenCalledWith({
        where: { organization_id: 'org-456' },
        order: { is_favorite: 'DESC', name: 'ASC' },
      });
      expect(result).toHaveLength(2);
    });
  });
});