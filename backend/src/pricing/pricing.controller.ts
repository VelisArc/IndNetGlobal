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
import { PricingService } from './pricing.service';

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

const PRICE_OWNERS = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PRODUCT_DESIGNER,
];

@Controller('api/v1/private/pricing')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class PricingController {
  constructor(private readonly pricingService: PricingService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.pricingService.getSummary(req.user.organization_id);
  }

  @Get('books')
  @Roles(...READ_ROLES)
  books(@Req() req: any, @Query('includeArchived') includeArchived?: string) {
    return this.pricingService.listBooks(req.user.organization_id, includeArchived === 'true');
  }

  @Post('books')
  @Roles(...PRICE_OWNERS)
  createBook(@Req() req: any, @Body() body: any) {
    return this.pricingService.createBook(req.user, body ?? {});
  }

  @Post('books/:id/activate')
  @Roles(...PRICE_OWNERS)
  activateBook(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.pricingService.activateBook(req.user, id);
  }

  @Get('resolve')
  @Roles(...READ_ROLES)
  resolve(
    @Req() req: any,
    @Query('productId') productId: string,
    @Query('quantity') quantity?: string,
    @Query('scopeTag') scopeTag?: string,
  ) {
    return this.pricingService.resolvePrice(req.user.organization_id, productId, {
      quantity: quantity ? Number(quantity) : undefined,
      scope_tag: scopeTag,
    });
  }

  @Get('campaigns')
  @Roles(...READ_ROLES)
  campaigns(@Req() req: any, @Query('status') status?: string) {
    return this.pricingService.listCampaigns(req.user.organization_id, status);
  }

  @Post('campaigns')
  @Roles(...PRICE_OWNERS)
  createCampaign(@Req() req: any, @Body() body: any) {
    return this.pricingService.createCampaign(req.user, body ?? {});
  }

  @Post('campaigns/:id/simulate')
  @Roles(...READ_ROLES)
  simulate(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.pricingService.simulateCampaign(req.user, id);
  }

  @Post('campaigns/:id/approve')
  @Roles(...WRITE_ROLES)
  approve(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.pricingService.approveCampaign(
      req.user,
      id,
      Boolean(body?.approve ?? true),
      String(body?.note ?? ''),
    );
  }

  @Post('campaigns/:id/apply')
  @Roles(...PRICE_OWNERS)
  apply(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.pricingService.applyCampaign(req.user, id, {
      dryRun: Boolean(body?.dry_run ?? false),
    });
  }

  @Get('rules')
  @Roles(...READ_ROLES)
  rules(@Req() req: any) {
    return this.pricingService.listRules(req.user.organization_id);
  }

  @Post('rules')
  @Roles(...PRICE_OWNERS)
  upsertRule(@Req() req: any, @Body() body: any) {
    return this.pricingService.upsertRule(req.user, body ?? {});
  }

  @Get('suggest/:productId')
  @Roles(...READ_ROLES)
  suggest(@Req() req: any, @Param('productId', ParseUUIDPipe) productId: string) {
    return this.pricingService.suggestPrice(req.user, productId);
  }

  @Get('history')
  @Roles(...READ_ROLES)
  history(
    @Req() req: any,
    @Query('productId') productId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.pricingService.history(
      req.user.organization_id,
      productId,
      limit ? Number(limit) : undefined,
    );
  }
}