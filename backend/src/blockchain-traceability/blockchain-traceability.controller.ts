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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { OrganizationScope } from '../decorators/organization-scope.decorator';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { BlockchainTraceabilityService } from './blockchain-traceability.service';
import { SmartContractService } from './services/smart-contract.service';
import { TokenService } from './services/token.service';
import { OracleService } from './services/oracle.service';
import { TraceEntity, TraceEventType, TraceStatus } from './entities/trace.entity';
import { SmartContractEntity, ContractType, ContractStatus } from './entities/smart-contract.entity';
import { TokenEntity, TokenStandard, TokenType, TokenStatus } from './entities/token.entity';
import { OracleEntity, OracleType, OracleStatus } from './entities/oracle.entity';
import { VerificationEntity, VerificationType, VerificationStatus } from './entities/verification.entity';

@ApiTags('blockchain-traceability')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard)
@Controller('api/v1/private/blockchain-traceability')
export class BlockchainTraceabilityController {
  constructor(
    private readonly traceService: BlockchainTraceabilityService,
    private readonly contractService: SmartContractService,
    private readonly tokenService: TokenService,
    private readonly oracleService: OracleService,
  ) {}

  // Traces
  @Post('traces')
  @ApiOperation({ summary: 'Create a new trace record' })
  async createTrace(
    @OrganizationScope() organizationId: string,
    @Body() body: {
    productId?: string;
    batchId?: string;
    shipmentId?: string;
    purchaseOrderId?: string;
    eventType: TraceEventType;
    eventTitle: string;
    eventDescription?: string;
    eventData: Record<string, any>;
    location?: TraceEntity['location'];
    environmentalConditions?: TraceEntity['environmental_conditions'];
    participants?: TraceEntity['participants'];
    documents?: TraceEntity['documents'];
    measurements?: TraceEntity['measurements'];
    previousTraceId?: string;
    blockchainEnabled?: boolean;
  }) {
    const trace = await this.traceService.createTrace({ ...body, organizationId });
    return { trace };
  }

  @Post('traces/chain')
  @ApiOperation({ summary: 'Create a chain of trace records' })
  async createTraceChain(
    @OrganizationScope() organizationId: string,
    @Body() body: { traces: any[] },
  ) {
    const traces = await this.traceService.createTraceChain(
      body.traces.map((trace) => ({ ...trace, organizationId })),
    );
    return { traces };
  }

  @Get('traces')
  @ApiOperation({ summary: 'Get traces with filters' })
  @ApiQuery({ name: 'productId', required: false })
  @ApiQuery({ name: 'batchId', required: false })
  @ApiQuery({ name: 'shipmentId', required: false })
  @ApiQuery({ name: 'eventType', required: false, enum: TraceEventType })
  @ApiQuery({ name: 'status', required: false, enum: TraceStatus })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getTraces(
    @OrganizationScope() organizationId: string,
    @Query('productId') productId?: string,
    @Query('batchId') batchId?: string,
    @Query('shipmentId') shipmentId?: string,
    @Query('eventType') eventType?: TraceEventType,
    @Query('status') status?: TraceStatus,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('limit') limit?: number,
  ) {
    const traces = await this.traceService.getTraces(organizationId, {
      productId,
      batchId,
      shipmentId,
      eventType,
      status,
      fromDate: fromDate ? new Date(fromDate) : undefined,
      toDate: toDate ? new Date(toDate) : undefined,
      limit,
    });
    return { traces };
  }

  @Get('traces/:id')
  @ApiOperation({ summary: 'Get trace by ID' })
  async getTrace(@Param('id') id: string) {
    const trace = await this.traceService.getTrace(id);
    if (!trace) return { trace: null };
    return { trace };
  }

  @Get('traces/trace-id/:traceId')
  @ApiOperation({ summary: 'Get trace by human-readable trace ID' })
  async getTraceByTraceId(@Param('traceId') traceId: string) {
    const trace = await this.traceService.getTraceByTraceId(traceId);
    if (!trace) return { trace: null };
    return { trace };
  }

