import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { SmartContractIntelligenceService } from '../services/smart-contract-intelligence.service';
import {
  CreateContractDto,
  UpdateContractDto,
  ListContractsDto,
  ContractResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Smart Contract Intelligence')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/smart-contract-intelligence')
export class SmartContractIntelligenceController {
  constructor(private readonly service: SmartContractIntelligenceService) {}

  @Post('contracts')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a smart contract' })
  @ApiResponse({ status: 201, type: ContractResponseDto })
  async createContract(
    @Req() req: any,
    @Body() dto: CreateContractDto,
  ): Promise<ContractResponseDto> {
    return this.service.createContract(dto, req.orgId, req.user?.id);
  }

  @Get('contracts')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List smart contracts' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'contract_type', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listContracts(
    @Req() req: any,
    @Query() dto: ListContractsDto,
  ): Promise<any> {
    return this.service.listContracts(dto, req.orgId);
  }

  @Get('contracts/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a smart contract by id' })
  @ApiResponse({ status: 200, type: ContractResponseDto })
  async getContract(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<ContractResponseDto> {
    return this.service.getContract(id, req.orgId);
  }

  @Put('contracts/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a smart contract' })
  @ApiResponse({ status: 200, type: ContractResponseDto })
  async updateContract(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateContractDto,
  ): Promise<ContractResponseDto> {
    return this.service.updateContract(id, dto, req.orgId);
  }

  @Delete('contracts/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a smart contract' })
  async deleteContract(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteContract(id, req.orgId);
  }

  @Post('contracts/:id/deploy')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Deploy a smart contract' })
  @ApiResponse({ status: 200 })
  async deployContract(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.deployContract(
      id,
      req.orgId,
      body.contract_address,
      body.transaction_hash,
      body.block_number,
    );
  }

  @Post('contracts/:id/verify')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Verify a smart contract' })
  @ApiResponse({ status: 200 })
  async verifyContract(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.verifyContract(id, req.orgId, body.source_code, body.abi);
  }

  @Post('contracts/:id/audit')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Request a smart contract audit' })
  @ApiResponse({ status: 201 })
  async requestAudit(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.requestAudit(
      id,
      req.orgId,
      body.auditor_id,
      body.audit_title,
      body.description,
    );
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get smart contract statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
