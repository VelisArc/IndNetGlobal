import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  DefaultValuePipe,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery, ApiParam } from '@nestjs/swagger';
import { PriceWaterfallService } from '../services/price-waterfall.service';
import {
  CreateWaterfallAnalysisDto,
  UpdateWaterfallAnalysisDto,
  ListWaterfallAnalysesDto,
  AddWaterfallStepDto,
  BulkAddStepsDto,
  UpdateFindingStatusDto,
  ListLeakageFindingsDto,
  CreatePriceOverrideDto,
  ReviewPriceOverrideDto,
  ListPriceOverridesDto,
} from '../dto';
import { AuthGuard } from '../../guards/auth.guard';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { RequirePermissions } from '../../guards/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';
import { PriceWaterfallAnalysis } from '../entities/price-waterfall-analysis.entity';
import { MarginLeakageFinding } from '../entities/margin-leakage-finding.entity';
import { PriceOverrideAudit } from '../entities/price-override-audit.entity';

@ApiTags('Price Waterfall & Margin Leakage')
@ApiBearerAuth()
@Controller('api/v1/private/price-waterfall')
@UseGuards(AuthGuard, PermissionsGuard)
export class PriceWaterfallController {
  constructor(private readonly service: PriceWaterfallService) {}

  @Post('analyses')
  @RequirePermissions('waterfall:write')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a price waterfall analysis' })
  @ApiResponse({ status: 201, description: 'Analysis created', type: PriceWaterfallAnalysis })
  async createAnalysis(
    @CurrentUser() user: User,
    @Body() dto: CreateWaterfallAnalysisDto,
  ): Promise<PriceWaterfallAnalysis> {
    return this.service.createAnalysis(user.organizationId, dto, user.id);
  }

  @Get('analyses')
  @RequirePermissions('waterfall:read')
  @ApiOperation({ summary: 'List price waterfall analyses' })
  @ApiQuery({ name: 'status', required: false, enum: ['draft', 'in_progress', 'complete', 'actioned'] })
  @ApiQuery({ name: 'customerId', required: false, type: String })
  @ApiQuery({ name: 'productId', required: false, type: String })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  async listAnalyses(@CurrentUser() user: User, @Query() filters: ListWaterfallAnalysesDto): Promise<{ data: PriceWaterfallAnalysis[]; total: number }> {
    return this.service.listAnalyses(user.organizationId, filters);
  }

  @Get('analyses/:id')
  @RequirePermissions('waterfall:read')
  @ApiOperation({ summary: 'Get a price waterfall analysis by ID' })
  @ApiResponse({ status: 200, description: 'Analysis found', type: PriceWaterfallAnalysis })
  @ApiParam({ name: 'id', description: 'Analysis UUID' })
  async getAnalysis(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<PriceWaterfallAnalysis> {
    return this.service.findAnalysisById(user.organizationId, id);
  }

  @Patch('analyses/:id')
  @RequirePermissions('waterfall:write')
  @ApiOperation({ summary: 'Update a price waterfall analysis' })
  @ApiResponse({ status: 200, description: 'Analysis updated', type: PriceWaterfallAnalysis })
  @ApiParam({ name: 'id', description: 'Analysis UUID' })
  async updateAnalysis(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWaterfallAnalysisDto,
  ): Promise<PriceWaterfallAnalysis> {
    return this.service.updateAnalysis(user.organizationId, id, dto);
  }

  @Delete('analyses/:id')
  @RequirePermissions('waterfall:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a price waterfall analysis' })
  @ApiParam({ name: 'id', description: 'Analysis UUID' })
  async deleteAnalysis(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.service.deleteAnalysis(user.organizationId, id);
  }

  @Post('analyses/:id/steps')
  @RequirePermissions('waterfall:write')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Add a waterfall step' })
  @ApiResponse({ status: 201, description: 'Step added' })
  @ApiParam({ name: 'id', description: 'Analysis UUID' })
  async addStep(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddWaterfallStepDto,
  ): Promise<any> {
    return this.service.addStep(user.organizationId, id, dto);
  }

