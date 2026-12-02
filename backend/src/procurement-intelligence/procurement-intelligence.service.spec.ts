import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ForbiddenException, NotFoundException } from '@nestjs/common';

import { ProcurementIntelligenceService } from './procurement-intelligence.service';
import {
  IntelligenceType,
  InsightPriority,
  InsightStatus,
  RecommendationType,
  ProcurementIntelligenceInsight,
} from './entities/procurement-intelligence.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';
import { ActivityService } from '../activity/activity.service';

describe('ProcurementIntelligenceService', () => {
  let service: ProcurementIntelligenceService;
  let insightRepo: {
    create: jest.Mock;
    save: jest.Mock;
    findOne: jest.Mock;
    remove: jest.Mock;
    createQueryBuilder: jest.Mock;
  };
  let auditService: { log: jest.Mock };
  let activityService: { record: jest.Mock };
  let eventEmitter: { emit: jest.Mock };

  const orgId = 'org-1';
  const userId = 'user-1';

  const makeInsight = (overrides: Record<string, unknown> = {}): ProcurementIntelligenceInsight =>
    ({
      id: 'insight-1',
      organization_id: orgId,
      title: 'Test insight',
      description: 'Description',
      type: IntelligenceType.SPEND_ANALYSIS,
      status: InsightStatus.DRAFT,
      priority: InsightPriority.MEDIUM,
      recommendation_type: RecommendationType.COST_REDUCTION,
      permissions: {
        view: ['owner', 'admin'],
        edit: ['owner', 'admin'],
        approve: ['owner'],
        implement: ['owner'],
        admin: ['owner'],
      },
      metadata: {
        version: 1,
        generated_by: 'manual',
        data_freshness: 0,
        annotations: [],
        audit_trail: [],
      },
      ...overrides,
    }) as unknown as ProcurementIntelligenceInsight;

  beforeEach(async () => {
    insightRepo = {
      create: jest.fn().mockImplementation((dto) => dto),
      save: jest.fn().mockImplementation(async (entity) => entity),
      findOne: jest.fn(),
      remove: jest.fn().mockResolvedValue(undefined),
      createQueryBuilder: jest.fn(),
    };
    auditService = { log: jest.fn().mockResolvedValue(undefined) };
    activityService = { record: jest.fn() };
    eventEmitter = { emit: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProcurementIntelligenceService,
        { provide: getRepositoryToken(ProcurementIntelligenceInsight), useValue: insightRepo },
        {
          provide: getRepositoryToken(Organization),
          useValue: { findOneByOrFail: jest.fn().mockResolvedValue({ id: orgId }) },
        },
        {
          provide: getRepositoryToken(User),
          useValue: { findOneByOrFail: jest.fn().mockResolvedValue({ id: userId }) },
        },
        { provide: DataSource, useValue: {} },
        { provide: AuditService, useValue: auditService },
        { provide: NotificationService, useValue: { sendInApp: jest.fn() } },
        { provide: ActivityService, useValue: activityService },
        { provide: EventEmitter2, useValue: eventEmitter },
      ],
    }).compile();

    service = module.get<ProcurementIntelligenceService>(ProcurementIntelligenceService);
  });

  afterEach(() => jest.clearAllMocks());

  describe('Insight lifecycle', () => {
    it('creates an insight with defaults and records audit/activity events', async () => {
      const result = await service.createInsight(orgId, userId, {
        title: 'Savings opportunity',
        description: 'Consolidate suppliers',
        type: IntelligenceType.SPEND_ANALYSIS,
        priority: InsightPriority.HIGH,
        recommendation_type: RecommendationType.COST_REDUCTION,
        data_sources: [],
        analysis: {},
        recommendation: {},
        impact: {},
        implementation: {},
      });

      expect(result.organization_id).toBe(orgId);
      expect(result.status).toBe(InsightStatus.DRAFT);
      expect(result.analysis.confidence_level).toBe(0.8);
      expect(result.permissions.view).toContain('viewer');
      expect(insightRepo.save).toHaveBeenCalledTimes(1);
      expect(auditService.log).toHaveBeenCalled();
      expect(activityService.record).toHaveBeenCalled();
      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'procurement_intelligence.insight.created',
        expect.any(Object),
      );
    });

    it('generates a draft insight for an intelligence type', async () => {
      const result = await service.generateInsight(
        orgId,
        userId,
        IntelligenceType.RISK_ASSESSMENT,
      );

      expect(result.type).toBe(IntelligenceType.RISK_ASSESSMENT);
      expect(result.recommendation_type).toBe(RecommendationType.RISK_MITIGATION);
      expect(result.tags).toEqual(['automated', IntelligenceType.RISK_ASSESSMENT]);
    });

    it('lists insights scoped to the organization with filters and pagination', async () => {
      const query = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getCount: jest.fn().mockResolvedValue(1),
        getMany: jest.fn().mockResolvedValue([makeInsight()]),
      };
      insightRepo.createQueryBuilder.mockReturnValue(query);

      const result = await service.getInsights(orgId, userId, {
        status: InsightStatus.DRAFT,
        type: IntelligenceType.SPEND_ANALYSIS,
        priority: InsightPriority.HIGH,
        search: 'savings',
        page: 2,
        limit: 10,
      });

      expect(query.where).toHaveBeenCalledWith(
        'insight.organization_id = :organizationId',
        { organizationId: orgId },
      );
      expect(query.andWhere).toHaveBeenCalledTimes(4);
      expect(query.skip).toHaveBeenCalledWith(10);
      expect(query.take).toHaveBeenCalledWith(10);
      expect(result.total).toBe(1);
      expect(result.data).toHaveLength(1);
    });

    it('rejects missing insights', async () => {
      insightRepo.findOne.mockResolvedValue(null);
      await expect(
        service.getInsightById(orgId, 'missing', userId),
      ).rejects.toThrow(NotFoundException);
    });

    it('returns an insight that belongs to the organization', async () => {
      const insight = makeInsight();
      insightRepo.findOne.mockResolvedValue(insight);
      await expect(service.getInsightById(orgId, insight.id, userId)).resolves.toBe(insight);
      expect(insightRepo.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: insight.id, organization_id: orgId },
        }),
      );
    });

    it('updates only allowed fields and increments the metadata version', async () => {
      const insight = makeInsight();
      insightRepo.findOne.mockResolvedValue(insight);

      const result = await service.updateInsight(orgId, insight.id, userId, {
        title: 'Updated title',
        status: InsightStatus.APPROVED,
        metadata: { version: 99 } as never,
      });

      expect(result.title).toBe('Updated title');
      expect(result.status).toBe(InsightStatus.DRAFT);
      expect(result.metadata.version).toBe(2);
      expect(insightRepo.save).toHaveBeenCalled();
    });

    it('approves an insight and records the annotation', async () => {
      insightRepo.findOne.mockResolvedValue(makeInsight());

      const result = await service.reviewInsight(
        orgId,
        'insight-1',
        userId,
        'approve',
        'Looks good',
      );

      expect(result.status).toBe(InsightStatus.APPROVED);
      expect(result.approved_by).toBe(userId);
      expect(result.metadata.annotations).toHaveLength(1);
      expect(result.metadata.annotations[0].text).toBe('Looks good');
    });

    it('rejects an insight', async () => {
      insightRepo.findOne.mockResolvedValue(makeInsight());
      const result = await service.reviewInsight(orgId, 'insight-1', userId, 'reject');
      expect(result.status).toBe(InsightStatus.REJECTED);
      expect(result.reviewed_by).toBe(userId);
    });

    it('does not implement an insight that is not approved', async () => {
      insightRepo.findOne.mockResolvedValue(makeInsight());
      await expect(
        service.implementInsight(orgId, 'insight-1', userId, {}),
      ).rejects.toThrow('Insight must be approved before implementation');
    });

    it('implements an approved insight', async () => {
      insightRepo.findOne.mockResolvedValue(
        makeInsight({ status: InsightStatus.APPROVED }),
      );
      const result = await service.implementInsight(orgId, 'insight-1', userId, {
        status: 'in_progress',
      });
      expect(result.status).toBe(InsightStatus.IMPLEMENTED);
      expect(result.implementation.status).toBe('in_progress');
    });

    it('deletes an insight', async () => {
      const insight = makeInsight();
      insightRepo.findOne.mockResolvedValue(insight);
      await service.deleteInsight(orgId, insight.id, userId);
      expect(insightRepo.remove).toHaveBeenCalledWith(insight);
    });

    it('rejects access when permissions deny an action', async () => {
      insightRepo.findOne.mockResolvedValue(makeInsight());
      jest.spyOn(service as any, 'checkPermission').mockReturnValue(false);
      await expect(
        service.getInsightById(orgId, 'insight-1', userId),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('Analytics engine', () => {
    it('creates a draft insight for every analysis type', async () => {
      const runMethods = [
        [() => service.runSpendAnalysis(orgId, userId), IntelligenceType.SPEND_ANALYSIS],
        [() => service.runSupplierPerformanceAnalysis(orgId, userId), IntelligenceType.SUPPLIER_PERFORMANCE],
        [() => service.runDemandForecasting(orgId, userId), IntelligenceType.DEMAND_FORECASTING],
        [() => service.runPriceOptimization(orgId, userId), IntelligenceType.PRICE_OPTIMIZATION],
        [() => service.runRiskAssessment(orgId, userId), IntelligenceType.RISK_ASSESSMENT],
        [() => service.runMaverickSpendDetection(orgId, userId), IntelligenceType.MAVERICK_SPEND_DETECTION],
        [() => service.runTailSpendAnalysis(orgId, userId), IntelligenceType.TAIL_SPEND_ANALYSIS],
        [() => service.runSupplierConsolidationAnalysis(orgId, userId), IntelligenceType.SUPPLIER_CONSOLIDATION],
        [() => service.runSustainabilityScoring(orgId, userId), IntelligenceType.SUSTAINABILITY_SCORING],
        [() => service.runBenchmarking(orgId, userId), IntelligenceType.BENCHMARKING],
      ] as const;

      for (const [run, type] of runMethods) {
        const result = await run();
        expect(result.type).toBe(type);
        expect(result.status).toBe(InsightStatus.DRAFT);
      }
      expect(insightRepo.save).toHaveBeenCalledTimes(runMethods.length);
    });
  });

  describe('Dashboards, reports and supporting data', () => {
    it('creates a dashboard owned by the organization', async () => {
      const result = await service.createDashboard(orgId, userId, {
        name: 'Overview',
        layout: {},
        widgets: [],
      });
      expect(result.organization_id).toBe(orgId);
      expect(result.created_by).toBe(userId);
      expect(result.is_default).toBe(false);
      expect(await service.getDashboards(orgId, userId)).toEqual([]);
    });

    it('creates a report and an empty report buffer', async () => {
      const report = await service.createReport(orgId, userId, {
        name: 'Monthly',
        description: '',
        type: 'spend_analysis',
        frequency: 'monthly',
        format: 'pdf',
        sections: [],
        recipients: [],
      });
      expect(report.organization_id).toBe(orgId);
      const generated = await service.generateReport(orgId, report.id, userId);
      expect(generated.filename).toBe('report.pdf');
      expect(await service.getReports(orgId, userId)).toEqual([]);
    });

    it('returns empty collections for intel placeholders', async () => {
      expect(await service.getAlerts(orgId, userId)).toEqual([]);
      expect(await service.getBenchmarks(orgId, userId)).toEqual([]);
      expect(await service.getMarketIntelligence(orgId, userId)).toEqual([]);
      expect(await service.getSupplierIntelligence(orgId, userId)).toEqual([]);
      expect(await service.getCategoryIntelligence(orgId, userId)).toEqual([]);
    });

    it('runs scheduled jobs without throwing', async () => {
      await expect(service.runScheduledAnalyses()).resolves.toBeUndefined();
      await expect(service.refreshBenchmarkData()).resolves.toBeUndefined();
      await expect(service.checkAlerts()).resolves.toBeUndefined();
    });
  });
});
