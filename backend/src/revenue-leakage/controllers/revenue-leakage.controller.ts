import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery, ApiParam } from '@nestjs/swagger';
import { RevenueLeakageService } from '../services/revenue-leakage.service';
import {
  CreateRevenueLeakageCaseDto,
  UpdateRevenueLeakageCaseDto,
  ListRevenueLeakageCasesDto,
  AddLeakageLineItemDto,
  UpdateCaseStatusDto,
  RunLeakageDetectionDto,
} from '../dto';
import { AuthGuard } from '../../guards/auth.guard';
import { PermissionsGuard } from '../../guards/permissions.guard';
import { RequirePermissions } from '../../guards/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';
import { RevenueLeakageCase } from '../entities/revenue-leakage-case.entity';
import { RevenueLeakageLineItem } from '../entities/revenue-leakage-line-item.entity';

@ApiTags('Revenue Leakage Detection')
@ApiBearerAuth()
@Controller('api/v1/private/revenue-leakage')
@UseGuards(AuthGuard, PermissionsGuard)
export class RevenueLeakageController {
  constructor(private readonly service: RevenueLeakageService) {}

  // ---------- Cases ----------

  @Post('cases')
  @RequirePermissions('revenueleakage:write')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a revenue leakage case' })
  @ApiResponse({ status: 201, description: 'Case created', type: RevenueLeakageCase })
  async createCase(
    @CurrentUser() user: User,
    @Body() dto: CreateRevenueLeakageCaseDto,
  ): Promise<RevenueLeakageCase> {
    return this.service.createCase(user.organizationId, dto, user.id);
  }

  @Get('cases')
  @RequirePermissions('revenueleakage:read')
  @ApiOperation({ summary: 'List revenue leakage cases' })
  @ApiQuery({ name: 'status', required: false, enum: ['open', 'investigating', 'confirmed', 'recovered', 'written_off', 'false_positive'] })
  @ApiQuery({ name: 'leakageType', required: false, enum: ['unbilled_revenue', 'underbilled_revenue', 'duplicate_billing', 'missing_invoice', 'pricing_discrepancy', 'contract_leakage', 'discount_abuse', 'credit_memo_leakage', 'return_leakage', 'expired_contract'] })
  @ApiQuery({ name: 'severity', required: false, enum: ['low', 'medium', 'high', 'critical'] })
  @ApiQuery({ name: 'customerId', required: false, type: String })
  @ApiQuery({ name: 'contractId', required: false, type: String })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listCases(@CurrentUser() user: User, @Query() filters: ListRevenueLeakageCasesDto): Promise<{ data: RevenueLeakageCase[]; total: number }> {
    return this.service.listCases(user.organizationId, filters);
  }

  @Get('cases/:id')
  @RequirePermissions('revenueleakage:read')
  @ApiOperation({ summary: 'Get a revenue leakage case by ID' })
  @ApiResponse({ status: 200, description: 'Case found', type: RevenueLeakageCase })
  @ApiParam({ name: 'id', description: 'Case UUID' })
  async getCase(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<RevenueLeakageCase> {
    return this.service.findCaseById(user.organizationId, id);
  }

  @Patch('cases/:id')
  @RequirePermissions('revenueleakage:write')
  @ApiOperation({ summary: 'Update a revenue leakage case' })
  @ApiResponse({ status: 200, description: 'Case updated', type: RevenueLeakageCase })
  @ApiParam({ name: 'id', description: 'Case UUID' })
  async updateCase(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRevenueLeakageCaseDto,
  ): Promise<RevenueLeakageCase> {
    return this.service.updateCase(user.organizationId, id, dto);
  }

  @Delete('cases/:id')
  @RequirePermissions('revenueleakage:delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a revenue leakage case' })
  @ApiParam({ name: 'id', description: 'Case UUID' })
  async deleteCase(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.service.deleteCase(user.organizationId, id);
  }

  // ---------- Line Items ----------

  @Post('cases/:id/line-items')
  @RequirePermissions('revenueleakage:write')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Add a leakage line item' })
  @ApiResponse({ status: 201, description: 'Line item added', type: RevenueLeakageLineItem })
  @ApiParam({ name: 'id', description: 'Case UUID' })
  async addLineItem(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddLeakageLineItemDto,
  ): Promise<RevenueLeakageLineItem> {
    return this.service.addLineItem(user.organizationId, id, dto);
  }

  // ---------- Case Status ----------

  @Patch('cases/:id/status')
  @RequirePermissions('revenueleakage:write')
  @ApiOperation({ summary: 'Update case status and recovery' })
  @ApiParam({ name: 'id', description: 'Case UUID' })
  async updateCaseStatus(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCaseStatusDto,
  ): Promise<RevenueLeakageCase> {
    return this.service.updateCaseStatus(user.organizationId, id, dto);
  }

  // ---------- Detection ----------

  @Post('detect')
  @RequirePermissions('revenueleakage:write')
  @ApiOperation({ summary: 'Run revenue leakage detection' })
  async detectLeakage(
    @CurrentUser() user: User,
    @Body() dto: RunLeakageDetectionDto,
  ): Promise<{ casesCreated: number; totalLeakageAmount: number }> {
    return this.service.runLeakageDetection(user.organizationId, dto);
  }

  @Get('stats')
  @RequirePermissions('revenueleakage:read')
  @ApiOperation({ summary: 'Get revenue leakage statistics' })
  async getStats(@CurrentUser() user: User): Promise<any> {
    return this.service.getStats(user.organizationId);
  }
}
