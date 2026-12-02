import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { FinancialAnalyticsService } from './financial-analytics.service';
import { FpAndAService } from './services/fp-and-a.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

@Controller('api/v1/private/financial-analytics')
@UseGuards(JwtAuthGuard, RolesGuard)
export class FinancialAnalyticsController {
  constructor(
    private readonly service: FinancialAnalyticsService,
    private readonly fpaService: FpAndAService,
  ) {}

  @Post('snapshots')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  createSnapshot(@Req() req: any, @Body() body: any) {
    return this.service.createSnapshot(req.user.organization_id, req.user.id, body);
  }

  @Get('snapshots')
  getSnapshots(@Req() req: any, @Query() query: any) {
    return this.service.getSnapshots(req.user.organization_id, query);
  }

  @Get('dashboard')
  getDashboard(@Req() req: any) {
    return this.service.getFinancialDashboard(req.user.organization_id);
  }

  @Get('profitability')
  getProfitability(@Req() req: any) {
    return this.service.getProfitabilityAnalysis(req.user.organization_id);
  }

  @Post('plans')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER)
  createPlan(@Req() req: any, @Query('orgId') orgId: string, @Body() body: any) {
    return this.fpaService.createFinancialPlan(req.user?.organization_id || orgId, {
      ...body,
      createdBy: req.user?.id,
    });
  }

  @Get('plans')
  listPlans(@Req() req: any, @Query('orgId') orgId?: string) {
    return this.fpaService.listFinancialPlans(req.user?.organization_id || orgId || '');
  }

  @Post('forecasts')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OWNER, Role.WORKSPACE_OWNER)
  createForecast(@Req() req: any, @Query('orgId') orgId: string, @Body() body: any) {
    return this.fpaService.createForecast(req.user?.organization_id || orgId, body);
  }

  @Get('forecasts')
  listForecasts(@Req() req: any, @Query('orgId') orgId?: string) {
    return this.fpaService.listForecasts(req.user?.organization_id || orgId || '');
  }

  @Get('variance')
  getVariance(
    @Req() req: any,
    @Query('orgId') orgId?: string,
    @Query('fiscalYear') fiscalYear?: string,
    @Query('period') period?: string,
  ) {
    return this.fpaService.calculateVariance(
      req.user?.organization_id || orgId || '',
      fiscalYear ? Number(fiscalYear) : new Date().getFullYear(),
      period || 'Q1',
    );
  }
}
