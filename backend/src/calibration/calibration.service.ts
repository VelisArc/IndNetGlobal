import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';
import { QualityService } from '../quality/quality.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  adjustInterval,
  computeNextDue,
  computeTur,
  dueStatus,
  driftTrend,
  evaluateAsFound,
  guardBandLimit,
  parseCalPoints,
  recallWindow,
  summarizeInstruments,
  toleranceForPoint,
  turVerdict,
  type CalEventResult,
  type CalOotStatus,
} from './calibration-math.util';
import {
  CreateCalInstrumentDto,
  ListCalInstrumentsDto,
  ListOotAssessmentsDto,
  RecordCalEventDto,
  ReviewOotAssessmentDto,
  UpdateCalInstrumentDto,
} from './dto';
import { CalEvent, CalInstrument, CalOotAssessment } from './entities';

const OOT_TRANSITIONS: Record<CalOotStatus, CalOotStatus[]> = {
  open: ['in_review', 'closed'],
  in_review: ['closed', 'open'],
  closed: [],
};

@Injectable()
export class CalibrationService {
  private readonly logger = new Logger(CalibrationService.name);

  constructor(
    @InjectRepository(CalInstrument)
    private readonly instrumentRepo: Repository<CalInstrument>,
    @InjectRepository(CalEvent)
    private readonly eventRepo: Repository<CalEvent>,
    @InjectRepository(CalOotAssessment)
    private readonly ootRepo: Repository<CalOotAssessment>,
    @Optional() private readonly auditService?: AuditService,
    @Optional() private readonly qualityService?: QualityService,
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actorId(actor: any): string | null {
    return actor?.id || actor?.userId || actor?.sub || null;
  }

  private actorName(actor: any): string {
    return (
      [actor?.first_name, actor?.last_name].filter(Boolean).join(' ').trim() ||
      actor?.email ||
      'Workspace member'
    );
  }

  private generateDocNo(prefix: string): string {
    const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randPart = Math.floor(10000 + Math.random() * 90000);
    return `${prefix}-${datePart}-${randPart}`;
  }

  async createInstrument(
    orgId: string,
    actor: any,
    dto: CreateCalInstrumentDto,
  ): Promise<CalInstrument> {
    if (!orgId) throw new BadRequestException('organization_id is required');

    const code = dto.instrument_code.trim();
    const existing = await this.instrumentRepo.findOne({
      where: { organization_id: orgId, instrument_code: code },
    });
    if (existing) {
      throw new ConflictException(
        `Instrument with code "${code}" already exists in this organization`,
      );
    }

    if (
      dto.range_min != null &&
      dto.range_max != null &&
      dto.range_max < dto.range_min
    ) {
      throw new BadRequestException('range_max must be >= range_min');
    }

    const intervalDays = dto.calibration_interval_days ?? 365;
    const lastCal = dto.last_calibration_date
      ? new Date(dto.last_calibration_date)
      : null;
    const nextDue = dto.next_due_date
      ? new Date(dto.next_due_date)
      : lastCal
        ? computeNextDue(lastCal, intervalDays)
        : null;

    const entity = this.instrumentRepo.create({
      organization_id: orgId,
      instrument_code: code,
      name: dto.name.trim(),
      category: dto.category,
      manufacturer: (dto.manufacturer || '').trim(),
      model: (dto.model || '').trim(),
      serial_number: (dto.serial_number || '').trim(),
      asset_id: dto.asset_id || null,
      location: (dto.location || '').trim(),
      department: (dto.department || '').trim(),
      range_min: dto.range_min ?? null,
      range_max: dto.range_max ?? null,
      unit: (dto.unit || '').trim(),
      tolerance_pct: dto.tolerance_pct ?? null,
      tolerance_abs: dto.tolerance_abs ?? null,
      expanded_uncertainty: dto.expanded_uncertainty ?? null,
      calibration_interval_days: intervalDays,
      risk_class: dto.risk_class ?? 'B',
      status: 'active',
      provider: (dto.provider || '').trim(),
      last_calibration_date: lastCal,
      next_due_date: nextDue,
      owner_id: dto.owner_id ?? this.actorId(actor),
      owner_name: (dto.owner_name || this.actorName(actor)).trim(),
      notes: (dto.notes || '').trim(),
    });

    const saved = await this.instrumentRepo.save(entity);

    await this.auditService
      ?.log({
        organization_id: orgId,
        actor_user_id: this.actorId(actor) || undefined,
        action: 'calibration.instrument_created',
        resource_type: 'cal_instrument',
        resource_id: saved.id,
        metadata: {
          instrument_code: saved.instrument_code,
          category: saved.category,
          risk_class: saved.risk_class,
        },
      })
      .catch(() => undefined);

    return saved;
  }

  async listInstruments(orgId: string, query: ListCalInstrumentsDto = {}) {
    const page = Math.max(1, Number(query.page || 1));
    const limit = Math.min(200, Math.max(1, Number(query.limit || 25)));

    const qb = this.instrumentRepo
      .createQueryBuilder('inst')
      .where('inst.organization_id = :orgId', { orgId });

    if (query.category) {
      qb.andWhere('inst.category = :category', { category: query.category });
    }
    if (query.status) {
      qb.andWhere('inst.status = :status', { status: query.status });
    }
    if (query.risk_class) {
      qb.andWhere('inst.risk_class = :risk_class', {
        risk_class: query.risk_class,
      });
    }
    if (query.search?.trim()) {
      const term = `%${query.search.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(inst.instrument_code) LIKE :term OR LOWER(inst.name) LIKE :term OR LOWER(inst.serial_number) LIKE :term OR LOWER(inst.location) LIKE :term)',
        { term },
      );
    }

    const allRows = await qb.orderBy('inst.next_due_date', 'ASC').getMany();
    const now = new Date();
    const enriched = allRows.map((inst) => ({
      ...inst,
      due_status: dueStatus(
        inst.next_due_date ? new Date(inst.next_due_date) : null,
        now,
      ),
    }));

    const filtered = query.due_status
      ? enriched.filter((item) => item.due_status === query.due_status)
      : enriched;

    const total = filtered.length;
    const start = (page - 1) * limit;
    return {
      data: filtered.slice(start, start + limit),
      total,
      page,
      limit,
      hasNext: start + limit < total,
      hasPrev: page > 1,
    };
  }

  async getInstrument(orgId: string, id: string) {
    const instrument = await this.instrumentRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!instrument) {
      throw new NotFoundException(`Calibration instrument ${id} not found`);
    }

    const [events, ootAssessments] = await Promise.all([
      this.eventRepo.find({
        where: { organization_id: orgId, instrument_id: id },
        order: { performed_date: 'DESC' },
        take: 50,
      }),
      this.ootRepo.find({
        where: { organization_id: orgId, instrument_id: id },
        order: { detected_date: 'DESC' },
        take: 25,
      }),
    ]);

    const trend = driftTrend(
      events.map((e) => ({
        performed_date: e.performed_date,
        max_deviation_pct:
          e.max_deviation_pct != null ? Number(e.max_deviation_pct) : null,
      })),
    );
    const intervalRec = adjustInterval(
      instrument.calibration_interval_days,
      instrument.risk_class,
      events
        .slice()
        .reverse()
        .map((e) => ({ result: e.result, oot: e.oot })),
      trend.slope_per_day,
    );

    const latestEvent = events[0] || null;
    const latestTur = latestEvent?.tur != null ? Number(latestEvent.tur) : null;

    return {
      instrument,
      due_status: dueStatus(
        instrument.next_due_date ? new Date(instrument.next_due_date) : null,
        new Date(),
      ),
      drift_trend: trend,
      interval_recommendation: intervalRec,
      latest_tur: latestTur,
      tur_verdict: turVerdict(latestTur),
      events,
      oot_assessments: ootAssessments,
    };
  }

  async updateInstrument(
    orgId: string,
    id: string,
    actor: any,
    dto: UpdateCalInstrumentDto,
  ): Promise<CalInstrument> {
    const instrument = await this.instrumentRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!instrument) {
      throw new NotFoundException(`Calibration instrument ${id} not found`);
    }

    const nextRangeMin = dto.range_min ?? instrument.range_min;
    const nextRangeMax = dto.range_max ?? instrument.range_max;
    if (
      nextRangeMin != null &&
      nextRangeMax != null &&
      Number(nextRangeMax) < Number(nextRangeMin)
    ) {
      throw new BadRequestException('range_max must be >= range_min');
    }

    Object.assign(instrument, {
      ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
      ...(dto.category !== undefined ? { category: dto.category } : {}),
      ...(dto.manufacturer !== undefined
        ? { manufacturer: dto.manufacturer.trim() }
        : {}),
      ...(dto.model !== undefined ? { model: dto.model.trim() } : {}),
      ...(dto.serial_number !== undefined
        ? { serial_number: dto.serial_number.trim() }
        : {}),
      ...(dto.asset_id !== undefined ? { asset_id: dto.asset_id } : {}),
      ...(dto.location !== undefined ? { location: dto.location.trim() } : {}),
      ...(dto.department !== undefined
        ? { department: dto.department.trim() }
        : {}),
      ...(dto.range_min !== undefined ? { range_min: dto.range_min } : {}),
      ...(dto.range_max !== undefined ? { range_max: dto.range_max } : {}),
      ...(dto.unit !== undefined ? { unit: dto.unit.trim() } : {}),
      ...(dto.tolerance_pct !== undefined
        ? { tolerance_pct: dto.tolerance_pct }
        : {}),
      ...(dto.tolerance_abs !== undefined
        ? { tolerance_abs: dto.tolerance_abs }
        : {}),
      ...(dto.expanded_uncertainty !== undefined
        ? { expanded_uncertainty: dto.expanded_uncertainty }
        : {}),
      ...(dto.calibration_interval_days !== undefined
        ? { calibration_interval_days: dto.calibration_interval_days }
        : {}),
      ...(dto.risk_class !== undefined ? { risk_class: dto.risk_class } : {}),
      ...(dto.status !== undefined ? { status: dto.status } : {}),
      ...(dto.provider !== undefined ? { provider: dto.provider.trim() } : {}),
      ...(dto.next_due_date !== undefined
        ? {
            next_due_date: dto.next_due_date
              ? new Date(dto.next_due_date)
              : null,
          }
        : {}),
      ...(dto.owner_id !== undefined ? { owner_id: dto.owner_id } : {}),
      ...(dto.owner_name !== undefined
        ? { owner_name: dto.owner_name.trim() }
        : {}),
      ...(dto.notes !== undefined ? { notes: dto.notes.trim() } : {}),
    });

    const saved = await this.instrumentRepo.save(instrument);

    await this.auditService
      ?.log({
        organization_id: orgId,
        actor_user_id: this.actorId(actor) || undefined,
        action: 'calibration.instrument_updated',
        resource_type: 'cal_instrument',
        resource_id: saved.id,
        metadata: { status: saved.status },
      })
      .catch(() => undefined);

    return saved;
  }

  async recordEvent(
    orgId: string,
    instrumentId: string,
    actor: any,
    dto: RecordCalEventDto,
  ) {
    const instrument = await this.instrumentRepo.findOne({
      where: { id: instrumentId, organization_id: orgId },
    });
    if (!instrument) {
      throw new NotFoundException(
        `Calibration instrument ${instrumentId} not found`,
      );
    }
    if (instrument.status === 'retired') {
      throw new BadRequestException(
        'Cannot record calibration events on a retired instrument',
      );
    }

    let points;
    try {
      points = parseCalPoints(dto.points);
    } catch (err: any) {
      throw new BadRequestException(err?.message || 'Invalid calibration points');
    }
    if (!points.length) {
      throw new BadRequestException(
        'At least one calibration measurement point is required',
      );
    }

    const tolPct =
      instrument.tolerance_pct != null ? Number(instrument.tolerance_pct) : null;
    const tolAbs =
      instrument.tolerance_abs != null ? Number(instrument.tolerance_abs) : null;
    const uncertainty =
      instrument.expanded_uncertainty != null
        ? Number(instrument.expanded_uncertainty)
        : null;

    const evaluation = evaluateAsFound(points, tolPct, tolAbs);
    const worstTol = evaluation.worst_point
      ? toleranceForPoint(evaluation.worst_point, tolPct, tolAbs)
      : tolAbs;
    const tur = computeTur(worstTol, uncertainty);
    const verdict = turVerdict(tur);
    const guardLimit = guardBandLimit(worstTol, uncertainty);

    let result: CalEventResult = dto.result ?? (evaluation.oot ? 'fail' : 'pass');
    if (evaluation.oot) {
      result = 'fail';
    } else if (
      !dto.result &&
      verdict === 'guard_band' &&
      guardLimit != null &&
      evaluation.max_deviation != null &&
      evaluation.max_deviation > guardLimit
    ) {
      result = 'conditional';
    }

    const performedDate = dto.performed_date
      ? new Date(dto.performed_date)
      : new Date();
    if (Number.isNaN(performedDate.getTime())) {
      throw new BadRequestException('Invalid performed_date');
    }

    const priorEvents = await this.eventRepo.find({
      where: { organization_id: orgId, instrument_id: instrument.id },
      order: { performed_date: 'ASC' },
      take: 50,
    });

    const trend = driftTrend([
      ...priorEvents.map((e) => ({
        performed_date: e.performed_date,
        max_deviation_pct:
          e.max_deviation_pct != null ? Number(e.max_deviation_pct) : null,
      })),
      {
        performed_date: performedDate,
        max_deviation_pct: evaluation.max_deviation_pct,
      },
    ]);

    const intervalRec = adjustInterval(
      instrument.calibration_interval_days,
      instrument.risk_class,
      [
        ...priorEvents.map((e) => ({ result: e.result, oot: e.oot })),
        { result, oot: evaluation.oot },
      ],
      trend.slope_per_day,
    );

    const nextInterval =
      dto.apply_interval_recommendation !== false
        ? intervalRec.interval_days
        : instrument.calibration_interval_days;
    const nextDue = computeNextDue(performedDate, nextInterval);

    const savedEvent = await this.eventRepo.save(
      this.eventRepo.create({
        organization_id: orgId,
        instrument_id: instrument.id,
        event_no: this.generateDocNo('CAL'),
        event_type: dto.event_type,
        performed_date: performedDate,
        performed_by: (dto.performed_by || this.actorName(actor)).trim(),
        provider: (dto.provider || instrument.provider || '').trim(),
        certificate_no: (dto.certificate_no || '').trim(),
        points,
        result,
        oot: evaluation.oot,
        max_deviation: evaluation.max_deviation,
        max_deviation_pct: evaluation.max_deviation_pct,
        tur,
        cost: dto.cost ?? null,
        currency: (dto.currency || 'USD').trim().toUpperCase().slice(0, 3),
        next_due_date: nextDue,
        notes: (dto.notes || '').trim(),
        created_by: this.actorId(actor),
      }),
    );

    instrument.last_calibration_date = performedDate;
    instrument.next_due_date = nextDue;
    instrument.event_count = Number(instrument.event_count || 0) + 1;
    instrument.calibration_interval_days = nextInterval;
    if (evaluation.oot) {
      instrument.oot_count = Number(instrument.oot_count || 0) + 1;
      instrument.status = 'quarantined';
    } else if (instrument.status === 'in_calibration') {
      instrument.status = 'active';
    }
    await this.instrumentRepo.save(instrument);

    let ootAssessment: CalOotAssessment | null = null;
    if (evaluation.oot) {
      const lastGood = [...priorEvents]
        .reverse()
        .find((e) => !e.oot && e.result === 'pass');
      const win = recallWindow(
        lastGood ? new Date(lastGood.performed_date) : null,
        performedDate,
      );

      let linkedNcrId: string | null = null;
      if (this.qualityService && dto.auto_open_ncr !== false) {
        try {
          const ncr = await this.qualityService.createNcr(
            { ...actor, organization_id: orgId },
            {
              title: `Calibration OOT: ${instrument.instrument_code} (${instrument.name})`,
              severity: instrument.risk_class === 'A' ? 'critical' : 'major',
              defect_category: 'other',
              description: `As-found out-of-tolerance detected on ${instrument.instrument_code}. Max deviation: ${evaluation.max_deviation ?? 'N/A'} (${evaluation.max_deviation_pct ?? 'N/A'}%). Suspect window: ${win.days ?? 'unknown'} days.`,
              containment_action: `Instrument ${instrument.instrument_code} automatically quarantined pending OOT impact review.`,
            },
          );
          linkedNcrId = ncr?.id || null;
        } catch (err) {
          this.logger.warn(
            `Quality NCR bridge failed for OOT instrument ${instrument.id}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        }
      }

      ootAssessment = await this.ootRepo.save(
        this.ootRepo.create({
          organization_id: orgId,
          assessment_no: this.generateDocNo('OOT'),
          instrument_id: instrument.id,
          triggered_by_event_id: savedEvent.id,
          ncr_id: linkedNcrId,
          detected_date: performedDate,
          affected_since: win.from,
          affected_until: win.to,
          affected_days: win.days,
          impacted_items: Array.isArray(dto.impacted_items)
            ? dto.impacted_items.slice(0, 100)
            : [],
          status: 'open',
        }),
      );

      await this.notifications
        ?.broadcast(orgId, {
          type: 'calibration.oot_detected',
          title: `OOT Calibration Alert: ${instrument.instrument_code}`,
          body: `${instrument.name} failed as-found tolerance (max deviation ${evaluation.max_deviation ?? 'N/A'}) and has been quarantined.`,
          priority: instrument.risk_class === 'A' ? 'urgent' : 'high',
          metadata: {
            instrument_id: instrument.id,
            event_id: savedEvent.id,
            assessment_id: ootAssessment.id,
            ncr_id: linkedNcrId,
          },
        })
        .catch(() => undefined);

      await this.webhooks
        ?.dispatchEvent(orgId, 'calibration.oot_detected', {
          instrument_id: instrument.id,
          instrument_code: instrument.instrument_code,
          event_id: savedEvent.id,
          assessment_id: ootAssessment.id,
          ncr_id: linkedNcrId,
          affected_days: win.days,
          max_deviation: evaluation.max_deviation,
        })
        .catch(() => undefined);
    }

