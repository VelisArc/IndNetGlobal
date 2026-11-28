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
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { CarbonCreditsService } from './carbon-credits.service';
import { RegistryIntegrationService } from './services/registry-integration.service';
import { ProjectVerificationService } from './services/project-verification.service';
import { TradingEngineService } from './services/trading-engine.service';
import { RetirementService } from './services/retirement.service';
import { CarbonProjectEntity, ProjectType, ProjectStandard, ProjectStatus } from './entities/carbon-project.entity';
import { CarbonCreditEntity, CreditStatus, CreditVintage } from './entities/carbon-credit.entity';
import { CarbonTransactionEntity, TransactionType, TransactionStatus } from './entities/carbon-transaction.entity';
import { RegistryAccountEntity, RegistryType, AccountStatus } from './entities/registry-account.entity';
import { VerificationEntity, VerificationType, VerificationStatus } from './entities/verification.entity';
import { RetirementEntity, RetirementStatus, RetirementPurpose } from './entities/retirement.entity';

@ApiTags('carbon-credits')
@Controller('api/v1/private/carbon-credits')
export class CarbonCreditsController {
  constructor(
    private readonly carbonService: CarbonCreditsService,
    private readonly registryService: RegistryIntegrationService,
    private readonly verificationService: ProjectVerificationService,
    private readonly tradingService: TradingEngineService,
    private readonly retirementService: RetirementService,
  ) {}

  // Projects
  @Post('projects')
  @ApiOperation({ summary: 'Create a carbon project' })
  async createProject(@Body() body: Partial<CarbonProjectEntity>) {
    // Implementation would use project repository
    return { project: body };
  }

  @Get('projects')
  @ApiOperation({ summary: 'List carbon projects' })
  @ApiQuery({ name: 'status', required: false, enum: ProjectStatus })
  @ApiQuery({ name: 'type', required: false, enum: ProjectType })
  @ApiQuery({ name: 'standard', required: false, enum: ProjectStandard })
  @ApiQuery({ name: 'country', required: false })
  async getProjects(
    @Query('organizationId') organizationId: string,
    @Query('status') status?: ProjectStatus,
    @Query('type') type?: ProjectType,
    @Query('standard') standard?: ProjectStandard,
    @Query('country') country?: string,
  ) {
    return { projects: [] };
  }

  @Get('projects/:id')
  @ApiOperation({ summary: 'Get project details' })
  async getProject(@Param('id') id: string) {
    return { project: null };
  }

  @Put('projects/:id')
  @ApiOperation({ summary: 'Update project' })
  async updateProject(@Param('id') id: string, @Body() body: Partial<CarbonProjectEntity>) {
    return { project: body };
  }

