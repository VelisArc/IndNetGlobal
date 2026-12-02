import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, ConflictException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { WebhooksService } from '../webhooks/webhooks.service';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { ItsmService } from './itsm.service';
import { Incident } from './entities/incident.entity';
import { Problem } from './entities/problem.entity';
import { Change } from './entities/change.entity';

const mockRepo = () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn((v) => v),
  save: jest.fn(async (v) => ({ id: v?.id || 'mock-id', ...v })),
});

const mockAuditService = {
  log: jest.fn().mockResolvedValue({ id: 'audit-1' }),
};

const mockWebhooks = {
  dispatchEvent: jest.fn().mockResolvedValue(undefined),
};

let testingModule: TestingModule;

describe('ItsmService', () => {
  let service: ItsmService;
  let incidentRepo: Repository<Incident>;
  let problemRepo: Repository<Problem>;
  let changeRepo: Repository<Change>;

  beforeEach(async () => {
    testingModule = await Test.createTestingModule({
      providers: [
        ItsmService,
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
        { provide: getRepositoryToken(Incident), useFactory: mockRepo },
        { provide: getRepositoryToken(Problem), useFactory: mockRepo },
        { provide: getRepositoryToken(Change), useFactory: mockRepo },
        { provide: AuditService, useValue: mockAuditService },
        { provide: WebhooksService, useValue: mockWebhooks },
      ],
    }).compile();

    service = testingModule.get(ItsmService);
    incidentRepo = testingModule.get(getRepositoryToken(Incident));
    problemRepo = testingModule.get(getRepositoryToken(Problem));
    changeRepo = testingModule.get(getRepositoryToken(Change));
  });

  describe('getSummary', () => {
    it('should return aggregated ITSM stats', async () => {
      const orgId = 'org-1';
      (incidentRepo.find as jest.Mock).mockResolvedValue([
        { organization_id: orgId, status: 'open', priority: 'critical' },
        { organization_id: orgId, status: 'in_progress', priority: 'high' },
        { organization_id: orgId, status: 'resolved', priority: 'low' },
      ]);
      (problemRepo.find as jest.Mock).mockResolvedValue([
        { organization_id: orgId, status: 'open' },
        { organization_id: orgId, status: 'resolved' },
      ]);
      (changeRepo.find as jest.Mock).mockResolvedValue([
        { organization_id: orgId, status: 'approved' },
        { organization_id: orgId, status: 'implemented' },
        { organization_id: orgId, status: 'rejected' },
      ]);

      const result = await service.getSummary(orgId);

      expect(result.total_incidents).toBe(3);
      expect(result.open_incidents).toBe(2);
      expect(result.critical_incidents).toBe(1);
      expect(result.resolved_incidents).toBe(1);
      expect(result.total_problems).toBe(2);
      expect(result.open_problems).toBe(1);
      expect(result.total_changes).toBe(3);
      expect(result.approved_changes).toBe(1);
      expect(result.implemented_changes).toBe(1);
    });
  });

  describe('createIncident', () => {
    it('should create an incident', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      (incidentRepo.findOne as jest.Mock).mockResolvedValue(null);
      (incidentRepo.save as jest.Mock).mockImplementation((entity) =>
        Promise.resolve({ ...entity, id: 'incident-1' }),
      );

      const result = await service.createIncident(actor, {
        incident_number: 'INC-2026-001',
        title: 'Server Outage',
        category: 'incident',
        priority: 'critical',
      });

      expect(result.incident_number).toBe('INC-2026-001');
      expect(result.status).toBe('open');
      expect(mockAuditService.log).toHaveBeenCalled();
    });

    it('should throw ConflictException on duplicate incident_number', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      (incidentRepo.findOne as jest.Mock).mockResolvedValue({
        id: 'existing',
        organization_id: orgId,
        incident_number: 'INC-2026-001',
      });

      await expect(
        service.createIncident(actor, {
          incident_number: 'INC-2026-001',
          title: 'Dup',
          category: 'incident',
          priority: 'low',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('assignIncident', () => {
    it('should assign an incident', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      const incident = {
        id: 'incident-1',
        organization_id: orgId,
        incident_number: 'INC-001',
        status: 'open',
        assignment: null,
        version: 1,
        save: jest.fn().mockResolvedValue({}),
      };
      (incidentRepo.findOne as jest.Mock).mockResolvedValue(incident);

      const result = await service.assignIncident(orgId, 'incident-1', actor, {
        assignee_id: 'user-2',
        assignee_name: 'Support Agent',
      });

      expect(incident.status).toBe('in_progress');
      expect(mockAuditService.log).toHaveBeenCalled();
    });

    it('should throw NotFoundException for unknown incident', async () => {
      (incidentRepo.findOne as jest.Mock).mockResolvedValue(null);

      await expect(
        service.assignIncident('org-1', 'unknown', { id: 'user-1', organization_id: 'org-1' }, {
          assignee_id: 'user-2',
          assignee_name: 'Agent',
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('createProblem', () => {
    it('should create a problem', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      (problemRepo.findOne as jest.Mock).mockResolvedValue(null);
      (problemRepo.save as jest.Mock).mockImplementation((entity) =>
        Promise.resolve({ ...entity, id: 'problem-1' }),
      );

      const result = await service.createProblem(actor, {
        problem_number: 'PRB-2026-001',
        title: 'Recurring Network Issue',
        priority: 'high',
      });

      expect(result.problem_number).toBe('PRB-2026-001');
      expect(mockAuditService.log).toHaveBeenCalled();
    });
  });

  describe('createChange', () => {
    it('should create a change', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      (changeRepo.findOne as jest.Mock).mockResolvedValue(null);
      (changeRepo.save as jest.Mock).mockImplementation((entity) =>
        Promise.resolve({ ...entity, id: 'change-1' }),
      );

      const result = await service.createChange(actor, {
        change_number: 'CHG-2026-001',
        title: 'Database Upgrade',
        type: 'normal',
      });

      expect(result.change_number).toBe('CHG-2026-001');
      expect(result.status).toBe('draft');
      expect(mockAuditService.log).toHaveBeenCalled();
    });
  });
});
