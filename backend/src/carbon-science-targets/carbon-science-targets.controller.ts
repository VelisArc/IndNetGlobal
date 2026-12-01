import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  Query,
  UseGuards,
  BadRequestException,
  Req,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { CarbonScienceTargetsService } from './carbon-science-targets.service';
import { parsePagination, requireFields, requireString, requireNumber, requireUuid } from '../utils/validation.util';

@Controller('api/v1/private/carbon')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class CarbonScienceTargetsController {
  constructor(private readonly carbon: CarbonScienceTargetsService) {}

  private orgId(req: any): string {
    return req.user.organization_id;
  }

  private actorId(req: any): string {
    return req.user.id;
  }

  /* ------------------------------------------------- Emissions */
  @Post('emissions')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN)
  async recordEmission(@Body() body: any, @Req() req: any) {
    requireFields(body, ['scope', 'category', 'activity_data', 'period_start', 'period_end']);
    return this.carbon.recordEmission({
      organization_id: this.orgId(req),
      scope: body.scope,
      category: requireString(body.category, 'category', { required: true }),
      source: body.source,
      source_entity_id: body.source_entity_id,
      source_entity_type: body.source_entity_type,
      activity_data: requireNumber(body.activity_data, 'activity_data', { required: true }),
      activity_unit: body.activity_unit,
      emission_factor_id: body.emission_factor_id,
      emission_value_tco2e: body.emission_value_tco2e,
      period_start: body.period_start,
      period_end: body.period_end,
      methodology: body.methodology,
      data_source: body.data_source,
      metadata: body.metadata,
      actor_user_id: this.actorId(req),
    });
  }

  @Get('emissions')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN, Role.FINANCE_VIEWER)
  async listEmissions(@Query() query: any, @Req() req: any) {
    const { page, limit } = parsePagination(query);
    return this.carbon.listEmissions({
      organization_id: this.orgId(req),
      scope: query.scope,
      category: query.category,
      page,
      limit,
    });
  }

  /* ------------------------------------------------- Factors */
  @Post('factors')
  @Roles(Role.ORG_ADMIN, Role.SYSTEM_ADMIN)
  async createFactor(@Body() body: any, @Req() req: any) {
    requireFields(body, ['name', 'category', 'factor_value']);
    return this.carbon.createFactor({
      organization_id: this.orgId(req),
      name: requireString(body.name, 'name', { required: true }),
      category: requireString(body.category, 'category', { required: true }),
      factor_value: requireNumber(body.factor_value, 'factor_value', { required: true }),
      unit: body.unit,
      source: body.source,
      region: body.region,
      year: body.year,
      actor_user_id: this.actorId(req),
    });
  }

  @Get('factors')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.SYSTEM_ADMIN, Role.FINANCE_VIEWER)
  async listFactors(@Req() req: any) {
    return this.carbon.listFactors(this.orgId(req));
  }

  /* ------------------------------------------------- Scope 3 */
  @Post('scope3/estimate')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.OPERATIONS_MANAGER, Role.SYSTEM_ADMIN)
  async estimateScope3(@Body() body: any, @Req() req: any) {
    requireFields(body, ['supplier_id', 'spend_amount', 'period_start', 'period_end']);
    return this.carbon.estimateScope3FromSpend({
      organization_id: this.orgId(req),
      supplier_id: body.supplier_id,
      supplier_name: body.supplier_name,
      spend_amount: requireNumber(body.spend_amount, 'spend_amount', { required: true, min: 0 }),
      currency: body.currency,
      category: body.category,
      period_start: body.period_start,
      period_end: body.period_end,
      emission_factor_id: body.emission_factor_id,
      actor_user_id: this.actorId(req),
    });
  }

  @Get('scope3')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.SYSTEM_ADMIN, Role.FINANCE_VIEWER)
  async listScope3(@Query() query: any, @Req() req: any) {
    const { page, limit } = parsePagination(query);
    return this.carbon.listScope3({
      organization_id: this.orgId(req),
      supplier_id: query.supplier_id,
      category: query.category,
      page,
      limit,
    });
  }

  /* ------------------------------------------------- SBTi targets */
  @Post('targets')
  @Roles(Role.ORG_ADMIN, Role.SYSTEM_ADMIN)
  async createTarget(@Body() body: any, @Req() req: any) {
    requireFields(body, ['target_name', 'scope', 'base_year', 'target_year', 'base_year_emission_tco2e', 'reduction_percent']);
    return this.carbon.createTarget({
      organization_id: this.orgId(req),
      target_name: requireString(body.target_name, 'target_name', { required: true }),
      target_type: body.target_type,
      scope: requireString(body.scope, 'scope', { required: true }),
      base_year: requireNumber(body.base_year, 'base_year', { required: true }),
      target_year: requireNumber(body.target_year, 'target_year', { required: true }),
      base_year_emission_tco2e: requireNumber(body.base_year_emission_tco2e, 'base_year_emission_tco2e', { required: true }),
      reduction_percent: requireNumber(body.reduction_percent, 'reduction_percent', { required: true }),
      status: body.status,
      actor_user_id: this.actorId(req),
    });
  }

  @Get('targets')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.SYSTEM_ADMIN, Role.FINANCE_VIEWER)
  async listTargets(@Req() req: any) {
    return this.carbon.listTargets(this.orgId(req));
  }

  @Post('pathways/actuals')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.SYSTEM_ADMIN)
  async updatePathwayActuals(@Body() body: any, @Req() req: any) {
    requireFields(body, ['target_id', 'year', 'actual_emission_tco2e']);
    return this.carbon.updatePathwayActuals({
      organization_id: this.orgId(req),
      target_id: body.target_id,
      year: requireNumber(body.year, 'year', { required: true }),
      actual_emission_tco2e: requireNumber(body.actual_emission_tco2e, 'actual_emission_tco2e', { required: true }),
      actor_user_id: this.actorId(req),
    });
  }

  @Get('pathways')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.SYSTEM_ADMIN, Role.FINANCE_VIEWER)
  async listPathways(@Query() query: any, @Req() req: any) {
    requireFields({ target_id: query.target_id }, ['target_id']);
    return this.carbon.listPathways({
      organization_id: this.orgId(req),
      target_id: query.target_id,
    });
  }

  /* ------------------------------------------------- Offsets */
  @Post('offsets')
  @Roles(Role.ORG_ADMIN, Role.SYSTEM_ADMIN)
  async createOffset(@Body() body: any, @Req() req: any) {
    requireFields(body, ['project_name', 'vintage_year', 'volume_tco2e']);
    return this.carbon.createOffset({
      organization_id: this.orgId(req),
      project_name: requireString(body.project_name, 'project_name', { required: true }),
      registry: body.registry,
      project_id: body.project_id,
      vintage_year: requireNumber(body.vintage_year, 'vintage_year', { required: true }),
      volume_tco2e: requireNumber(body.volume_tco2e, 'volume_tco2e', { required: true }),
      price_per_tco2e: body.price_per_tco2e,
      location: body.location,
      methodology: body.methodology,
      actor_user_id: this.actorId(req),
    });
  }

  @Get('offsets')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.SYSTEM_ADMIN, Role.FINANCE_VIEWER)
  async listOffsets(@Req() req: any) {
    return this.carbon.listOffsets(this.orgId(req));
  }

  @Post('offsets/:id/retire')
  @Roles(Role.ORG_ADMIN, Role.SYSTEM_ADMIN)
  async retireOffset(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    requireUuid(id, 'id');
    requireFields(body, ['retire_volume_tco2e']);
    return this.carbon.retireOffset({
      organization_id: this.orgId(req),
      offset_id: id,
      retire_volume_tco2e: requireNumber(body.retire_volume_tco2e, 'retire_volume_tco2e', { required: true }),
      actor_user_id: this.actorId(req),
    });
  }

  /* ------------------------------------------------- Metrics */
  @Get('metrics')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.SYSTEM_ADMIN, Role.FINANCE_VIEWER)
  async metrics(@Req() req: any) {
    return this.carbon.getMetrics(this.orgId(req));
  }
}