  @Post('projects/:id/validate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Submit project for validation' })
  async submitForValidation(@Param('id') id: string, @Body() body: { userId: string }) {
    const project = await this.verificationService.submitForValidation(id, body.userId);
    return { project };
  }

  @Post('projects/:id/assign-verifier')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Assign verification body' })
  async assignVerifier(
    @Param('id') id: string,
    @Body() body: { verificationBody: string; accreditation?: string },
  ) {
    const verification = await this.verificationService.assignVerificationBody(id, body.verificationBody, body.accreditation);
    return { verification };
  }

  @Get('projects/:id/verifications')
  @ApiOperation({ summary: 'Get project verifications' })
  async getVerifications(@Param('id') id: string) {
    const verifications = await this.verificationService.getProjectVerifications(id);
    return { verifications };
  }

  // Registry Accounts
  @Post('registry-accounts')
  @ApiOperation({ summary: 'Register a registry account' })
  async registerAccount(@Body() body: {
    organizationId: string;
    registry: RegistryType;
    accountId: string;
    accountName: string;
    accountHolderName?: string;
    accountHolderEmail?: string;
    apiKeyRef?: string;
    apiSecretRef?: string;
  }) {
    const account = await this.registryService.registerAccount(body);
    return { account };
  }

  @Get('registry-accounts')
  @ApiOperation({ summary: 'List registry accounts' })
  @ApiQuery({ name: 'registry', required: false, enum: RegistryType })
  async getAccounts(
    @Query('organizationId') organizationId: string,
    @Query('registry') registry?: RegistryType,
  ) {
    const accounts = await this.registryService.getAccounts(organizationId, registry);
    return { accounts };
  }

  @Post('registry-accounts/:id/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify registry account connection' })
  async verifyAccount(@Param('id') id: string) {
    const success = await this.registryService.verifyAccountConnection(id);
    return { success };
  }

  @Post('registry-accounts/:id/sync')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sync account holdings' })
  async syncAccount(@Param('id') id: string) {
    const result = await this.registryService.syncAccountHoldings(id);
    return { result };
  }

  @Get('registry-accounts/:id/holdings')
  @ApiOperation({ summary: 'Get account holdings' })
  async getHoldings(@Param('id') id: string) {
    const holdings = await this.registryService.getAccountHoldings(id);
    return { holdings };
  }

  // Credits
  @Get('credits')
  @ApiOperation({ summary: 'List carbon credits' })
  @ApiQuery({ name: 'status', required: false, enum: CreditStatus })
  @ApiQuery({ name: 'vintage', required: false, enum: CreditVintage })
  @ApiQuery({ name: 'projectId', required: false })
  async getCredits(
    @Query('organizationId') organizationId: string,
    @Query('status') status?: CreditStatus,
    @Query('vintage') vintage?: CreditVintage,
    @Query('projectId') projectId?: string,
  ) {
    return { credits: [] };
  }

  @Post('credits/transfer')
  @ApiOperation({ summary: 'Transfer credits between accounts' })
  async transferCredits(@Body() body: {
    fromAccountId: string;
    toAccountId: string;
    creditIds: string[];
    quantityTco2e: number;
    reason?: string;
  }) {
    const transaction = await this.registryService.transferCredits(body);
    return { transaction };
  }

  @Post('credits/retire')
  @ApiOperation({ summary: 'Retire credits' })
  async retireCredits(@Body() body: {
    accountId: string;
    creditIds: string[];
    quantityTco2e: number;
    beneficiaryName: string;
    beneficiaryType: string;
    purpose: string;
  }) {
    const transaction = await this.registryService.retireCredits(body);
    return { transaction };
  }

  // Trading
  @Post('trading/orders')
  @ApiOperation({ summary: 'Place a buy/sell order' })
  async placeOrder(@Body() body: {
    organizationId: string;
    type: 'bid' | 'ask';
    projectId?: string;
    vintage?: number;
    quantityTco2e: number;
    pricePerTonneUsd: number;
    expiresAt?: string;
  }) {
    const order = await this.tradingService.placeOrder({
      ...body,
      expiresAt: body.expiresAt ? new Date(body.expiresAt) : undefined,
    });
    return { order };
  }

  @Delete('trading/orders/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel an order' })
  async cancelOrder(@Param('id') id: string) {
    const success = await this.tradingService.cancelOrder(id);
    return { success };
  }

  @Get('trading/orderbook')
  @ApiOperation({ summary: 'Get order book' })
  @ApiQuery({ name: 'projectId', required: false })
  @ApiQuery({ name: 'vintage', required: false, type: Number })
  async getOrderBook(
    @Query('projectId') projectId?: string,
    @Query('vintage') vintage?: number,
  ) {
    const book = await this.tradingService.getOrderBook(projectId, vintage);
    return { book };
  }

  @Get('trading/market-data')
  @ApiOperation({ summary: 'Get market data' })
  @ApiQuery({ name: 'projectId', required: false })
  @ApiQuery({ name: 'vintage', required: false, type: Number })
  async getMarketData(
    @Query('projectId') projectId?: string,
    @Query('vintage') vintage?: number,
  ) {
    const data = await this.tradingService.getMarketData(projectId, vintage);
    return { data };
  }

  @Get('trading/my-orders')
  @ApiOperation({ summary: 'Get user orders' })
  async getMyOrders(@Query('organizationId') organizationId: string) {
    const orders = await this.tradingService.getUserOrders(organizationId);
    return { orders };
  }

  @Get('trading/recent-trades')
  @ApiOperation({ summary: 'Get recent trades' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getRecentTrades(@Query('limit') limit?: number) {
    const trades = await this.tradingService.getRecentTrades(limit);
    return { trades };
  }

  @Get('trading/stats')
  @ApiOperation({ summary: 'Get trading stats' })
  async getTradingStats(@Query('organizationId') organizationId: string) {
    const stats = await this.tradingService.getTradingStats(organizationId);
    return { stats };
  }

  // Retirements
  @Post('retirements')
  @ApiOperation({ summary: 'Request credit retirement' })
  async requestRetirement(@Body() body: {
    organizationId: string;
    projectId?: string;
    creditIds?: string[];
    quantityTco2e: number;
    purpose: RetirementPurpose;
    beneficiaryName?: string;
    beneficiaryType?: string;
    beneficiaryId?: string;
    beneficiaryDetails?: Record<string, any>;
    publicMessage?: string;
    isPublic?: boolean;
    registryAccountId?: string;
  }) {
    const retirement = await this.retirementService.requestRetirement(body);
    return { retirement };
  }

  @Get('retirements')
  @ApiOperation({ summary: 'List retirements' })
  @ApiQuery({ name: 'status', required: false, enum: RetirementStatus })
  @ApiQuery({ name: 'purpose', required: false, enum: RetirementPurpose })
  @ApiQuery({ name: 'projectId', required: false })
  async getRetirements(
    @Query('organizationId') organizationId: string,
    @Query('status') status?: RetirementStatus,
    @Query('purpose') purpose?: RetirementPurpose,
    @Query('projectId') projectId?: string,
  ) {
    const retirements = await this.retirementService.getRetirements(organizationId, { status, purpose, projectId });
    return { retirements };
  }

  @Get('retirements/:id')
  @ApiOperation({ summary: 'Get retirement details' })
  async getRetirement(@Param('id') id: string) {
    const retirement = await this.retirementService.getRetirement(id);
    if (!retirement) return { retirement: null };
    return { retirement };
  }

  @Get('retirements/:id/certificate')
  @ApiOperation({ summary: 'Get retirement certificate' })
  async getCertificate(@Param('id') id: string) {
    const certificate = await this.retirementService.getRetirementCertificate(id);
    if (!certificate) return { certificate: null };
    return { certificate };
  }

  @Get('retirements/verify/:certificateNumber')
  @ApiOperation({ summary: 'Verify retirement certificate' })
  async verifyCertificate(@Param('certificateNumber') certificateNumber: string) {
    const result = await this.retirementService.verifyRetirement(certificateNumber);
    return { result };
  }

  @Post('retirements/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel retirement request' })
  async cancelRetirement(@Param('id') id: string, @Body() body: { reason: string }) {
    const retirement = await this.retirementService.cancelRetirement(id, body.reason);
    return { retirement };
  }

  @Get('retirements/stats')
  @ApiOperation({ summary: 'Get retirement statistics' })
  async getRetirementStats(@Query('organizationId') organizationId: string) {
    const stats = await this.retirementService.getRetirementStats(organizationId);
    return { stats };
  }

  // System
  @Get('health')
  @ApiOperation({ summary: 'Get system health' })
  async getHealth() {
    const health = await this.carbonService.getSystemHealth();
    return { health };
  }
}