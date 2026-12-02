import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository, In } from 'typeorm';

import {
  Inspection,
  InspectionDefect,
  InspectionEvent,
  InspectionLot,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  buildPlan,
  decide,
  defectRatePct,
  round,
  summarize,
} from './incoming-inspection-math.util';

export interface InspectionActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

/** Incoming inspection campaigns, AQL sampling and defect disposition. */
@Injectable()
export class IncomingInspectionService {
  private readonly logger = new Logger(IncomingInspectionService.name);

  constructor(
    @InjectRepository(Inspection)
    private readonly inspections: Repository<Inspection>,
    @InjectRepository(InspectionLot)
    private readonly lots: Repository<InspectionLot>,
    @InjectRepository(InspectionDefect)
    private readonly defects: Repository<InspectionDefect>,
    @InjectRepository(InspectionEvent)
    private readonly events: Repository<InspectionEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): InspectionActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: InspectionActor,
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
      this.logger.warn(`inspection audit ${action} failed: ${String(error)}`);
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
      this.logger.warn(`inspection event ${topic} failed: ${String(error)}`);
    }
  }

  private async event(
    organizationId: string,
    actorId: string,
    inspectionId: string,
    action: string,
    detail?: string,
    lotId?: string,
  ): Promise<void> {
    await this.events.save(
      this.events.create({
        organizationId,
        inspectionId,
        lotId: lotId || null,
        action,
        detail: detail || null,
        actorId,
      }),
    );
  }

  private async inspectionOrThrow(organizationId: string, id: string) {
    const inspection = await this.inspections.findOne({ where: { id, organizationId } });
    if (!inspection) throw new NotFoundException('Inspection not found');
    return inspection;
  }

  private async lotOrThrow(organizationId: string, id: string) {
    const lot = await this.lots.findOne({ where: { id, organizationId } });
    if (!lot) throw new NotFoundException('Inspection lot not found');
    return lot;
  }

  async createInspection(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    if (!code) throw new BadRequestException('code is required');
    const duplicate = await this.inspections.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`Inspection code ${code} already exists`);
    const itemRef = String(input.item_ref || '').trim();
    const supplierRef = String(input.supplier_ref || '').trim();
    if (!itemRef || !supplierRef) {
      throw new BadRequestException('item_ref and supplier_ref are required');
    }
    if (!Array.isArray(input.lots) || input.lots.length === 0) {
      throw new BadRequestException('At least one lot is required');
    }
    if (input.lots.length > 200) {
      throw new BadRequestException('An inspection cannot exceed 200 lots');
    }
    const level = (input.inspection_level || 'II') as any;
    const aqlPct = input.aql_pct === undefined ? 2.5 : Number(input.aql_pct);

    const plans = input.lots.map((raw: any) => {
      const lotSize = Number(raw.lot_size);
      if (!Number.isFinite(lotSize) || lotSize < 1) {
        throw new BadRequestException('lot_size must be >= 1');
      }
      return { lotRef: String(raw.lot_ref || '').trim(), plan: buildPlan(lotSize, aqlPct, level) };
    });

    const inspection = await this.dataSource.transaction(async (manager) => {
      const doc = manager.create(Inspection, {
        organizationId,
        code,
        itemRef,
        supplierRef,
        inspectionLevel: level,
        aqlPct: round(aqlPct, 4),
        status: 'in_progress',
        notes: input.notes || null,
      });
      const saved = await manager.save(doc);
      const lotRows = plans.map((entry) =>
        manager.create(InspectionLot, {
          organizationId,
          inspectionId: saved.id,
          lotRef: entry.lotRef || `LOT-${entry.plan.lot_size}`,
          lotSize: entry.plan.lot_size,
          codeLetter: entry.plan.code_letter,
          sampleSize: entry.plan.sample_size,
          acceptOn: entry.plan.accept_on,
          rejectOn: entry.plan.reject_on,
          defectsFound: 0,
          disposition: 'pending',
          status: 'pending',
        }),
      );
      await manager.save(lotRows);
      await manager.save(
        this.events.create({
          organizationId,
          inspectionId: saved.id,
          action: 'created',
          detail: `${plans.length} lots · level ${level} · AQL ${aqlPct}`,
          actorId: actor.id,
        }),
      );
      return saved;
    });

    await this.log(actor, 'inspection.created', 'inspection', inspection.id, { code });
    await this.emit(organizationId, 'inspection.created', {
      inspection_id: inspection.id,
      code,
      lots: plans.length,
    });
    return this.getInspection(organizationId, inspection.id);
  }

  async listInspections(
    organizationId: string,
    filters: { status?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.inspections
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

  async getInspection(organizationId: string, id: string) {
    const inspection = await this.inspectionOrThrow(organizationId, id);
    const [lots, events] = await Promise.all([
      this.lots.find({ where: { organizationId, inspectionId: id }, order: { createdAt: 'ASC' } }),
      this.events.find({ where: { organizationId, inspectionId: id }, order: { createdAt: 'DESC' } }),
    ]);
    const defects = lots.length
      ? await this.defects.find({ where: { organizationId, lotId: In(lots.map((lot) => lot.id)) } })
      : [];
    const summary = summarize(lots.map((lot) => lot.disposition));
    return { ...inspection, lots, defects, events, summary };
  }

  async recordInspection(
    userId: string,
    organizationId: string,
    lotId: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const lot = await this.lotOrThrow(organizationId, lotId);
    if (lot.status === 'inspected') {
      throw new BadRequestException('This lot has already been inspected');
    }
    if (!Array.isArray(input.defects)) {
      throw new BadRequestException('defects array is required');
    }
    const totalDefects = input.defects.reduce(
      (sum: number, defect: any) => sum + Math.max(0, Math.trunc(Number(defect.count) || 0)),
      0,
    );
    const disposition = decide(
      {
        lot_size: lot.lotSize,
        level: 'II',
        aql_pct: 0,
        code_letter: lot.codeLetter,
        sample_size: lot.sampleSize,
        accept_on: lot.acceptOn,
        reject_on: lot.rejectOn,
      },
      totalDefects,
    );

    await this.dataSource.transaction(async (manager) => {
      const defectRows = input.defects.map((defect: any) =>
        manager.create(InspectionDefect, {
          organizationId,
          lotId,
          category: String(defect.category || 'unspecified'),
          severity: defect.severity || 'minor',
          count: Math.max(1, Math.trunc(Number(defect.count) || 1)),
          note: defect.note || null,
        }),
      );
      if (defectRows.length > 0) await manager.save(defectRows);
      lot.defectsFound = totalDefects;
      lot.disposition = disposition as any;
      lot.status = 'inspected';
      lot.inspectedAt = new Date();
      lot.inspectedBy = actor.id;
      await manager.save(lot);

      const remaining = await manager.count(InspectionLot, {
        where: { organizationId, inspectionId: lot.inspectionId, status: 'pending' },
      });
      const inspection = await manager.findOne(Inspection, {
        where: { id: lot.inspectionId, organizationId },
      });
      if (inspection && remaining === 0 && inspection.status !== 'completed') {
        inspection.status = 'completed';
        inspection.completedAt = new Date();
        await manager.save(inspection);
      }
      await manager.save(
        this.events.create({
          organizationId,
          inspectionId: lot.inspectionId,
          lotId,
          action: 'lot_inspected',
          detail: `${totalDefects} defects · ${disposition} (rate ${defectRatePct(totalDefects, lot.sampleSize)}%)`,
          actorId: actor.id,
        }),
      );
    });

    await this.log(actor, 'inspection.lot.inspected', 'inspection_lot', lotId, {
      inspection_id: lot.inspectionId,
      disposition,
      defects: totalDefects,
    });
    await this.emit(organizationId, 'inspection.lot.inspected', {
      inspection_id: lot.inspectionId,
      lot_id: lotId,
      disposition,
      defects: totalDefects,
    });
    return this.getInspection(organizationId, lot.inspectionId);
  }

  async getDashboard(organizationId: string) {
    const inspections = await this.inspections.find({ where: { organizationId } });
    const lots = await this.lots.find({ where: { organizationId } });
    const summary = summarize(lots.map((lot) => lot.disposition));
    const overAql = lots.filter(
      (lot) => lot.status === 'inspected' && lot.disposition === 'rejected',
    ).length;
    return {
      inspections: {
        total: inspections.length,
        draft: inspections.filter((row) => row.status === 'draft').length,
        in_progress: inspections.filter((row) => row.status === 'in_progress').length,
        completed: inspections.filter((row) => row.status === 'completed').length,
      },
      lots: {
        total: lots.length,
        pending: lots.filter((row) => row.status === 'pending').length,
        inspected: lots.filter((row) => row.status === 'inspected').length,
      },
      accepted: summary.accepted,
      rejected: summary.rejected,
      acceptance_rate_pct: summary.acceptance_rate_pct,
      rejected_lots: overAql,
    };
  }

  async listEvents(organizationId: string, inspectionId?: string) {
    const qb = this.events
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId });
    if (inspectionId) qb.andWhere('e.inspection_id = :inspectionId', { inspectionId });
    return qb.orderBy('e.created_at', 'DESC').take(MAX_ROWS).getMany();
  }

  async exportInspectionCsv(organizationId: string, id: string) {
    const inspection = await this.inspectionOrThrow(organizationId, id);
    const lots = await this.lots.find({
      where: { organizationId, inspectionId: id },
      order: { createdAt: 'ASC' },
    });
    const rows = [
      ['Lot', 'Lot size', 'Code', 'Sample', 'Accept on', 'Reject on', 'Defects', 'Defect rate %', 'Disposition', 'Status'],
      ...lots.map((lot) => [
        lot.lotRef,
        lot.lotSize,
        lot.codeLetter,
        lot.sampleSize,
        lot.acceptOn,
        lot.rejectOn,
        lot.defectsFound,
        lot.status === 'inspected' ? defectRatePct(lot.defectsFound, lot.sampleSize) : '',
        lot.disposition,
        lot.status,
      ]),
    ];
    return {
      filename: `inspection-${inspection.code}.csv`,
      mime_type: 'text/csv',
      content: rows.map((row) => row.join(',')).join('\n'),
    };
  }
}
