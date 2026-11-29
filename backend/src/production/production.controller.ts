import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { ProductionService } from './production.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.PRODUCT_DESIGNER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

// Shop-floor execution is a procurement / product-design responsibility;
// approvers can release and close. Finance and viewers observe only.
const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.PRODUCT_DESIGNER,
  Role.APPROVER,
];

@Controller('api/v1/private/production')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ProductionController {
  constructor(private readonly productionService: ProductionService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.productionService.getSummary(req.user.organization_id);
  }

  @Get('work-orders')
  @Roles(...READ_ROLES)
  listWorkOrders(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('q') q?: string,
  ) {
    return this.productionService.listWorkOrders(req.user.organization_id, {
      status,
      priority,
      q,
    });
  }

  @Post('work-orders')
  @Roles(...WRITE_ROLES)
  createWorkOrder(@Req() req: any, @Body() body: any) {
    return this.productionService.createWorkOrder(req.user, body);
  }

  @Get('work-orders/:id')
  @Roles(...READ_ROLES)
  getWorkOrder(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.productionService.getWorkOrder(req.user.organization_id, id);
  }

  @Patch('work-orders/:id')
  @Roles(...WRITE_ROLES)
  updateWorkOrder(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.productionService.updateWorkOrder(req.user, id, body);
  }

  @Post('work-orders/:id/release')
  @Roles(...WRITE_ROLES)
  releaseWorkOrder(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.productionService.releaseWorkOrder(req.user, id);
  }

  @Post('work-orders/:id/start')
  @Roles(...WRITE_ROLES)
  startWorkOrder(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.productionService.startWorkOrder(req.user, id);
  }

  @Post('work-orders/:id/components/issue')
  @Roles(...WRITE_ROLES)
  issueComponents(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.productionService.issueComponents(req.user, id, body || {});
  }

  @Post('work-orders/:id/production')
  @Roles(...WRITE_ROLES)
  recordProduction(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.productionService.recordProduction(req.user, id, body || {});
  }

  @Post('work-orders/:id/cancel')
  @Roles(...WRITE_ROLES)
  cancelWorkOrder(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason?: string },
  ) {
    return this.productionService.cancelWorkOrder(
      req.user,
      id,
      body?.reason,
    );
  }

  @Get('yield-report')
  @Roles(...READ_ROLES)
  yieldReport(@Req() req: any) {
    return this.productionService.getYieldReport(req.user.organization_id);
  }

  @Post('mrp/run')
  @Roles(...WRITE_ROLES)
  runMrp(@Req() req: any, @Body() body: any) {
    return this.productionService.runMrp(req.user, body || {});
  }

  @Get('mrp/runs')
  @Roles(...READ_ROLES)
  listMrpRuns(@Req() req: any) {
    return this.productionService.listMrpRuns(req.user.organization_id);
  }

  @Get('mrp/runs/:id')
  @Roles(...READ_ROLES)
  getMrpRun(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.productionService.getMrpRun(req.user.organization_id, id);
  }

  @Post('mrp/runs/:id/apply')
  @Roles(...WRITE_ROLES)
  applyMrpRun(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.productionService.applyMrpRun(req.user, id, body || {});
  }
}