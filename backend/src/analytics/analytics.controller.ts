import {
  Controller,
  Get,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { AnalyticsService } from './analytics.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

@Controller('api/v1/private/analytics')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('reports')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async getReports(@Query('type') type: string, @Req() req: any) {
    return this.analyticsService.getReports(req.user.organization_id, type);
  }

  @Post('reports/generate')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async generateReport(@Query('type') type: string, @Req() req: any) {
    return this.analyticsService.generateReport(req.user.organization_id, type);
  }

  @Get('procurement')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async getProcurement(@Req() req: any) {
    return this.analyticsService.getProcurementAnalytics(
      req.user.organization_id,
    );
  }

  @Get('suppliers/performance')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async getSupplierPerformance(@Req() req: any) {
    return this.analyticsService.getSupplierPerformance(
      req.user.organization_id,
    );
  }

  @Get('inventory')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async getInventory(@Req() req: any) {
    return this.analyticsService.getInventoryAnalytics(
      req.user.organization_id,
    );
  }

  @Get('financial')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async getFinancial(@Req() req: any) {
    return this.analyticsService.getFinancialAnalytics(
      req.user.organization_id,
    );
  }

  @Get('dashboards')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async getDashboards(@Req() req: any) {
    return this.analyticsService.getKPIs(req.user.organization_id);
  }

  @Get('summary')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async getSummary(@Req() req: any) {
    return this.analyticsService.getSummary(req.user.organization_id);
  }

  @Get('dashboard')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async getDashboard(@Req() req: any, @Query('range') range = 'year') {
    return this.analyticsService.getDashboard(req.user.organization_id, range);
  }

  @Get('cohort')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async getCohort(
    @Req() req: any,
    @Query('period') period: 'monthly' | 'quarterly' = 'monthly',
  ) {
    return this.analyticsService.getCohortAnalysis(
      req.user.organization_id,
      period,
    );
  }

  @Get('funnel')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async getFunnel(@Req() req: any) {
    return this.analyticsService.getFunnelAnalysis(req.user.organization_id);
  }

  @Get('spend-cube')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER)
  async getSpendCube(@Req() req: any, @Query('dimensions') dimensions: string) {
    const dims = (dimensions || 'supplier,category').split(',') as (
      | 'supplier'
      | 'category'
      | 'time'
      | 'department'
      | 'region'
    )[];
    return this.analyticsService.getSpendCube(req.user.organization_id, dims);
  }

  @Get('savings')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER)
  async getSavings(@Req() req: any) {
    return this.analyticsService.getSavingsReport(req.user.organization_id);
  }

  @Get('top-suppliers')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async getTopSuppliers(@Req() req: any, @Query('limit') limit: string) {
    return this.analyticsService.getTopSuppliersBySpend(
      req.user.organization_id,
      limit ? parseInt(limit, 10) : 10,
    );
  }

  @Get('on-time-delivery')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async getOnTimeDelivery(@Req() req: any) {
    return this.analyticsService.getOnTimeDeliveryRate(
      req.user.organization_id,
    );
  }

  @Get('export')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER)
  async exportCSV(
    @Req() req: any,
    @Res() res: Response,
    @Query('type') type: string,
    @Query('report') report: string,
  ) {
    const result = await this.analyticsService.exportToCSV(
      req.user.organization_id,
      type || report,
    );
    res.setHeader('Content-Type', result.mime_type);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.filename}"`,
    );
    res.send(result.content);
  }
}
