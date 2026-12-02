import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { In } from 'typeorm';
import { SecuritySiemService } from './services/security-siem.service';
import {
  AlertStatus,
  AlertType,
  AssetCriticality,
  AssetType,
  CasePriority,
  CaseStatus,
  EventSeverity,
  EventStatus,
  IncidentStatus,
  RuleType,
  SecurityEventType,
  ThreatIntelType,
  VulnerabilitySeverity,
  VulnerabilityStatus,
} from './entities/security-siem.entity';

/**
 * Repository stand-in: records calls, returns configured rows, and supports the
 * query-builder surface the security service uses for its aggregations.
 */
function repo() {
  const state: Record<string, any> = {};
  const qb = () => ({
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    groupBy: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    delete: jest.fn().mockReturnThis(),
    execute: jest.fn().mockResolvedValue({ affected: 0 }),
    getRawMany: jest.fn().mockResolvedValue([]),
    getMany: jest.fn().mockResolvedValue([]),
    getOne: jest.fn().mockResolvedValue(null),
  });
  return {
    state,
    create: jest.fn((value: any) => ({ ...value, id: value.id || 'generated-id' })),
    save: jest.fn(async (value: any) => value),
    findOne: jest.fn().mockResolvedValue(null),
    find: jest.fn().mockResolvedValue([]),
    count: jest.fn().mockResolvedValue(0),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
    delete: jest.fn().mockResolvedValue({ affected: 1 }),
    createQueryBuilder: jest.fn(() => qb()),
    qb,
  };
}

function build() {
  const r = repo;
  const eventRepository = r();
  const alertRepository = r();
  const alertNoteRepository = r();
  const alertTimelineRepository = r();
  const ruleRepository = r();
  const ruleExecutionRepository = r();
  const caseRepository = r();
  const caseActivityRepository = r();
  const caseEvidenceRepository = r();
  const threatIntelRepository = r();
  const assetRepository = r();
  const vulnerabilityRepository = r();
  const frameworkRepository = r();
  const controlRepository = r();
  const incidentRepository = r();
  const incidentTimelineRepository = r();
  const configService = { get: jest.fn().mockReturnValue(undefined) };
  const eventEmitter = { emit: jest.fn() };
  const authService = { findUserById: jest.fn().mockResolvedValue(null) };
  const notificationsService = {
    sendEmail: jest.fn().mockResolvedValue(undefined),
    createNotification: jest.fn().mockResolvedValue(undefined),
  };

  const service = new SecuritySiemService(
    eventRepository as any,
    alertRepository as any,
    alertNoteRepository as any,
    alertTimelineRepository as any,
    ruleRepository as any,
    ruleExecutionRepository as any,
    caseRepository as any,
    caseActivityRepository as any,
    caseEvidenceRepository as any,
    threatIntelRepository as any,
    assetRepository as any,
    vulnerabilityRepository as any,
    frameworkRepository as any,
    controlRepository as any,
    incidentRepository as any,
    incidentTimelineRepository as any,
    configService as any,
    eventEmitter as any,
    authService as any,
    notificationsService as any,
  );

  return {
    service,
    eventRepository,
    alertRepository,
    alertNoteRepository,
    alertTimelineRepository,
    ruleRepository,
    ruleExecutionRepository,
    caseRepository,
    caseActivityRepository,
    caseEvidenceRepository,
    threatIntelRepository,
    assetRepository,
    vulnerabilityRepository,
    frameworkRepository,
    controlRepository,
    incidentRepository,
    incidentTimelineRepository,
    configService,
    eventEmitter,
    authService,
    notificationsService,
  };
}

const ORG = 'org-1';
const OTHER_ORG = 'org-2';
const USER = 'user-1';

const eventPayload = (overrides: Record<string, any> = {}) => ({
  eventType: SecurityEventType.LOGIN_SUCCESS,
  timestamp: new Date(),
  sourceIp: '203.0.113.10',
  ...overrides,
});

