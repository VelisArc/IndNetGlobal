import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';

import {
  Certificate,
  Instrument,
  LimsEvent,
  Sample,
  Test,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  evaluateQC,
  instrumentCalibrationDue,
  limsStats,
  limitCheck,
  limsNumber,
  sampleHealth,
  testRank,
} from './lims-math.util';

export interface LimsActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

@Injectable()
export class LimsService {
  private readonly logger = new Logger(LimsService.name);

  constructor(
    @InjectRepository(Sample)
    private readonly samples: Repository<Sample>,
    @InjectRepository(Test)
    private readonly tests: Repository<Test>,
    @InjectRepository(Instrument)
    private readonly instruments: Repository<Instrument>,
    @InjectRepository(Certificate)
    private readonly certificates: Repository<Certificate>,
    @InjectRepository(LimsEvent)
    private readonly events: Repository<LimsEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): LimsActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: LimsActor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: actor.organization_id,
        actor_user_id: actor.id,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`LIMS audit ${action} failed: ${String(error)}`);
    }
  }

  private async emit(
    organizationId: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(organizationId, topic, data);
    } catch (error) {
      this.logger.warn(`LIMS event ${topic} failed: ${String(error)}`);
    }
  }

  private async recordEvent(
    organizationId: string,
    actorId: string,
    entityType: string,
    entityId: string,
    action: string,
    detail?: string,
  ): Promise<void> {
    const event = this.events.create({
      organizationId,
      entityType,
      entityId,
      action,
      detail: detail || null,
      actorId,
    });
    await this.events.save(event);
  }

  private async sampleOrThrow(organizationId: string, id: string) {
    const sample = await this.samples.findOne({ where: { id, organizationId } });
    if (!sample) throw new NotFoundException('Sample not found');
    return sample;
  }

  private async testOrThrow(organizationId: string, id: string) {
    const test = await this.tests.findOne({ where: { id, organizationId } });
    if (!test) throw new NotFoundException('Test not found');
    return test;
  }

  private async instrumentOrThrow(organizationId: string, id: string) {
    const instrument = await this.instruments.findOne({ where: { id, organizationId } });
    if (!instrument) throw new NotFoundException('Instrument not found');
    return instrument;
  }

  // ------------------------------------------------------------ Samples

  async createSample(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    const title = String(input.title || '').trim();
    if (!code) throw new BadRequestException('code is required');
    if (!title) throw new BadRequestException('title is required');
    const duplicate = await this.samples.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`Sample code ${code} already exists`);
    const sample = this.samples.create({
      organizationId,
      code,
      title,
      source: input.source || null,
      matrix: input.matrix || null,
      collectedAt: input.collected_at || null,
      receivedAt: new Date(),
      status: input.status || 'received',
      priority: input.priority || 'normal',
      instrumentId: input.instrument_id || null,
      technician: input.technician || null,
      dueDate: input.due_date || null,
      notes: input.notes || null,
    });
    const saved = await this.samples.save(sample);
    await this.recordEvent(organizationId, actor.id, 'sample', saved.id, 'received', code);
    await this.log(actor, 'lims.sample.created', 'lims_sample', saved.id, { code });
    return saved;
  }

  async listSamples(
    organizationId: string,
    filters: { status?: string; priority?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.samples
      .createQueryBuilder('s')
      .where('s.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('s.status = :status', { status: filters.status });
    }
    if (filters.priority) {
      qb.andWhere('s.priority = :priority', { priority: filters.priority });
    }
    const [items, total] = await qb
      .orderBy('s.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getSample(organizationId: string, id: string) {
    return this.sampleOrThrow(organizationId, id);
  }

  async setSampleStatus(userId: string, organizationId: string, id: string, status: string) {
    const actor = this.actor(userId, organizationId);
    const sample = await this.sampleOrThrow(organizationId, id);
    if (!['received', 'in_progress', 'completed', 'rejected', 'cancelled'].includes(status)) {
      throw new BadRequestException('Invalid sample status');
    }
    sample.status = status as any;
    const saved = await this.samples.save(sample);
    await this.recordEvent(organizationId, actor.id, 'sample', id, 'status', status);
    await this.log(actor, 'lims.sample.status_changed', 'lims_sample', id, { status });
    return saved;
  }

  async sampleHealth(organizationId: string, id: string, asOf?: string) {
    const sample = await this.sampleOrThrow(organizationId, id);
    const tests = await this.tests.find({ where: { organizationId, sampleId: id } });
    return sampleHealth(
      {
        status: sample.status,
        received_at: sample.receivedAt,
        due_date: sample.dueDate,
        tests: tests.map((t) => ({ status: t.status })),
      },
      asOf || new Date(),
    );
  }

  // ------------------------------------------------------------------ Tests

  async createTest(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const sample = await this.sampleOrThrow(organizationId, input.sample_id);
    if (sample.status === 'cancelled' || sample.status === 'rejected') {
      throw new BadRequestException('Tests cannot be added to a cancelled or rejected sample');
    }
    const name = String(input.name || '').trim();
    if (!name) throw new BadRequestException('name is required');
    const test = this.tests.create({
      organizationId,
      sampleId: sample.id,
      name,
      method: input.method || null,
      targetValue: input.target_value != null ? String(input.target_value) : null,
      lowerLimit: input.lower_limit != null ? String(input.lower_limit) : null,
      upperLimit: input.upper_limit != null ? String(input.upper_limit) : null,
      units: input.units || null,
      measuredValue: input.measured_value != null ? String(input.measured_value) : null,
      status: input.status || 'pending',
      qcResult: input.qc_result || null,
      notes: input.notes || null,
      testedBy: input.tested_by || null,
      testedAt: input.status === 'passed' || input.status === 'failed' || input.status === 'flagged' ? new Date() : null,
    });
    const saved = await this.tests.save(test);
    await this.recordEvent(organizationId, actor.id, 'test', saved.id, 'created', name);
    await this.log(actor, 'lims.test.created', 'lims_test', saved.id, { sample_id: sample.id, name });
    return saved;
  }

  async listTests(
    organizationId: string,
    filters: { sampleId?: string; status?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.tests
      .createQueryBuilder('t')
      .where('t.organization_id = :organizationId', { organizationId });
    if (filters.sampleId) {
      qb.andWhere('t.sample_id = :sampleId', { sampleId: filters.sampleId });
    }
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('t.status = :status', { status: filters.status });
    }
    const [items, total] = await qb
      .orderBy('t.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async recordTestResult(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const test = await this.testOrThrow(organizationId, id);
    const measured = Number(input.measured_value);
    if (!Number.isFinite(measured) || measured < 0) {
      throw new BadRequestException('measured_value is required');
    }
    const check = limitCheck(
      measured,
      test.lowerLimit ? Number(test.lowerLimit) : null,
      test.upperLimit ? Number(test.upperLimit) : null,
    );
    const qc = evaluateQC({
      measured,
      target: test.targetValue ? Number(test.targetValue) : measured,
      lower: test.lowerLimit ? Number(test.lowerLimit) : null,
      upper: test.upperLimit ? Number(test.upperLimit) : null,
    });
    test.measuredValue = String(measured);
    test.qcResult = qc.result;
    test.status = qc.result === 'fail' ? 'failed' : qc.result === 'warning' ? 'flagged' : 'passed';
    test.testedAt = new Date();
    test.testedBy = input.tested_by || null;
    if (input.notes !== undefined) test.notes = input.notes || null;
    const saved = await this.tests.save(test);
    await this.recordEvent(organizationId, actor.id, 'test', id, 'result', `${test.status} (${check})`);
    await this.log(actor, 'lims.test.result_recorded', 'lims_test', id, { status: test.status, check, z_score: qc.z_score });
    return { ...saved, limit_check: check, qc };
  }

  async setTestStatus(userId: string, organizationId: string, id: string, status: string) {
    const actor = this.actor(userId, organizationId);
    const test = await this.testOrThrow(organizationId, id);
    if (!['pending', 'in_progress', 'passed', 'failed', 'flagged', 'cancelled'].includes(status)) {
      throw new BadRequestException('Invalid test status');
    }
    test.status = status as any;
    if (['passed', 'failed', 'flagged', 'cancelled'].includes(status)) test.testedAt = new Date();
    const saved = await this.tests.save(test);
    await this.recordEvent(organizationId, actor.id, 'test', id, 'status', status);
    await this.log(actor, 'lims.test.status_changed', 'lims_test', id, { status });
    return saved;
  }

  // ---------------------------------------------------------- Instruments

  async createInstrument(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    const name = String(input.name || '').trim();
    if (!code) throw new BadRequestException('code is required');
    if (!name) throw new BadRequestException('name is required');
    const duplicate = await this.instruments.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`Instrument code ${code} already exists`);
    const instrument = this.instruments.create({
      organizationId,
      code,
      name,
      manufacturer: input.manufacturer || null,
      model: input.model || null,
      serialNumber: input.serial_number || null,
      status: input.status || 'active',
      lastCalibrated: input.last_calibrated || null,
      nextCalibrationDue: input.next_calibration_due || null,
      calibrationIntervalDays: Number(input.calibration_interval_days) || 365,
      notes: input.notes || null,
    });
    const saved = await this.instruments.save(instrument);
    await this.recordEvent(organizationId, actor.id, 'instrument', saved.id, 'created', code);
    await this.log(actor, 'lims.instrument.created', 'lims_instrument', saved.id, { code });
    return saved;
  }

  async listInstruments(
    organizationId: string,
    filters: { status?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.instruments
      .createQueryBuilder('i')
      .where('i.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('i.status = :status', { status: filters.status });
    }
    const [items, total] = await qb
      .orderBy('i.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async calibrateInstrument(
    userId: string,
    organizationId: string,
    id: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const instrument = await this.instrumentOrThrow(organizationId, id);
    const lastCalibrated = input.last_calibrated || new Date().toISOString().slice(0, 10);
    const interval = Number(input.calibration_interval_days) || instrument.calibrationIntervalDays;
    instrument.lastCalibrated = lastCalibrated;
    instrument.nextCalibrationDue = new Date(
      Date.parse(lastCalibrated) + interval * 86400000,
    ).toISOString().slice(0, 10);
    instrument.calibrationIntervalDays = interval;
    instrument.status = 'active';
    if (input.notes !== undefined) instrument.notes = input.notes || null;
    const saved = await this.instruments.save(instrument);
    await this.recordEvent(organizationId, actor.id, 'instrument', id, 'calibrated', lastCalibrated);
    await this.log(actor, 'lims.instrument.calibrated', 'lims_instrument', id, { interval });
    return saved;
  }

  async instrumentDue(organizationId: string, id: string, asOf?: string) {
    const instrument = await this.instrumentOrThrow(organizationId, id);
    return instrumentCalibrationDue(
      instrument.lastCalibrated,
      instrument.calibrationIntervalDays,
      asOf || new Date(),
    );
  }

  // --------------------------------------------------------- Certificates

  async createCertificate(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const sample = await this.sampleOrThrow(organizationId, input.sample_id);
    if (sample.status !== 'completed') {
      throw new BadRequestException('A certificate can only be issued for a completed sample');
    }
    const existing = await this.certificates.findOne({
      where: { organizationId, sampleId: input.sample_id },
    });
    if (existing) throw new ConflictException('A certificate already exists for this sample');
    const count = await this.certificates.count({ where: { organizationId } });
    const certificate = this.certificates.create({
      organizationId,
      sampleId: sample.id,
      certificateNumber: limsNumber('COA', count + 1, new Date()),
      issuedBy: input.issued_by || null,
      summary: input.summary || null,
      notes: input.notes || null,
      issuedAt: new Date(),
    });
    const saved = await this.certificates.save(certificate);
    await this.recordEvent(organizationId, actor.id, 'certificate', saved.id, 'issued', saved.certificateNumber);
    await this.log(actor, 'lims.certificate.issued', 'lims_certificate', saved.id, { sample_id: sample.id });
    return saved;
  }

  async listCertificates(
    organizationId: string,
    filters: { sampleId?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.certificates
      .createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId });
    if (filters.sampleId) {
      qb.andWhere('c.sample_id = :sampleId', { sampleId: filters.sampleId });
    }
    const [items, total] = await qb
      .orderBy('c.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  // --------------------------------------------------------------- Analytics

  async dashboardStats(organizationId: string) {
    const [samples, tests, instruments, certificates] = await Promise.all([
      this.samples.find({ where: { organizationId } }),
      this.tests.find({ where: { organizationId } }),
      this.instruments.find({ where: { organizationId } }),
      this.certificates.find({ where: { organizationId } }),
    ]);
    const calibrationDue = instruments.filter((i) => i.status === 'active').map((i) =>
      instrumentCalibrationDue(i.lastCalibrated, i.calibrationIntervalDays),
    );
    return {
      samples: limsStats(samples.map((s) => ({ status: s.status }))),
      tests: {
        total: tests.length,
        pending: tests.filter((t) => t.status === 'pending').length,
        passed: tests.filter((t) => t.status === 'passed').length,
        failed: tests.filter((t) => t.status === 'failed').length,
        flagged: tests.filter((t) => t.status === 'flagged').length,
      },
      instruments: {
        total: instruments.length,
        active: instruments.filter((i) => i.status === 'active').length,
        maintenance: instruments.filter((i) => i.status === 'maintenance').length,
        calibration_due: calibrationDue.filter((d) => d.overdue).length,
      },
      certificates: certificates.length,
    };
  }

  async listEvents(
    organizationId: string,
    filters: { entityType?: string; entityId?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 50));
    const qb = this.events
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId });
    if (filters.entityType) qb.andWhere('e.entity_type = :entityType', { entityType: filters.entityType });
    if (filters.entityId) qb.andWhere('e.entity_id = :entityId', { entityId: filters.entityId });
    const [items, total] = await qb
      .orderBy('e.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }
}
