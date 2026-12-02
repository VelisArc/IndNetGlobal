import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

import { EdiGatewayService } from './edi-gateway.service';
import {
  EdiTradingPartner,
  EdiTransaction,
  EdiAcknowledgment,
  EdiMessage,
  EdiStandard,
  EdiTransactionType,
  EdiTransactionDirection,
  EdiTransactionStatus,
  EdiMessageStatus,
} from './entities';

const EDI_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.SUPPLY_CHAIN_MANAGER,
  Role.LOGISTICS_MANAGER,
  Role.VIEWER,
];

const EDI_WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.SUPPLY_CHAIN_MANAGER,
  Role.LOGISTICS_MANAGER,
];

@ApiTags('EDI Gateway')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/edi-gateway')
export class EdiGatewayController {
  constructor(private readonly ediService: EdiGatewayService) {}

  // ==================== TRADING PARTNERS ====================

  @Get('partners')
  @Roles(...EDI_ROLES)
  @ApiOperation({ summary: 'List EDI trading partners' })
  @ApiResponse({ status: 200, type: [EdiTradingPartner] })
  async listPartners(@Request() req: any): Promise<EdiTradingPartner[]> {
    return this.ediService.getPartners(req.user.organization_id);
  }

  @Post('partners')
  @Roles(...EDI_WRITE_ROLES)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create an EDI trading partner' })
  @ApiResponse({ status: 201, type: EdiTradingPartner })
  async createPartner(
    @Request() req: any,
    @Body() data: {
      partner_code: string;
      partner_name: string;
      standard: EdiStandard;
      sender_id?: string;
      receiver_id?: string;
      x12?: Record<string, any>;
      edifact?: Record<string, any>;
      communication?: Record<string, any>;
      supported_transaction_types?: EdiTransactionType[];
      is_primary?: boolean;
      metadata?: Record<string, any>;
    },
  ): Promise<EdiTradingPartner> {
    return this.ediService.createPartner(req.user.organization_id, req.user.sub, data);
  }

  @Get('partners/:id')
  @Roles(...EDI_ROLES)
  @ApiOperation({ summary: 'Get an EDI trading partner' })
  @ApiResponse({ status: 200, type: EdiTradingPartner })
  async getPartner(@Request() req: any, @Param('id') id: string): Promise<EdiTradingPartner> {
    return this.ediService.getPartner(req.user.organization_id, id);
  }

  @Put('partners/:id')
  @Roles(...EDI_WRITE_ROLES)
  @ApiOperation({ summary: 'Update an EDI trading partner' })
  @ApiResponse({ status: 200, type: EdiTradingPartner })
  async updatePartner(
    @Request() req: any,
    @Param('id') id: string,
    @Body() data: Partial<{
      partner_code: string;
      partner_name: string;
      standard: EdiStandard;
      sender_id: string;
      receiver_id: string;
      x12: Record<string, any>;
      edifact: Record<string, any>;
      communication: Record<string, any>;
      supported_transaction_types: EdiTransactionType[];
      is_primary: boolean;
      metadata: Record<string, any>;
      is_active: boolean;
    }>,
  ): Promise<EdiTradingPartner> {
    return this.ediService.updatePartner(req.user.organization_id, id, req.user.sub, data);
  }

