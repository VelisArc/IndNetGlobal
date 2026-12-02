import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';

import { CashFlowOptimizationService } from '../services/cash-flow-optimization.service';
import { AuthGuard } from '../../guards/auth.guard';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { RequirePermissions } from '../../guards/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Cash Flow Optimization')
@ApiBearerAuth()
@Controller('api/v1/private/cash-flow-optimization')
@UseGuards(AuthGuard, PermissionsGuard)
export class CashFlowOptimizationController {
  constructor(private readonly cashFlowService: CashFlowOptimizationService) {}

  // ==================== CASH FLOW FORECASTING ====================

  @Post('forecasts/generate')
  @RequirePermissions('cash_flow:write')
  @ApiOperation({ summary: 'Generate cash flow forecasts' })
  @ApiResponse({ status: 200, description: 'Cash flow forecasts generated' })
  @ApiQuery({ name: 'horizonDays', required: true, type: Number, example: 90 })
  @ApiQuery({ name: 'forecastType', required: true, enum: ['daily', 'weekly', 'monthly', 'quarterly'] })
  async generateCashFlowForecast(
    @CurrentUser() user: User,
    @Query('horizonDays') horizonDays: number,
    @Query('forecastType') forecastType: 'daily' | 'weekly' | 'monthly' | 'quarterly',
  ): Promise<any[]> {
    return this.cashFlowService.generateCashFlowForecast(user.organization_id, user.id, {
      horizon_days: horizonDays,
      forecastType,
    });
  }

  @Get('forecasts')
  @RequirePermissions('cash_flow:read')
  @ApiOperation({ summary: 'Get cash flow forecasts' })
  @ApiResponse({ status: 200, description: 'Cash flow forecasts' })
  @ApiQuery({ name: 'forecastType', required: false, enum: ['daily', 'weekly', 'monthly', 'quarterly'] })
  @ApiQuery({ name: 'days', required: false, type: Number, example: 30 })
  async getCashFlowForecasts(
    @CurrentUser() user: User,
    @Query('forecastType') forecastType?: string,
    @Query('days') days?: number,
  ): Promise<any[]> {
    return this.cashFlowService.getCashFlowForecasts(user.organization_id, forecastType, days);
  }

  // ==================== WORKING CAPITAL ====================

  @Post('working-capital/analyze')
  @RequirePermissions('cash_flow:write')
  @ApiOperation({ summary: 'Analyze working capital' })
  @ApiResponse({ status: 200, description: 'Working capital analysis' })
  @ApiQuery({ name: 'period', required: true, enum: ['monthly', 'quarterly', 'annual'] })
  async analyzeWorkingCapital(
    @CurrentUser() user: User,
    @Query('period') period: 'monthly' | 'quarterly' | 'annual',
  ): Promise<any> {
    return this.cashFlowService.analyzeWorkingCapital(user.organization_id, user.id, { period });
  }

  @Get('working-capital/history')
  @RequirePermissions('cash_flow:read')
  @ApiOperation({ summary: 'Get working capital history' })
  @ApiResponse({ status: 200, description: 'Working capital history' })
  @ApiQuery({ name: 'months', required: false, type: Number, example: 12 })
  async getWorkingCapitalHistory(
    @CurrentUser() user: User,
    @Query('months') months?: number,
  ): Promise<any[]> {
    return this.cashFlowService.getWorkingCapitalHistory(user.organization_id, months);
  }

  // ==================== PAYMENT SCHEDULING ====================

  @Post('payment-schedule/optimize')
  @RequirePermissions('cash_flow:write')
  @ApiOperation({ summary: 'Optimize payment schedule' })
  @ApiResponse({ status: 200, description: 'Optimized payment schedules' })
  @ApiQuery({ name: 'optimizationGoal', required: true, enum: ['maximize_dpo', 'capture_discounts', 'smooth_cashflow', 'balance'] })
  @ApiQuery({ name: 'supplierIds', required: false, type: [String] })
  @ApiQuery({ name: 'invoiceIds', required: false, type: [String] })
  async optimizePaymentSchedule(
    @CurrentUser() user: User,
    @Query('optimizationGoal') optimizationGoal: 'maximize_dpo' | 'capture_discounts' | 'smooth_cashflow' | 'balance',
    @Query('supplierIds') supplierIds?: string[],
    @Query('invoiceIds') invoiceIds?: string[],
  ): Promise<any[]> {
    return this.cashFlowService.optimizePaymentSchedule(user.organization_id, user.id, {
      supplierIds: supplierIds?.flatMap((value) => value.split(',')).map((value) => value.trim()).filter(Boolean),
      invoiceIds: invoiceIds?.flatMap((value) => value.split(',')).map((value) => value.trim()).filter(Boolean),
      optimizationGoal,
    });
  }

