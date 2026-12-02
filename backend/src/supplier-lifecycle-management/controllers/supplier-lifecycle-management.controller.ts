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
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';

import { SupplierLifecycleManagementService } from '../services/supplier-lifecycle-management.service';
import {
  CreateSupplierLifecycleDto,
  UpdateSupplierLifecycleDto,
  SupplierLifecycleQueryDto,
  AdvanceStageDto,
  BulkStageAdvanceDto,
} from '../dto/supplier-lifecycle.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Supplier Lifecycle Management')
@Controller('api/v1/private/supplier-lifecycle-management')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class SupplierLifecycleManagementController {
  constructor(private readonly lifecycleService: SupplierLifecycleManagementService) {}

  // ==================== LIFECYCLE CRUD ====================

  @Post('lifecycles')
  @Roles('admin', 'procurement_manager', 'supplier_manager')
  @ApiOperation({ summary: 'Create a new supplier lifecycle record' })
  @ApiResponse({ status: 201, description: 'Lifecycle created successfully' })
  async createLifecycle(
    @Body() createDto: CreateSupplierLifecycleDto,
    @CurrentUser() user: User,
  ) {
    return this.lifecycleService.createLifecycle(createDto, user.id);
  }

  @Get('lifecycles')
  @Roles('admin', 'procurement_manager', 'supplier_manager', 'procurement_user', 'viewer')
  @ApiOperation({ summary: 'List supplier lifecycles with filters' })
  @ApiResponse({ status: 200, description: 'List of supplier lifecycles' })
  async listLifecycles(
    @Query() dto: SupplierLifecycleQueryDto,
    @CurrentUser() user: User,
  ) {
    return this.lifecycleService.listLifecycles(dto, user.id);
  }

  @Get('lifecycles/dashboard')
  @Roles('admin', 'procurement_manager', 'supplier_manager', 'procurement_user', 'viewer')
  @ApiOperation({ summary: 'Get supplier lifecycle dashboard' })
  async getDashboard(
    @Query('organizationId') organizationId: string,
    @CurrentUser() user: User,
  ) {
    return this.lifecycleService.getLifecycleDashboard(organizationId);
  }

  @Get('lifecycles/360-view')
  @Roles('admin', 'procurement_manager', 'supplier_manager', 'procurement_user', 'viewer')
  @ApiOperation({ summary: 'Get 360-degree view of a supplier' })
  async get360View(
    @Query('organizationId') organizationId: string,
    @Query('supplierId') supplierId: string,
    @CurrentUser() user: User,
  ) {
    return this.lifecycleService.getSupplier360View(organizationId, supplierId);
  }

  @Get('lifecycles/:id')
  @Roles('admin', 'procurement_manager', 'supplier_manager', 'procurement_user', 'viewer')
  @ApiOperation({ summary: 'Get lifecycle by ID' })
  async getLifecycle(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Query('organizationId') organizationId: string,
  ) {
    return this.lifecycleService.getLifecycle(id, user.id, organizationId);
  }

  @Put('lifecycles/:id')
  @Roles('admin', 'procurement_manager', 'supplier_manager')
  @ApiOperation({ summary: 'Update supplier lifecycle' })
  async updateLifecycle(
    @Param('id') id: string,
    @Body() updateDto: UpdateSupplierLifecycleDto,
    @CurrentUser() user: User,
    @Query('organizationId') organizationId: string,
  ) {
    return this.lifecycleService.updateLifecycle(id, updateDto, user.id, organizationId);
  }

  @Patch('lifecycles/:id/advance-stage')
  @Roles('admin', 'procurement_manager', 'supplier_manager')
  @ApiOperation({ summary: 'Advance supplier to next lifecycle stage' })
  async advanceStage(
    @Param('id') id: string,
    @Body() advanceDto: AdvanceStageDto,
    @CurrentUser() user: User,
    @Query('organizationId') organizationId: string,
  ) {
    return this.lifecycleService.advanceStage(id, advanceDto, user.id, organizationId);
  }

  @Post('lifecycles/bulk-advance-stage')
  @Roles('admin', 'procurement_manager', 'supplier_manager')
  @ApiOperation({ summary: 'Bulk advance multiple suppliers to next stage' })
  async bulkAdvanceStage(
    @Body() bulkDto: BulkStageAdvanceDto,
    @CurrentUser() user: User,
    @Query('organizationId') organizationId: string,
  ) {
    return this.lifecycleService.bulkAdvanceStage(bulkDto, user.id, organizationId);
  }

  // ==================== QUALIFICATION ====================

  @Post('lifecycles/:lifecycleId/qualifications')
  @Roles('admin', 'procurement_manager', 'supplier_manager', 'quality_manager')
  @ApiOperation({ summary: 'Create qualification for supplier' })
  async createQualification(
    @Param('lifecycleId') lifecycleId: string,
    @Body() qualificationData: any,
    @CurrentUser() user: User,
  ) {
    return this.lifecycleService.createQualification(lifecycleId, qualificationData, user.id);
  }

  @Get('lifecycles/:lifecycleId/qualifications')
  @Roles('admin', 'procurement_manager', 'supplier_manager', 'quality_manager', 'procurement_user', 'viewer')
  @ApiOperation({ summary: 'List qualifications for supplier' })
  async getQualifications(
    @Param('lifecycleId') lifecycleId: string,
    @CurrentUser() user: User,
    @Query('organizationId') organizationId: string,
  ) {
    const lifecycle = await this.lifecycleService.getLifecycle(lifecycleId, user.id, organizationId);
    return lifecycle.qualifications;
  }

  // ==================== ONBOARDING ====================

  @Post('lifecycles/:lifecycleId/onboarding')
  @Roles('admin', 'procurement_manager', 'supplier_manager')
  @ApiOperation({ summary: 'Create onboarding plan for supplier' })
  async createOnboarding(
    @Param('lifecycleId') lifecycleId: string,
    @Body() onboardingData: any,
    @CurrentUser() user: User,
  ) {
    return this.lifecycleService.createOnboarding(lifecycleId, onboardingData, user.id);
  }

  @Get('lifecycles/:lifecycleId/onboarding')
  @Roles('admin', 'procurement_manager', 'supplier_manager', 'procurement_user', 'viewer')
  @ApiOperation({ summary: 'Get onboarding details for supplier' })
  async getOnboarding(
    @Param('lifecycleId') lifecycleId: string,
    @CurrentUser() user: User,
    @Query('organizationId') organizationId: string,
  ) {
    const lifecycle = await this.lifecycleService.getLifecycle(lifecycleId, user.id, organizationId);
    return lifecycle.onboarding;
  }

  // ==================== PERFORMANCE ====================

  @Post('lifecycles/:lifecycleId/performances')
  @Roles('admin', 'procurement_manager', 'supplier_manager')
  @ApiOperation({ summary: 'Create performance review for supplier' })
  async createPerformanceReview(
    @Param('lifecycleId') lifecycleId: string,
    @Body() performanceData: any,
    @CurrentUser() user: User,
  ) {
    return this.lifecycleService.createPerformanceReview(lifecycleId, performanceData, user.id);
  }

  @Get('lifecycles/:lifecycleId/performances')
  @Roles('admin', 'procurement_manager', 'supplier_manager', 'procurement_user', 'viewer')
  @ApiOperation({ summary: 'List performance reviews for supplier' })
  async getPerformances(
    @Param('lifecycleId') lifecycleId: string,
    @CurrentUser() user: User,
    @Query('organizationId') organizationId: string,
  ) {
    const lifecycle = await this.lifecycleService.getLifecycle(lifecycleId, user.id, organizationId);
    return lifecycle.performances;
  }

  // ==================== DEVELOPMENT ====================

  @Post('lifecycles/:lifecycleId/developments')
  @Roles('admin', 'procurement_manager', 'supplier_manager')
  @ApiOperation({ summary: 'Create development plan for supplier' })
  async createDevelopmentPlan(
    @Param('lifecycleId') lifecycleId: string,
    @Body() developmentData: any,
    @CurrentUser() user: User,
  ) {
    return this.lifecycleService.createDevelopmentPlan(lifecycleId, developmentData, user.id);
  }

  @Get('lifecycles/:lifecycleId/developments')
  @Roles('admin', 'procurement_manager', 'supplier_manager', 'procurement_user', 'viewer')
  @ApiOperation({ summary: 'List development plans for supplier' })
  async getDevelopments(
    @Param('lifecycleId') lifecycleId: string,
    @CurrentUser() user: User,
    @Query('organizationId') organizationId: string,
  ) {
    const lifecycle = await this.lifecycleService.getLifecycle(lifecycleId, user.id, organizationId);
    return lifecycle.developments;
  }

  // ==================== RELATIONSHIP ====================

  @Post('lifecycles/:lifecycleId/relationships')
  @Roles('admin', 'procurement_manager', 'supplier_manager')
  @ApiOperation({ summary: 'Create relationship record for supplier' })
  async createRelationship(
    @Param('lifecycleId') lifecycleId: string,
    @Body() relationshipData: any,
    @CurrentUser() user: User,
  ) {
    return this.lifecycleService.createRelationship(lifecycleId, relationshipData, user.id);
  }

  @Get('lifecycles/:lifecycleId/relationships')
  @Roles('admin', 'procurement_manager', 'supplier_manager', 'procurement_user', 'viewer')
  @ApiOperation({ summary: 'List relationships for supplier' })
  async getRelationships(
    @Param('lifecycleId') lifecycleId: string,
    @CurrentUser() user: User,
    @Query('organizationId') organizationId: string,
  ) {
    const lifecycle = await this.lifecycleService.getLifecycle(lifecycleId, user.id, organizationId);
    return lifecycle.relationships;
  }

  // ==================== RISK ====================

  @Post('lifecycles/:lifecycleId/risks')
  @Roles('admin', 'procurement_manager', 'supplier_manager', 'risk_manager')
  @ApiOperation({ summary: 'Create risk record for supplier' })
  async createRisk(
    @Param('lifecycleId') lifecycleId: string,
    @Body() riskData: any,
    @CurrentUser() user: User,
  ) {
    return this.lifecycleService.createRisk(lifecycleId, riskData, user.id);
  }

  @Get('lifecycles/:lifecycleId/risks')
  @Roles('admin', 'procurement_manager', 'supplier_manager', 'risk_manager', 'procurement_user', 'viewer')
  @ApiOperation({ summary: 'List risks for supplier' })
  async getRisks(
    @Param('lifecycleId') lifecycleId: string,
    @CurrentUser() user: User,
    @Query('organizationId') organizationId: string,
  ) {
    const lifecycle = await this.lifecycleService.getLifecycle(lifecycleId, user.id, organizationId);
    return lifecycle.risks;
  }

  // ==================== SEGMENTATION ====================

  @Post('lifecycles/:lifecycleId/segmentations')
  @Roles('admin', 'procurement_manager', 'supplier_manager')
  @ApiOperation({ summary: 'Create segmentation for supplier' })
  async createSegmentation(
    @Param('lifecycleId') lifecycleId: string,
    @Body() segmentationData: any,
    @CurrentUser() user: User,
  ) {
    return this.lifecycleService.createSegmentation(lifecycleId, segmentationData, user.id);
  }

  @Get('lifecycles/:lifecycleId/segmentations')
  @Roles('admin', 'procurement_manager', 'supplier_manager', 'procurement_user', 'viewer')
  @ApiOperation({ summary: 'List segmentations for supplier' })
  async getSegmentations(
    @Param('lifecycleId') lifecycleId: string,
    @CurrentUser() user: User,
    @Query('organizationId') organizationId: string,
  ) {
    const lifecycle = await this.lifecycleService.getLifecycle(lifecycleId, user.id, organizationId);
    return lifecycle.segmentations;
  }

  // ==================== CONTRACT ====================

  @Post('lifecycles/:lifecycleId/contracts')
  @Roles('admin', 'procurement_manager', 'supplier_manager', 'legal_user')
  @ApiOperation({ summary: 'Create contract for supplier' })
  async createContract(
    @Param('lifecycleId') lifecycleId: string,
    @Body() contractData: any,
    @CurrentUser() user: User,
  ) {
    return this.lifecycleService.createContract(lifecycleId, contractData, user.id);
  }

  @Get('lifecycles/:lifecycleId/contracts')
  @Roles('admin', 'procurement_manager', 'supplier_manager', 'legal_user', 'procurement_user', 'viewer')
  @ApiOperation({ summary: 'List contracts for supplier' })
  async getContracts(
    @Param('lifecycleId') lifecycleId: string,
    @CurrentUser() user: User,
    @Query('organizationId') organizationId: string,
  ) {
    const lifecycle = await this.lifecycleService.getLifecycle(lifecycleId, user.id, organizationId);
    return lifecycle.contracts;
  }

  // ==================== EXIT ====================

  @Post('lifecycles/:lifecycleId/exits')
  @Roles('admin', 'procurement_manager', 'supplier_manager')
  @ApiOperation({ summary: 'Initiate exit process for supplier' })
  async createExit(
    @Param('lifecycleId') lifecycleId: string,
    @Body() exitData: any,
    @CurrentUser() user: User,
  ) {
    return this.lifecycleService.createExit(lifecycleId, exitData, user.id);
  }

  @Get('lifecycles/:lifecycleId/exits')
  @Roles('admin', 'procurement_manager', 'supplier_manager', 'procurement_user', 'viewer')
  @ApiOperation({ summary: 'List exit processes for supplier' })
  async getExits(
    @Param('lifecycleId') lifecycleId: string,
    @CurrentUser() user: User,
    @Query('organizationId') organizationId: string,
  ) {
    const lifecycle = await this.lifecycleService.getLifecycle(lifecycleId, user.id, organizationId);
    return lifecycle.exits;
  }
}
