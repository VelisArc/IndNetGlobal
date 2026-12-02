import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { IotMonitoringService } from './iot-monitoring.service';
import { IotDevice } from './entities/iot-device.entity';
import { IotSensorReading } from './entities/iot-sensor-reading.entity';
import { IotAlertRule } from './entities/iot-alert-rule.entity';
import { IotAlert } from './entities/iot-alert.entity';

const orgId = '00000000-0000-0000-0000-000000000001';
const userId = '00000000-0000-0000-0000-000000000002';

function repoMock<T>(): jest.Mocked<any> {
  return ({
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((v: any) => v),
    save: jest.fn(async (v: any) => ({ id: 'id-1', ...v })),
    createQueryBuilder: jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getCount: jest.fn().mockResolvedValue(0),
      getMany: jest.fn().mockResolvedValue([]),
    })),
  } as any);
}

describe('IotMonitoringService', () => {
  const actor = { id: userId, organization_id: orgId };

  function makeService() {
    const deviceRepo = repoMock();
    const readingRepo = repoMock();
    const alertRuleRepo = repoMock();
    const alertRepo = repoMock();
    const auditService = { log: jest.fn().mockResolvedValue(undefined) };
    const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };
    const dataSource = {} as any;

    const service = new IotMonitoringService(
      deviceRepo,
      readingRepo,
      alertRuleRepo,
      alertRepo,
      dataSource,
      auditService,
      webhooks,
    );
    return { service, deviceRepo, readingRepo, alertRuleRepo, alertRepo, auditService, webhooks };
  }

  describe('getSummary', () => {
    it('should return aggregated counts', async () => {
      const { service, deviceRepo, readingRepo, alertRuleRepo, alertRepo } = makeService();
      deviceRepo.find.mockResolvedValue([
        { status: 'online' },
        { status: 'offline' },
        { status: 'error' },
      ]);
      readingRepo.find.mockResolvedValue([{}, {}]);
      alertRuleRepo.find.mockResolvedValue([{ is_enabled: true }, { is_enabled: false }]);
      alertRepo.find.mockResolvedValue([
        { status: 'open', severity: 'critical' },
        { status: 'resolved', severity: 'low' },
      ]);

      const result = await service.getSummary(orgId);
      expect(result.total_devices).toBe(3);
      expect(result.online_devices).toBe(1);
      expect(result.offline_devices).toBe(1);
      expect(result.error_devices).toBe(1);
      expect(result.total_readings).toBe(2);
      expect(result.enabled_rules).toBe(1);
      expect(result.open_alerts).toBe(1);
      expect(result.critical_alerts).toBe(1);
    });
  });

  describe('registerDevice', () => {
    const body = {
      device_id: 'DEV-001',
      device_name: 'Cold Storage Sensor 1',
      type: 'temperature_sensor',
      location: 'Warehouse A',
    };

    it('should register a new device', async () => {
      const { service, deviceRepo, auditService } = makeService();
      deviceRepo.findOne.mockResolvedValue(null);
      deviceRepo.save.mockResolvedValue({ id: 'dev-1', ...body, status: 'offline' });

      const result = await service.registerDevice(actor, body);
      expect(result.status).toBe('offline');
      expect(auditService.log).toHaveBeenCalled();
    });

    it('should reject duplicate device_id', async () => {
      const { service, deviceRepo } = makeService();
      deviceRepo.findOne.mockResolvedValue({ id: 'existing' });
      await expect(service.registerDevice(actor, body)).rejects.toThrow(
        ConflictException,
      );
    });

    it('should reject missing required fields', async () => {
      const { service, deviceRepo } = makeService();
      deviceRepo.findOne.mockResolvedValue(null);
      await expect(
        service.registerDevice(actor, { ...body, device_id: '' }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('ingestReading', () => {
    const deviceId = 'dev-1';

    it('should ingest a reading', async () => {
      const { service, deviceRepo, readingRepo } = makeService();
      const device = { id: deviceId, organization_id: orgId, last_seen_at: null };
      deviceRepo.findOne.mockResolvedValue(device);
      readingRepo.save.mockResolvedValue({ id: 'reading-1' });
      deviceRepo.save.mockResolvedValue(device);

      const result = await service.ingestReading(actor, {
        device_id: deviceId,
        type: 'temperature',
        value: 25.5,
        unit: 'celsius',
      });
      expect(deviceRepo.save).toHaveBeenCalled();
    });

    it('should reject unknown device', async () => {
      const { service, deviceRepo } = makeService();
      deviceRepo.findOne.mockResolvedValue(null);
      await expect(
        service.ingestReading(actor, {
          device_id: 'unknown',
          type: 'temperature',
          value: 25.5,
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('createAlertRule', () => {
    const body = {
      rule_name: 'High Temperature',
      device_id: 'dev-1',
      type: 'threshold_above',
      condition: { condition_type: 'threshold_above', threshold: 30 },
      severity: 'high',
    };

    it('should create an alert rule', async () => {
      const { service, deviceRepo, alertRuleRepo, auditService } = makeService();
      deviceRepo.findOne.mockResolvedValue({ id: 'dev-1', organization_id: orgId });
      alertRuleRepo.save.mockResolvedValue({ id: 'rule-1', ...body, is_enabled: true });

      const result = await service.createAlertRule(actor, body);
      expect(result.is_enabled).toBe(true);
      expect(auditService.log).toHaveBeenCalled();
    });

    it('should reject unknown device', async () => {
      const { service, deviceRepo } = makeService();
      deviceRepo.findOne.mockResolvedValue(null);
      await expect(service.createAlertRule(actor, body)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('acknowledgeAlert', () => {
    const alertId = 'alert-1';

    it('should acknowledge an open alert', async () => {
      const { service, alertRepo } = makeService();
      const alert = {
        id: alertId,
        organization_id: orgId,
        status: 'open',
        title: 'High Temp Alert',
      };
      alertRepo.findOne.mockResolvedValue(alert);
      alertRepo.save.mockResolvedValue({ ...alert, status: 'acknowledged' });

      const result = await service.acknowledgeAlert(actor, alertId);
      expect(result.status).toBe('acknowledged');
    });

    it('should reject already resolved alert', async () => {
      const { service, alertRepo } = makeService();
      alertRepo.findOne.mockResolvedValue({
        id: alertId,
        organization_id: orgId,
        status: 'resolved',
      });
      await expect(service.acknowledgeAlert(actor, alertId)).rejects.toThrow(
        ConflictException,
      );
    });
  });
});
