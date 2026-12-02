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
import { WarehouseRobot } from './entities/warehouse-robot.entity';
import {
  ROBOT_STATUS,
  ROBOT_TYPE,
} from './entities/warehouse-robot.entity';
import {
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';

const round2 = (n: number): number => Math.round(n * 100) / 100;

@Injectable()
export class WarehouseAutomationService {
  private readonly logger = new Logger(WarehouseAutomationService.name);

  constructor(
    @InjectRepository(WarehouseRobot)
    private readonly robotRepo: Repository<WarehouseRobot>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  async listRobots(orgId: string, filters: {
    status?: string;
    robotType?: string;
    warehouseId?: string;
    page: number;
    limit: number;
  }) {
    const qb = this.robotRepo
      .createQueryBuilder('r')
      .where('r.organization_id = :orgId', { orgId });
    if (filters.status) {
      qb.andWhere('r.status = :status', { status: filters.status });
    }
    if (filters.robotType) {
      qb.andWhere('r.robot_type = :robotType', {
        robotType: filters.robotType,
      });
    }
    if (filters.warehouseId) {
      qb.andWhere('r.warehouse_id = :warehouseId', {
        warehouseId: filters.warehouseId,
      });
    }
    const [robots, total] = await qb
      .orderBy('r.created_at', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();
    return {
      robots,
      total,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.max(Math.ceil(total / filters.limit), 1),
    };
  }

  async createRobot(actor: any, body: {
    robot_id: string;
    robot_name: string;
    robot_type: string;
    warehouse_id?: string | null;
    warehouse_name?: string | null;
    current_position?: any;
    capabilities?: Record<string, unknown>;
    metadata?: Record<string, unknown>;
  }) {
    const orgId = actor.organization_id;
    requireFields(body, ['robot_id', 'robot_name', 'robot_type']);
    const robotId = requireString(body.robot_id, 'robot_id', {
      min: 1,
      max: 100,
    });
    const robotName = requireString(body.robot_name, 'robot_name', {
      min: 1,
      max: 200,
    });
    const robotType = requireEnum(body.robot_type, 'robot_type', ROBOT_TYPE);

    const existing = await this.robotRepo.findOne({
      where: { organization_id: orgId, robot_id: robotId },
    });
    if (existing) {
      throw new BadRequestException(
        'A robot with this robot_id already exists',
      );
    }

    const saved = await this.robotRepo.save(
      this.robotRepo.create({
        organization_id: orgId,
        robot_id: robotId,
        robot_name: robotName,
        robot_type: robotType,
        status: 'idle',
        warehouse_id: body.warehouse_id || null,
        warehouse_name: body.warehouse_name || null,
        current_position: body.current_position || {
          x: 0,
          y: 0,
          z: 0,
          zone: 'default',
          timestamp: new Date().toISOString(),
        },
        tasks: [],
        battery_level: 100,
        total_distance_traveled: 0,
        total_tasks_completed: 0,
        total_tasks_failed: 0,
        last_maintenance_date: null,
        next_maintenance_due: null,
        capabilities: body.capabilities || {},
        metadata: body.metadata || {},
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'warehouse.robot_create',
      resource_type: 'warehouse_robot',
      resource_id: saved.id,
      metadata: {
        robot_id: saved.robot_id,
        robot_name: saved.robot_name,
        robot_type: saved.robot_type,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'warehouse.robot_created', {
      robot_id: saved.id,
      robot_id_value: saved.robot_id,
      robot_name: saved.robot_name,
      robot_type: saved.robot_type,
    });

    return saved;
  }

  async getRobot(orgId: string, id: string) {
    const robot = await this.robotRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!robot) throw new NotFoundException('Warehouse robot not found');
    return robot;
  }

  async assignTask(
    orgId: string,
    robotId: string,
    actor: any,
    body: {
      task_type: string;
      source_location?: string | null;
      destination_location?: string | null;
      items?: any[];
    },
  ) {
    const robot = await this.robotRepo.findOne({
      where: { id: robotId, organization_id: orgId },
    });
    if (!robot) throw new NotFoundException('Warehouse robot not found');

    requireFields(body, ['task_type']);

    const tasks = robot.tasks || [];
    const task: any = {
      task_id: `task-${Date.now()}`,
      task_type: body.task_type,
      status: 'pending',
      assigned_at: new Date().toISOString(),
      started_at: null,
      completed_at: null,
      source_location: body.source_location || null,
      destination_location: body.destination_location || null,
      items: Array.isArray(body.items) ? body.items : [],
    };
    tasks.push(task);
    robot.tasks = tasks;
    robot.version += 1;
    const saved = await this.robotRepo.save(robot);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'warehouse.task_assign',
      resource_type: 'warehouse_robot',
      resource_id: saved.id,
      metadata: {
        robot_id: saved.robot_id,
        task_id: task.task_id,
        task_type: body.task_type,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'warehouse.task_assigned', {
      robot_id: saved.id,
      task_id: task.task_id,
      task_type: body.task_type,
    });

    return task;
  }

  async updatePosition(
    orgId: string,
    robotId: string,
    actor: any,
    body: {
      x: number;
      y: number;
      z: number;
      zone: string;
      timestamp: string;
    },
  ) {
    const robot = await this.robotRepo.findOne({
      where: { id: robotId, organization_id: orgId },
    });
    if (!robot) throw new NotFoundException('Warehouse robot not found');

    requireFields(body, ['x', 'y', 'z', 'zone', 'timestamp']);

    const newPosition = {
      x: requireNumber(body.x, 'x'),
      y: requireNumber(body.y, 'y'),
      z: requireNumber(body.z, 'z'),
      zone: requireString(body.zone, 'zone', { min: 1, max: 100 }),
      timestamp: body.timestamp,
    };

    robot.current_position = newPosition;
    robot.status = 'active';
    robot.version += 1;
    const saved = await this.robotRepo.save(robot);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'warehouse.robot_position_update',
      resource_type: 'warehouse_robot',
      resource_id: saved.id,
      metadata: {
        robot_id: saved.robot_id,
        position: newPosition,
      },
    });

    return saved;
  }

  async getSummary(orgId: string) {
    const robots = await this.robotRepo.find({
      where: { organization_id: orgId },
    });

    const byStatus: Record<string, number> = {};
    const byType: Record<string, number> = {};
    const byWarehouse: Record<string, number> = {};
    let totalTasksCompleted = 0;
    let totalTasksFailed = 0;
    let totalDistance = 0;
    let totalBattery = 0;

    for (const r of robots) {
      byStatus[r.status] = (byStatus[r.status] || 0) + 1;
      byType[r.robot_type] = (byType[r.robot_type] || 0) + 1;
      if (r.warehouse_id) {
        byWarehouse[r.warehouse_id] = (byWarehouse[r.warehouse_id] || 0) + 1;
      }
      totalTasksCompleted += r.total_tasks_completed;
      totalTasksFailed += r.total_tasks_failed;
      totalDistance += r.total_distance_traveled;
      totalBattery += r.battery_level;
    }

    return {
      total_robots: robots.length,
      idle_robots: byStatus['idle'] || 0,
      active_robots: byStatus['active'] || 0,
      charging_robots: byStatus['charging'] || 0,
      maintenance_robots: byStatus['maintenance'] || 0,
      error_robots: byStatus['error'] || 0,
      offline_robots: byStatus['offline'] || 0,
      robots_by_status: byStatus,
      robots_by_type: byType,
      robots_by_warehouse: byWarehouse,
      total_tasks_completed: totalTasksCompleted,
      total_tasks_failed: totalTasksFailed,
      total_distance_traveled: round2(totalDistance),
      average_battery_level: robots.length > 0
        ? round2(totalBattery / robots.length)
        : 0,
    };
  }

  async getRobotTasks(orgId: string, robotId: string) {
    const robot = await this.robotRepo.findOne({
      where: { id: robotId, organization_id: orgId },
    });
    if (!robot) throw new NotFoundException('Warehouse robot not found');

    return {
      robot_id: robot.id,
      robot_id_value: robot.robot_id,
      robot_name: robot.robot_name,
      tasks: robot.tasks || [],
      total_tasks: robot.tasks?.length || 0,
      completed_tasks: (robot.tasks || []).filter(
        (t) => t.status === 'completed',
      ).length,
      failed_tasks: (robot.tasks || []).filter(
        (t) => t.status === 'failed',
      ).length,
    };
  }

  async getIdleRobots(orgId: string) {
    const robots = await this.robotRepo.find({
      where: { organization_id: orgId, status: 'idle' },
    });

    return {
      idle_robots: robots.map((r) => ({
        robot_id: r.id,
        robot_id_value: r.robot_id,
        robot_name: r.robot_name,
        robot_type: r.robot_type,
        warehouse_id: r.warehouse_id,
        warehouse_name: r.warehouse_name,
        battery_level: r.battery_level,
        current_position: r.current_position,
      })),
      total_idle: robots.length,
      generated_at: new Date().toISOString(),
    };
  }

  async setMaintenance(
    orgId: string,
    robotId: string,
    actor: any,
    body: { maintenance: boolean },
  ) {
    const robot = await this.robotRepo.findOne({
      where: { id: robotId, organization_id: orgId },
    });
    if (!robot) throw new NotFoundException('Warehouse robot not found');

    robot.status = body.maintenance ? 'maintenance' : 'idle';
    robot.version += 1;
    const saved = await this.robotRepo.save(robot);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'warehouse.robot_maintenance',
      resource_type: 'warehouse_robot',
      resource_id: saved.id,
      metadata: {
        robot_id: saved.robot_id,
        maintenance: body.maintenance,
        new_status: saved.status,
      },
    });

    return saved;
  }

  async archiveRobot(
    orgId: string,
    robotId: string,
    actor: any,
  ) {
    const robot = await this.robotRepo.findOne({
      where: { id: robotId, organization_id: orgId },
    });
    if (!robot) throw new NotFoundException('Warehouse robot not found');

    robot.status = 'offline';
    robot.version += 1;
    const saved = await this.robotRepo.save(robot);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'warehouse.robot_archive',
      resource_type: 'warehouse_robot',
      resource_id: saved.id,
      metadata: {
        robot_id: saved.robot_id,
        robot_name: saved.robot_name,
      },
    });

    return saved;
  }
}
