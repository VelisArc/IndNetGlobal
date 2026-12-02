import { Test, TestingModule } from '@nestjs/testing';
import { CPMAdvancedPlanningService } from './services/cpm-advanced-planning.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  CPMMRPlan,
  CPMProductionSchedule,
  CPMCapacityPlan,
  CPMDemandPlan,
  CPMBoMLine,
} from './entities';

describe('CPMAdvancedPlanningService', () => {
  let service: CPMAdvancedPlanningService;

  const mockRepository = {
    create: jest.fn(),
    save: jest.fn(),
    findOne: jest.fn(),
    find: jest.fn(),
    createQueryBuilder: jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
    })),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CPMAdvancedPlanningService,
        {
          provide: getRepositoryToken(CPMMMRPlan),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(CPMProductionSchedule),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(CPMCapacityPlan),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(CPMDemandPlan),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(CPMBoMLine),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken('InventoryItem'),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken('User'),
          useValue: mockRepository,
        },
        {
          provide: 'ProcurementService',
          useValue: {
            createPoFromReplenishment: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<CPMAdvancedPlanningService>(CPMAdvancedPlanningService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('generateMRPPlan', () => {
    it('should create a new MRP plan', async () => {
      const planData = {
        organization_id: 'org-123',
        plan_type: 'material_requirements' as const,
        constraints: { horizon: 6 },
      };
      mockRepository.create.mockReturnValue(planData);
      mockRepository.save.mockResolvedValue({ id: 'plan-456', ...planData });

      const result = await service.generateMRPPlan('org-123', 'material_requirements', {
        horizonMonths: 6,
        actorId: 'user-789',
      });

      expect(result).toBeDefined();
      expect(result.id).toBe('plan-456');
    });
  });

  describe('listSchedules', () => {
    it('should return an array of schedules', async () => {
      const mockSchedules = [
        {
          id: 'schedule-1',
          item_name: 'Widget A',
          status: 'scheduled',
          priority: 'high',
        },
      ];

      const qb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(mockSchedules),
      };
      mockRepository.createQueryBuilder.mockReturnValue(qb);

      const result = await service.listSchedules('org-123', {
        status: 'scheduled',
        priority: 'high',
      });

      expect(result).toEqual(mockSchedules);
    });
  });

  describe('getBottlenecks', () => {
    it('should return capacity plans with high utilization', async () => {
      const mockBottlenecks = [
        {
          resource_name: 'Machine A',
          utilization_rate: 95,
          status: 'bottleneck',
        },
      ];

      const qb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(mockBottlenecks),
      };
      mockRepository.createQueryBuilder.mockReturnValue(qb);

      const result = await service.getBottlenecks('org-123', 85);

      expect(result).toEqual(mockBottlenecks);
    });
  });

  describe('validateSupplyChainCompleteness', () => {
    it('should check BOM completeness for an item', async () => {
      // This test verifies the method exists and handles the logic
      const result = await service.validateSupplyChainCompleteness('org-123', 'item-456');
      expect(result).toHaveProperty('complete');
      expect(result).toHaveProperty('missingItems');
    });
  });
});