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

import { MftService } from './mft.service';
import {
  MftConnection,
  MftTransfer,
  MftMessage,
  MftProtocol,
  MftConnectionStatus,
  MftTransferDirection,
  MftTransferStatus,
  MftMessageDisposition,
} from './entities';

const MFT_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.SUPPLY_CHAIN_MANAGER,
  Role.LOGISTICS_MANAGER,
  Role.VIEWER,
];

const MFT_WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.SUPPLY_CHAIN_MANAGER,
  Role.LOGISTICS_MANAGER,
];

@ApiTags('Managed File Transfer')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/mft')
export class MftController {
  constructor(private readonly mftService: MftService) {}

  // ==================== CONNECTIONS ====================

  @Get('connections')
  @Roles(...MFT_ROLES)
  @ApiOperation({ summary: 'List MFT connections' })
  @ApiResponse({ status: 200, type: [MftConnection] })
  async listConnections(@Request() req: any): Promise<MftConnection[]> {
    return this.mftService.getConnections(req.user.organization_id);
  }

  @Post('connections')
  @Roles(...MFT_WRITE_ROLES)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create an MFT connection' })
  @ApiResponse({ status: 201, type: MftConnection })
  async createConnection(
    @Request() req: any,
    @Body() data: {
      endpoint_name: string;
      protocol: MftProtocol;
      host: string;
      port?: number;
      username?: string;
      password?: string;
      private_key_ref?: string;
      certificate_ref?: string;
      as2_config?: Record<string, any>;
      sftp_config?: Record<string, any>;
      remote_directories?: Record<string, any>;
      is_active?: boolean;
      metadata?: Record<string, any>;
    },
  ): Promise<MftConnection> {
    return this.mftService.createConnection(req.user.organization_id, req.user.sub, data);
  }

  @Get('connections/:id')
  @Roles(...MFT_ROLES)
  @ApiOperation({ summary: 'Get an MFT connection' })
  @ApiResponse({ status: 200, type: MftConnection })
  async getConnection(@Request() req: any, @Param('id') id: string): Promise<MftConnection> {
    return this.mftService.getConnection(req.user.organization_id, id);
  }

  @Put('connections/:id')
  @Roles(...MFT_WRITE_ROLES)
  @ApiOperation({ summary: 'Update an MFT connection' })
  @ApiResponse({ status: 200, type: MftConnection })
  async updateConnection(
    @Request() req: any,
    @Param('id') id: string,
    @Body() data: Partial<{
      endpoint_name: string;
      protocol: MftProtocol;
      host: string;
      port: number;
      username: string;
      password: string;
      private_key_ref: string;
      certificate_ref: string;
      as2_config: Record<string, any>;
      sftp_config: Record<string, any>;
      remote_directories: Record<string, any>;
      is_active: boolean;
      metadata: Record<string, any>;
    }>,
  ): Promise<MftConnection> {
    return this.mftService.updateConnection(req.user.organization_id, id, req.user.sub, data);
  }

  @Delete('connections/:id')
  @Roles(...MFT_WRITE_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an MFT connection' })
  async deleteConnection(@Request() req: any, @Param('id') id: string): Promise<void> {
    return this.mftService.deleteConnection(req.user.organization_id, id, req.user.sub);
  }

  @Post('connections/:id/test')
  @Roles(...MFT_WRITE_ROLES)
  @ApiOperation({ summary: 'Test an MFT connection' })
  @ApiResponse({ status: 200, description: 'Connection test result' })
  async testConnection(@Request() req: any, @Param('id') id: string): Promise<any> {
    return this.mftService.testConnection(req.user.organization_id, id, req.user.sub);
  }

  // ==================== TRANSFERS ====================

  @Get('transfers')
  @Roles(...MFT_ROLES)
  @ApiOperation({ summary: 'List MFT transfers' })
  @ApiResponse({ status: 200, description: 'Paginated MFT transfers' })
  @ApiQuery({ name: 'status', enum: MftTransferStatus, required: false })
  @ApiQuery({ name: 'direction', enum: MftTransferDirection, required: false })
  @ApiQuery({ name: 'connection_id', required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  @ApiQuery({ name: 'offset', type: Number, required: false })
  async listTransfers(
    @Request() req: any,
    @Query() query: {
      status?: MftTransferStatus;
      direction?: MftTransferDirection;
      connection_id?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ data: MftTransfer[]; total: number }> {
    return this.mftService.getTransfers(req.user.organization_id, query);
  }

  @Post('transfers')
  @Roles(...MFT_WRITE_ROLES)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create an MFT transfer' })
  @ApiResponse({ status: 201, type: MftTransfer })
  async createTransfer(
    @Request() req: any,
    @Body() data: {
      connection_id?: string;
      direction: MftTransferDirection;
      remote_path: string;
      local_path?: string;
      file_name: string;
      file_size: number;
      mime_type?: string;
      max_retries?: number;
      metadata?: Record<string, any>;
    },
  ): Promise<MftTransfer> {
    return this.mftService.createTransfer(req.user.organization_id, req.user.sub, data);
  }

  @Post('transfers/:id/process')
  @Roles(...MFT_WRITE_ROLES)
  @ApiOperation({ summary: 'Process (execute) an MFT transfer' })
  @ApiResponse({ status: 200, type: MftTransfer })
  async processTransfer(@Request() req: any, @Param('id') id: string): Promise<MftTransfer> {
    return this.mftService.processTransfer(req.user.organization_id, id);
  }

  // ==================== MESSAGES ====================

  @Get('messages')
  @Roles(...MFT_ROLES)
  @ApiOperation({ summary: 'List MFT messages' })
  @ApiResponse({ status: 200, description: 'Paginated MFT messages' })
  @ApiQuery({ name: 'disposition', enum: MftMessageDisposition, required: false })
  @ApiQuery({ name: 'connection_id', required: false })
  @ApiQuery({ name: 'protocol', enum: MftProtocol, required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  @ApiQuery({ name: 'offset', type: Number, required: false })
  async listMessages(
    @Request() req: any,
    @Query() query: {
      disposition?: MftMessageDisposition;
      connection_id?: string;
      protocol?: MftProtocol;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ data: MftMessage[]; total: number }> {
    return this.mftService.getMessages(req.user.organization_id, query);
  }

  @Post('messages')
  @Roles(...MFT_WRITE_ROLES)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create an MFT message' })
  @ApiResponse({ status: 201, type: MftMessage })
  async createMessage(
    @Request() req: any,
    @Body() data: {
      connection_id?: string;
      message_id: string;
      protocol: MftProtocol;
      subject: string;
      headers?: string;
      body?: string;
      attachments?: Array<{ name: string; size: number; path: string; checksum: string }>;
      disposition?: MftMessageDisposition;
      metadata?: Record<string, any>;
    },
  ): Promise<MftMessage> {
    return this.mftService.createMessage(req.user.organization_id, req.user.sub, data);
  }

  // ==================== DASHBOARD ====================

  @Get('dashboard')
  @Roles(...MFT_ROLES)
  @ApiOperation({ summary: 'Get MFT dashboard metrics' })
  @ApiResponse({ status: 200, description: 'MFT dashboard summary' })
  async getDashboard(@Request() req: any): Promise<any> {
    return this.mftService.getDashboard(req.user.organization_id);
  }
}