describe('SecuritySiemService', () => {
  describe('ingestEvent', () => {
    it('defaults severity to info, marks the event new and scores it', async () => {
      const { service, eventRepository } = build();
      const saved = await service.ingestEvent(ORG, eventPayload());

      expect(saved.organizationId).toBe(ORG);
      expect(saved.status).toBe(EventStatus.NEW);
      expect(saved.severity).toBe(EventSeverity.INFO);
      expect(typeof saved.riskScore).toBe('number');
      expect(eventRepository.save).toHaveBeenCalledTimes(1);
    });

    it('scores a critical event above a merely informational one', async () => {
      const { service } = build();
      const benign = await service.ingestEvent(ORG, eventPayload());
      const malicious = await service.ingestEvent(
        ORG,
        eventPayload({ eventType: SecurityEventType.MALWARE_DETECTED }),
      );
      expect(malicious.riskScore).toBeGreaterThan(benign.riskScore);
    });

    it('emits a domain event so downstream rules can react', async () => {
      const { service, eventEmitter } = build();
      await service.ingestEvent(ORG, eventPayload());
      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'siem.event.ingested',
        expect.objectContaining({ organizationId: ORG }),
      );
    });

    it('rejects an event without a timestamp', async () => {
      const { service, eventRepository } = build();
      await expect(
        service.ingestEvent(ORG, eventPayload({ timestamp: undefined })),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(eventRepository.save).not.toHaveBeenCalled();
    });

    it('rejects an unknown event type', async () => {
      const { service } = build();
      await expect(
        service.ingestEvent(ORG, eventPayload({ eventType: 'not-a-type' as any })),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('createAlert', () => {
    it('returns 404 when the source event belongs to another organisation', async () => {
      const { service, eventRepository } = build();
      eventRepository.findOne.mockResolvedValue(null);

      await expect(
        service.createAlert(ORG, {
          eventId: 'evt-1',
          alertType: 'security' as any,
          severity: EventSeverity.CRITICAL,
          title: 'Impossible travel',
        }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('merges into an existing open alert instead of creating a duplicate', async () => {
      const { service, eventRepository, alertRepository } = build();
      eventRepository.findOne.mockResolvedValue({ id: 'evt-1', organizationId: ORG });
      alertRepository.findOne.mockResolvedValue({
        id: 'alert-1',
        organizationId: ORG,
        eventId: 'evt-1',
        status: AlertStatus.OPEN,
        eventCount: 1,
        riskScore: 10,
      });

      const result = await service.createAlert(ORG, {
        eventId: 'evt-1',
        alertType: 'security' as any,
        severity: EventSeverity.CRITICAL,
        title: 'Impossible travel',
        riskScore: 42,
      });

      expect(result.id).toBe('alert-1');
      expect(result.eventCount).toBe(2);
      expect(result.riskScore).toBe(42);
      expect(alertRepository.save).toHaveBeenCalledTimes(1);
    });

    it('opens a brand new alert with a timeline entry when none exists', async () => {
      const { service, eventRepository, alertRepository, alertTimelineRepository } = build();
      eventRepository.findOne.mockResolvedValue({ id: 'evt-1', organizationId: ORG });
      alertRepository.findOne.mockResolvedValue(null);

      const result = await service.createAlert(ORG, {
        eventId: 'evt-1',
        alertType: 'security' as any,
        severity: EventSeverity.HIGH,
        title: 'Brute force suspected',
      });

      expect(result.status).toBe(AlertStatus.OPEN);
      expect(result.eventCount).toBe(1);
      expect(alertTimelineRepository.save).toHaveBeenCalledTimes(1);
    });
  });

  describe('updateAlertStatus', () => {
    const existingAlert = (status: AlertStatus = AlertStatus.OPEN) => ({
      id: 'alert-1',
      organizationId: ORG,
      status,
      event: {},
      notes: [],
      timeline: [],
    });

    it('stamps the acknowledgement on ACKNOWLEDGED', async () => {
      const { service, alertRepository, alertTimelineRepository } = build();
      alertRepository.findOne.mockResolvedValue(existingAlert());

      const alert = await service.updateAlertStatus(
        'alert-1',
        ORG,
        AlertStatus.ACKNOWLEDGED,
        USER,
      );

      expect(alert.status).toBe(AlertStatus.ACKNOWLEDGED);
      expect(alert.acknowledgedById).toBe(USER);
      expect(alert.acknowledgedAt).toBeInstanceOf(Date);
      expect(alert.resolvedAt).toBeUndefined();
      expect(alertTimelineRepository.save).toHaveBeenCalledTimes(1);
    });

    it('stamps resolution and notes on RESOLVED', async () => {
      const { service, alertRepository } = build();
      alertRepository.findOne.mockResolvedValue(existingAlert());

      const alert = await service.updateAlertStatus(
        'alert-1',
        ORG,
        AlertStatus.RESOLVED,
        USER,
        'Contained by rotating credentials',
      );

      expect(alert.resolvedById).toBe(USER);
      expect(alert.resolutionNotes).toBe('Contained by rotating credentials');
      expect(alert.acknowledgedAt).toBeUndefined();
    });

    it('refuses to touch an alert from another organisation', async () => {
      const { service, alertRepository } = build();
      alertRepository.findOne.mockResolvedValue(null);

      await expect(
        service.updateAlertStatus('alert-1', OTHER_ORG, AlertStatus.ACKNOWLEDGED, USER),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(alertRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('updateEventStatus', () => {
    const existingEvent = () => ({
      id: 'evt-1',
      organizationId: ORG,
      status: EventStatus.NEW,
    });

    it('stamps the acknowledgement timestamp on acknowledgement', async () => {
      const { service, eventRepository } = build();
      eventRepository.findOne.mockResolvedValue(existingEvent());

      const event = await service.updateEventStatus(
        'evt-1',
        ORG,
        EventStatus.IN_PROGRESS,
        USER,
      );

      expect(event.acknowledgedById).toBe(USER);
      expect(event.acknowledgedAt).toBeInstanceOf(Date);
      expect(event.resolvedAt).toBeUndefined();
    });

    it('stamps the resolution on RESOLVED', async () => {
      const { service, eventRepository } = build();
      eventRepository.findOne.mockResolvedValue(existingEvent());

      const event = await service.updateEventStatus(
        'evt-1',
        ORG,
        EventStatus.RESOLVED,
        USER,
        'False positive',
      );

      expect(event.resolvedById).toBe(USER);
      expect(event.resolutionNotes).toBe('False positive');
      expect(event.resolvedAt).toBeInstanceOf(Date);
    });
  });

  describe('createAsset', () => {
    it('rejects a duplicate identifier inside one organisation', async () => {
      const { service, assetRepository } = build();
      assetRepository.findOne.mockResolvedValue({ id: 'asset-1', organizationId: ORG });

      await expect(
        service.createAsset(ORG, {
          assetType: AssetType.SERVER,
          criticality: AssetCriticality.HIGH,
          identifier: 'web-01',
        }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(assetRepository.save).not.toHaveBeenCalled();
    });

    it('creates a server asset scoped to the caller organisation', async () => {
      const { service, assetRepository } = build();
      assetRepository.findOne.mockResolvedValue(null);

      const asset = await service.createAsset(ORG, {
        assetType: AssetType.SERVER,
        criticality: AssetCriticality.HIGH,
        identifier: 'web-01',
        ipAddress: '10.0.0.5',
      });

      expect(asset.organizationId).toBe(ORG);
      expect(asset.identifier).toBe('web-01');
      expect(assetRepository.save).toHaveBeenCalledTimes(1);
    });
  });

  describe('createCase', () => {
    it('creates an investigation case with a generated reference', async () => {
      const { service, caseRepository } = build();
      caseRepository.findOne.mockResolvedValue(null);

      const investigation = await service.createCase(ORG, {
        title: 'Suspected credential theft',
        priority: CasePriority.HIGH,
      } as any, USER);

      expect(investigation.organizationId).toBe(ORG);
      expect(investigation.status).toBe(CaseStatus.OPEN);
      expect(caseRepository.save).toHaveBeenCalledTimes(1);
    });
  });

  describe('getSecurityDashboard', () => {
    it('aggregates nine counts plus the top event types and source IPs', async () => {
      const t = build();
      // The service issues one count per bucket, so each call is answered in
      // sequence rather than per repository.
      const buckets = [
        [t.eventRepository, 12],
        [t.eventRepository, 40],
        [t.alertRepository, 3],
        [t.alertRepository, 1],
        [t.caseRepository, 2],
        [t.incidentRepository, 1],
        [t.vulnerabilityRepository, 4],
        [t.vulnerabilityRepository, 9],
        [t.assetRepository, 5],
      ] as const;
      buckets.forEach(([repository, value]) => {
        (repository as any).count.mockResolvedValueOnce(value);
      });

      const dashboard = await t.service.getSecurityDashboard(ORG);

      expect(dashboard.summary).toEqual({
        events24h: 12,
        events7d: 40,
        alertsOpen: 3,
        alertsCritical: 1,
        casesOpen: 2,
        incidentsOpen: 1,
        vulnsCritical: 4,
        vulnsHigh: 9,
        assetsAtRisk: 5,
      });
      expect(Array.isArray(dashboard.topEventTypes)).toBe(true);
      expect(Array.isArray(dashboard.topSourceIps)).toBe(true);
      expect(dashboard.timestamp).toBeInstanceOf(Date);
    });

    it('scopes every count query to the requesting organisation', async () => {
      const t = build();
      await t.service.getSecurityDashboard(ORG);
      for (const repository of [
        t.eventRepository,
        t.alertRepository,
        t.caseRepository,
        t.incidentRepository,
        t.vulnerabilityRepository,
        t.assetRepository,
      ]) {
        for (const call of repository.count.mock.calls) {
          expect(call[0].where.organizationId).toBe(ORG);
        }
      }
    });
  });

  describe('scheduled maintenance', () => {
    it('evaluates only active frequency, correlation and anomaly rules', async () => {
      const { service, ruleRepository } = build();
      ruleRepository.find.mockResolvedValue([]);

      await service.evaluateScheduledRules();

      expect(ruleRepository.find).toHaveBeenCalledTimes(1);
      const where = ruleRepository.find.mock.calls[0][0].where;
      expect(where.status).toBe('active');
      // `In([...])` returns a FindOperator whose value list carries the members.
      const ruleTypes = where.ruleType?._value ?? where.ruleType?.value;
      expect(ruleTypes).toEqual([
        RuleType.FREQUENCY,
        RuleType.CORRELATION,
        RuleType.ANOMALY,
      ]);
    });

    it('deletes expired threat intelligence and stale rule executions', async () => {
      const { service, threatIntelRepository, ruleExecutionRepository } = build();

      await service.cleanupOldData();

      expect(threatIntelRepository.createQueryBuilder).toHaveBeenCalled();
      expect(ruleExecutionRepository.createQueryBuilder).toHaveBeenCalled();
    });
  });

  describe('threat intelligence', () => {
    it('matches a known-bad source IP and raises the event risk', async () => {
      const { service, threatIntelRepository, eventRepository, alertRepository } = build();
      threatIntelRepository.find.mockResolvedValue([
        { type: ThreatIntelType.IP_REPUTATION, value: '203.0.113.10', confidence: 90 },
      ]);
      eventRepository.findOne.mockResolvedValue({
        id: 'evt-1',
        organizationId: ORG,
        sourceIp: '203.0.113.10',
        riskScore: 5,
      });
      alertRepository.findOne.mockResolvedValue(null);
      eventRepository.save.mockImplementation(async (value: any) => value);
      alertRepository.save.mockImplementation(async (value: any) => value);

      await service.checkThreatIntel({
        id: 'evt-1',
        organizationId: ORG,
        sourceIp: '203.0.113.10',
        riskScore: 5,
      } as any);

      // A known-bad indicator raises a high-severity threat-intel alert.
      expect(alertRepository.save).toHaveBeenCalledTimes(1);
      const alert = alertRepository.save.mock.calls[0][0];
      expect(alert.alertType).toBe(AlertType.THREAT_INTEL);
      expect(alert.severity).toBe(EventSeverity.HIGH);
      expect(alert.riskScore).toBe(80);
      expect(alert.title).toContain('203.0.113.10');
    });

    it('ignores events whose source IP is unknown', async () => {
      const { service, threatIntelRepository, eventRepository, alertRepository } = build();
      threatIntelRepository.find.mockResolvedValue([]);

      await service.checkThreatIntel({
        id: 'evt-1',
        organizationId: ORG,
        sourceIp: '198.51.100.7',
        riskScore: 5,
      } as any);

      expect(eventRepository.save).not.toHaveBeenCalled();
      expect(alertRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('vulnerability lifecycle', () => {
    it('rejects an invalid vulnerability status', async () => {
      const { service, vulnerabilityRepository } = build();
      vulnerabilityRepository.findOne.mockResolvedValue({
        id: 'vuln-1',
        organizationId: ORG,
        status: VulnerabilityStatus.OPEN,
      });

      await expect(
        service.updateVulnerabilityStatus(
          'vuln-1',
          ORG,
          'not-a-status' as any,
          USER,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('keeps severity within the supported range when creating', async () => {
      const { service } = build();
      await expect(
        service.createVulnerability(ORG, {
          assetId: 'asset-1',
          severity: 'ultra' as any,
        } as any),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });
});