  @Get('traces/:id/chain')
  @ApiOperation({ summary: 'Get full trace chain' })
  async getTraceChain(@Param('id') traceId: string) {
    const chain = await this.traceService.getTraceChain(traceId);
    return { chain };
  }

  @Get('products/:productId/traceability')
  @ApiOperation({ summary: 'Get full product traceability' })
  async getProductTraceability(
    @Param('productId') productId: string,
    @OrganizationScope() organizationId: string,
  ) {
    const result = await this.traceService.getProductTraceability(productId, organizationId);
    return { result };
  }

  @Post('traces/:id/ipfs')
  @ApiOperation({ summary: 'Add IPFS CIDs to trace' })
  async addIpfsCids(@Param('id') id: string, @Body() body: { cids: string[] }) {
    const trace = await this.traceService.addIpfscids(id, body.cids);
    return { trace };
  }

  @Post('traces/:id/dispute')
  @ApiOperation({ summary: 'Dispute a trace' })
  async disputeTrace(
    @Param('id') id: string,
    @Body() body: { reason: string; disputedBy: string },
  ) {
    const trace = await this.traceService.disputeTrace(id, body.reason, body.disputedBy);
    return { trace };
  }

  @Post('traces/:id/resolve-dispute')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resolve trace dispute' })
  async resolveDispute(@Param('id') id: string, @Body() body: { resolved: boolean }) {
    const trace = await this.traceService.resolveDispute(id, body.resolved);
    return { trace };
  }

  @Get('stats')
  @ApiOperation({ summary: 'Get trace statistics' })
  async getStats(@OrganizationScope() organizationId: string) {
    const stats = await this.traceService.getTraceStats(organizationId);
    return { stats };
  }

  // Verifications
  @Post('traces/:traceId/verify')
  @ApiOperation({ summary: 'Verify a trace' })
  async verifyTrace(
    @Param('traceId') traceId: string,
    @Body() body: {
      verifierId: string;
      verifierName: string;
      type?: VerificationType;
    },
  ) {
    const verification = await this.traceService.verifyTrace(
      traceId,
      body.verifierId,
      body.verifierName,
      body.type || VerificationType.BLOCKCHAIN,
    );
    return { verification };
  }

  // Smart Contracts
  @Post('contracts')
  @ApiOperation({ summary: 'Register a smart contract' })
  async registerContract(
    @OrganizationScope() organizationId: string,
    @Body() body: Partial<SmartContractEntity>,
  ) {
    const contract = await this.contractService.registerContract({ ...body, organization_id: organizationId });
    return { contract };
  }

  @Get('contracts')
  @ApiOperation({ summary: 'List smart contracts' })
  @ApiQuery({ name: 'type', required: false, enum: ContractType })
  @ApiQuery({ name: 'status', required: false, enum: ContractStatus })
  async getContracts(
    @OrganizationScope() organizationId: string,
    @Query('type') type?: ContractType,
    @Query('status') status?: ContractStatus,
  ) {
    const contracts = await this.contractService.getContracts(organizationId, { type, status });
    return { contracts };
  }

  @Get('contracts/:id')
  @ApiOperation({ summary: 'Get smart contract details' })
  async getContract(@Param('id') id: string) {
    const contract = await this.contractService.getContract(id);
    if (!contract) return { contract: null };
    return { contract };
  }

