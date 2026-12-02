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
import { PimService, PimActor } from './pim.service';
import type {
  AttributeStatus,
  PimChannelStatus,
  PimProductStatus,
} from './entities';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];
const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.PRODUCT_DESIGNER,
];

@Controller('api/v1/private/pim')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class PimController {
  constructor(private readonly service: PimService) {}

  private actor(req: any): PimActor {
    return {
      id: req.user.id || req.user.sub,
      organization_id: req.user.organization_id,
    };
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summary(req.user.organization_id);
  }

  @Get('attributes')
  @Roles(...READ_ROLES)
  attributes(@Req() req: any) {
    return this.service.listAttributes(req.user.organization_id);
  }

  @Post('attributes')
  @Roles(...WRITE_ROLES)
  createAttribute(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createAttribute(this.actor(req), body || {});
  }

  @Post('attributes/:id/status')
  @Roles(...WRITE_ROLES)
  attributeStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: AttributeStatus },
  ) {
    return this.service.setAttributeStatus(this.actor(req), id, body?.status as AttributeStatus);
  }

  @Get('products')
  @Roles(...READ_ROLES)
  products(@Req() req: any, @Query('status') status?: PimProductStatus) {
    return this.service.listProducts(req.user.organization_id, status);
  }

  @Get('products/:id')
  @Roles(...READ_ROLES)
  product(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getProduct(req.user.organization_id, id);
  }

  @Get('products/:id/validation')
  @Roles(...READ_ROLES)
  validation(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.validation(req.user.organization_id, id);
  }

  @Post('products')
  @Roles(...WRITE_ROLES)
  createProduct(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createProduct(this.actor(req), body || {});
  }

  @Patch('products/:id')
  @Roles(...WRITE_ROLES)
  updateProduct(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateProduct(this.actor(req), id, body || {});
  }

  @Post('products/:id/status')
  @Roles(...WRITE_ROLES)
  productStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: PimProductStatus },
  ) {
    return this.service.transitionProduct(this.actor(req), id, body?.status as PimProductStatus);
  }

  @Post('products/:id/variants')
  @Roles(...WRITE_ROLES)
  generateVariants(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.generateVariants(this.actor(req), id, body || {});
  }

  @Get('products/:id/translations')
  @Roles(...READ_ROLES)
  productTranslations(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.listTranslations(req.user.organization_id, id);
  }

  @Post('products/:id/translations')
  @Roles(...WRITE_ROLES)
  upsertTranslation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.upsertTranslation(this.actor(req), id, body || {});
  }

  @Get('translations')
  @Roles(...READ_ROLES)
  translations(@Req() req: any) {
    return this.service.listTranslations(req.user.organization_id);
  }

  @Get('channels')
  @Roles(...READ_ROLES)
  channels(@Req() req: any) {
    return this.service.listChannels(req.user.organization_id);
  }

  @Post('channels')
  @Roles(...WRITE_ROLES)
  createChannel(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createChannel(this.actor(req), body || {});
  }

  @Post('channels/:id/status')
  @Roles(...WRITE_ROLES)
  channelStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: PimChannelStatus },
  ) {
    return this.service.setChannelStatus(this.actor(req), id, body?.status as PimChannelStatus);
  }

  @Post('channels/:id/syndicate')
  @Roles(...WRITE_ROLES)
  syndicate(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { product_ids?: string[] } = {},
  ) {
    return this.service.syndicate(this.actor(req), id, body?.product_ids);
  }

  @Get('runs')
  @Roles(...READ_ROLES)
  runs(@Req() req: any, @Query('channel_id') channelId?: string) {
    return this.service.listRuns(req.user.organization_id, channelId);
  }

  @Get('changes')
  @Roles(...READ_ROLES)
  changes(@Req() req: any, @Query('product_id') productId?: string) {
    return this.service.changeLogs(req.user.organization_id, productId);
  }
}
