import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { WebhooksService } from '../webhooks/webhooks.service';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { IotEdgeService } from './iot-edge.service';
import { IotDevice } from './entities/iot-device.entity';
import { IotTelemetry } from './entities/iot-telemetry.entity';
import { IotRule } from './entities/iot-rule.entity';
import { IotAlert } from './entities/iot-alert.entity';
import { IotCommand } from './entities/iot-command.entity';
import { IotGateway } from './entities/iot-gateway.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { IotEdgeRule } from './entities/iot-edge-rule.entity';

const mockDeviceRepo = () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn((v) => v),
  save: jest.fn(async (v) => ({ id: v?.id || 'mock-id', ...v })),
  createQueryBuilder: jest.fn(() => ({
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    getMany: jest.fn(),
  })),
});

const mockTelemetryRepo = () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn((v) => v),
  save: jest.fn(async (v) => ({ id: v?.id || 'mock-id', ...v })),
  createQueryBuilder: jest.fn(() => ({
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    getMany: jest.fn(),
  })),
});

const mockRuleRepo = () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn((v) => v),
  save: jest.fn(async (v) => ({ id: v?.id || 'mock-id', ...v })),
  createQueryBuilder: jest.fn(() => ({
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    getOne: jest.fn().mockResolvedValue(null),
    getMany: jest.fn().mockResolvedValue([]),
  })),
});

const mockAuditService = {
  log: jest.fn().mockResolvedValue({ id: 'audit-1' }),
};

const mockWebhooks = {
  dispatchEvent: jest.fn().mockResolvedValue(undefined),
};

let testingModule: TestingModule;

