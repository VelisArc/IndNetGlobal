import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { DigitalTwin } from './entities/digital-twin.entity';
import {
  TWIN_STATUS,
  TWIN_TYPE,
} from './entities/digital-twin.entity';
import {
  requireEnum,
  requireFields,
  requireString,
} from '../utils/validation.util';

const round2 = (n: number): number => Math.round(n * 100) / 100;

@Injectable()
export class DigitalTwinService {
  private readonly logger = new Logger(DigitalTwinService.name);

  constructor(
    @InjectRepository(DigitalTwin)
    private readonly twinRepo: Repository<DigitalTwin>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  async listTwins(orgId: string, filters: {
    twinType?: string;
    status?: string;
    page: number;
    limit: number;
  }) {
    const qb = this.twinRepo
      .createQueryBuilder('t')
      .where('t.organization_id = :orgId', { orgId });
    if (filters.twinType) {
      qb.andWhere('t.twin_type = :twinType', { twinType: filters.twinType });
    }
    if (filters.status) {
      qb.andWhere('t.status = :status', { status: filters.status });
    }
    const [twins, total] = await qb
      .orderBy('t.created_at', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();
    return {
      twins,
      total,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.max(Math.ceil(total / filters.limit), 1),
    };
  }

  async createTwin(actor: any, body: {
    twin_id: string;
    twin_name: string;
    twin_type: string;
    physical_entity_id?: string | null;
    physical_entity_name?: string | null;
    properties?: any[];
    sensors?: any[];
    spatial_data?: Record<string, unknown>;
    relationships?: Record<string, unknown>;
    metadata?: Record<string, unknown>;
  }) {
    const orgId = actor.organization_id;
    requireFields(body, ['twin_id', 'twin_name', 'twin_type']);
    const twinId = requireString(body.twin_id, 'twin_id', {
      min: 1,
      max: 200,
    });
    const twinName = requireString(body.twin_name, 'twin_name', {
      min: 1,
      max: 200,
    });
    const twinType = requireEnum(body.twin_type, 'twin_type', TWIN_TYPE);

    const existing = await this.twinRepo.findOne({
      where: { organization_id: orgId, twin_id: twinId },
    });
    if (existing) {
      throw new BadRequestException(
        'A digital twin with this twin_id already exists',
      );
    }

    const saved = await this.twinRepo.save(
      this.twinRepo.create({
        organization_id: orgId,
        twin_id: twinId,
        twin_name: twinName,
        twin_type: twinType,
        status: 'draft',
        physical_entity_id: body.physical_entity_id || null,
        physical_entity_name: body.physical_entity_name || null,
        properties: Array.isArray(body.properties) ? body.properties : [],
        sensors: Array.isArray(body.sensors) ? body.sensors : [],
        spatial_data: body.spatial_data || {},
        simulations: [],
        relationships: body.relationships || {},
        metadata: body.metadata || {},
        last_sync_at: null,
        sync_confidence_score: 0,
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'digital_twin.create',
      resource_type: 'digital_twin',
      resource_id: saved.id,
      metadata: {
        twin_id: saved.twin_id,
        twin_name: saved.twin_name,
        twin_type: saved.twin_type,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'digital_twin.created', {
      twin_id: saved.id,
      twin_id_value: saved.twin_id,
      twin_name: saved.twin_name,
      twin_type: saved.twin_type,
    });

    return saved;
  }

  async getTwin(orgId: string, id: string) {
    const twin = await this.twinRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!twin) throw new NotFoundException('Digital twin not found');
    return twin;
  }

  async syncTwin(
    orgId: string,
    twinId: string,
    actor: any,
  ) {
    const twin = await this.twinRepo.findOne({
      where: { id: twinId, organization_id: orgId },
    });
    if (!twin) throw new NotFoundException('Digital twin not found');

    twin.status = 'syncing';
    twin.version += 1;
    await this.twinRepo.save(twin);

    try {
      twin.status = 'active';
      twin.last_sync_at = new Date().toISOString();
      twin.sync_confidence_score = round2(Math.random() * 20 + 80);
      twin.version += 1;
      const saved = await this.twinRepo.save(twin);

      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actor.id,
        action: 'digital_twin.sync',
        resource_type: 'digital_twin',
        resource_id: saved.id,
        metadata: {
          twin_id: saved.twin_id,
          sync_confidence_score: saved.sync_confidence_score,
        },
      });

      await this.webhooks?.dispatchEvent(orgId, 'digital_twin.synced', {
        twin_id: saved.id,
        twin_id_value: saved.twin_id,
        sync_confidence_score: saved.sync_confidence_score,
      });

      return saved;
    } catch (error) {
      twin.status = 'error';
      twin.version += 1;
      await this.twinRepo.save(twin);
      throw error;
    }
  }

  async runSimulation(
    orgId: string,
    twinId: string,
    actor: any,
    body: {
      name: string;
      simulation_type: string;
      parameters?: Record<string, unknown>;
    },
  ) {
    const twin = await this.twinRepo.findOne({
      where: { id: twinId, organization_id: orgId },
    });
    if (!twin) throw new NotFoundException('Digital twin not found');

    requireFields(body, ['name', 'simulation_type']);

    const simulations = twin.simulations || [];
    const simulation: any = {
      simulation_id: `sim-${Date.now()}`,
      name: body.name,
      type: body.simulation_type,
      status: 'running',
      results: {},
      created_at: new Date().toISOString(),
    };
    simulations.push(simulation);
    twin.simulations = simulations;
    twin.version += 1;
    const saved = await this.twinRepo.save(twin);

    await this.auditService.log({
      organizationId: orgId,
      actor_user_id: actor.id,
      action: 'digital_twin.simulation_run',
      resource_type: 'digital_twin',
      resource_id: saved.id,
      metadata: {
        twin_id: saved.twin_id,
        simulation_id: simulation.simulation_id,
        simulation_type: body.simulation_type,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'digital_twin.simulation_started', {
      twin_id: saved.id,
      simulation_id: simulation.simulation_id,
      simulation_type: body.simulation_type,
    });

    return simulation;
  }

  async listSimulations(orgId: string, twinId: string) {
    const twin = await this.twinRepo.findOne({
      where: { id: twinId, organization_id: orgId },
    });
    if (!twin) throw new NotFoundException('Digital twin not found');
    return twin.simulations || [];
  }

  async getSummary(orgId: string) {
    const twins = await this.twinRepo.find({
      where: { organization_id: orgId },
    });

    const byStatus: Record<string, number> = {};
    const byType: Record<string, number> = {};

    for (const t of twins) {
      byStatus[t.status] = (byStatus[t.status] || 0) + 1;
      byType[t.twin_type] = (byType[t.twin_type] || 0) + 1;
    }

    const totalSimulations = twins.reduce(
      (acc, t) => acc + (t.simulations || []).length,
      0,
    );
    const totalSensors = twins.reduce(
      (acc, t) => acc + (t.sensors || []).length,
      0,
    );

    return {
      total_twins: twins.length,
      active_twins: byStatus['active'] || 0,
      draft_twins: byStatus['draft'] || 0,
      syncing_twins: byStatus['syncing'] || 0,
      error_twins: byStatus['error'] || 0,
      archived_twins: byStatus['archived'] || 0,
      twins_by_status: byStatus,
      twins_by_type: byType,
      total_simulations: totalSimulations,
      total_sensors: totalSensors,
      avg_sync_confidence: twins.length > 0
        ? round2(
            twins.reduce((acc, t) => acc + t.sync_confidence_score, 0) /
              twins.length,
          )
        : 0,
    };
  }

  async archiveTwin(
    orgId: string,
    twinId: string,
    actor: any,
  ) {
    const twin = await this.twinRepo.findOne({
      where: { id: twinId, organization_id: orgId },
    });
    if (!twin) throw new NotFoundException('Digital twin not found');

    twin.status = 'archived';
    twin.version += 1;
    const saved = await this.twinRepo.save(twin);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'digital_twin.archive',
      resource_type: 'digital_twin',
      resource_id: saved.id,
      metadata: {
        twin_id: saved.twin_id,
        twin_name: saved.twin_name,
      },
    });

    return saved;
  }
}