    await this.webhooks
      ?.dispatchEvent(orgId, 'calibration.event_recorded', {
        instrument_id: instrument.id,
        instrument_code: instrument.instrument_code,
        event_id: savedEvent.id,
        event_no: savedEvent.event_no,
        result,
        oot: evaluation.oot,
        tur,
      })
      .catch(() => undefined);

    await this.auditService
      ?.log({
        organization_id: orgId,
        actor_user_id: this.actorId(actor) || undefined,
        action: evaluation.oot
          ? 'calibration.oot_detected'
          : 'calibration.event_recorded',
        resource_type: 'cal_event',
        resource_id: savedEvent.id,
        metadata: {
          instrument_id: instrument.id,
          result,
          oot: evaluation.oot,
          tur,
          interval_recommendation: intervalRec,
        },
      })
      .catch(() => undefined);

    return {
      event: savedEvent,
      instrument,
      evaluation: {
        ...evaluation,
        tur,
        tur_verdict: verdict,
        guard_band_limit: guardLimit,
      },
      drift_trend: trend,
      interval_recommendation: intervalRec,
      oot_assessment: ootAssessment,
    };
  }

  async listOotAssessments(orgId: string, query: ListOotAssessmentsDto = {}) {
    const page = Math.max(1, Number(query.page || 1));
    const limit = Math.min(200, Math.max(1, Number(query.limit || 25)));

    const qb = this.ootRepo
      .createQueryBuilder('oot')
      .where('oot.organization_id = :orgId', { orgId });

    if (query.status) {
      qb.andWhere('oot.status = :status', { status: query.status });
    }
    if (query.instrument_id) {
      qb.andWhere('oot.instrument_id = :instrument_id', {
        instrument_id: query.instrument_id,
      });
    }

    const [rows, total] = await qb
      .orderBy('oot.detected_date', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data: rows,
      total,
      page,
      limit,
      hasNext: page * limit < total,
      hasPrev: page > 1,
    };
  }

  async getOotAssessment(orgId: string, id: string): Promise<CalOotAssessment> {
    const row = await this.ootRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!row) {
      throw new NotFoundException(`OOT assessment ${id} not found`);
    }
    return row;
  }

  async reviewOotAssessment(
    orgId: string,
    id: string,
    actor: any,
    dto: ReviewOotAssessmentDto,
  ): Promise<CalOotAssessment> {
    const assessment = await this.getOotAssessment(orgId, id);

    if (dto.status && dto.status !== assessment.status) {
      const allowed = OOT_TRANSITIONS[assessment.status] || [];
      if (!allowed.includes(dto.status)) {
        throw new BadRequestException(
          `Cannot transition OOT assessment from "${assessment.status}" to "${dto.status}"`,
        );
      }
      assessment.status = dto.status;
      if (dto.status === 'closed') {
        assessment.closed_at = new Date();
      }
    }

    if (dto.root_cause !== undefined) assessment.root_cause = dto.root_cause.trim();
    if (dto.disposition !== undefined) assessment.disposition = dto.disposition.trim();
    if (dto.capa_ref !== undefined) assessment.capa_ref = dto.capa_ref.trim();
    if (dto.impacted_items !== undefined) {
      assessment.impacted_items = dto.impacted_items.slice(0, 100);
    }
    if (dto.ncr_id !== undefined) assessment.ncr_id = dto.ncr_id;

    assessment.reviewed_by = this.actorId(actor);
    assessment.reviewed_by_name = this.actorName(actor);

    const saved = await this.ootRepo.save(assessment);

    if (dto.release_instrument && saved.status === 'closed') {
      const remainingOpen = await this.ootRepo.count({
        where: {
          organization_id: orgId,
          instrument_id: saved.instrument_id,
          status: 'open',
        },
      });
      if (remainingOpen === 0) {
        await this.instrumentRepo.update(
          {
            id: saved.instrument_id,
            organization_id: orgId,
            status: 'quarantined',
          },
          { status: 'active' },
        );
      }
    }

    await this.auditService
      ?.log({
        organization_id: orgId,
        actor_user_id: this.actorId(actor) || undefined,
        action: 'calibration.oot_reviewed',
        resource_type: 'cal_oot_assessment',
        resource_id: saved.id,
        metadata: {
          status: saved.status,
          capa_ref: saved.capa_ref,
          release_instrument: Boolean(dto.release_instrument),
        },
      })
      .catch(() => undefined);

    return saved;
  }

  async getSummary(orgId: string) {
    const [instruments, recentEvents, openOotCount] = await Promise.all([
      this.instrumentRepo.find({ where: { organization_id: orgId } }),
      this.eventRepo.find({
        where: { organization_id: orgId },
        order: { performed_date: 'DESC' },
        take: 25,
      }),
      this.ootRepo.count({
        where: { organization_id: orgId, status: 'open' },
      }),
    ]);

    const now = new Date();
    const counts = summarizeInstruments(instruments, now);
    const turValues = recentEvents
      .map((e) => (e.tur != null ? Number(e.tur) : null))
      .filter((v): v is number => v != null && Number.isFinite(v));
    const avgTur = turValues.length
      ? Number(
          (turValues.reduce((a, b) => a + b, 0) / turValues.length).toFixed(2),
        )
      : null;

    const attentionInstruments = instruments
      .filter((i) => i.status !== 'retired')
      .map((i) => ({
        id: i.id,
        instrument_code: i.instrument_code,
        name: i.name,
        risk_class: i.risk_class,
        status: i.status,
        next_due_date: i.next_due_date,
        due_status: dueStatus(
          i.next_due_date ? new Date(i.next_due_date) : null,
          now,
        ),
      }))
      .filter((i) => i.due_status === 'overdue' || i.due_status === 'due_soon')
      .slice(0, 20);

    return {
      summary: {
        ...counts,
        open_oot_assessments: openOotCount,
        average_tur: avgTur,
      },
      attention_instruments: attentionInstruments,
      recent_events: recentEvents.slice(0, 10),
    };
  }

  async scanOverdueForOrg(orgId: string): Promise<{
    overdue: number;
    due_soon: number;
  }> {
    const instruments = await this.instrumentRepo.find({
      where: { organization_id: orgId, status: 'active' },
    });
    const now = new Date();
    const overdueList = instruments.filter(
      (i) =>
        dueStatus(i.next_due_date ? new Date(i.next_due_date) : null, now) ===
        'overdue',
    );
    const dueSoonList = instruments.filter(
      (i) =>
        dueStatus(i.next_due_date ? new Date(i.next_due_date) : null, now) ===
        'due_soon',
    );

    if (overdueList.length > 0) {
      await this.notifications
        ?.broadcast(orgId, {
          type: 'calibration.overdue',
          title: `${overdueList.length} calibration instrument(s) overdue`,
          body: `Overdue instruments: ${overdueList
            .slice(0, 5)
            .map((i) => i.instrument_code)
            .join(', ')}`,
          priority: 'high',
          metadata: {
            overdue_ids: overdueList.map((i) => i.id),
          },
        })
        .catch(() => undefined);

      await this.webhooks
        ?.dispatchEvent(orgId, 'calibration.overdue', {
          overdue_count: overdueList.length,
          due_soon_count: dueSoonList.length,
          instrument_codes: overdueList.map((i) => i.instrument_code),
        })
        .catch(() => undefined);
    }

    return {
      overdue: overdueList.length,
      due_soon: dueSoonList.length,
    };
  }
}
