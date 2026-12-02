import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { BlockchainProvenanceService } from './blockchain-provenance.service';
import { CreateProvenanceRecordDto } from './dto/create-provenance-record.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { OrganizationScopeGuard } from '../guards/org-scope.guard';

@ApiTags('Blockchain Provenance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrganizationScopeGuard, RolesGuard)
@Controller('api/v1/private/blockchain-provenance')
export class BlockchainProvenanceController {
  constructor(private readonly service: BlockchainProvenanceService) {}

  // ==================== PROVENANCE RECORDS ====================

  @Post('records')
  @Roles('admin', 'manager', 'supply_chain_manager', 'quality_manager')
  @ApiOperation({ summary: 'Create a new provenance record' })
  @ApiResponse({ status: 201, description: 'Record created successfully' })
  async createRecord(@Body() dto: CreateProvenanceRecordDto, @Request() req: any) {
    return this.service.createRecord(dto, req.user.id);
  }

  @Get('records')
  @Roles('admin', 'manager', 'supply_chain_manager', 'quality_manager', 'viewer')
  @ApiOperation({ summary: 'List provenance records' })
  @ApiResponse({ status: 200, description: 'List of records' })
  async listRecords(@Query() query: any, @Request() req: any) {
    return this.service.listRecords(query, req.user.organization_id);
  }

  @Get('records/stats')
  @Roles('admin', 'manager', 'supply_chain_manager', 'quality_manager', 'viewer')
  @ApiOperation({ summary: 'Get provenance statistics' })
  @ApiResponse({ status: 200, description: 'Provenance statistics' })
  async getStats(@Request() req: any) {
    return this.service.getProvenanceStats(req.user.organization_id);
  }

  @Get('records/:id')
  @Roles('admin', 'manager', 'supply_chain_manager', 'quality_manager', 'viewer')
  @ApiOperation({ summary: 'Get provenance record details' })
  @ApiResponse({ status: 200, description: 'Record details' })
  async getRecord(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.getRecord(id, req.user.organization_id);
  }

  @Get('records/:id/timeline')
  @Roles('admin', 'manager', 'supply_chain_manager', 'quality_manager', 'viewer')
  @ApiOperation({ summary: 'Get full provenance timeline for a record' })
  @ApiResponse({ status: 200, description: 'Record timeline with all events' })
  async getRecordTimeline(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.getRecordTimeline(id, req.user.organization_id);
  }

  @Get('records/:id/verify')
  @Roles('admin', 'manager', 'supply_chain_manager', 'quality_manager', 'viewer')
  @ApiOperation({ summary: 'Verify provenance chain integrity' })
  @ApiResponse({ status: 200, description: 'Verification result' })
  async verifyChain(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.verifyProvenanceChain(id, req.user.organization_id);
  }

  @Get('records/:id/with-events')
  @Roles('admin', 'manager', 'supply_chain_manager', 'quality_manager', 'viewer')
  @ApiOperation({ summary: 'Get record with all events' })
  @ApiResponse({ status: 200, description: 'Record with events' })
  async getRecordWithEvents(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.getRecordWithEvents(id, req.user.organization_id);
  }

  @Put('records/:id')
  @Roles('admin', 'manager', 'supply_chain_manager', 'quality_manager')
  @ApiOperation({ summary: 'Update a provenance record' })
  @ApiResponse({ status: 200, description: 'Record updated successfully' })
  async updateRecord(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: Partial<CreateProvenanceRecordDto>,
    @Request() req: any,
  ) {
    return this.service.updateRecord(id, dto, req.user.id, req.user.organization_id);
  }

  @Delete('records/:id')
  @Roles('admin', 'manager', 'supply_chain_manager')
  @ApiOperation({ summary: 'Delete a provenance record' })
  @ApiResponse({ status: 204, description: 'Record deleted successfully' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteRecord(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.deleteRecord(id, req.user.organization_id);
  }

  // ==================== EVENTS ====================

  @Post('events')
  @Roles('admin', 'manager', 'supply_chain_manager', 'quality_manager')
  @ApiOperation({ summary: 'Create a provenance event' })
  @ApiResponse({ status: 201, description: 'Event created successfully' })
  async createEvent(@Body() data: any, @Request() req: any) {
    return this.service.createEvent({
      ...data,
      organization_id: req.user.organization_id,
      created_by: req.user.id,
    });
  }

  @Get('events')
  @Roles('admin', 'manager', 'supply_chain_manager', 'quality_manager', 'viewer')
  @ApiOperation({ summary: 'List provenance events' })
  @ApiResponse({ status: 200, description: 'List of events' })
  async listEvents(@Query() query: any, @Request() req: any) {
    return this.service.listEvents(query, req.user.organization_id);
  }

  @Get('events/:id')
  @Roles('admin', 'manager', 'supply_chain_manager', 'quality_manager', 'viewer')
  @ApiOperation({ summary: 'Get event details' })
  @ApiResponse({ status: 200, description: 'Event details' })
  async getEvent(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.getEvent(id, req.user.organization_id);
  }

  // ==================== SMART CONTRACTS ====================

  @Post('contracts')
  @Roles('admin', 'platform_admin', 'blockchain_admin')
  @ApiOperation({ summary: 'Deploy a new smart contract' })
  @ApiResponse({ status: 201, description: 'Contract deployment initiated' })
  async deployContract(@Body() data: any, @Request() req: any) {
    return this.service.deployContract({
      ...data,
      organization_id: req.user.organization_id,
      created_by: req.user.id,
    });
  }

  @Put('contracts/:id/deployment')
  @Roles('admin', 'platform_admin', 'blockchain_admin')
  @ApiOperation({ summary: 'Update contract deployment info' })
  @ApiResponse({ status: 200, description: 'Contract deployment updated' })
  async updateContractDeployment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: any,
  ) {
    return this.service.updateContractDeployment(id, data);
  }

  @Get('contracts')
  @Roles('admin', 'manager', 'blockchain_admin', 'viewer')
  @ApiOperation({ summary: 'List smart contracts' })
  @ApiResponse({ status: 200, description: 'List of contracts' })
  async listContracts(@Query() query: any, @Request() req: any) {
    return this.service.listContracts(query, req.user.organization_id);
  }

  @Get('contracts/:id')
  @Roles('admin', 'manager', 'blockchain_admin', 'viewer')
  @ApiOperation({ summary: 'Get contract details' })
  @ApiResponse({ status: 200, description: 'Contract details' })
  async getContract(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.getContract(id, req.user.organization_id);
  }

  // ==================== BLOCKCHAIN TRANSACTIONS ====================

  @Post('transactions')
  @Roles('admin', 'blockchain_admin')
  @ApiOperation({ summary: 'Submit a blockchain transaction' })
  @ApiResponse({ status: 201, description: 'Transaction submitted' })
  async submitTransaction(@Body() data: any, @Request() req: any) {
    return this.service.submitTransaction({
      ...data,
      organization_id: req.user.organization_id,
      submitted_by: req.user.id,
    });
  }

  @Put('transactions/:id/status')
  @Roles('admin', 'blockchain_admin')
  @ApiOperation({ summary: 'Update transaction status (from blockchain listener)' })
  @ApiResponse({ status: 200, description: 'Transaction status updated' })
  async updateTransactionStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: any,
  ) {
    return this.service.updateTransactionStatus(id, data);
  }

  @Get('transactions')
  @Roles('admin', 'manager', 'blockchain_admin', 'viewer')
  @ApiOperation({ summary: 'List blockchain transactions' })
  @ApiResponse({ status: 200, description: 'List of transactions' })
  async listTransactions(@Query() query: any, @Request() req: any) {
    return this.service.listTransactions(query, req.user.organization_id);
  }

  @Get('transactions/:id')
  @Roles('admin', 'manager', 'blockchain_admin', 'viewer')
  @ApiOperation({ summary: 'Get transaction details' })
  @ApiResponse({ status: 200, description: 'Transaction details' })
  async getTransaction(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.service.getTransaction(id, req.user.organization_id);
  }
}