import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';
import { User } from '../iam/entities/user.entity';
import { Shipment } from './entities/shipment.entity';
import { InboundPlan } from '../inbound/entities/inbound.entity';
import { stockQuantity, stockUnits } from '../utils/quantity.util';
import {
  INCIDENT_STATUSES,
  INCIDENT_TYPES,
  IncidentStatus,
  IncidentType,
  ShipmentIncident,
  ShipmentIncidentEvent,
} from './entities/shipment-incident.entity';
import {
  requireDate,
  requireString,
  requireUuid,
} from '../utils/validation.util';

@Injectable()
export class ShipmentIncidentService {
  constructor(
    private readonly db: DataSource,
    private readonly audit: AuditService,
    private readonly notifications: NotificationService,
  ) {}

  private async stageAssignment(manager: EntityManager, incident: ShipmentIncident, actor: string) {
    if (!incident.assignee_id || incident.assignee_id === actor ||
        ['resolved', 'cancelled'].includes(incident.status)) return null;
    return this.notifications.stageWorkspaceNotification(manager, incident.organization_id, {
      type: 'shipment_incident_assigned',
      title: 'Shipment incident assigned',
      body: `A ${incident.type} shipment incident has been assigned to you.`,
      metadata: { action: `/workspace/shipments?incident=${incident.id}`, incident_id: incident.id },
    }, { userId: incident.assignee_id });
  }

  private workspace(org: string) {
    if (!org) throw new BadRequestException('Workspace required');
    return org;
  }

  private async lock<T>(
    manager: EntityManager,
    entity: new () => T,
    where: object,
  ): Promise<T> {
    const qb = manager
      .getRepository(entity)
      .createQueryBuilder('record')
      .where(where);
    if (manager.connection.options.type === 'postgres')
      qb.setLock('pessimistic_write');
    const record = await qb.getOne();
    if (!record) throw new NotFoundException('Shipment record not found');
    return record;
  }

  private async event(
    manager: EntityManager,
    org: string,
    actor: string,
    incident: string,
    kind: string,
    note: string,
    changes: Record<string, unknown>,
  ) {
    await manager.getRepository(ShipmentIncidentEvent).save({
      organization_id: org,
      actor_id: actor,
      incident_id: incident,
      kind,
      note,
      changes,
    });
    await this.audit.log(
      {
        organization_id: org,
        actor_user_id: actor,
        action: `shipment_incident.${kind}`,
        resource_type: 'shipment_incident',
        resource_id: incident,
        metadata: changes,
      },
      manager,
    );
  }

  private async assignee(
    manager: EntityManager,
    org: string,
    id?: string | null,
  ) {
    if (id == null) return;
    requireUuid(id, 'assignee_id');
    if (
      !(await manager.getRepository(User).findOne({
        where: { id, organization_id: org, status: 'active' },
        select: ['id'],
      }))
    )
      throw new BadRequestException(
        'Assignee must be an active workspace member',
      );
  }

  async receiving(org: string, shipmentId: string, page = '1') {
    this.workspace(org);
    const shipment = await this.db.getRepository(Shipment).findOneBy({
      id: shipmentId,
      organization_id: org,
    });
    if (!shipment) throw new NotFoundException('Shipment not found');
    requireUuid(shipment.po_id, 'purchase_order_id');
    const current = Math.min(100000, Math.max(1, Math.trunc(Number(page)) || 1));
    const [plans, total] = await this.db
      .getRepository(InboundPlan)
      .createQueryBuilder('plan')
      .where('plan.organization_id = :org AND plan.purchase_order_id = :po', {
        org, po: shipment.po_id,
      })
      .orderBy('plan.expected_date', 'ASC')
      .addOrderBy('plan.id', 'ASC')
      .skip((current - 1) * 25)
      .take(25)
      .getManyAndCount();
    return {
      items: plans.map(plan => ({
        id: plan.id, reference: plan.reference, sku: plan.sku, unit: plan.unit,
        status: plan.status, expected_date: plan.expected_date, warehouse_name: plan.warehouse_name,
        expected_quantity: plan.expected_quantity, accepted_quantity: plan.accepted_quantity,
        rejected_quantity: plan.rejected_quantity,
        outstanding_quantity: stockQuantity(stockUnits(plan.expected_quantity) - stockUnits(plan.accepted_quantity)),
      })),
      total, page: current, pages: Math.ceil(total / 25),
    };
  }

