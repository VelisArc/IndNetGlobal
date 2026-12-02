import {
  Body,
  Controller,
  Delete,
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
import { EdiService } from './edi.service';
import { EdiValidationService } from './services/edi-validation.service';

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
  Role.APPROVER,
];

@Controller('api/v1/private/edi')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class EdiController {
  constructor(
    private readonly ediService: EdiService,
    private readonly validation: EdiValidationService,
  ) {}

  // ------------------------------------------------------------------
  // Dashboard
  // ------------------------------------------------------------------

  @Get('dashboard')
  @Roles(...READ_ROLES)
  dashboard(@Req() req: any) {
    return this.ediService.getDashboard(req.user.organization_id);
  }

  // ------------------------------------------------------------------
  // Trading Partners
  // ------------------------------------------------------------------

  @Get('partners')
  @Roles(...READ_ROLES)
  listPartners(
    @Req() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
    @Query('standard') standard?: string,
    @Query('role') role?: string,
    @Query('protocol') protocol?: string,
  ) {
    return this.ediService.listPartners(req.user.organization_id, {
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
      status,
      standard,
      role,
      protocol,
    });
  }

  @Get('partners/:id')
  @Roles(...READ_ROLES)
  getPartner(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.ediService.getPartner(req.user.organization_id, id);
  }

  @Get('partners/by-partner-id/:partnerId')
  @Roles(...READ_ROLES)
  getPartnerByPartnerId(@Req() req: any, @Param('partnerId') partnerId: string) {
    return this.ediService.getPartnerByPartnerId(req.user.organization_id, partnerId);
  }

  @Post('partners')
  @Roles(...WRITE_ROLES)
  createPartner(@Req() req: any, @Body() body: any) {
    return this.ediService.createPartner(req.user, body);
  }

  @Patch('partners/:id')
  @Roles(...WRITE_ROLES)
  updatePartner(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.ediService.updatePartner(req.user.organization_id, req.user.id, id, body);
  }

  @Delete('partners/:id')
  @Roles(...WRITE_ROLES)
  deletePartner(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.ediService.deletePartner(req.user.organization_id, req.user.id, id);
  }

  @Get('partners/:id/stats')
  @Roles(...READ_ROLES)
  getPartnerStats(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.ediService.getPartnerStats(req.user.organization_id, id);
  }

  // ------------------------------------------------------------------
  // Inbound parsing
  // ------------------------------------------------------------------

  @Post('parse')
  @Roles(...WRITE_ROLES)
  parseInbound(@Req() req: any, @Body() body: any) {
    return this.ediService.parseInbound(req.user, {
      partner_id: body.partner_id,
      standard: body.standard,
      payload: body.payload,
      direction: body.direction || 'INBOUND',
    });
  }

  // ------------------------------------------------------------------
  // Outbound generation
  // ------------------------------------------------------------------

  @Post('generate')
  @Roles(...WRITE_ROLES)
  generateOutbound(@Req() req: any, @Body() body: any) {
    return this.ediService.generateOutbound(req.user, {
      partner_id: body.partner_id,
      transaction_type: body.transaction_type,
      standard: body.standard,
      data: body.data,
      mapping_id: body.mapping_id,
    });
  }

  // ------------------------------------------------------------------
  // Translation
  // ------------------------------------------------------------------

  @Post('translate/to-domain/:transactionSetId')
  @Roles(...WRITE_ROLES)
  translateToDomain(
    @Req() req: any,
    @Param('transactionSetId', ParseUUIDPipe) transactionSetId: string,
  ) {
    return this.ediService.translateToDomain(req.user.organization_id, transactionSetId);
  }

  @Post('translate/batch/:interchangeId')
  @Roles(...WRITE_ROLES)
  translateBatch(
    @Req() req: any,
    @Param('interchangeId', ParseUUIDPipe) interchangeId: string,
  ) {
    return this.ediService.translateToDomainBatch(req.user.organization_id, interchangeId);
  }

  // ------------------------------------------------------------------
  // Interchanges / Transactions / Stats (frontend contract)
  // ------------------------------------------------------------------

  @Get('interchanges')
  @Roles(...READ_ROLES)
  listInterchanges(
    @Req() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
    @Query('direction') direction?: string,
  ) {
    return this.ediService.listInterchanges(req.user.organization_id, {
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 50,
      status,
      direction,
    });
  }

  @Get('transactions')
  @Roles(...READ_ROLES)
  listTransactions(
    @Req() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
    @Query('transaction_type') transaction_type?: string,
  ) {
    return this.ediService.listTransactions(req.user.organization_id, {
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 50,
      status,
      transaction_type,
    });
  }

  @Get('stats')
  @Roles(...READ_ROLES)
  ediStats(@Req() req: any) {
    return this.ediService.getEdiStats(req.user.organization_id);
  }

  // ------------------------------------------------------------------
  // Acknowledgments
  // ------------------------------------------------------------------

  @Post('acknowledgments/:interchangeId')
  @Roles(...WRITE_ROLES)
  generateAcknowledgment(
    @Req() req: any,
    @Param('interchangeId', ParseUUIDPipe) interchangeId: string,
    @Body() body: any,
  ) {
    return this.ediService.generateAcknowledgment(
      req.user.organization_id,
      req.user.id,
      interchangeId,
      body.result || 'A',
      body.note,
    );
  }

  @Get('acknowledgments')
  @Roles(...READ_ROLES)
  listAcknowledgments(
    @Req() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('ack_type') ackType?: string,
    @Query('status') status?: string,
  ) {
    return this.ediService.listAcknowledgments(req.user.organization_id, {
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
      ack_type: ackType,
      status,
    });
  }

  // ------------------------------------------------------------------
  // Messages / transport
  // ------------------------------------------------------------------

  @Get('messages')
  @Roles(...READ_ROLES)
  listMessages(
    @Req() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('direction') direction?: string,
    @Query('status') status?: string,
    @Query('protocol') protocol?: string,
  ) {
    return this.ediService.listMessages(req.user.organization_id, {
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
      direction,
      status,
      protocol,
    });
  }

  @Post('messages/:id/retry')
  @Roles(...WRITE_ROLES)
  retryMessage(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.ediService.retryMessage(req.user.organization_id, req.user.id, id);
  }

  // ------------------------------------------------------------------
  // Mappings
  // ------------------------------------------------------------------

  @Get('mappings')
  @Roles(...READ_ROLES)
  listMappings(
    @Req() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('transaction_type') transactionType?: string,
    @Query('direction') direction?: string,
  ) {
    return this.ediService.listMappings(req.user.organization_id, {
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
      transaction_type: transactionType,
      direction,
    });
  }

  @Get('mappings/:id')
  @Roles(...READ_ROLES)
  getMapping(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.ediService.getMapping(req.user.organization_id, id);
  }

  @Post('mappings')
  @Roles(...WRITE_ROLES)
  createMapping(@Req() req: any, @Body() body: any) {
    return this.ediService.createMapping(req.user.organization_id, req.user.id, body);
  }

  @Post('mappings/:id/activate')
  @Roles(...WRITE_ROLES)
  activateMapping(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.ediService.activateMapping(req.user.organization_id, req.user.id, id);
  }

  // ------------------------------------------------------------------
  // Validation
  // ------------------------------------------------------------------

  @Post('validate')
  @Roles(...READ_ROLES)
  validateEdi(@Req() req: any, @Body() body: any) {
    return this.validation.validateEdi(body.payload, body.standard);
  }

  @Post('validate/transaction')
  @Roles(...READ_ROLES)
  validateTransaction(@Req() req: any, @Body() body: any) {
    return this.validation.validateTransactionSet(body.transaction_type, body.segments);
  }
}
