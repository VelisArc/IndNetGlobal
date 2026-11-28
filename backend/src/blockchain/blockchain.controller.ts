import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  BadRequestException,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';
import { BlockchainService } from './blockchain.service';
import { SmartContractService } from './smart-contract.service';
import { TraceabilityService } from './traceability.service';
import { TokenizationService } from './tokenization.service';
import { OracleService } from './oracle.service';
import {
  BlockchainNetwork,
  NetworkType,
  NetworkStatus,
  ConsensusMechanism,
} from './entities/blockchain-network.entity';
import {
  SmartContract,
  ContractStandard,
  ContractStatus,
} from './entities/smart-contract.entity';
import { Transaction, TransactionStatus, TransactionType } from './entities/transaction.entity';
import { Token, TokenType, TokenStandard, TokenStatus } from './entities/token.entity';
import {
  TraceabilityRecord,
  TraceabilityEventType,
  TraceabilityStatus,
} from './entities/traceability-record.entity';
import {
  SupplyChainEvent,
  SupplyChainEventType,
  EventSource,
} from './entities/supply-chain-event.entity';
import { OracleDataFeed, OracleType, OracleStatus } from './entities/oracle-data-feed.entity';

interface Actor {
  id: string;
  organization_id: string;
  role: string;
  first_name?: string;
  last_name?: string;
}