  @Delete('partners/:id')
  @Roles(...EDI_WRITE_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an EDI trading partner' })
  async deletePartner(@Request() req: any, @Param('id') id: string): Promise<void> {
    return this.ediService.deletePartner(req.user.organization_id, id, req.user.sub);
  }

  // ==================== TRANSACTIONS ====================

  @Get('transactions')
  @Roles(...EDI_ROLES)
  @ApiOperation({ summary: 'List EDI transactions' })
  @ApiResponse({ status: 200, description: 'Paginated EDI transactions' })
  @ApiQuery({ name: 'status', enum: EdiTransactionStatus, required: false })
  @ApiQuery({ name: 'transaction_type', enum: EdiTransactionType, required: false })
  @ApiQuery({ name: 'direction', enum: EdiTransactionDirection, required: false })
  @ApiQuery({ name: 'partner_id', required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  @ApiQuery({ name: 'offset', type: Number, required: false })
  async listTransactions(
    @Request() req: any,
    @Query() query: {
      status?: EdiTransactionStatus;
      transaction_type?: EdiTransactionType;
      direction?: EdiTransactionDirection;
      partner_id?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ data: EdiTransaction[]; total: number }> {
    return this.ediService.getTransactions(req.user.organization_id, query);
  }

  @Post('transactions')
  @Roles(...EDI_WRITE_ROLES)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create/ingest an EDI transaction' })
  @ApiResponse({ status: 201, type: EdiTransaction })
  async createTransaction(
    @Request() req: any,
    @Body() data: {
      partner_id?: string;
      standard: EdiStandard;
      transaction_type: EdiTransactionType;
      direction: EdiTransactionDirection;
      raw_payload?: string;
      related_po_id?: string;
      related_invoice_id?: string;
      related_asn_id?: string;
      business_data?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<EdiTransaction> {
    return this.ediService.createTransaction(req.user.organization_id, req.user.sub, data);
  }

  @Get('transactions/:id')
  @Roles(...EDI_ROLES)
  @ApiOperation({ summary: 'Get an EDI transaction' })
  @ApiResponse({ status: 200, type: EdiTransaction })
  async getTransaction(@Request() req: any, @Param('id') id: string): Promise<EdiTransaction> {
    return this.ediService.getTransaction(req.user.organization_id, id);
  }

  @Post('transactions/:id/acknowledge')
  @Roles(...EDI_WRITE_ROLES)
  @ApiOperation({ summary: 'Acknowledge an EDI transaction' })
  @ApiResponse({ status: 200, type: EdiAcknowledgment })
  async acknowledgeTransaction(
    @Request() req: any,
    @Param('id') id: string,
    @Body() data: {
      ack_code: string;
      status: 'accepted' | 'accepted_with_errors' | 'rejected';
      ack_description?: string;
      rejected_segments?: Array<{ segment: string; position: number; code: string; message: string }>;
    },
  ): Promise<EdiAcknowledgment> {
    return this.ediService.acknowledgeTransaction(req.user.organization_id, id, req.user.sub, data);
  }

  // ==================== MESSAGES ====================

  @Get('messages')
  @Roles(...EDI_ROLES)
  @ApiOperation({ summary: 'List EDI messages' })
  @ApiResponse({ status: 200, description: 'Paginated EDI messages' })
  @ApiQuery({ name: 'status', enum: EdiMessageStatus, required: false })
  @ApiQuery({ name: 'partner_id', required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  @ApiQuery({ name: 'offset', type: Number, required: false })
  async listMessages(
    @Request() req: any,
    @Query() query: {
      status?: EdiMessageStatus;
      partner_id?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ data: EdiMessage[]; total: number }> {
    return this.ediService.getMessages(req.user.organization_id, query);
  }

  @Post('messages')
  @Roles(...EDI_WRITE_ROLES)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create an EDI message' })
  @ApiResponse({ status: 201, type: EdiMessage })
  async createMessage(
    @Request() req: any,
    @Body() data: {
      partner_id?: string;
      standard: EdiStandard;
      message_reference?: string;
      content: string;
      transport_details?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<EdiMessage> {
    return this.ediService.createMessage(req.user.organization_id, req.user.sub, data);
  }

  // ==================== DASHBOARD ====================

  @Get('dashboard')
  @Roles(...EDI_ROLES)
  @ApiOperation({ summary: 'Get EDI gateway dashboard metrics' })
  @ApiResponse({ status: 200, description: 'EDI dashboard summary' })
  async getDashboard(@Request() req: any): Promise<any> {
    return this.ediService.getDashboard(req.user.organization_id);
  }
}
