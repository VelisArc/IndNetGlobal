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
import { EinvoicingService } from './e-invoicing.service';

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

@Controller('api/v1/private/e-invoicing')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class EinvoicingController {
  constructor(private readonly einvoicingService: EinvoicingService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.einvoicingService.getSummary(req.user.organization_id);
  }

  @Get('invoices')
  @Roles(...READ_ROLES)
  list(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('doc_type') docType?: string,
    @Query('q') q?: string,
  ) {
    return this.einvoicingService.listEinvoices(req.user.organization_id, {
      status,
      doc_type: docType,
      q,
    });
  }

  @Post('invoices')
  @Roles(...WRITE_ROLES)
  create(@Req() req: any, @Body() body: any) {
    return this.einvoicingService.createEinvoice(req.user, body);
  }

  @Get('invoices/:id')
  @Roles(...READ_ROLES)
  detail(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.einvoicingService.getEinvoiceDetail(req.user.organization_id, id);
  }

  @Post('invoices/:id/irn')
  @Roles(...WRITE_ROLES)
  generateIrn(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.einvoicingService.generateIrn(req.user, id);
  }

  @Post('invoices/:id/eway-bill')
  @Roles(...WRITE_ROLES)
  generateEwayBill(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.einvoicingService.generateEwayBill(req.user, {
      ...body,
      e_invoice_id: id,
    });
  }

  @Post('invoices/:id/cancel')
  @Roles(...WRITE_ROLES)
  cancel(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason?: string },
  ) {
    return this.einvoicingService.cancelEinvoice(req.user, id, body?.reason);
  }

  @Post('gstr-returns')
  @Roles(...WRITE_ROLES)
  generateGstrReturn(@Req() req: any, @Body() body: any) {
    return this.einvoicingService.generateGstrReturn(req.user, body);
  }

  @Get('gstr-returns')
  @Roles(...READ_ROLES)
  listGstrReturns(@Req() req: any) {
    return this.einvoicingService.listGstrReturns(req.user.organization_id);
  }

  @Post('gstr-returns/:id/file')
  @Roles(...WRITE_ROLES)
  fileGstrReturn(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.einvoicingService.fileGstrReturn(req.user, id);
  }
}
