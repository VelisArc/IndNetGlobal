import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { randomBytes } from 'crypto';

import {
  WaveEntity,
  WaveTaskEntity,
  WavePriority,
  WaveStatus,
  WaveType,
} from '../entities/wave.entity';
import {
  WarehouseEntity,
} from '../../wms/entities/warehouse.entity';

export enum WaveOptimizationObjective {
  MINIMIZE_WAVES = 'minimize_waves',
  MINIMIZE_TRAVEL = 'minimize_travel',
  BALANCE_WORKLOAD = 'balance_workload',
  MINIMIZE_LATENCY = 'minimize_latency',
  MAXIMIZE_THROUGHPUT = 'maximize_throughput',
  MINIMIZE_CUTOFF_RISK = 'minimize_cutoff_risk',
}

export interface WaveOptimizationInput {
  warehouseId: string;
  orders: Array<{
    orderId: string;
    priority: number;
    cutoffTime: Date;
    lines: Array<{
      skuId: string;
      quantity: number;
      locationId?: string;
      zoneId?: string;
    }>;
  }>;
  objectives: WaveOptimizationObjective[];
  constraints: {
    maxWaves?: number;
    maxLinesPerWave?: number;
    maxItemsPerWave?: number;
    maxWeightPerWave?: number;
    maxVolumePerWave?: number;
    maxTravelDistancePerWave?: number;
    maxDurationMinutes?: number;
    zoneCompatibility?: Record<string, string[]>;
    skuSegregation?: string[][];
    cutoffBufferMinutes?: number;
  };
  resources: {
    pickersAvailable: number;
    packersAvailable: number;
    equipmentAvailable: Record<string, number>;
  };
}

export interface OptimizedWave {
  waveId: string;
  name: string;
  priority: number;
  estimatedStartTime: Date;
  estimatedEndTime: Date;
  orders: string[];
  totalLines: number;
  totalItems: number;
  estimatedWeight: number;
  estimatedVolume: number;
  estimatedTravelDistance: number;
  estimatedDurationMinutes: number;
  assignedPickers: number;
  assignedPackers: number;
  cutoffRisk: 'low' | 'medium' | 'high';
  tasks: Array<{
    taskId: string;
    type: 'pick' | 'pack' | 'replenish' | 'stage';
    skuId?: string;
    orderId?: string;
    quantity: number;
    fromLocationId?: string;
    toLocationId?: string;
    assignedTo?: string;
    estimatedDurationMinutes: number;
    dependencies: string[];
  }>;
}

export interface WaveOptimizationResult {
  waves: OptimizedWave[];
  unassignedOrders: string[];
  metrics: {
    totalWaves: number;
    totalTravelDistance: number;
    avgWorkloadBalance: number;
    cutoffComplianceRate: number;
    resourceUtilization: number;
  };
  warnings: string[];
}

@Injectable()
export class WaveOptimizationService {
  private readonly logger = new Logger(WaveOptimizationService.name);