  async list(
    org: string,
    query: { shipment_id?: string; status?: string; page?: string },
  ) {
    this.workspace(org);
    const page = Math.min(
      100000,
      Math.max(1, Math.trunc(Number(query.page)) || 1),
    );
    const qb = this.db
      .getRepository(ShipmentIncident)
      .createQueryBuilder('i')
      .where('i.organization_id = :org', { org });
    if (query.shipment_id) {
      requireUuid(query.shipment_id, 'shipment_id');
      qb.andWhere('i.shipment_id = :shipment', { shipment: query.shipment_id });
    }
    if (query.status) {
      if (!INCIDENT_STATUSES.includes(query.status as IncidentStatus))
        throw new BadRequestException('Invalid incident status');
      qb.andWhere('i.status = :status', { status: query.status });
    }
    const [items, total] = await qb
      .orderBy('i.created_at', 'DESC')
      .addOrderBy('i.id', 'DESC')
      .skip((page - 1) * 25)
      .take(25)
      .getManyAndCount();
    return { items, total, page, pages: Math.ceil(total / 25) };
  }

  async detail(org: string, id: string) {
    const incident = await this.db.getRepository(ShipmentIncident).findOneBy({
      id,
      organization_id: this.workspace(org),
    });
    if (!incident) throw new NotFoundException('Shipment incident not found');
    const events = await this.db.getRepository(ShipmentIncidentEvent).find({
      where: { organization_id: org, incident_id: id },
      order: { created_at: 'ASC', id: 'ASC' },
    });
    return { incident, events };
  }

