import {
  Controller,
  Get,
  Post,
  Put,
  Param,
  Query,
  Body,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { PredictiveAnalyticsService } from './predictive-analytics.service';

const READ_ROLES = [Role.OWNER, Role.WORKSPACE_OWNER, Role.SUPER_ADMIN, Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER, Role.FINANCE_VIEWER, Role.VIEWER];
const WRITE_ROLES = [Role.OWNER, Role.WORKSPACE_OWNER, Role.SUPER_ADMIN, Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.APPROVER];

@Controller('api/v1/private/predictive-analytics')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class PredictiveAnalyticsController {
  constructor(private readonly svc: PredictiveAnalyticsService) {}

  private org(req: any, query: any) {
    // Only platform owners may inspect another tenant via query; workspace users are pinned to their JWT tenant.
    const role = req.user?.role;
    if ((role === 'owner' || role === 'super_admin') && query?.organizationId) {
      return query.organizationId;
    }
    return req.user?.organization_id;
  }
  private user(req: any, _query: any) { return req.user?.id; }

  @Get('models')
  @Roles(...READ_ROLES)
  models(@Req() req: any, @Query() query: any) { return this.svc.listModels(this.org(req, query)); }

  @Get('forecasts/demand')
  @Roles(...READ_ROLES)
  getDemand(@Req() req: any, @Query() query: any) { return this.svc.listDemandForecasts(this.org(req, query), query); }

  @Post('forecasts/demand')
  @Roles(...WRITE_ROLES)
  postDemand(@Req() req: any, @Query() query: any, @Body() body: any) { return this.svc.createDemandForecast(this.org(req, query), this.user(req, query), body); }

  @Get('predictions/spend')
  @Roles(...READ_ROLES)
  spend(@Req() req: any, @Query() query: any) { return this.svc.listSpendPredictions(this.org(req, query)); }

  @Get('anomalies')
  @Roles(...READ_ROLES)
  anomalies(@Req() req: any, @Query() query: any) { return this.svc.listAnomalies(this.org(req, query), query); }

  @Post('anomalies/detect')
  @Roles(...WRITE_ROLES)
  detect(@Req() req: any, @Query() query: any, @Body() body: any) { return this.svc.detectAnomalies(this.org(req, query), this.user(req, query), body); }

  @Put('anomalies/:id/status')
  @Roles(...WRITE_ROLES)
  anomalyStatus(@Req() req: any, @Param('id') id: string, @Query() query: any, @Body() body: any) { return this.svc.updateAnomalyStatus(this.org(req, query), id, body); }

  @Get('optimization/price')
  @Roles(...READ_ROLES)
  priceOpts(@Req() req: any, @Query() query: any) { return this.svc.listPriceOptimizations(this.org(req, query), query); }

  @Post('optimization/price')
  @Roles(...WRITE_ROLES)
  priceOpt(@Req() req: any, @Query() query: any, @Body() body: any) { return this.svc.optimizePrice(this.org(req, query), this.user(req, query), body); }

  @Put('optimization/price/:id/approve')
  @Roles(...WRITE_ROLES)
  approvePrice(@Req() req: any, @Param('id') id: string, @Query() query: any) { return this.svc.approvePriceOptimization(this.org(req, query), id, this.user(req, query)); }

  @Get('risk/supplier')
  @Roles(...READ_ROLES)
  supplierRisk(@Req() req: any, @Query() query: any) { return this.svc.listSupplierRisks(this.org(req, query), query); }

  @Post('risk/supplier')
  @Roles(...WRITE_ROLES)
  calcSupplierRisk(@Req() req: any, @Query() query: any, @Body() body: any) { return this.svc.calculateSupplierRisk(this.org(req, query), this.user(req, query), body); }

  @Get('optimization/inventory')
  @Roles(...READ_ROLES)
  invOpts(@Req() req: any, @Query() query: any) { return this.svc.listInventoryOptimizations(this.org(req, query), query); }

  @Post('optimization/inventory/safety-stock')
  @Roles(...WRITE_ROLES)
  safetyStock(@Req() req: any, @Query() query: any, @Body() body: any) { return this.svc.calculateSafetyStock(this.org(req, query), this.user(req, query), body); }

  @Get('scenarios')
  @Roles(...READ_ROLES)
  scenarios(@Req() req: any, @Query() query: any) { return this.svc.listScenarios(this.org(req, query)); }

  @Post('scenarios')
  @Roles(...WRITE_ROLES)
  runScenario(@Req() req: any, @Query() query: any, @Body() body: any) { return this.svc.runScenario(this.org(req, query), this.user(req, query), body); }

  @Get('alerts')
  @Roles(...READ_ROLES)
  alerts(@Req() req: any, @Query() query: any) { return this.svc.listAlerts(this.org(req, query), query); }

  @Put('alerts/:id/acknowledge')
  @Roles(...WRITE_ROLES)
  ackAlert(@Req() req: any, @Param('id') id: string, @Query() query: any) { return this.svc.acknowledgeAlert(this.org(req, query), id, this.user(req, query)); }

  @Put('alerts/:id/resolve')
  @Roles(...WRITE_ROLES)
  resolveAlert(@Req() req: any, @Param('id') id: string, @Query() query: any) { return this.svc.resolveAlert(this.org(req, query), id, this.user(req, query)); }
}