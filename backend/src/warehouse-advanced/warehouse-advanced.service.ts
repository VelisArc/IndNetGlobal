import {
  Injectable,
  Logger,
} from '@nestjs/common';
import { SlottingService } from './services/slotting.service';
import { LaborManagementService } from './services/labor-management.service';
import { WaveOptimizationService } from './services/wave-optimization.service';
import { InventoryOptimizationService } from './services/inventory-optimization.service';

@Injectable()
export class WarehouseAdvancedService {
  private readonly logger = new Logger(WarehouseAdvancedService.name);

  constructor(
    private readonly slottingService: SlottingService,
    private readonly laborManagementService: LaborManagementService,
    private readonly waveOptimizationService: WaveOptimizationService,
    private readonly inventoryOptimizationService: InventoryOptimizationService,
  ) {}

  // ============================================================
  // Slotting Delegation
  // ============================================================

  async createSlottingPlan(input: any, createdBy: string) {
    return this.slottingService.createSlottingPlan(input, createdBy);
  }

  async getSlottingPlan(warehouseId: string, planId: string) {
    return this.slottingService.getSlottingPlan(warehouseId, planId);
  }

  async listSlottingPlans(warehouseId: string, filters: any) {
    return this.slottingService.listSlottingPlans(warehouseId, filters);
  }

  async approveSlottingPlan(warehouseId: string, planId: string, approvedBy: string) {
    return this.slottingService.approveSlottingPlan(warehouseId, planId, approvedBy);
  }

  async executeSlottingPlan(warehouseId: string, planId: string, executedBy: string) {
    return this.slottingService.executeSlottingPlan(warehouseId, planId, executedBy);
  }

  async rollbackSlottingPlan(warehouseId: string, planId: string, rolledBackBy: string) {
    return this.slottingService.rollbackSlottingPlan(warehouseId, planId, rolledBackBy);
  }

  // ============================================================
  // Labor Management Delegation
  // ============================================================

  async createShiftSchedule(dto: any) {
    return this.laborManagementService.createShiftSchedule(dto);
  }

  async getShiftSchedule(warehouseId: string, date: Date, zoneId?: string) {
    return this.laborManagementService.getShiftSchedule(warehouseId, date, zoneId);
  }

  async assignEmployeeToShift(warehouseId: string, date: Date, shiftId: string, employeeId: string, employeeProfile: any) {
    return this.laborManagementService.assignEmployeeToShift(warehouseId, date, shiftId, employeeId, employeeProfile);
  }

  async assignTask(dto: any) {
    return this.laborManagementService.assignTask(dto);
  }

  async updateTaskStatus(warehouseId: string, employeeId: string, taskId: string, status: any, actualDurationMinutes?: number) {
    return this.laborManagementService.updateTaskStatus(warehouseId, employeeId, taskId, status, actualDurationMinutes);
  }

  async getEmployeeTasks(warehouseId: string, employeeId: string, date?: Date) {
    return this.laborManagementService.getEmployeeTasks(warehouseId, employeeId, date);
  }

  async clockIn(dto: any) {
    return this.laborManagementService.clockIn(dto);
  }

  async clockOut(warehouseId: string, employeeId: string, breakMinutes?: number) {
    return this.laborManagementService.clockOut(warehouseId, employeeId, breakMinutes);
  }

  async getEmployeePerformance(warehouseId: string, employeeId: string, from: Date, to: Date) {
    return this.laborManagementService.getEmployeePerformance(warehouseId, employeeId, from, to);
  }

  async getWarehousePerformance(warehouseId: string, from: Date, to: Date, zoneId?: string) {
    return this.laborManagementService.getWarehousePerformance(warehouseId, from, to, zoneId);
  }

  async getLaborStandards(warehouseId: string) {
    return this.laborManagementService.getLaborStandards(warehouseId);
  }

  // ============================================================
  // Wave Optimization Delegation
  // ============================================================

  async optimizeWaves(input: any) {
    return this.waveOptimizationService.optimizeWaves(input);
  }

  async createWavesFromOptimization(warehouseId: string, optimizationResult: any, createdBy: string) {
    return this.waveOptimizationService.createWavesFromOptimization(warehouseId, optimizationResult, createdBy);
  }

  async releaseWave(warehouseId: string, waveId: string, releasedBy: string) {
    return this.waveOptimizationService.releaseWave(warehouseId, waveId, releasedBy);
  }

  async getWaveProgress(warehouseId: string, waveId: string) {
    return this.waveOptimizationService.getWaveProgress(warehouseId, waveId);
  }

  async reoptimizeWave(warehouseId: string, waveId: string, reason: string) {
    return this.waveOptimizationService.reoptimizeWave(warehouseId, waveId, reason);
  }

  // ============================================================
  // Inventory Optimization Delegation
  // ============================================================

  async runOptimization(warehouseId: string, types: any[], analysisPeriodDays?: number) {
    return this.inventoryOptimizationService.runOptimization(warehouseId, types, analysisPeriodDays);
  }

  async getReplenishmentRules(warehouseId: string) {
    return this.inventoryOptimizationService.getReplenishmentRules(warehouseId);
  }

  async generateReplenishmentTasks(warehouseId: string) {
    return this.inventoryOptimizationService.generateReplenishmentTasks(warehouseId);
  }

  async generateRebalancingPlan(warehouseId: string) {
    return this.inventoryOptimizationService.generateRebalancingPlan(warehouseId);
  }

  async identifyDeadStock(warehouseId: string, noMovementDays?: number) {
    return this.inventoryOptimizationService.identifyDeadStock(warehouseId, noMovementDays);
  }

  async identifyExpiringStock(warehouseId: string, warningDays?: number) {
    return this.inventoryOptimizationService.identifyExpiringStock(warehouseId, warningDays);
  }

  // ============================================================
  // Health Check
  // ============================================================

  async healthCheck() {
    return {
      status: 'ok',
      module: 'warehouse-advanced',
      timestamp: new Date().toISOString(),
      services: {
        slotting: 'available',
        labor_management: 'available',
        wave_optimization: 'available',
        inventory_optimization: 'available',
      },
    };
  }
}