  async create(
    org: string,
    actor: string,
    shipmentId: string,
    input: {
      type?: string;
      description?: string;
      assignee_id?: string | null;
      due_at?: string | null;
    },
  ) {
    this.workspace(org);
    if (!INCIDENT_TYPES.includes(input?.type as IncidentType))
      throw new BadRequestException('Invalid incident type');
    const description = requireString(input.description, 'description', {
      required: true,
      max: 4000,
    });
    const dueAt = input.due_at == null ? null : requireDate(input.due_at, 'due_at');
    try {
      const result = await this.db.transaction(async (manager) => {
        const shipment = await this.lock(manager, Shipment, {
          id: shipmentId,
          organization_id: org,
        });
        await this.assignee(manager, org, input.assignee_id);
        const repo = manager.getRepository(ShipmentIncident);
        const existing = await repo.findOne({
          where: [
            {
              shipment_id: shipment.id,
              organization_id: org,
              type: input.type as IncidentType,
              status: 'open',
            },
            {
              shipment_id: shipment.id,
              organization_id: org,
              type: input.type as IncidentType,
              status: 'investigating',
            },
          ],
        });
        if (existing)
          throw new ConflictException(
            'An active incident of this type already exists',
          );
        const incident = await repo.save(
          repo.create({
            organization_id: org,
            shipment_id: shipment.id,
            type: input.type as IncidentType,
            status: 'open',
            description,
            assignee_id: input.assignee_id || null,
            due_at: dueAt,
            created_by: actor,
          }),
        );
        await this.event(
          manager,
          org,
          actor,
          incident.id,
          'created',
          description,
          {
            shipment_id: shipment.id,
            type: incident.type,
            assignee_id: incident.assignee_id,
            due_at: incident.due_at,
          },
        );
        const notification = await this.stageAssignment(manager, incident, actor);
        return { incident, notification };
      });
      if (result.notification) await this.notifications.publishStaged([result.notification]);
      return result.incident;
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === '23505' || code === 'SQLITE_CONSTRAINT_UNIQUE')
        throw new ConflictException(
          'An active incident of this type already exists',
        );
      throw error;
    }
  }

  async update(
    org: string,
    actor: string,
    id: string,
    input: {
      version?: number;
      status?: string;
      assignee_id?: string | null;
      due_at?: string | null;
      note?: string;
    },
  ) {
    this.workspace(org);
    if (!Number.isInteger(input?.version) || input.version < 1)
      throw new BadRequestException('A valid incident version is required');
    if (
      input.status !== undefined &&
      !INCIDENT_STATUSES.includes(input.status as IncidentStatus)
    )
      throw new BadRequestException('Invalid incident status');
    const note = requireString(input.note, 'note', {
      required: true,
      max: 4000,
    });
    const result = await this.db.transaction(async (manager) => {
      const incident = await this.lock(manager, ShipmentIncident, {
        id,
        organization_id: org,
      });
      if (incident.version !== input.version)
        throw new ConflictException('Incident changed. Refresh before saving.');
      if (['resolved', 'cancelled'].includes(incident.status))
        throw new ConflictException('Closed incidents cannot be changed');
      if (input.status === 'open' && incident.status !== 'open')
        throw new BadRequestException(
          'An investigating incident cannot return to open',
        );
      await this.assignee(manager, org, input.assignee_id);
      const before = {
        status: incident.status,
        assignee_id: incident.assignee_id,
        due_at: incident.due_at,
      };
      if (input.status) incident.status = input.status as IncidentStatus;
      if (input.assignee_id !== undefined)
        incident.assignee_id = input.assignee_id;
      if (input.due_at !== undefined)
        incident.due_at = input.due_at === null ? null : requireDate(input.due_at, 'due_at');
      if (before.assignee_id !== incident.assignee_id ||
          (before.due_at?.getTime() ?? null) !== (incident.due_at?.getTime() ?? null))
        incident.overdue_notified_at = null;
      if (incident.status === 'resolved' || incident.status === 'cancelled') {
        incident.resolution = note;
        incident.resolved_at = new Date();
      }
      incident.version++;
      await manager.getRepository(ShipmentIncident).save(incident);
      await this.event(manager, org, actor, id, 'updated', note, {
        before,
        after: { status: incident.status, assignee_id: incident.assignee_id, due_at: incident.due_at },
      });
      const notification = before.assignee_id !== incident.assignee_id
        ? await this.stageAssignment(manager, incident, actor) : null;
      return { incident, notification };
    });
    if (result.notification) await this.notifications.publishStaged([result.notification]);
    return result.incident;
  }

  async reforecast(
    org: string,
    actor: string,
    id: string,
    input: {
      estimated_delivery?: string;
      previous_estimated_delivery?: string | null;
      reason?: string;
    },
  ) {
    this.workspace(org);
    const estimate = requireDate(
      input?.estimated_delivery,
      'estimated_delivery',
    );
    const reason = requireString(input?.reason, 'reason', {
      required: true,
      max: 2000,
    });
    if (input.previous_estimated_delivery === undefined)
      throw new BadRequestException('Previous estimated delivery is required');
    const previous =
      input.previous_estimated_delivery === null
        ? null
        : requireDate(
            input.previous_estimated_delivery,
            'previous_estimated_delivery',
          ).toISOString();
    return this.db.transaction(async (manager) => {
      const shipment = await this.lock(manager, Shipment, {
        id,
        organization_id: org,
      });
      if (
        ['delivered', 'returned', 'lost', 'cancelled'].includes(shipment.status)
      )
        throw new ConflictException('A closed shipment cannot be reforecast');
      const current = shipment.estimated_delivery
        ? new Date(shipment.estimated_delivery).toISOString()
        : null;
      if (current !== previous)
        throw new ConflictException(
          'Delivery estimate changed. Refresh before saving.',
        );
      if (estimate.getTime() < Date.now())
        throw new BadRequestException('Estimate must be in the future');
      shipment.estimated_delivery = estimate;
      shipment.tracking_events = [
        ...(shipment.tracking_events || []),
        {
          timestamp: new Date(),
          status: shipment.status,
          location: '',
          description: `Delivery estimate revised: ${reason}`,
        },
      ];
      await manager.getRepository(Shipment).save(shipment);
      await this.audit.log(
        {
          organization_id: org,
          actor_user_id: actor,
          action: 'shipment.reforecast',
          resource_type: 'shipment',
          resource_id: id,
          metadata: {
            previous_estimated_delivery: current,
            estimated_delivery: estimate.toISOString(),
            reason,
          },
        },
        manager,
      );
      return shipment;
    });
  }
}
