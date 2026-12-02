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
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { InventoryOptimizationService } from './inventory-optimization.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.PRODUCT_DESIGNER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
];

@Controller('api/v1/private/inventory-optimization')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class InventoryOptimizationController {
  constructor(private readonly service: InventoryOptimizationService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.getSummary(req.user.organization_id);
  }

  @Get('policies')
  @Roles(...READ_ROLES)
  listPolicies(
    @Req() req: any,
    @Query('sku') sku?: string,
    @Query('policy_type') policyType?: string,
    @Query('location_id') locationId?: string,
  ) {
    return this.service.listPolicies(req.user.organization_id, { sku, policy_type: policyType, location_id: locationId });
  }

  @Post('policies')
  @Roles(...WRITE_ROLES)
  createPolicy(@Req() req: any, @Body() body: any) {
    return this.service.createPolicy(req.user, body);
  }

  @Get('policies/:id')
  @Roles(...READ_ROLES)
  getPolicy(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getPolicy(req.user.organization_id, id);
  }

  @Post('policies/:id')
  @Roles(...WRITE_ROLES)
  updatePolicy(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.updatePolicy(req.user, id, body);
  }

  @Post('calculate-safety-stock')
  @Roles(...WRITE_ROLES)
  calculateSafetyStock(@Req() req: any, @Body() body: any) {
    return this.service.calculateSafetyStock(req.user, body.sku, body.location_id || null, body);
  }

  @Post('calculate-eoq')
  @Roles(...WRITE_ROLES)
  calculateEoq(@Req() req: any, @Body() body: any) {
    return this.service.calculateEoq(req.user, body.sku, body.location_id || null, body);
  }

  @Get('recommendations')
  @Roles(...READ_ROLES)
  listRecommendations(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('sku') sku?: string,
  ) {
    return this.service.listRecommendations(req.user.organization_id, { status, priority, sku });
  }

  @Post('recommendations/generate')
  @Roles(...WRITE_ROLES)
  generateRecommendations(@Req() req: any) {
    return this.service.generateReorderRecommendations(req.user.organization_id);
  }

  @Post('recommendations/:id/approve')
  @Roles(...WRITE_ROLES)
  approveRecommendation(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.approveRecommendation(req.user, id);
  }

  @Post('calculate-stockout-risks')
  @Roles(...WRITE_ROLES)
  calculateStockoutRisks(@Req() req: any) {
    return this.service.calculateStockoutRisks(req.user.organization_id);
  }
}
