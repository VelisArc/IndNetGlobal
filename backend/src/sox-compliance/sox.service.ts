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
  SoxControl,
  SoxControlTest,
  SoxDeficiency,
  SoxEvent,
  SoxSodConflict,
  SoxSodRule,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  classifySeverity,
  controlCoverage,
  detectSodConflicts,
  evaluateEffectiveness,
  periodOf,
  remediationPriority,
  rollupDeficiencies,
} from './sox-math.util';

export interface SoxActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

/** SOX / ICFR control lifecycle, testing, deficiencies and SoD conflict scans. */
@Injectable()
export class SoxService {
  private readonly logger = new Logger(SoxService.name);

  constructor(
    @InjectRepository(SoxControl)
    private readonly controls: Repository<SoxControl>,
    @InjectRepository(SoxControlTest)
    private readonly tests: Repository<SoxControlTest>,
    @InjectRepository(SoxDeficiency)
    private readonly deficiencies: Repository<SoxDeficiency>,
    @InjectRepository(SoxSodRule)
    private readonly sodRules: Repository<SoxSodRule>,
    @InjectRepository(SoxSodConflict)
    private readonly sodConflicts: Repository<SoxSodConflict>,
    @InjectRepository(SoxEvent)
    private readonly events: Repository<SoxEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): SoxActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: SoxActor,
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
      this.logger.warn(`SOX audit ${action} failed: ${String(error)}`);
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
      this.logger.warn(`SOX event ${topic} failed: ${String(error)}`);
    }
  }

  private async event(
    organizationId: string,
    actorId: string,
    entityType: string,
    entityId: string,
    action: string,
    detail?: string,
  ): Promise<void> {
    await this.events.save(
      this.events.create({
        organizationId,
        entityType,
        entityId,
        action,
        detail: detail || null,
        actorId,
      }),
    );
  }

  private async controlOrThrow(organizationId: string, id: string) {
    const control = await this.controls.findOne({ where: { id, organizationId } });
    if (!control) throw new NotFoundException('Control not found');
    return control;
  }

  // ------------------------------------------------------------------ controls

  async createControl(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    if (!code) throw new BadRequestException('code is required');
    const name = String(input.name || '').trim();
    if (!name) throw new BadRequestException('name is required');
    const duplicate = await this.controls.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`Control code ${code} already exists`);
    const control = this.controls.create({
      organizationId,
      code,
      name,
      controlType: input.control_type || 'preventive',
      category: input.category || 'financial',
      frequency: input.frequency || 'monthly',
      risk_rating: input.risk_rating || 'medium',
      description: input.description || null,
      status: 'draft',
    });
    const saved = await this.controls.save(control);
    await this.event(organizationId, actor.id, 'control', saved.id, 'created', code);
    await this.log(actor, 'sox.control.created', 'sox_control', saved.id, { code });
    return saved;
  }

  async listControls(
    organizationId: string,
    filters: { status?: string; category?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.controls
      .createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('c.status = :status', { status: filters.status });
    }
    if (filters.category && filters.category !== 'all') {
      qb.andWhere('c.category = :category', { category: filters.category });
    }
    const [items, total] = await qb
      .orderBy('c.code', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getControl(organizationId: string, id: string) {
    const control = await this.controlOrThrow(organizationId, id);
    const [tests, deficiencies] = await Promise.all([
      this.tests.find({ where: { organizationId, controlId: id }, order: { period: 'DESC' } }),
      this.deficiencies.find({
        where: { organizationId, controlId: id },
        order: { createdAt: 'DESC' },
      }),
    ]);
    return { ...control, tests, deficiencies };
  }

  async activateControl(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const control = await this.controlOrThrow(organizationId, id);
    if (control.status !== 'draft') {
      throw new BadRequestException('Only a draft control can be activated');
    }
    control.status = 'active';
    const saved = await this.controls.save(control);
    await this.event(organizationId, actor.id, 'control', id, 'activated');
    await this.log(actor, 'sox.control.activated', 'sox_control', id);
    await this.emit(organizationId, 'sox.control.activated', { control_id: id });
    return saved;
  }

  async retireControl(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const control = await this.controlOrThrow(organizationId, id);
    if (control.status === 'retired') {
      throw new BadRequestException('Control is already retired');
    }
    control.status = 'retired';
    const saved = await this.controls.save(control);
    await this.event(organizationId, actor.id, 'control', id, 'retired');
    await this.log(actor, 'sox.control.retired', 'sox_control', id);
    return saved;
  }

  // --------------------------------------------------------------------- tests

  async recordTest(userId: string, organizationId: string, controlId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const control = await this.controlOrThrow(organizationId, controlId);
    if (control.status !== 'active') {
      throw new BadRequestException('Only an active control can be tested');
    }
    const sampleSize = Math.max(0, Math.trunc(Number(input.sample_size) || 0));
    const deviations = Math.max(0, Math.trunc(Number(input.deviation_count) || 0));
    if (sampleSize <= 0) throw new BadRequestException('sample_size must be positive');
    if (deviations > sampleSize) {
      throw new BadRequestException('deviation_count cannot exceed sample_size');
    }
    const period = /^\d{4}-\d{2}$/.test(String(input.period))
      ? String(input.period)
      : periodOf(new Date());
    const result = evaluateEffectiveness({
      sample_size: sampleSize,
      deviations,
      population: input.population,
      confidence: input.confidence === 'moderate' ? 'moderate' : 'high',
    });
    const test = this.tests.create({
      organizationId,
      controlId,
      period,
      sampleSize,
      samplePassed: sampleSize - deviations,
      deviationCount: deviations,
      deviationRate: result.deviation_rate,
      conclusion: result.conclusion,
      testedBy: actor.id,
      testedAt: new Date(),
      notes: input.notes || null,
    });
    const saved = await this.tests.save(test);
    await this.event(
      organizationId,
      actor.id,
      'control',
      controlId,
      'tested',
      `${period} · ${result.conclusion}`,
    );
    await this.log(actor, 'sox.test.recorded', 'sox_control_test', saved.id, {
      control_id: controlId,
      conclusion: result.conclusion,
    });
    await this.emit(organizationId, 'sox.test.recorded', {
      control_id: controlId,
      conclusion: result.conclusion,
    });
    return saved;
  }

  async listTests(organizationId: string, controlId?: string) {
    const qb = this.tests
      .createQueryBuilder('t')
      .where('t.organization_id = :organizationId', { organizationId });
    if (controlId) qb.andWhere('t.control_id = :controlId', { controlId });
    return qb.orderBy('t.period', 'DESC').take(MAX_ROWS).getMany();
  }

  // --------------------------------------------------------------- deficiencies

  async createDeficiency(
    userId: string,
    organizationId: string,
    controlId: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    await this.controlOrThrow(organizationId, controlId);
    const description = String(input.description || '').trim();
    if (!description) throw new BadRequestException('description is required');
    const deficiency = this.deficiencies.create({
      organizationId,
      controlId,
      severity: input.severity || 'deficiency',
      description,
      remediationPlan: input.remediation_plan || null,
      ownerId: actor.id,
      dueDate: input.due_date || null,
      status: 'open',
    });
    const saved = await this.deficiencies.save(deficiency);
    await this.event(
      organizationId,
      actor.id,
      'control',
      controlId,
      'deficiency_raised',
      saved.severity,
    );
    await this.log(actor, 'sox.deficiency.created', 'sox_deficiency', saved.id, {
      control_id: controlId,
      severity: saved.severity,
    });
    await this.emit(organizationId, 'sox.deficiency.created', {
      deficiency_id: saved.id,
      severity: saved.severity,
    });
    return saved;
  }

  async listDeficiencies(
    organizationId: string,
    filters: { status?: string; severity?: string } = {},
  ) {
    const qb = this.deficiencies
      .createQueryBuilder('d')
      .where('d.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('d.status = :status', { status: filters.status });
    }
    if (filters.severity && filters.severity !== 'all') {
      qb.andWhere('d.severity = :severity', { severity: filters.severity });
    }
    return qb.orderBy('d.createdAt', 'DESC').take(MAX_ROWS).getMany();
  }

  async updateDeficiency(
    userId: string,
    organizationId: string,
    id: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const deficiency = await this.deficiencies.findOne({
      where: { id, organizationId },
    });
    if (!deficiency) throw new NotFoundException('Deficiency not found');
    if (input.status !== undefined) deficiency.status = input.status;
    if (input.remediation_plan !== undefined) {
      deficiency.remediationPlan = input.remediation_plan || null;
    }
    if (input.due_date !== undefined) deficiency.dueDate = input.due_date || null;
    if (deficiency.status === 'remediated' && !deficiency.remediatedAt) {
      deficiency.remediatedAt = new Date();
    }
    const saved = await this.deficiencies.save(deficiency);
    await this.event(
      organizationId,
      actor.id,
      'deficiency',
      id,
      'updated',
      saved.status,
    );
    await this.log(actor, 'sox.deficiency.updated', 'sox_deficiency', id, {
      status: saved.status,
    });
    return saved;
  }

  /** Derive a deficiency severity from a test result and materiality threshold. */
  async assessDeficiency(
    userId: string,
    organizationId: string,
    controlId: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    await this.controlOrThrow(organizationId, controlId);
    const severity = classifySeverity({
      deviation_rate: Number(input.deviation_rate) || 0,
      materiality: Number(input.materiality) || 0,
      magnitude: Number(input.magnitude) || 0,
      is_fraud: input.is_fraud === true,
      is_systemic: input.is_systemic === true,
    });
    await this.log(actor, 'sox.deficiency.assessed', 'sox_control', controlId, {
      severity,
    });
    return { control_id: controlId, severity };
  }

  // ----------------------------------------------------------------- SoD rules

  async createSodRule(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    if (!code) throw new BadRequestException('code is required');
    const a = String(input.activity_a || '').trim();
    const b = String(input.activity_b || '').trim();
    if (!a || !b) throw new BadRequestException('activity_a and activity_b are required');
    if (a === b) throw new BadRequestException('activities must differ');
    const duplicate = await this.sodRules.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`SoD rule ${code} already exists`);
    const rule = this.sodRules.create({
      organizationId,
      code,
      description: String(input.description || '').trim(),
      activityA: a,
      activityB: b,
      risk_level: input.risk_level || 'high',
      active: true,
    });
    const saved = await this.sodRules.save(rule);
    await this.event(organizationId, actor.id, 'sod_rule', saved.id, 'created', code);
    await this.log(actor, 'sox.sod_rule.created', 'sox_sod_rule', saved.id, { code });
    return saved;
  }

  async listSodRules(organizationId: string) {
    return this.sodRules
      .createQueryBuilder('r')
      .where('r.organization_id = :organizationId', { organizationId })
      .orderBy('r.code', 'ASC')
      .take(MAX_ROWS)
      .getMany();
  }

  /**
   * Scan a single user's activity set against all active rules and persist any
   * newly detected conflicts. Existing open conflicts are not duplicated.
   */
  async scanSod(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const targetUserId = String(input.user_id || '').trim();
    if (!targetUserId) throw new BadRequestException('user_id is required');
    const activities = Array.isArray(input.activities)
      ? input.activities.map((value: any) => String(value).trim()).filter(Boolean)
      : [];
    const rules = await this.sodRules.find({ where: { organizationId, active: true } });
    const detected = detectSodConflicts(rules as any, [
      { user_id: targetUserId, role: input.role, activities },
    ]);
    const existing = await this.sodConflicts.find({
      where: { organizationId, userId: targetUserId, status: 'open' },
    });
    const existingKeys = new Set(existing.map((item) => `${item.ruleId}`));
    const created: SoxSodConflict[] = [];
    for (const hit of detected) {
      const rule = rules.find((item) => item.activityA === hit.activity_a && item.activityB === hit.activity_b);
      if (!rule || existingKeys.has(rule.id)) continue;
      const conflict = await this.sodConflicts.save(
        this.sodConflicts.create({
          organizationId,
          ruleId: rule.id,
          userId: targetUserId,
          role: hit.role || null,
          risk_level: hit.risk_level,
          status: 'open',
        }),
      );
      created.push(conflict);
      await this.event(organizationId, actor.id, 'sod_conflict', conflict.id, 'detected', rule.code);
    }
    if (created.length > 0) {
      await this.log(actor, 'sox.sod_conflict.detected', 'sox_sod_conflict', targetUserId, {
        count: created.length,
      });
      await this.emit(organizationId, 'sox.sod_conflict.detected', {
        user_id: targetUserId,
        count: created.length,
      });
    }
    return { detected: detected.length, created: created.length, conflicts: created };
  }

  async listSodConflicts(organizationId: string, status?: string) {
    const qb = this.sodConflicts
      .createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId });
    if (status && status !== 'all') qb.andWhere('c.status = :status', { status });
    return qb.orderBy('c.risk_level', 'DESC').take(MAX_ROWS).getMany();
  }

  async resolveSodConflict(
    userId: string,
    organizationId: string,
    id: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const conflict = await this.sodConflicts.findOne({
      where: { id, organizationId },
    });
    if (!conflict) throw new NotFoundException('SoD conflict not found');
    if (conflict.status !== 'open') {
      throw new BadRequestException('Only an open conflict can be resolved');
    }
    conflict.status = input.status;
    conflict.mitigation = input.mitigation || null;
    const saved = await this.sodConflicts.save(conflict);
    await this.event(organizationId, actor.id, 'sod_conflict', id, 'resolved', saved.status);
    await this.log(actor, 'sox.sod_conflict.resolved', 'sox_sod_conflict', id, {
      status: saved.status,
    });
    return saved;
  }

  // ----------------------------------------------------------------- dashboard

  async getDashboard(organizationId: string) {
    const [controls, tests, deficiencies, conflicts] = await Promise.all([
      this.controls.find({ where: { organizationId } }),
      this.tests.find({ where: { organizationId } }),
      this.deficiencies.find({ where: { organizationId } }),
      this.sodConflicts.find({ where: { organizationId } }),
    ]);
    const testedIds = Array.from(new Set(tests.map((test) => test.controlId)));
    const coverage = controlCoverage(controls as any, testedIds);
    const rollup = rollupDeficiencies(deficiencies as any);
    const today = new Date().toISOString().slice(0, 10);
    const ranked = deficiencies
      .filter((item) => item.status === 'open' || item.status === 'in_remediation')
      .map((item) => ({
        id: item.id,
        control_id: item.controlId,
        severity: item.severity,
        due_date: item.dueDate,
        priority: remediationPriority({
          severity: item.severity,
          due_date: item.dueDate,
          today,
        }),
      }))
      .sort((left, right) => right.priority - left.priority)
      .slice(0, 10);
    return {
      controls: {
        total: controls.length,
        active: controls.filter((control) => control.status === 'active').length,
        draft: controls.filter((control) => control.status === 'draft').length,
        retired: controls.filter((control) => control.status === 'retired').length,
      },
      coverage_pct: coverage.coverage_pct,
      tested_controls: coverage.tested,
      by_category: coverage.by_category,
      deficiencies: {
        open: rollup.open,
        significant: rollup.significant_deficiencies,
        material_weaknesses: rollup.material_weaknesses,
        overall_conclusion: rollup.overall_conclusion,
      },
      sod: {
        open_conflicts: conflicts.filter((item) => item.status === 'open').length,
        high_risk: conflicts.filter(
          (item) => item.status === 'open' && item.risk_level === 'high',
        ).length,
      },
      remediation_queue: ranked,
      overdue_deficiencies: deficiencies.filter(
        (item) =>
          (item.status === 'open' || item.status === 'in_remediation') &&
          item.dueDate &&
          String(item.dueDate) < today,
      ).length,
    };
  }

  async listEvents(organizationId: string, entityType?: string) {
    const qb = this.events
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId });
    if (entityType) qb.andWhere('e.entity_type = :entityType', { entityType });
    return qb.orderBy('e.created_at', 'DESC').take(MAX_ROWS).getMany();
  }

  async exportDeficiencyRegister(organizationId: string) {
    const rows = await this.deficiencies
      .createQueryBuilder('d')
      .where('d.organization_id = :organizationId', { organizationId })
      .orderBy('d.createdAt', 'DESC')
      .take(MAX_ROWS)
      .getMany();
    const lines = [
      ['Control', 'Severity', 'Description', 'Status', 'Due date', 'Remediation plan'],
      ...rows.map((row) => [
        row.controlId,
        row.severity,
        String(row.description || '').replace(/[\n,]/g, ' '),
        row.status,
        row.dueDate || '',
        String(row.remediationPlan || '').replace(/[\n,]/g, ' '),
      ]),
    ];
    return {
      filename: 'sox-deficiency-register.csv',
      mime_type: 'text/csv',
      content: lines.map((line) => line.join(',')).join('\n'),
    };
  }

  async currentPeriod(date: string = new Date().toISOString()) {
    return periodOf(date);
  }
}