  @Post('contracts/:id/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify smart contract on explorer' })
  async verifyContract(@Param('id') id: string) {
    const contract = await this.contractService.verifyContract(id);
    return { contract };
  }

  @Post('contracts/:id/pause')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Pause smart contract' })
  async pauseContract(@Param('id') id: string) {
    const contract = await this.contractService.pauseContract(id);
    return { contract };
  }

  @Post('contracts/:id/resume')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resume smart contract' })
  async resumeContract(@Param('id') id: string) {
    const contract = await this.contractService.resumeContract(id);
    return { contract };
  }

  @Post('contracts/:id/deprecate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Deprecate smart contract' })
  async deprecateContract(@Param('id') id: string, @Body() body: { newVersionId?: string }) {
    const contract = await this.contractService.deprecateContract(id, body.newVersionId);
    return { contract };
  }

  @Post('contracts/:id/call')
  @ApiOperation({ summary: 'Call smart contract method' })
  async callContractMethod(
    @Param('id') id: string,
    @Body() body: {
      method: string;
      params: any[];
      callerAddress: string;
      value?: string;
    },
  ) {
    const result = await this.contractService.callContractMethod(
      id,
      body.method,
      body.params,
      body.callerAddress,
      body.value,
    );
    return { result };
  }

  @Post('contracts/:id/estimate-gas')
  @ApiOperation({ summary: 'Estimate gas for contract method' })
  async estimateGas(
    @Param('id') id: string,
    @Body() body: {
      method: string;
      params: any[];
      callerAddress: string;
      value?: string;
    },
  ) {
    const result = await this.contractService.estimateGas(
      id,
      body.method,
      body.params,
      body.callerAddress,
      body.value,
    );
    return { result };
  }

  // Tokens
  @Post('tokens/mint')
  @ApiOperation({ summary: 'Mint a new token' })
  async mintToken(@Body() body: {
    contractId: string;
    toAddress: string;
    amount: string;
    tokenId?: string;
    metadata?: Record<string, any>;
    supplyChainData?: TokenEntity['supply_chain_data'];
  }) {
    const token = await this.tokenService.mintToken(body);
    return { token };
  }

  @Post('tokens/mint-batch')
  @ApiOperation({ summary: 'Mint multiple tokens' })
  async mintBatch(@Body() body: {
    contractId: string;
    recipients: Array<{ address: string; amount: string; tokenId?: string; metadata?: Record<string, any> }>;
  }) {
    const tokens = await this.tokenService.mintBatch(body.contractId, body.recipients);
    return { tokens };
  }

  @Post('tokens/transfer')
  @ApiOperation({ summary: 'Transfer a token' })
  async transferToken(@Body() body: {
    tokenId: string;
    fromAddress: string;
    toAddress: string;
    amount?: string;
    reason?: string;
  }) {
    const token = await this.tokenService.transferToken(body);
    return { token };
  }

  @Post('tokens/:id/burn')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Burn a token' })
  async burnToken(
    @Param('id') id: string,
    @Body() body: { fromAddress: string; amount?: string },
  ) {
    const token = await this.tokenService.burnToken(id, body.fromAddress, body.amount);
    return { token };
  }

  @Post('tokens/:id/freeze')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Freeze a token' })
  async freezeToken(@Param('id') id: string, @Body() body: { authorityAddress: string }) {
    const token = await this.tokenService.freezeToken(id, body.authorityAddress);
    return { token };
  }

  @Post('tokens/:id/unfreeze')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Unfreeze a token' })
  async unfreezeToken(@Param('id') id: string, @Body() body: { authorityAddress: string }) {
    const token = await this.tokenService.unfreezeToken(id, body.authorityAddress);
    return { token };
  }

  @Get('tokens')
  @ApiOperation({ summary: 'List tokens' })
  @ApiQuery({ name: 'type', required: false, enum: TokenType })
  @ApiQuery({ name: 'status', required: false, enum: TokenStatus })
  @ApiQuery({ name: 'standard', required: false, enum: TokenStandard })
  @ApiQuery({ name: 'ownerAddress', required: false })
  @ApiQuery({ name: 'contractId', required: false })
  async getTokens(
    @OrganizationScope() organizationId: string,
    @Query('type') type?: TokenType,
    @Query('status') status?: TokenStatus,
    @Query('standard') standard?: TokenStandard,
    @Query('ownerAddress') ownerAddress?: string,
    @Query('contractId') contractId?: string,
  ) {
    const tokens = await this.tokenService.getTokens(organizationId, { type, status, standard, ownerAddress, contractId });
    return { tokens };
  }

  @Get('tokens/:id')
  @ApiOperation({ summary: 'Get token details' })
  async getToken(@Param('id') id: string) {
    const token = await this.tokenService.getToken(id);
    if (!token) return { token: null };
    return { token };
  }

  @Get('tokens/:id/history')
  @ApiOperation({ summary: 'Get token transfer history' })
  async getTokenHistory(@Param('id') id: string) {
    const history = await this.tokenService.getTokenHistory(id);
    return { history };
  }

  @Get('tokens/balance/:ownerAddress')
  @ApiOperation({ summary: 'Get token balance for address' })
  async getTokenBalance(
    @Param('ownerAddress') ownerAddress: string,
    @Query('contractAddress') contractAddress: string,
    @Query('network') network: string,
  ) {
    const balance = await this.tokenService.getTokenBalance(ownerAddress, contractAddress, network);
    return { balance };
  }

  @Post('tokens/product-nft')
  @ApiOperation({ summary: 'Create product NFT' })
  async createProductNFT(
    @Body() body: {
      contractId: string;
      productData: {
        name: string;
        description: string;
        image: string;
        attributes: Array<{ trait_type: string; value: any }>;
        productId: string;
        batchId?: string;
        certifications?: Array<{ type: string; issuer: string; issued_at: Date; expires_at?: Date }>;
        carbonFootprint?: number;
        recycledContent?: number;
      };
      toAddress: string;
    },
  ) {
    const token = await this.tokenService.createProductNFT(body.contractId, body.productData, body.toAddress);
    return { token };
  }

  @Post('tokens/carbon-credit')
  @ApiOperation({ summary: 'Create carbon credit token' })
  async createCarbonCredit(
    @Body() body: {
      contractId: string;
      creditData: {
        projectId: string;
        vintage: number;
        quantityTonnes: number;
        standard: string;
        registry: string;
        serialNumber: string;
      };
      toAddress: string;
    },
  ) {
    const token = await this.tokenService.createCarbonCreditToken(body.contractId, body.creditData, body.toAddress);
    return { token };
  }

  @Get('tokens/stats')
  @ApiOperation({ summary: 'Get token statistics' })
  async getTokenStats(@OrganizationScope() organizationId: string) {
    const stats = await this.tokenService.getTokenStats(organizationId);
    return { stats };
  }

  // Oracles
  @Post('oracles')
  @ApiOperation({ summary: 'Create an oracle' })
  async createOracle(
    @OrganizationScope() organizationId: string,
    @Body() body: Partial<OracleEntity>,
  ) {
    const oracle = await this.oracleService.createOracle(organizationId, body);
    return { oracle };
  }

  @Get('oracles')
  @ApiOperation({ summary: 'List oracles' })
  @ApiQuery({ name: 'type', required: false, enum: OracleType })
  @ApiQuery({ name: 'status', required: false, enum: OracleStatus })
  async getOracles(
    @OrganizationScope() organizationId: string,
    @Query('type') type?: OracleType,
    @Query('status') status?: OracleStatus,
  ) {
    const oracles = await this.oracleService.getOracles(organizationId, { type, status });
    return { oracles };
  }

  @Get('oracles/:id')
  @ApiOperation({ summary: 'Get oracle details' })
  async getOracle(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
  ) {
    const oracle = await this.oracleService.getOracle(id, organizationId);
    if (!oracle) return { oracle: null };
    return { oracle };
  }

  @Get('oracles/:id/data/:feedId')
  @ApiOperation({ summary: 'Get latest oracle data for feed' })
  async getOracleData(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
    @Param('feedId') feedId: string,
  ) {
    const data = await this.oracleService.getOracleData(id, feedId, organizationId);
    return { data };
  }

  @Get('oracles/prices/:network')
  @ApiOperation({ summary: 'Get latest prices from oracles' })
  async getLatestPrices(
    @OrganizationScope() organizationId: string,
    @Param('network') network: string,
  ) {
    const prices = await this.oracleService.getLatestPrices(network, organizationId);
    return { prices };
  }

  @Post('oracles/:id/pause')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Pause oracle updates' })
  async pauseOracle(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
  ) {
    const oracle = await this.oracleService.pauseOracle(id, organizationId);
    return { oracle };
  }

  @Post('oracles/:id/resume')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resume oracle updates' })
  async resumeOracle(
    @OrganizationScope() organizationId: string,
    @Param('id') id: string,
  ) {
    const oracle = await this.oracleService.resumeOracle(id, organizationId);
    return { oracle };
  }
}