@ApiTags('blockchain')
@ApiBearerAuth()
@Controller('api/v1/private/blockchain')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class BlockchainController {
  constructor(
    private readonly blockchainService: BlockchainService,
    private readonly smartContractService: SmartContractService,
    private readonly traceabilityService: TraceabilityService,
    private readonly tokenizationService: TokenizationService,
    private readonly oracleService: OracleService,
  ) {}

  private getActor(user: User): Actor {
    return {
      id: user.id,
      organization_id: user.organization_id,
      role: user.role,
      first_name: user.first_name,
      last_name: user.last_name,
    };
  }

  // ============ NETWORKS ============

  @Post('networks')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin')
  @ApiOperation({ summary: 'Create blockchain network configuration' })
  async createNetwork(@CurrentUser() user: User, @Body() dto: Partial<BlockchainNetwork>) {
    return this.blockchainService.createNetwork({ ...dto, organizationId: this.getActor(user).organization_id });
  }

  @Get('networks')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'blockchain_viewer')
  @ApiOperation({ summary: 'List blockchain networks' })
  async listNetworks(@CurrentUser() user: User) {
    return this.blockchainService.getNetworks(this.getActor(user).organization_id);
  }

  @Get('networks/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'blockchain_viewer')
  @ApiOperation({ summary: 'Get network details' })
  @ApiParam({ name: 'id', description: 'Network ID' })
  async getNetwork(@CurrentUser() user: User, @Param('id') id: string) {
    return this.blockchainService.getNetwork(id);
  }

  @Get('networks/:id/stats')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'blockchain_viewer')
  @ApiOperation({ summary: 'Get network statistics' })
  @ApiParam({ name: 'id', description: 'Network ID' })
  async getNetworkStats(@Param('id') id: string) {
    return this.blockchainService.getNetworkStats(id);
  }

  @Put('networks/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin')
  @ApiOperation({ summary: 'Update network configuration' })
  @ApiParam({ name: 'id', description: 'Network ID' })
  async updateNetwork(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: Partial<BlockchainNetwork>) {
    return this.blockchainService.updateNetwork(id, dto);
  }

  // ============ SMART CONTRACTS ============

  @Get('contracts/templates')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'blockchain_viewer')
  @ApiOperation({ summary: 'Get available contract templates' })
  async getContractTemplates() {
    return this.smartContractService.getTemplates();
  }

  @Post('contracts/deploy')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin')
  @ApiOperation({ summary: 'Deploy smart contract from template' })
  async deployContract(
    @CurrentUser() user: User,
    @Body() dto: {
      templateKey: string;
      networkId: string;
      constructorArgs: Record<string, any>;
      verifySource?: boolean;
      tags?: string[];
    }
  ) {
    return this.smartContractService.deployFromTemplate(
      dto.templateKey,
      dto.networkId,
      dto.constructorArgs,
      { verifySource: dto.verifySource, tags: dto.tags }
    );
  }

  @Get('contracts')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'blockchain_viewer')
  @ApiOperation({ summary: 'List smart contracts' })
  @ApiQuery({ name: 'networkId', required: false })
  async listContracts(@CurrentUser() user: User, @Query('networkId') networkId?: string) {
    return this.blockchainService.getContracts(this.getActor(user).organization_id, networkId);
  }

  @Get('contracts/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'blockchain_viewer')
  @ApiOperation({ summary: 'Get contract details' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  async getContract(@Param('id') id: string) {
    return this.blockchainService.getContract(id);
  }

  @Post('contracts/:id/call')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'blockchain_operator')
  @ApiOperation({ summary: 'Call contract function (write)' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  async callContractFunction(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: {
      functionName: string;
      args: any[];
      value?: string;
      gasLimit?: string;
    }
  ) {
    return this.blockchainService.callContractFunction(id, dto.functionName, dto.args, {
      value: dto.value,
      gasLimit: dto.gasLimit,
    });
  }

  @Get('contracts/:id/read')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'blockchain_viewer', 'blockchain_operator')
  @ApiOperation({ summary: 'Read contract function (view/pure)' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiQuery({ name: 'function', required: true })
  @ApiQuery({ name: 'args', required: false, type: [String] })
  @ApiQuery({ name: 'blockTag', required: false })
  async readContractFunction(
    @Param('id') id: string,
    @Query('function') functionName: string,
    @Query('args') args?: string | string[],
    @Query('blockTag') blockTag?: string,
  ) {
    const parsedArgs = !args ? [] : Array.isArray(args) ? args : JSON.parse(args);
    return this.blockchainService.readContractFunction(id, functionName, parsedArgs, blockTag);
  }

  @Get('contracts/:id/events')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'blockchain_viewer')
  @ApiOperation({ summary: 'Get contract events' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiQuery({ name: 'eventName', required: true })
  @ApiQuery({ name: 'fromBlock', required: false, type: Number })
  @ApiQuery({ name: 'toBlock', required: false, type: Number })
  @ApiQuery({ name: 'filters', required: false, type: 'object' })
  async getContractEvents(
    @Param('id') id: string,
    @Query('eventName') eventName: string,
    @Query('fromBlock') fromBlock?: number,
    @Query('toBlock') toBlock?: number,
    @Query('filters') filters?: string,
  ) {
    return this.smartContractService.getContractEvents(id, eventName, fromBlock, toBlock, filters ? JSON.parse(filters) : undefined);
  }

  @Post('contracts/:id/estimate-gas')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'blockchain_operator')
  @ApiOperation({ summary: 'Estimate gas for contract function' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  async estimateGas(
    @Param('id') id: string,
    @Body() dto: {
      functionName: string;
      args: any[];
      value?: string;
      from?: string;
    }
  ) {
    return this.smartContractService.estimateGas(id, dto.functionName, dto.args, {
      value: dto.value,
      from: dto.from,
    });
  }

  @Post('contracts/:id/simulate')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'blockchain_operator')
  @ApiOperation({ summary: 'Simulate contract function call' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  async simulateTransaction(
    @Param('id') id: string,
    @Body() dto: {
      functionName: string;
      args: any[];
      value?: string;
      from?: string;
      blockTag?: string;
    }
  ) {
    return this.smartContractService.simulateTransaction(id, dto.functionName, dto.args, {
      value: dto.value,
      from: dto.from,
      blockTag: dto.blockTag,
    });
  }

  // ============ TRANSACTIONS ============

  @Post('transactions')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'blockchain_operator')
  @ApiOperation({ summary: 'Send transaction' })
  async sendTransaction(
    @CurrentUser() user: User,
    @Body() dto: {
      networkId: string;
      fromAddress: string;
      toAddress?: string;
      value?: string;
      data?: string;
      gasLimit?: string;
      gasPrice?: string;
      maxFeePerGas?: string;
      maxPriorityFeePerGas?: string;
      contractId?: string;
      functionName?: string;
      functionArgs?: any[];
    }
  ) {
    return this.blockchainService.sendTransaction({ ...dto, fromAddress: dto.fromAddress });
  }

  @Get('transactions')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'blockchain_viewer', 'blockchain_operator')
  @ApiOperation({ summary: 'List transactions' })
  @ApiQuery({ name: 'networkId', required: false })
  @ApiQuery({ name: 'contractId', required: false })
  @ApiQuery({ name: 'fromAddress', required: false })
  @ApiQuery({ name: 'toAddress', required: false })
  @ApiQuery({ name: 'status', required: false, enum: TransactionStatus })
  @ApiQuery({ name: 'type', required: false, enum: TransactionType })
  @ApiQuery({ name: 'fromBlock', required: false, type: Number })
  @ApiQuery({ name: 'toBlock', required: false, type: Number })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async listTransactions(@CurrentUser() user: User, @Query() query: any) {
    return this.blockchainService.getTransactions({
      ...query,
      organizationId: this.getActor(user).organization_id,
    });
  }

  @Get('transactions/:hash')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'blockchain_viewer', 'blockchain_operator')
  @ApiOperation({ summary: 'Get transaction by hash' })
  @ApiParam({ name: 'hash', description: 'Transaction hash' })
  @ApiQuery({ name: 'networkId', required: false })
  async getTransaction(@Param('hash') hash: string, @Query('networkId') networkId?: string) {
    return this.blockchainService.getTransaction(hash, networkId);
  }

  // ============ TOKENS ============

  @Post('tokens/register')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin')
  @ApiOperation({ summary: 'Register token from deployed contract' })
  async registerToken(@CurrentUser() user: User, @Body() dto: Partial<Token>) {
    return this.blockchainService.registerToken({ ...dto, organizationId: this.getActor(user).organization_id });
  }

  @Get('tokens')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'blockchain_viewer')
  @ApiOperation({ summary: 'List tokens' })
  @ApiQuery({ name: 'networkId', required: false })
  async listTokens(@CurrentUser() user: User, @Query('networkId') networkId?: string) {
    return this.blockchainService.getTokens(this.getActor(user).organization_id, networkId);
  }

  @Get('tokens/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'blockchain_viewer')
  @ApiOperation({ summary: 'Get token details' })
  @ApiParam({ name: 'id', description: 'Token ID' })
  async getToken(@Param('id') id: string) {
    return this.blockchainService.getToken(id);
  }

  @Get('tokens/:id/analytics')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'blockchain_viewer')
  @ApiOperation({ summary: 'Get token analytics' })
  @ApiParam({ name: 'id', description: 'Token ID' })
  async getTokenAnalytics(@Param('id') id: string) {
    return this.tokenizationService.getTokenAnalytics(id);
  }

  @Put('tokens/:id/price')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'blockchain_operator')
  @ApiOperation({ summary: 'Update token price' })
  @ApiParam({ name: 'id', description: 'Token ID' })
  async updateTokenPrice(
    @Param('id') id: string,
    @Body() dto: { priceUsd: string; change24h: string; marketCap: string; volume24h: string }
  ) {
    return this.blockchainService.updateTokenPrice(id, dto.priceUsd, dto.change24h, dto.marketCap, dto.volume24h);
  }

  @Post('tokens/:id/transfer')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'blockchain_operator')
  @ApiOperation({ summary: 'Transfer token' })
  @ApiParam({ name: 'id', description: 'Token ID' })
  async transferToken(
    @Param('id') id: string,
    @Body() dto: { from: string; to: string; amount: string; requireKyc?: boolean; requireAml?: boolean }
  ) {
    return this.tokenizationService.transferToken({ tokenId: id, ...dto });
  }

  @Post('tokens/:id/batch-transfer')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'blockchain_operator')
  @ApiOperation({ summary: 'Batch transfer tokens' })
  @ApiParam({ name: 'id', description: 'Token ID' })
  async batchTransfer(
    @Param('id') id: string,
    @Body() dto: { transfers: Array<{ from: string; to: string; amount: string }> }
  ) {
    return this.tokenizationService.batchTransfer({ tokenId: id, transfers: dto.transfers });
  }

  // ============ TRACEABILITY ============

  @Post('traceability/events')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'quality_manager', 'supply_chain_manager', 'traceability_operator')
  @ApiOperation({ summary: 'Record traceability event' })
  async recordTraceabilityEvent(@CurrentUser() user: User, @Body() dto: {
    productId: string;
    batchId?: string;
    serialNumber?: string;
    gtin?: string;
    eventType: TraceabilityEventType;
    eventName: string;
    description?: string;
    timestamp: Date;
    locationId?: string;
    locationName?: string;
    latitude?: number;
    longitude?: number;
    facilityId?: string;
    facilityName?: string;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
    productData?: any;
    measurements?: any[];
    certifications?: any[];
    documents?: any[];
    iotData?: any;
    environmentalConditions?: any;
    qualityMetrics?: any;
    complianceData?: any;
    customData?: any;
    previousRecordIds?: string[];
  }) {
    return this.traceabilityService.recordEvent({ ...dto, organizationId: this.getActor(user).organization_id });
  }

  @Get('traceability/product/:productId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'quality_manager', 'supply_chain_manager', 'traceability_viewer')
  @ApiOperation({ summary: 'Get product traceability' })
  @ApiParam({ name: 'productId', description: 'Product ID' })
  async getProductTrace(@CurrentUser() user: User, @Param('productId') productId: string) {
    return this.traceabilityService.getProductTrace(productId, this.getActor(user).organization_id);
  }

  @Get('traceability/batch/:batchId')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'quality_manager', 'supply_chain_manager', 'traceability_viewer')
  @ApiOperation({ summary: 'Get batch traceability' })
  @ApiParam({ name: 'batchId', description: 'Batch ID' })
  async getBatchTrace(@CurrentUser() user: User, @Param('batchId') batchId: string) {
    return this.traceabilityService.getBatchTrace(batchId, this.getActor(user).organization_id);
  }

  @Get('traceability/query')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'quality_manager', 'supply_chain_manager', 'traceability_viewer')
  @ApiOperation({ summary: 'Query traceability records' })
  @ApiQuery({ name: 'productId', required: false })
  @ApiQuery({ name: 'batchId', required: false })
  @ApiQuery({ name: 'serialNumber', required: false })
  @ApiQuery({ name: 'gtin', required: false })
  @ApiQuery({ name: 'eventTypes', required: false, type: [String] })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  @ApiQuery({ name: 'locationId', required: false })
  @ApiQuery({ name: 'facilityId', required: false })
  @ApiQuery({ name: 'actorId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: TraceabilityStatus })
  @ApiQuery({ name: 'blockchainConfirmed', required: false, type: Boolean })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async queryTraceability(@CurrentUser() user: User, @Query() query: any) {
    return this.traceabilityService.queryTraceability({ ...query, organizationId: this.getActor(user).organization_id });
  }

  @Get('traceability/product/:productId/verify')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'quality_manager', 'supply_chain_manager', 'traceability_viewer')
  @ApiOperation({ summary: 'Verify product authenticity' })
  @ApiParam({ name: 'productId', description: 'Product ID' })
  @ApiQuery({ name: 'serialNumber', required: false })
  async verifyProductAuthenticity(
    @CurrentUser() user: User,
    @Param('productId') productId: string,
    @Query('serialNumber') serialNumber?: string,
  ) {
    return this.traceabilityService.verifyProductAuthenticity(productId, serialNumber, this.getActor(user).organization_id);
  }

  @Get('traceability/product/:productId/compliance')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'quality_manager', 'compliance_manager', 'traceability_viewer')
  @ApiOperation({ summary: 'Generate compliance report' })
  @ApiParam({ name: 'productId', description: 'Product ID' })
  @ApiQuery({ name: 'batchId', required: false })
  async generateComplianceReport(
    @CurrentUser() user: User,
    @Param('productId') productId: string,
    @Query('batchId') batchId?: string,
  ) {
    return this.traceabilityService.generateComplianceReport(productId, batchId, this.getActor(user).organization_id);
  }

  @Post('traceability/recall')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'quality_manager', 'supply_chain_manager')
  @ApiOperation({ summary: 'Initiate product recall' })
  async initiateRecall(@CurrentUser() user: User, @Body() dto: {
    productId: string;
    batchIds: string[];
    reason: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
  }) {
    return this.traceabilityService.initiateRecall({ ...dto, organizationId: this.getActor(user).organization_id, initiatedBy: this.getActor(user).id });
  }

  @Get('traceability/recalls')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'quality_manager', 'supply_chain_manager', 'traceability_viewer')
  @ApiOperation({ summary: 'Get recall events' })
  @ApiQuery({ name: 'productId', required: false })
  async getRecalls(@CurrentUser() user: User, @Query('productId') productId?: string) {
    return this.traceabilityService.getRecallEvents(productId, this.getActor(user).organization_id);
  }

  @Get('traceability/visibility')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'quality_manager', 'supply_chain_manager', 'traceability_viewer')
  @ApiOperation({ summary: 'Get supply chain visibility' })
  @ApiQuery({ name: 'productIds', required: false, type: [String] })
  @ApiQuery({ name: 'batchIds', required: false, type: [String] })
  @ApiQuery({ name: 'facilityIds', required: false, type: [String] })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  async getSupplyChainVisibility(@CurrentUser() user: User, @Query() query: any) {
    return this.traceabilityService.getSupplyChainVisibility({ ...query, organizationId: this.getActor(user).organization_id });
  }

  // ============ SUPPLY CHAIN EVENTS ============

  @Post('supply-chain/events')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'supply_chain_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Record supply chain event' })
  async recordSupplyChainEvent(@CurrentUser() user: User, @Body() dto: Partial<SupplyChainEvent>) {
    return this.traceabilityService['blockchainService'].recordSupplyChainEvent({ ...dto, organizationId: this.getActor(user).organization_id });
  }

  @Get('supply-chain/events')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager', 'supply_chain_manager', 'warehouse_manager', 'traceability_viewer')
  @ApiOperation({ summary: 'List supply chain events' })
  @ApiQuery({ name: 'entityId', required: false })
  @ApiQuery({ name: 'entityType', required: false })
  @ApiQuery({ name: 'eventType', required: false, enum: SupplyChainEventType })
  @ApiQuery({ name: 'correlationId', required: false })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  @ApiQuery({ name: 'blockchainRecorded', required: false, type: Boolean })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async listSupplyChainEvents(@CurrentUser() user: User, @Query() query: any) {
    return this.traceabilityService['blockchainService'].getSupplyChainEvents({ ...query, organizationId: this.getActor(user).organization_id });
  }

  // ============ TOKENIZATION ============

  @Post('tokenization/assets')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'finance_manager')
  @ApiOperation({ summary: 'Tokenize real-world asset' })
  async tokenizeAsset(@CurrentUser() user: User, @Body() dto: {
    assetType: 'product' | 'invoice' | 'purchase_order' | 'inventory' | 'carbon_credit' | 'real_estate' | 'commodity' | 'custom';
    assetId: string;
    name: string;
    symbol: string;
    description: string;
    totalSupply: string;
    decimals?: number;
    standard?: TokenStandard;
    networkId: string;
    metadata?: any;
    royaltyInfo?: any;
    accessControl?: any;
    compliance?: any;
  }) {
    return this.tokenizationService.tokenizeAsset({ ...dto, organizationId: this.getActor(user).organization_id });
  }

  @Post('tokenization/carbon-credits')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'esg_manager', 'sustainability_manager')
  @ApiOperation({ summary: 'Tokenize carbon credits' })
  async tokenizeCarbonCredits(@CurrentUser() user: User, @Body() dto: {
    projectId: string;
    projectName: string;
    projectType: string;
    vintage: number;
    standard: string;
    registry: string;
    methodology: string;
    country: string;
    region?: string;
    credits: number;
    pricePerCredit: string;
    currency: string;
    co2eTonnes: number;
    verificationReport: string;
    monitoringReport: string;
    networkId: string;
  }) {
    return this.tokenizationService.tokenizeCarbonCredit({ ...dto, organizationId: this.getActor(user).organization_id });
  }

  @Post('tokenization/carbon-credits/:tokenId/retire')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'esg_manager', 'sustainability_manager')
  @ApiOperation({ summary: 'Retire carbon credits' })
  @ApiParam({ name: 'tokenId', description: 'Token ID' })
  async retireCarbonCredits(
    @CurrentUser() user: User,
    @Param('tokenId') tokenId: string,
    @Body() dto: { quantity: number; beneficiary: string; purpose: string }
  ) {
    return this.tokenizationService.retireCarbonCredits({ tokenId, ...dto, retiredBy: this.getActor(user).id });
  }

  @Post('tokenization/invoices')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'finance_manager', 'accountant')
  @ApiOperation({ summary: 'Tokenize invoice' })
  async tokenizeInvoice(@CurrentUser() user: User, @Body() dto: {
    invoiceId: string;
    invoiceNumber: string;
    amount: string;
    currency: string;
    dueDate: Date;
    supplierId: string;
    supplierName: string;
    buyerId: string;
    buyerName: string;
    discountRate?: number;
    networkId: string;
  }) {
    return this.tokenizationService.createInvoiceToken({ ...dto, organizationId: this.getActor(user).organization_id });
  }

  @Post('tokenization/purchase-orders')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'procurement_manager')
  @ApiOperation({ summary: 'Tokenize purchase order' })
  async tokenizePO(@CurrentUser() user: User, @Body() dto: {
    poId: string;
    poNumber: string;
    amount: string;
    currency: string;
    deliveryDate: Date;
    supplierId: string;
    supplierName: string;
    buyerId: string;
    buyerName: string;
    lineItems: any[];
    networkId: string;
  }) {
    return this.tokenizationService.createPOToken({ ...dto, organizationId: this.getActor(user).organization_id });
  }

  @Post('tokenization/fractional-ownership')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'finance_manager')
  @ApiOperation({ summary: 'Create fractional ownership offering' })
  async createFractionalOwnership(@CurrentUser() user: User, @Body() dto: {
    tokenId: string;
    fractions: number;
    pricePerFraction: string;
    currency: string;
    minInvestment: string;
    maxInvestmentPerWallet: string;
    offeringPeriod: { start: Date; end: Date };
    kycRequired: boolean;
    accreditedOnly: boolean;
  }) {
    return this.tokenizationService.createFractionalOwnership(dto);
  }

  @Post('tokenization/offerings')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'finance_manager')
  @ApiOperation({ summary: 'Create token offering' })
  async createTokenOffering(@CurrentUser() user: User, @Body() dto: {
    tokenId: string;
    type: 'public' | 'private' | 'whitelist';
    price: string;
    currency: string;
    hardCap: string;
    softCap: string;
    minPurchase: string;
    maxPurchase: string;
    startDate: Date;
    endDate: Date;
    whitelist?: string[];
    vestingSchedule?: any[];
  }) {
    return this.tokenizationService.createTokenOffering(dto);
  }

  // ============ ORACLES ============

  @Post('oracles/price-feeds')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'data_analyst')
  @ApiOperation({ summary: 'Create price feed oracle' })
  async createPriceFeed(@CurrentUser() user: User, @Body() dto: {
    feedId: string;
    name: string;
    symbols: string[];
    sources: string[];
    updateFrequencySeconds: number;
    deviationThresholdBps: number;
    networkId: string;
    contractAddress?: string;
  }) {
    return this.oracleService.createPriceFeed({ ...dto, organizationId: this.getActor(user).organization_id });
  }

  @Get('oracles/feeds')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'data_analyst', 'oracle_viewer')
  @ApiOperation({ summary: 'List oracle feeds' })
  @ApiQuery({ name: 'oracleType', required: false, enum: OracleType })
  async listOracleFeeds(@CurrentUser() user: User, @Query('oracleType') oracleType?: OracleType) {
    return this.oracleService.getOracleFeeds(this.getActor(user).organization_id, oracleType);
  }

  @Get('oracles/feeds/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'data_analyst', 'oracle_viewer')
  @ApiOperation({ summary: 'Get oracle feed' })
  @ApiParam({ name: 'id', description: 'Feed ID' })
  async getOracleFeed(@CurrentUser() user: User, @Param('id') id: string) {
    return this.oracleService.getOracleFeed(id, this.getActor(user).organization_id);
  }

  @Post('oracles/jobs')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'data_analyst')
  @ApiOperation({ summary: 'Create custom oracle job' })
  async createOracleJob(@CurrentUser() user: User, @Body() dto: {
    name: string;
    description: string;
    schedule: string;
    dataSource: any;
    oracleConfig: any;
    aggregationConfig: any;
    callbackUrl?: string;
    callbackSecret?: string;
  }) {
    return this.oracleService.createCustomOracleJob({ ...dto, organizationId: this.getActor(user).organization_id });
  }

  @Get('oracles/jobs')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'data_analyst', 'oracle_viewer')
  @ApiOperation({ summary: 'List oracle jobs' })
  async listOracleJobs() {
    return this.oracleService.getOracleJobs();
  }

  @Post('oracles/jobs/:id/run')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'data_analyst', 'oracle_operator')
  @ApiOperation({ summary: 'Run oracle job manually' })
  @ApiParam({ name: 'id', description: 'Job ID' })
  async runOracleJob(@Param('id') id: string) {
    return this.oracleService.runOracleJob(id);
  }

  @Put('oracles/jobs/:id/enable')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin')
  @ApiOperation({ summary: 'Enable oracle job' })
  @ApiParam({ name: 'id', description: 'Job ID' })
  async enableOracleJob(@Param('id') id: string) {
    return this.oracleService.enableJob(id);
  }

  @Put('oracles/jobs/:id/disable')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin')
  @ApiOperation({ summary: 'Disable oracle job' })
  @ApiParam({ name: 'id', description: 'Job ID' })
  async disableOracleJob(@Param('id') id: string) {
    return this.oracleService.disableJob(id);
  }

  @Delete('oracles/jobs/:id')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin')
  @ApiOperation({ summary: 'Delete oracle job' })
  @ApiParam({ name: 'id', description: 'Job ID' })
  @HttpCode(HttpStatus.OK)
  async deleteOracleJob(@Param('id') id: string) {
    return this.oracleService.deleteJob(id);
  }

  @Get('oracles/prices/crypto')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'data_analyst', 'trader', 'finance_viewer')
  @ApiOperation({ summary: 'Get crypto prices' })
  @ApiQuery({ name: 'symbols', required: true, type: [String] })
  @ApiQuery({ name: 'currencies', required: false, type: [String] })
  async getCryptoPrices(@Query('symbols') symbols: string | string[], @Query('currencies') currencies?: string | string[]) {
    return this.oracleService.getCryptoPrices(
      this.parseStringList(symbols),
      currencies === undefined ? undefined : this.parseStringList(currencies),
    );
  }

  @Get('oracles/prices/commodities')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'data_analyst', 'procurement_manager', 'trader')
  @ApiOperation({ summary: 'Get commodity prices' })
  @ApiQuery({ name: 'commodities', required: true, type: [String] })
  async getCommodityPrices(@Query('commodities') commodities: string | string[]) {
    return this.oracleService.getCommodityPrices(this.parseStringList(commodities));
  }

  @Get('oracles/rates/exchange')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'data_analyst', 'finance_manager', 'trader')
  @ApiOperation({ summary: 'Get exchange rates' })
  @ApiQuery({ name: 'pairs', required: true, type: 'object' })
  async getExchangeRates(@Query('pairs') pairs: unknown) {
    return this.oracleService.getExchangeRates(this.parseExchangePairs(pairs));
  }

  @Get('oracles/rates/shipping')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'data_analyst', 'supply_chain_manager', 'logistics_manager')
  @ApiOperation({ summary: 'Get shipping rates' })
  @ApiQuery({ name: 'origin', required: true })
  @ApiQuery({ name: 'destination', required: true })
  @ApiQuery({ name: 'mode', required: true, enum: ['sea', 'air', 'land', 'rail'] })
  @ApiQuery({ name: 'containerType', required: false })
  @ApiQuery({ name: 'weight', required: false, type: Number })
  @ApiQuery({ name: 'volume', required: false, type: Number })
  async getShippingRates(@Query() query: any) {
    return this.oracleService.getShippingRates(query);
  }

  @Get('oracles/weather')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'data_analyst', 'supply_chain_manager', 'logistics_manager')
  @ApiOperation({ summary: 'Get weather data' })
  @ApiQuery({ name: 'lat', required: true, type: Number })
  @ApiQuery({ name: 'lng', required: true, type: Number })
  @ApiQuery({ name: 'name', required: false })
  async getWeatherData(@Query('lat') lat: number, @Query('lng') lng: number, @Query('name') name?: string) {
    return this.oracleService.getWeatherData({ lat, lng, name });
  }

  // ============ ORGANIZATION STATS ============

  @Get('stats')
  @Roles('owner', 'super_admin', 'workspace_owner', 'org_admin', 'blockchain_admin', 'blockchain_viewer')
  @ApiOperation({ summary: 'Get organization blockchain statistics' })
  async getOrganizationStats(@CurrentUser() user: User) {
    return this.blockchainService.getOrganizationStats(this.getActor(user).organization_id);
  }

  private parseStringList(value: string | string[] | undefined): string[] {
    if (value === undefined) return [];
    const values = Array.isArray(value) ? value : [value];
    return values.flatMap((item) => item.split(',')).map((item) => item.trim()).filter(Boolean);
  }

  private parseExchangePairs(value: unknown): Array<{ from: string; to: string }> {
    const input = Array.isArray(value) ? value : value === undefined ? [] : [value];
    const pairs: Array<{ from: string; to: string }> = [];
    for (const item of input) {
      if (item && typeof item === 'object' && 'from' in item && 'to' in item) {
        pairs.push({ from: String((item as any).from).trim(), to: String((item as any).to).trim() });
        continue;
      }
      if (typeof item !== 'string') throw new BadRequestException('Currency pairs must use FROM:TO notation');
      const text = item.trim();
      if (!text) continue;
      if (text.startsWith('{') || text.startsWith('[')) {
        let parsed: unknown;
        try {
          parsed = JSON.parse(text);
        } catch {
          throw new BadRequestException('Currency pair JSON is invalid');
        }
        pairs.push(...this.parseExchangePairs(parsed));
        continue;
      }
      const [from, to, ...extra] = text.split(/[:/]/);
      if (!from || !to || extra.length) throw new BadRequestException('Currency pairs must use FROM:TO notation');
      pairs.push({ from: from.trim(), to: to.trim() });
    }
    return pairs;
  }
}
