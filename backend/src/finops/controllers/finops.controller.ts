import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';

import { FinopsService } from '../services/finops.service';
import { CostCategory, AllocationMethod } from '../entities/cost-allocation.entity';
import { BudgetPeriod, BudgetStatus, AlertThreshold } from '../entities/budget.entity';

@ApiTags('finops')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/v1/finops')
export class FinopsController {
  constructor(private readonly finopsService: FinopsService) {}

  // ==================== COST ALLOCATION ENDPOINTS ====================

  @Post('cost-allocations')
  @ApiOperation({ summary: 'Create a new cost allocation' })
  @ApiResponse({ status: 201, description: 'Cost allocation created successfully' })
  async createCostAllocation(
    @Request() req: any,
    @Body() dto: {
      name: string;
      description?: string;
      category: CostCategory;
      amount: number;
      currency?: string;
      periodStart: string;
      periodEnd: string;
      allocationMethod?: AllocationMethod;
      allocationRules?: Record<string, any>;
      tags?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ) {
    return this.finopsService.createCostAllocation(req.user.organization_id, req.user.id, {
      ...dto,
      periodStart: new Date(dto.periodStart),
      periodEnd: new Date(dto.periodEnd),
    });
  }

  @Get('cost-allocations')
  @ApiOperation({ summary: 'List cost allocations' })
  @ApiResponse({ status: 200, description: 'List of cost allocations' })
  async getCostAllocations(
    @Request() req: any,
    @Query() query: {
      category?: CostCategory;
      periodStart?: string;
      periodEnd?: string;
      search?: string;
      page?: number;
      limit?: number;
      sortBy?: string;
      sortOrder?: 'ASC' | 'DESC';
    },
  ) {
    return this.finopsService.getCostAllocations(req.user.organization_id, {
      ...query,
      periodStart: query.periodStart ? new Date(query.periodStart) : undefined,
      periodEnd: query.periodEnd ? new Date(query.periodEnd) : undefined,
    });
  }

  @Get('cost-allocations/summary')
  @ApiOperation({ summary: 'Get cost summary' })
  @ApiResponse({ status: 200, description: 'Cost summary' })
  async getCostSummary(
    @Request() req: any,
    @Query('periodStart') periodStart: string,
    @Query('periodEnd') periodEnd: string,
  ) {
    return this.finopsService.getCostSummary(
      req.user.organization_id,
      new Date(periodStart),
      new Date(periodEnd),
    );
  }

  // ==================== BUDGET ENDPOINTS ====================

  @Post('budgets')
  @ApiOperation({ summary: 'Create a new budget' })
  @ApiResponse({ status: 201, description: 'Budget created successfully' })
  async createBudget(
    @Request() req: any,
    @Body() dto: {
      name: string;
      description?: string;
      amount: number;
      currency?: string;
      periodStart: string;
      periodEnd: string;
      period?: BudgetPeriod;
      filters?: Record<string, any>;
      alertThresholds?: AlertThreshold[];
      metadata?: Record<string, any>;
    },
  ) {
    return this.finopsService.createBudget(req.user.organization_id, req.user.id, {
      ...dto,
      periodStart: new Date(dto.periodStart),
      periodEnd: new Date(dto.periodEnd),
    });
  }

  @Post('budgets/:id/activate')
  @ApiOperation({ summary: 'Activate budget' })
  @ApiResponse({ status: 200, description: 'Budget activated' })
  async activateBudget(
    @Request() req: any,
    @Param('id') id: string,
  ) {
    return this.finopsService.activateBudget(req.user.organization_id, req.user.id, id);
  }

  @Get('budgets')
  @ApiOperation({ summary: 'List budgets' })
  @ApiResponse({ status: 200, description: 'List of budgets' })
  async getBudgets(
    @Request() req: any,
    @Query() query: {
      status?: BudgetStatus;
      period?: BudgetPeriod;
      search?: string;
      page?: number;
      limit?: number;
      sortBy?: string;
      sortOrder?: 'ASC' | 'DESC';
    },
  ) {
    return this.finopsService.getBudgets(req.user.organization_id, query);
  }
}
