import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { VendorPortalService } from './vendor-portal.service';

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

@Controller('api/v1/private/vendor-portal')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class VendorPortalController {
  constructor(private readonly vendorPortalService: VendorPortalService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.vendorPortalService.getSummary(req.user.organization_id);
  }

  @Get('users')
  @Roles(...READ_ROLES)
  listUsers(@Req() req: any) {
    return this.vendorPortalService.listUsers(req.user.organization_id);
  }

  @Post('users/invite')
  @Roles(...WRITE_ROLES)
  inviteUser(@Req() req: any, @Body() body: any) {
    return this.vendorPortalService.inviteUser(req.user, body);
  }

  @Post('users/:id/activate')
  @Roles(...WRITE_ROLES)
  activateUser(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.vendorPortalService.activateUser(req.user, id);
  }

  @Post('users/:id/deactivate')
  @Roles(...WRITE_ROLES)
  deactivateUser(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.vendorPortalService.deactivateUser(req.user, id);
  }

  @Get('invoices')
  @Roles(...READ_ROLES)
  listInvoices(@Req() req: any) {
    return this.vendorPortalService.listInvoices(req.user.organization_id);
  }

  @Post('invoices')
  @Roles(...WRITE_ROLES)
  submitInvoice(@Req() req: any, @Body() body: any) {
    return this.vendorPortalService.submitInvoice(req.user, body);
  }

  @Post('invoices/:id/approve')
  @Roles(...WRITE_ROLES)
  approveInvoice(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.vendorPortalService.approveInvoice(req.user, id);
  }

  @Post('invoices/:id/reject')
  @Roles(...WRITE_ROLES)
  rejectInvoice(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason?: string },
  ) {
    return this.vendorPortalService.rejectInvoice(req.user, id, body?.reason);
  }

  @Get('po-acks')
  @Roles(...READ_ROLES)
  listPoAcks(@Req() req: any) {
    return this.vendorPortalService.listPoAcks(req.user.organization_id);
  }

  @Post('po-acks')
  @Roles(...WRITE_ROLES)
  acknowledgePo(@Req() req: any, @Body() body: any) {
    return this.vendorPortalService.acknowledgePo(req.user, body);
  }

  @Get('catalog-requests')
  @Roles(...READ_ROLES)
  listCatalogRequests(@Req() req: any) {
    return this.vendorPortalService.listCatalogRequests(req.user.organization_id);
  }

  @Post('catalog-requests')
  @Roles(...WRITE_ROLES)
  submitCatalogRequest(@Req() req: any, @Body() body: any) {
    return this.vendorPortalService.submitCatalogRequest(req.user, body);
  }

  @Post('catalog-requests/:id/review')
  @Roles(...WRITE_ROLES)
  reviewCatalogRequest(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: any; rejection_reason?: string },
  ) {
    return this.vendorPortalService.reviewCatalogRequest(req.user, id, body);
  }
}
