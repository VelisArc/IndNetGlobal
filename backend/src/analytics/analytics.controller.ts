import {
  Body,
  BadRequestException,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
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
import { parseBoundedInt } from '../utils/validation.util';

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
  async getReports(@Query('type') type: string, @Query('summary') summary: string, @Req() req: any) {
    return this.analyticsService.getReports(req.user.organization_id, type, summary === 'true');
  }

  @Post('reports')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async createReport(
    @Req() req: any,
    @Body()
    body: {
      name: string;
      type: string;
      parameters?: Record<string, any>;
      format?: string;
    },
  ) {
    // Persisted definition: `GET /reports` used to be permanently empty
    // because nothing ever wrote a report row.
    return this.analyticsService.createReport({
      organization_id: req.user.organization_id,
      name: body?.name,
      type: body?.type,
      parameters: body?.parameters ?? {},
      format: body?.format,
      generated_by: req.user.id,
    });
  }

  @Get('reports/:id')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async getReport(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.analyticsService.getReport(id, req.user.organization_id);
  }

  @Delete('reports/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async deleteReport(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    await this.analyticsService.deleteReport(id, req.user.organization_id, req.user.id);
    return { deleted: true };
  }

  @Get('reports/:id/history')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER, Role.FINANCE_VIEWER)
  async reportHistory(
    @Req() req: any, @Param('id', ParseUUIDPipe) id: string,
    @Query('page') page: string, @Query('limit') limit: string,
  ) {
    return this.analyticsService.getReportHistory(req.user.organization_id, id,
      parseBoundedInt(page, 1, 1, 100000), parseBoundedInt(limit, 25, 1, 100));
  }

  @Post('reports/:id/generate')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async generateSavedReport(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.analyticsService.generateSavedReport(req.user.organization_id, id, req.user.id);
  }

  @Get('reports/:id/export')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER, Role.FINANCE_VIEWER)
  async exportSavedReport(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const result = await this.analyticsService.exportSavedReport(req.user.organization_id, id);
    res.setHeader('Content-Type', result.mime_type);
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    res.send(result.content);
  }

  @Post('reports/generate')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async generateReport(
    @Query('type') type: string,
    @Req() req: any,
    @Body() body?: { parameters?: Record<string, any> },
  ) {
    return this.analyticsService.generateAndStoreReport(
      req.user.organization_id,
      type,
      req.user.id,
      body?.parameters ?? {},
    );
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
    // Saved dashboards. This used to return KPI rows, so `createDashboard` was
    // unreachable and the collection was always empty.
    return this.analyticsService.getDashboards(req.user.organization_id);
  }

  @Post('dashboards')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async createDashboard(
    @Req() req: any,
    @Body()
    body: { name: string; widgets: any[]; is_default?: boolean },
  ) {
    return this.analyticsService.createDashboard({
      organization_id: req.user.organization_id,
      name: body?.name,
      widgets: body?.widgets,
      is_default: body?.is_default,
    });
  }

  @Patch('dashboards/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async updateDashboard(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { name?: string; widgets?: any[]; is_default?: boolean },
  ) {
    return this.analyticsService.updateDashboard(
      id,
      req.user.organization_id,
      body ?? {},
    );
  }

  @Delete('dashboards/:id')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async deleteDashboard(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.analyticsService.deleteDashboard(id, req.user.organization_id);
    return { deleted: true };
  }

  @Get('kpis')
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
  )
  async getKpis(@Req() req: any) {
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
  async getDashboard(@Req() req: any, @Query('range') range = 'year', @Query('currency') currency = 'INR') {
    return this.analyticsService.getDashboard(req.user.organization_id, range, currency);
  }

  @Get('dashboard/currencies')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER, Role.FINANCE_VIEWER)
  async getDashboardCurrencies(@Req() req: any) {
    return this.analyticsService.getDashboardCurrencies(req.user.organization_id);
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
  async getSpendCube(@Req() req: any, @Query('dimensions') dimensions?: string,
    @Query('start') start?: string, @Query('end') end?: string) {
    const options = this.spendCubeOptions(dimensions, start, end);
    return this.analyticsService.getSpendCube(req.user.organization_id, ...options);
  }

  @Get('spend-cube/export')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER)
  async exportSpendCube(@Req() req: any, @Res() res: Response, @Query('dimensions') dimensions?: string,
    @Query('start') start?: string, @Query('end') end?: string) {
    const content = await this.analyticsService.exportSpendCube(req.user.organization_id, ...this.spendCubeOptions(dimensions, start, end));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="spend-cube.csv"');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(content);
  }

  private spendCubeOptions(dimensions?: string, start?: string, end?: string) {
    const dims = (dimensions || 'supplier,category').split(',').map(d => d.trim()) as (
      | 'supplier'
      | 'category'
      | 'time'
      | 'department'
      | 'region'
    )[];
    if (Boolean(start) !== Boolean(end)) throw new BadRequestException('Provide both start and end dates');
    const parseDay = (value: string) => {
      const date = new Date(value + 'T00:00:00.000Z');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value)
        throw new BadRequestException('Invalid spend period date');
      return date;
    };
    return [dims, start ? parseDay(start) : undefined,
      end ? new Date(parseDay(end).getTime() + 86400000 - 1) : undefined] as const;
  }

  @Get('savings')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER)
  async getSavings(@Req() req: any, @Query('start') start?: string, @Query('end') end?: string,
    @Query('currency') currency?: string, @Query('page') page?: string, @Query('limit') limit?: string) {
    const [, from, through] = this.spendCubeOptions(undefined, start, end);
    return this.analyticsService.getSavingsReport(req.user.organization_id, from, through, currency,
      parseBoundedInt(page, 1, 1, 1000000), parseBoundedInt(limit, 50, 1, 100));
  }

  @Get('savings/export')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER)
  async exportSavings(@Req() req: any, @Res() res: Response, @Query('start') start?: string,
    @Query('end') end?: string, @Query('currency') currency?: string) {
    const [, from, through] = this.spendCubeOptions(undefined, start, end);
    const content = await this.analyticsService.exportSavingsReport(req.user.organization_id, from, through, currency);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="quote-variance.csv"');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(content);
  }

  @Get('top-suppliers')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  async getTopSuppliers(@Req() req: any, @Query('limit') limit: string) {
    return this.analyticsService.getTopSuppliersBySpend(
      req.user.organization_id,
      parseBoundedInt(limit, 10, 1, 100),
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
    @Query('range') range?: string,
    @Query('currency') currency?: string,
  ) {
    const result = await this.analyticsService.exportToCSV(
      req.user.organization_id,
      type || report,
      { range, currency },
    );
    res.setHeader('Content-Type', result.mime_type);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.filename}"`,
    );
    res.send(result.content);
  }
}