  @Post('analyses/:id/steps/bulk')
  @RequirePermissions('waterfall:write')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Add multiple waterfall steps' })
  @ApiParam({ name: 'id', description: 'Analysis UUID' })
  async addStepsBulk(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: BulkAddStepsDto,
  ): Promise<any> {
    return this.service.addStepsBulk(user.organizationId, id, dto);
  }

  @Post('analyses/:id/complete')
  @RequirePermissions('waterfall:write')
  @ApiOperation({ summary: 'Complete an analysis' })
  @ApiParam({ name: 'id', description: 'Analysis UUID' })
  async completeAnalysis(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<PriceWaterfallAnalysis> {
    return this.service.completeAnalysis(user.organizationId, id);
  }

  @Get('leakage-findings')
  @RequirePermissions('waterfall:read')
  @ApiOperation({ summary: 'List margin leakage findings' })
  @ApiQuery({ name: 'leakageType', required: false, enum: ['unapproved_discount', 'duplicate_deduction', 'missed_rebate', 'price_override_creep', 'payment_terms_drift', 'freight_absorption', 'unauthorized_credit_memo', 'pricing_data_error', 'off_invoice_creep'] })
  @ApiQuery({ name: 'severity', required: false, enum: ['low', 'medium', 'high', 'critical'] })
  @ApiQuery({ name: 'status', required: false, enum: ['open', 'investigating', 'recovered', 'written_off', 'false_positive'] })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listLeakageFindings(@CurrentUser() user: User, @Query() filters: ListLeakageFindingsDto): Promise<{ data: MarginLeakageFinding[]; total: number }> {
    return this.service.listLeakageFindings(user.organizationId, filters);
  }

  @Patch('leakage-findings/:id/status')
  @RequirePermissions('waterfall:write')
  @ApiOperation({ summary: 'Update leakage finding status' })
  @ApiParam({ name: 'id', description: 'Finding UUID' })
  async updateFindingStatus(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFindingStatusDto,
  ): Promise<MarginLeakageFinding> {
    return this.service.updateFindingStatus(user.organizationId, id, dto);
  }

  @Post('price-overrides')
  @RequirePermissions('waterfall:write')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a price override request' })
  @ApiResponse({ status: 201, description: 'Override created', type: PriceOverrideAudit })
  async createPriceOverride(
    @CurrentUser() user: User,
    @Body() dto: CreatePriceOverrideDto,
  ): Promise<PriceOverrideAudit> {
    return this.service.createPriceOverride(user.organizationId, dto, user.id);
  }

  @Get('price-overrides')
  @RequirePermissions('waterfall:read')
  @ApiOperation({ summary: 'List price overrides' })
  @ApiQuery({ name: 'status', required: false, enum: ['pending', 'approved', 'rejected', 'expired', 'revoked'] })
  @ApiQuery({ name: 'customerId', required: false, type: String })
  @ApiQuery({ name: 'productId', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listPriceOverrides(@CurrentUser() user: User, @Query() filters: ListPriceOverridesDto): Promise<{ data: PriceOverrideAudit[]; total: number }> {
    return this.service.listPriceOverrides(user.organizationId, filters);
  }

  @Post('price-overrides/:id/review')
  @RequirePermissions('waterfall:write')
  @ApiOperation({ summary: 'Review (approve/reject) a price override' })
  @ApiParam({ name: 'id', description: 'Override UUID' })
  async reviewPriceOverride(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewPriceOverrideDto,
  ): Promise<PriceOverrideAudit> {
    return this.service.reviewPriceOverride(user.organizationId, id, dto, user.id);
  }

  @Post('auto-detect-leakage')
  @RequirePermissions('waterfall:write')
  @ApiOperation({ summary: 'Auto-detect margin leakage across analyses' })
  async autoDetectLeakage(@CurrentUser() user: User): Promise<{ created: number; totalAmount: number }> {
    return this.service.autoDetectLeakage(user.organizationId);
  }

  @Get('stats')
  @RequirePermissions('waterfall:read')
  @ApiOperation({ summary: 'Get price waterfall statistics' })
  async getStats(@CurrentUser() user: User): Promise<any> {
    return this.service.getStats(user.organizationId);
  }
}