  constructor(
    @InjectRepository(WaveEntity)
    private readonly waveRepo: Repository<WaveEntity>,
    @InjectRepository(WaveTaskEntity)
    private readonly waveTaskRepo: Repository<WaveTaskEntity>,
    @InjectRepository(WarehouseEntity)
    private readonly warehouseRepo: Repository<WarehouseEntity>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async optimizeWaves(input: WaveOptimizationInput): Promise<WaveOptimizationResult> {
    const warehouse = await this.warehouseRepo.findOne({ where: { id: input.warehouseId } });
    if (!warehouse) throw new NotFoundException('Warehouse not found');

    this.logger.log(`Optimizing waves for ${input.orders.length} orders with objectives: ${input.objectives.join(', ')}`);

    // Validate inputs
    this.validateInput(input);

    // Run optimization algorithm
    const result = await this.runOptimizationAlgorithm(input);

    this.eventEmitter.emit('warehouse.waves.optimized', {
      warehouseId: input.warehouseId,
      waveCount: result.waves.length,
      unassigned: result.unassignedOrders.length,
    });

    return result;
  }

  async createWavesFromOptimization(
    warehouseId: string,
    optimizationResult: WaveOptimizationResult,
    createdBy: string,
  ): Promise<WaveEntity[]> {
    const warehouse = await this.warehouseRepo.findOne({ where: { id: warehouseId } });
    if (!warehouse) throw new NotFoundException('Warehouse not found');
    const waves: WaveEntity[] = [];

    for (const optWave of optimizationResult.waves) {
      const wave = this.waveRepo.create({
        wave_number: `W-${Date.now()}-${randomBytes(3).toString('hex').toUpperCase()}`,
        warehouse_id: warehouseId,
        name: optWave.name,
        wave_type: WaveType.OUTBOUND,
        status: WaveStatus.PLANNED,
        priority: this.mapWavePriority(optWave.priority),
        planned_start_date: optWave.estimatedStartTime,
        planned_end_date: optWave.estimatedEndTime,
        total_orders: optWave.orders.length,
        total_lines: optWave.totalLines,
        total_quantity: optWave.totalItems,
        total_weight: optWave.estimatedWeight,
        total_volume: optWave.estimatedVolume,
        created_by_id: createdBy,
        organization_id: warehouse.organization_id,
        metadata: {
          optimizationMetrics: optWave,
          orders: optWave.orders,
        },
      });

      const savedWave = await this.waveRepo.save(wave);

      // Create wave tasks
      for (const task of optWave.tasks) {
        const waveTask = this.waveTaskRepo.create({
          wave_id: savedWave.id,
          task_type: task.type.toUpperCase(),
          name: `${task.type.toUpperCase()} ${task.skuId || task.orderId || task.taskId}`,
          quantity: task.quantity,
          location_id: task.fromLocationId,
          to_location_id: task.toLocationId,
          product_id: task.skuId,
          assigned_to_id: task.assignedTo,
          estimated_duration_minutes: task.estimatedDurationMinutes,
          instructions: { dependencies: task.dependencies },
          metadata: { taskId: task.taskId, orderId: task.orderId, taskType: task.type },
          status: 'PENDING',
          sequence: optWave.tasks.indexOf(task),
          organization_id: warehouse.organization_id,
        });
        await this.waveTaskRepo.save(waveTask);
      }

      waves.push(savedWave);
    }

    this.eventEmitter.emit('warehouse.waves.created_from_optimization', {
      warehouseId,
      waveCount: waves.length
    });

    return waves;
  }

  async releaseWave(warehouseId: string, waveId: string, releasedBy: string): Promise<WaveEntity> {
    const wave = await this.waveRepo.findOne({
      where: { id: waveId, warehouse_id: warehouseId },
      relations: ['tasks'],
    });

    if (!wave) throw new NotFoundException('Wave not found');
    if (wave.status !== WaveStatus.PLANNED) throw new BadRequestException('Wave is not in planned state');

    wave.status = WaveStatus.RELEASED;
    wave.released_by_id = releasedBy;

    // Update task statuses
    for (const task of wave.tasks) {
      if (task.status === 'PENDING') {
        task.status = 'ASSIGNED';
      }
    }

    const saved = await this.waveRepo.save(wave);
    this.eventEmitter.emit('warehouse.wave.released', { wave: saved });
    return saved;
  }

  async getWaveProgress(warehouseId: string, waveId: string): Promise<{
    wave: WaveEntity;
    progress: {
      totalTasks: number;
      completedTasks: number;
      inProgressTasks: number;
      pendingTasks: number;
      percentComplete: number;
      estimatedRemainingMinutes: number;
    };
    tasks: WaveTaskEntity[];
  }> {
    const wave = await this.waveRepo.findOne({
      where: { id: waveId, warehouse_id: warehouseId },
      relations: ['tasks'],
    });

    if (!wave) throw new NotFoundException('Wave not found');

    const tasks = wave.tasks || [];
    const totalTasks = tasks.length;
    const completedTasks = tasks.filter(t => t.status === 'COMPLETED').length;
    const inProgressTasks = tasks.filter(t => t.status === 'IN_PROGRESS').length;
    const pendingTasks = tasks.filter(t => t.status === 'PENDING' || t.status === 'ASSIGNED').length;

    const percentComplete = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;

    const remainingMinutes = tasks
      .filter(t => t.status !== 'COMPLETED')
      .reduce((sum, t) => sum + (t.estimated_duration_minutes || 0), 0);

    return {
      wave,
      progress: {
        totalTasks,
        completedTasks,
        inProgressTasks,
        pendingTasks,
        percentComplete,
        estimatedRemainingMinutes: remainingMinutes,
      },
      tasks,
    };
  }

  async reoptimizeWave(warehouseId: string, waveId: string, reason: string): Promise<WaveOptimizationResult> {
    const wave = await this.waveRepo.findOne({
      where: { id: waveId, warehouse_id: warehouseId },
      relations: ['tasks'],
    });

    if (!wave) throw new NotFoundException('Wave not found');

    // Get remaining work
    const remainingTasks = (wave.tasks || []).filter(t => t.status !== 'COMPLETED');
    const groupedOrders = new Map<string, WaveOptimizationInput['orders'][number]>();
    const fallbackOrderId = `wave-${waveId}`;
    for (const task of remainingTasks) {
      const orderId = String(task.metadata?.orderId || fallbackOrderId);
      let order = groupedOrders.get(orderId);
      if (!order) {
        order = {
          orderId,
          priority: Number(task.metadata?.priority || 0),
          cutoffTime: wave.planned_end_date || new Date(Date.now() + 2 * 60 * 60 * 1000),
          lines: [],
        };
        groupedOrders.set(orderId, order);
      }
      if (task.product_id) {
        order.lines.push({
          skuId: task.product_id,
          quantity: Number(task.quantity || 0),
          locationId: task.location_id || undefined,
        });
      }
    }
    const orderInputs = Array.from(groupedOrders.values()).filter((order) => order.lines.length > 0);
    if (orderInputs.length === 0) {
      return {
        waves: [],
        unassignedOrders: [],
        metrics: { totalWaves: 0, totalTravelDistance: 0, avgWorkloadBalance: 0, cutoffComplianceRate: 0, resourceUtilization: 0 },
        warnings: [`No remaining pick lines to re-optimize (${reason})`],
      };
    }

    const optimizationMetrics = wave.metadata?.optimizationMetrics || {};
    const input: WaveOptimizationInput = {
      warehouseId,
      orders: orderInputs,
      objectives: [WaveOptimizationObjective.MINIMIZE_LATENCY, WaveOptimizationObjective.BALANCE_WORKLOAD],
      constraints: {
        maxDurationMinutes: 120,
        cutoffBufferMinutes: 30,
      },
      resources: {
        pickersAvailable: Math.max(1, Number(optimizationMetrics.assignedPickers || 1)),
        packersAvailable: Math.max(1, Number(optimizationMetrics.assignedPackers || 1)),
        equipmentAvailable: {},
      },
    };

    return this.optimizeWaves(input);
  }

  private validateInput(input: WaveOptimizationInput): void {
    if (!input.orders.length) throw new BadRequestException('At least one order required');
    if (!input.objectives.length) throw new BadRequestException('At least one objective required');
    if (input.resources.pickersAvailable <= 0) throw new BadRequestException('At least one picker required');
  }

  private async runOptimizationAlgorithm(input: WaveOptimizationInput): Promise<WaveOptimizationResult> {
    // This is a simplified heuristic algorithm
    // In production, would use OR-Tools, Gurobi, or ML-based optimization

    const waves: OptimizedWave[] = [];
    const unassignedOrders: string[] = [];
    const warnings: string[] = [];

    // Sort orders by priority and cutoff
    const sortedOrders = [...input.orders].sort((a, b) => {
      if (a.priority !== b.priority) return b.priority - a.priority;
      return a.cutoffTime.getTime() - b.cutoffTime.getTime();
    });

    let currentWaveNumber = 1;
    let currentWaveOrders: typeof sortedOrders = [];
    let currentWaveLines = 0;
    let currentWaveItems = 0;

    for (const order of sortedOrders) {
      const orderLines = order.lines.length;
      const orderItems = order.lines.reduce((sum, l) => sum + l.quantity, 0);

      // Check if adding this order exceeds constraints
      const wouldExceedLines = input.constraints.maxLinesPerWave &&
        currentWaveLines + orderLines > input.constraints.maxLinesPerWave;
      const wouldExceedItems = input.constraints.maxItemsPerWave &&
        currentWaveItems + orderItems > input.constraints.maxItemsPerWave;
      const wouldExceedOrders = input.constraints.maxWaves &&
        waves.length >= input.constraints.maxWaves;

      if ((wouldExceedLines || wouldExceedItems) && currentWaveOrders.length > 0) {
        // Finalize current wave
        waves.push(await this.finalizeWave(
          currentWaveNumber++,
          currentWaveOrders,
          input,
        ));
        currentWaveOrders = [];
        currentWaveLines = 0;
        currentWaveItems = 0;
      }

      if (wouldExceedOrders) {
        unassignedOrders.push(order.orderId);
        warnings.push(`Order ${order.orderId} unassigned: max waves reached`);
        continue;
      }

      currentWaveOrders.push(order);
      currentWaveLines += orderLines;
      currentWaveItems += orderItems;
    }

    // Finalize last wave
    if (currentWaveOrders.length > 0) {
      waves.push(await this.finalizeWave(currentWaveNumber, currentWaveOrders, input));
    }

    // Calculate metrics
    const metrics = this.calculateWaveMetrics(waves, input.orders.length);

    return { waves, unassignedOrders, metrics, warnings };
  }

  private async finalizeWave(
    waveNumber: number,
    orders: typeof input.orders,
    input: WaveOptimizationInput,
  ): Promise<OptimizedWave> {
    const totalLines = orders.reduce((sum, o) => sum + o.lines.length, 0);
    const totalItems = orders.reduce((sum, o) => sum + o.lines.reduce((s, l) => s + l.quantity, 0), 0);

    // Estimate travel distance (simplified)
    const estimatedTravelDistance = totalLines * 15; // 15 meters per line average

    // Estimate duration
    const pickRate = 100; // lines per hour per picker
    const estimatedDurationMinutes = Math.ceil((totalLines / pickRate) * 60 / Math.max(1, input.resources.pickersAvailable));

    // Cutoff risk
    const now = new Date();
    const earliestCutoff = orders.reduce((earliest, o) =>
      o.cutoffTime < earliest ? o.cutoffTime : earliest,
      orders[0].cutoffTime);
    const timeToCutoff = (earliestCutoff.getTime() - now.getTime()) / 60000;
    const cutoffBuffer = input.constraints.cutoffBufferMinutes || 30;

    let cutoffRisk: 'low' | 'medium' | 'high' = 'low';
    if (timeToCutoff < estimatedDurationMinutes + cutoffBuffer) cutoffRisk = 'high';
    else if (timeToCutoff < estimatedDurationMinutes + cutoffBuffer * 2) cutoffRisk = 'medium';

    return {
      waveId: `wave_${Date.now()}_${waveNumber}`,
      name: `Wave ${waveNumber} - ${orders.length} orders`,
      priority: Math.max(...orders.map(o => o.priority)),
      estimatedStartTime: now,
      estimatedEndTime: new Date(now.getTime() + estimatedDurationMinutes * 60000),
      orders: orders.map(o => o.orderId),
      totalLines,
      totalItems,
      estimatedWeight: 0,
      estimatedVolume: 0,
      estimatedTravelDistance,
      estimatedDurationMinutes,
      assignedPickers: Math.min(input.resources.pickersAvailable, Math.ceil(totalLines / 50)),
      assignedPackers: Math.min(input.resources.packersAvailable, Math.ceil(orders.length / 10)),
      cutoffRisk,
      tasks: this.generateWaveTasks(orders),
    };
  }

  private generateWaveTasks(orders: WaveOptimizationInput['orders']): OptimizedWave['tasks'] {
    const tasks: OptimizedWave['tasks'] = [];
    let taskSequence = 0;

    for (const order of orders) {
      for (const line of order.lines) {
        tasks.push({
          taskId: `task_${Date.now()}_${taskSequence++}`,
          orderId: order.orderId,
          type: 'pick',
          skuId: line.skuId,
          quantity: line.quantity,
          fromLocationId: line.locationId,
          toLocationId: undefined,
          estimatedDurationMinutes: 2,
          dependencies: [],
        });
      }

      // Add pack task
      tasks.push({
        taskId: `task_${Date.now()}_${taskSequence++}`,
        orderId: order.orderId,
        type: 'pack',
        quantity: order.lines.reduce((sum, l) => sum + l.quantity, 0),
        estimatedDurationMinutes: 5,
        dependencies: tasks.filter(t => t.type === 'pick' && t.orderId === order.orderId).map(t => t.taskId),
      });
    }

    return tasks;
  }

  private calculateWaveMetrics(waves: OptimizedWave[], totalOrders: number): WaveOptimizationResult['metrics'] {
    const totalTravelDistance = waves.reduce((sum, w) => sum + w.estimatedTravelDistance, 0);
    const avgWorkloadBalance = waves.length > 0
      ? 100 - (Math.max(...waves.map(w => w.totalLines)) - Math.min(...waves.map(w => w.totalLines))) / Math.max(...waves.map(w => w.totalLines)) * 100
      : 100;
    const cutoffComplianceRate = waves.filter(w => w.cutoffRisk === 'low').length / Math.max(1, waves.length) * 100;
    const resourceUtilization = waves.length > 0
      ? waves.reduce((sum, w) => sum + (w.assignedPickers / 10), 0) / waves.length * 100 // Simplified
      : 0;

    return {
      totalWaves: waves.length,
      totalTravelDistance,
      avgWorkloadBalance,
      cutoffComplianceRate,
      resourceUtilization,
    };
  }

  private mapWavePriority(priority: number): WavePriority {
    if (priority >= 90) return WavePriority.URGENT;
    if (priority >= 70) return WavePriority.HIGH;
    if (priority >= 40) return WavePriority.NORMAL;
    return WavePriority.LOW;
  }
}