  @Get('payment-schedule')
  @RequirePermissions('cash_flow:read')
  @ApiOperation({ summary: 'Get payment schedule' })
  @ApiResponse({ status: 200, description: 'Payment schedules' })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  async getPaymentSchedule(
    @CurrentUser() user: User,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ): Promise<any[]> {
    return this.cashFlowService.getPaymentSchedule(
      user.organization_id,
      startDate ? new Date(startDate) : undefined,
      endDate ? new Date(endDate) : undefined,
    );
  }

  @Patch('payment-schedule/:scheduleId/execute')
  @RequirePermissions('cash_flow:write')
  @ApiOperation({ summary: 'Execute payment schedule' })
  @ApiResponse({ status: 200, description: 'Payment executed' })
  @ApiParam({ name: 'scheduleId', description: 'Payment schedule ID' })
  async executePaymentSchedule(
    @CurrentUser() user: User,
    @Param('scheduleId', ParseUUIDPipe) scheduleId: string,
    @Body() paymentDetails: any,
  ): Promise<any> {
    return this.cashFlowService.executePaymentSchedule(scheduleId, user.organization_id, user.id, paymentDetails);
  }

  // ==================== CASH POSITION ====================

  @Post('cash-position')
  @RequirePermissions('cash_flow:write')
  @ApiOperation({ summary: 'Update cash position' })
  @ApiResponse({ status: 200, description: 'Cash position updated' })
  async updateCashPosition(
    @CurrentUser() user: User,
    @Body() data: any,
  ): Promise<any> {
    return this.cashFlowService.updateCashPosition(user.organization_id, data);
  }

  @Get('cash-position')
  @RequirePermissions('cash_flow:read')
  @ApiOperation({ summary: 'Get cash position' })
  @ApiResponse({ status: 200, description: 'Cash positions' })
  @ApiQuery({ name: 'date', required: false, type: String })
  async getCashPosition(
    @CurrentUser() user: User,
    @Query('date') date?: string,
  ): Promise<any[]> {
    return this.cashFlowService.getCashPosition(user.organization_id, date ? new Date(date) : undefined);
  }

  @Get('cash-position/consolidated')
  @RequirePermissions('cash_flow:read')
  @ApiOperation({ summary: 'Get consolidated cash position' })
  @ApiResponse({ status: 200, description: 'Consolidated cash position' })
  async getConsolidatedCashPosition(
    @CurrentUser() user: User,
  ): Promise<any> {
    return this.cashFlowService.getConsolidatedCashPosition(user.organization_id);
  }

  // ==================== FINANCING OPTIMIZATION ====================

  @Post('financing/analyze')
  @RequirePermissions('cash_flow:write')
  @ApiOperation({ summary: 'Analyze financing optimization' })
  @ApiResponse({ status: 200, description: 'Financing optimization analysis' })
  async analyzeFinancingOptimization(
    @CurrentUser() user: User,
  ): Promise<any> {
    return this.cashFlowService.analyzeFinancingOptimization(user.organization_id, user.id);
  }

  // ==================== CASH FLOW SCENARIOS ====================

  @Post('scenarios')
  @RequirePermissions('cash_flow:write')
  @ApiOperation({ summary: 'Create cash flow scenario' })
  @ApiResponse({ status: 201, description: 'Cash flow scenario created' })
  async createCashFlowScenario(
    @CurrentUser() user: User,
    @Body() data: {
      scenarioName: string;
      description?: string;
      scenarioType: 'base' | 'optimistic' | 'pessimistic' | 'stress_test' | 'custom';
      assumptions: any;
    },
  ): Promise<any> {
    return this.cashFlowService.createCashFlowScenario(user.organization_id, user.id, data);
  }

  @Get('scenarios')
  @RequirePermissions('cash_flow:read')
  @ApiOperation({ summary: 'Get cash flow scenarios' })
  @ApiResponse({ status: 200, description: 'Cash flow scenarios' })
  async getCashFlowScenarios(
    @CurrentUser() user: User,
  ): Promise<any[]> {
    return this.cashFlowService.getCashFlowScenarios(user.organization_id);
  }

  @Post('scenarios/compare')
  @RequirePermissions('cash_flow:read')
  @ApiOperation({ summary: 'Compare cash flow scenarios' })
  @ApiResponse({ status: 200, description: 'Scenario comparison' })
  async compareScenarios(
    @CurrentUser() user: User,
    @Body() data: { scenarioIds: string[] },
  ): Promise<any> {
    return this.cashFlowService.compareScenarios(user.organization_id, data.scenarioIds);
  }
}

export * from './cash-flow-optimization.controller';