describe('IotEdgeService', () => {
  let service: IotEdgeService;
  let deviceRepo: Repository<IotDevice>;
  let telemetryRepo: Repository<IotTelemetry>;
  let ruleRepo: Repository<IotEdgeRule>;

  beforeEach(async () => {
    testingModule = await Test.createTestingModule({
      providers: [
        IotEdgeService,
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
        { provide: getRepositoryToken(IotDevice), useFactory: mockDeviceRepo },
        { provide: getRepositoryToken(IotTelemetry), useFactory: mockTelemetryRepo },
        { provide: getRepositoryToken(IotEdgeRule), useFactory: mockRuleRepo },
        // Remaining repositories the service injects. `mockRuleRepo` is reused
        // because `IotRule` is the entity the service actually injects.
        { provide: getRepositoryToken(IotRule), useFactory: mockRuleRepo },
        { provide: getRepositoryToken(IotAlert), useFactory: mockRuleRepo },
        { provide: getRepositoryToken(IotCommand), useFactory: mockRuleRepo },
        { provide: getRepositoryToken(IotGateway), useFactory: mockRuleRepo },
        { provide: getRepositoryToken(Organization), useFactory: mockRuleRepo },
        { provide: getRepositoryToken(User), useFactory: mockRuleRepo },
        { provide: AuditService, useValue: mockAuditService },
        { provide: WebhooksService, useValue: mockWebhooks },
      ],
    }).compile();

    service = testingModule.get(IotEdgeService);
    deviceRepo = testingModule.get(getRepositoryToken(IotDevice));
    telemetryRepo = testingModule.get(getRepositoryToken(IotTelemetry));
    ruleRepo = testingModule.get(getRepositoryToken(IotEdgeRule));
  });

  describe('getSummary', () => {
    it('should return aggregated device and telemetry stats', async () => {
      const orgId = 'org-1';
      (deviceRepo.find as jest.Mock).mockResolvedValue([
        { id: 'd1', organization_id: orgId, status: 'active', type: 'temperature_sensor' },
        { id: 'd2', organization_id: orgId, status: 'offline', type: 'humidity_sensor' },
        { id: 'd3', organization_id: orgId, status: 'fault', type: 'temperature_sensor' },
      ]);
      (telemetryRepo.find as jest.Mock).mockResolvedValue([
        {
          organization_id: orgId,
          device_id: 'd1',
          type: 'temperature',
          level: 'critical',
          alerts: [{ level: 'critical', acknowledged: false }],
          recorded_at: new Date(),
        },
        {
          organization_id: orgId,
          device_id: 'd1',
          type: 'temperature',
          level: 'warning',
          alerts: [{ level: 'warning', acknowledged: false }],
          recorded_at: new Date(),
        },
      ]);
      (ruleRepo.find as jest.Mock).mockResolvedValue([
        { organization_id: orgId, status: 'active' },
        { organization_id: orgId, status: 'paused' },
      ]);

      const result = await service.getSummary(orgId);

      expect(result.total_devices).toBe(3);
      expect(result.active_devices).toBe(1);
      expect(result.offline_devices).toBe(1);
      expect(result.fault_devices).toBe(1);
      expect(result.active_rules).toBe(1);
      expect(result.total_rules).toBe(2);
      expect(result.critical_alerts).toBe(1);
      expect(result.warning_alerts).toBe(1);
    });
  });

  describe('createDevice', () => {
    it('should create a device and register audit + webhook', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      (deviceRepo.findOne as jest.Mock).mockResolvedValue(null);
      (deviceRepo.save as jest.Mock).mockImplementation((entity) =>
        Promise.resolve({ ...entity, id: 'dev-1' }),
      );

      const result = await service.createDevice(actor, {
        device_uid: 'DEV-001',
        name: 'Warehouse Temp Sensor',
        type: 'temperature_sensor',
        connectivity: 'wifi',
      });

      expect(result.device_uid).toBe('DEV-001');
      expect(result.status).toBe('provisioned');
      expect(mockAuditService.log).toHaveBeenCalled();
      expect(mockWebhooks.dispatchEvent).toHaveBeenCalled();
    });

    it('should throw ConflictException on duplicate device_uid', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      (deviceRepo.findOne as jest.Mock).mockResolvedValue({
        id: 'existing',
        organization_id: orgId,
        device_uid: 'DEV-001',
      });

      await expect(
        service.createDevice(actor, { device_uid: 'DEV-001', name: 'Dup' }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('ingestTelemetry', () => {
    it('should ingest telemetry and create alerts for critical values', async () => {
      const orgId = 'org-1';
      (deviceRepo.findOne as jest.Mock).mockResolvedValue({
        id: 'dev-1',
        organization_id: orgId,
        name: 'Sensor 1',
        type: 'temperature_sensor',
        capabilities: {},
      });
      (telemetryRepo.save as jest.Mock).mockImplementation((entity) =>
        Promise.resolve({ ...entity, id: 'tel-1' }),
      );
      (deviceRepo.save as jest.Mock).mockResolvedValue({});

      const result = await service.ingestTelemetry(orgId, {
        device_id: 'dev-1',
        type: 'temperature',
        payload: { value: 70 },
      });

      expect(result.level).toBe('critical');
      expect(result.alerts.length).toBeGreaterThan(0);
      expect(mockAuditService.log).toHaveBeenCalled();
      expect(mockWebhooks.dispatchEvent).toHaveBeenCalled();
    });

    it('should throw NotFoundException for unknown device', async () => {
      (deviceRepo.findOne as jest.Mock).mockResolvedValue(null);

      await expect(
        service.ingestTelemetry('org-1', { device_id: 'unknown', payload: { value: 1 } }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('acknowledgeAlert', () => {
    it('should acknowledge an unacknowledged alert', async () => {
      const orgId = 'org-1';
      const telemetry = {
        id: 'tel-1',
        organization_id: orgId,
        device_id: 'dev-1',
        alerts: [{ level: 'critical', acknowledged: false, message: 'High temp' }],
        version: 1,
        save: jest.fn().mockResolvedValue({}),
      };
      (telemetryRepo.findOne as jest.Mock).mockResolvedValue(telemetry);

      const result = await service.acknowledgeAlert(orgId, 'tel-1', 0, { id: 'user-1' });

      expect(telemetry.alerts[0].acknowledged).toBe(true);
      expect(mockAuditService.log).toHaveBeenCalled();
    });

    it('should throw if alert already acknowledged', async () => {
      const telemetry = {
        id: 'tel-1',
        organization_id: 'org-1',
        alerts: [{ level: 'critical', acknowledged: true }],
      };
      (telemetryRepo.findOne as jest.Mock).mockResolvedValue(telemetry);

      await expect(
        service.acknowledgeAlert('org-1', 'tel-1', 0, { id: 'user-1' }),
      ).rejects.toThrow(ConflictException);
    });
  });
});
