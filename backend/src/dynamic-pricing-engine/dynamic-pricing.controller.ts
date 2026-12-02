import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { DynamicPricingService } from './dynamic-pricing.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

@Controller('api/v1/private/dynamic-pricing')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class DynamicPricingController {
  constructor(private readonly dp: DynamicPricingService) {}

  // ------------------------------------------------------------ Pricing Rules
  @Get('rules')
  @Roles(...READ_ROLES)
  listRules(
    @Req() req: any,
    @Query('strategy') strategy?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.dp.listRules(req.user.organization_id, {
      strategy,
      status,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('rules')
  @Roles(...WRITE_ROLES)
  createRule(@Req() req: any, @Body() body: any) {
    return this.dp.createRule(req.user, body);
  }

  @Get('rules/:id')
  @Roles(...READ_ROLES)
  getRule(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.dp.getRule(req.user.organization_id, id);
  }

  @Post('rules/:id/toggle')
  @Roles(...WRITE_ROLES)
  toggleRule(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: string },
  ) {
    return this.dp.toggleRule(req.user.organization_id, id, body.status);
  }

  // ------------------------------------------------------------ Recommendations
  @Get('recommendations')
  @Roles(...READ_ROLES)
  listRecommendations(
    @Req() req: any,
    @Query('product_id') productId?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.dp.listRecommendations(req.user.organization_id, {
      product_id: productId,
      status,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('recommendations/generate')
  @Roles(...WRITE_ROLES)
  generateRecommendations(
    @Req() req: any,
    @Body() body: { product_id?: string; strategy?: string },
  ) {
    return this.dp.generateRecommendations(req.user, {
      product_id: body.product_id,
      strategy: body.strategy,
    });
  }

  @Post('recommendations/:id/apply')
  @Roles(...WRITE_ROLES)
  applyRecommendation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { approved_price?: number },
  ) {
    return this.dp.applyRecommendation(req.user, id, body.approved_price);
  }

  // ------------------------------------------------------------ Competitors
  @Get('competitors')
  @Roles(...READ_ROLES)
  listCompetitors(
    @Req() req: any,
    @Query('product_id') productId?: string,
    @Query('competitor_name') competitorName?: string,
  ) {
    return this.dp.listCompetitors(req.user.organization_id, {
      product_id: productId,
      competitor_name: competitorName,
    });
  }

  @Post('competitors')
  @Roles(...WRITE_ROLES)
  addCompetitorSnapshot(@Req() req: any, @Body() body: any) {
    return this.dp.addCompetitorSnapshot(req.user, body);
  }

  // ------------------------------------------------------------ Change Logs
  @Get('change-logs')
  @Roles(...READ_ROLES)
  listChangeLogs(
    @Req() req: any,
    @Query('product_id') productId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.dp.listChangeLogs(req.user.organization_id, {
      product_id: productId,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  // ------------------------------------------------------------ Dashboard
  @Get('dashboard')
  @Roles(...READ_ROLES)
  dashboard(@Req() req: any) {
    return this.dp.getDashboard(req.user.organization_id);
  }
}
