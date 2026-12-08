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
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../iam/entities/user.entity';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { QualityControlPlanService } from './quality-control-plan.service';
import { QualityControlPlan } from './quality-control-plan.entity';
import type { InspectionFrequency } from './quality-control-plan.entity';

const QC_READ_ROLES = [
  'owner', 'org_admin', 'admin', 'quality_manager', 'procurement_manager', 'viewer', 'analyst'
];

const QC_WRITE_ROLES = [
  'owner', 'org_admin', 'admin', 'quality_manager', 'procurement_manager'
];

const QC_APPROVE_ROLES = [
  'owner', 'org_admin', 'admin', 'quality_manager'
];

@ApiTags('Quality Control Plans')
@Controller('api/v1/private/quality-control-plans')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class QualityControlPlanController {
  constructor(private readonly service: QualityControlPlanService) {}

  @Post()
  @Roles(...QC_WRITE_ROLES)
  @ApiOperation({ summary: 'Create a new quality control plan' })
  @ApiResponse({ status: 201, type: QualityControlPlan })
  create(
    @CurrentUser() user: User,
    @Body() body: any,
  ): Promise<QualityControlPlan> {
    return this.service.createPlan(user.organization_id, user.id, body);
  }

  @Get()
  @Roles(...QC_READ_ROLES)
  @ApiOperation({ summary: 'List quality control plans' })
  @ApiQuery({ name: 'is_active', required: false, type: Boolean })
  @ApiQuery({ name: 'product_id', required: false })
  @ApiQuery({ name: 'supplier_id', required: false })
  @ApiQuery({ name: 'approval_status', required: false })
  @ApiQuery({ name: 'frequency', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  list(
    @CurrentUser() user: User,
    @Query('is_active') is_active?: boolean,
    @Query('product_id') product_id?: string,
    @Query('supplier_id') supplier_id?: string,
    @Query('approval_status') approval_status?: string,
    @Query('frequency') frequency?: InspectionFrequency,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
  ): Promise<{ data: QualityControlPlan[]; total: number; page: number; limit: number }> {
    return this.service.getPlans(user.organization_id, {
      is_active,
      product_id,
      supplier_id,
      approval_status,
      frequency,
      page,
      limit,
    });
  }

  @Get(':id')
  @Roles(...QC_READ_ROLES)
  @ApiOperation({ summary: 'Get quality control plan by ID' })
  @ApiResponse({ status: 200, type: QualityControlPlan })
  get(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<QualityControlPlan> {
    return this.service.getPlan(user.organization_id, id);
  }

  @Put(':id')
  @Roles(...QC_WRITE_ROLES)
  @ApiOperation({ summary: 'Update quality control plan' })
  @ApiResponse({ status: 200, type: QualityControlPlan })
  update(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ): Promise<QualityControlPlan> {
    return this.service.updatePlan(user.organization_id, id, user.id, body);
  }

  @Delete(':id')
  @Roles(...QC_WRITE_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete quality control plan' })
  delete(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.service.deletePlan(user.organization_id, id, user.id);
  }

  @Put(':id/approve')
  @Roles(...QC_APPROVE_ROLES)
  @ApiOperation({ summary: 'Approve quality control plan' })
  @ApiResponse({ status: 200, type: QualityControlPlan })
  approve(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { approval_notes?: string },
  ): Promise<QualityControlPlan> {
    return this.service.approvePlan(user.organization_id, id, user.id, body.approval_notes);
  }

  @Put(':id/reject')
  @Roles(...QC_APPROVE_ROLES)
  @ApiOperation({ summary: 'Reject quality control plan' })
  @ApiResponse({ status: 200, type: QualityControlPlan })
  reject(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { rejection_reason?: string },
  ): Promise<QualityControlPlan> {
    return this.service.rejectPlan(user.organization_id, id, user.id, body.rejection_reason);
  }

  @Get('by-product/:productId')
  @Roles(...QC_READ_ROLES)
  @ApiOperation({ summary: 'Get QC plans by product' })
  @ApiResponse({ status: 200 })
  getByProduct(
    @CurrentUser() user: User,
    @Param('productId', ParseUUIDPipe) productId: string,
  ): Promise<QualityControlPlan[]> {
    return this.service.getPlansByProduct(user.organization_id, productId);
  }

  @Get('by-supplier/:supplierId')
  @Roles(...QC_READ_ROLES)
  @ApiOperation({ summary: 'Get QC plans by supplier' })
  @ApiResponse({ status: 200 })
  getBySupplier(
    @CurrentUser() user: User,
    @Param('supplierId', ParseUUIDPipe) supplierId: string,
  ): Promise<QualityControlPlan[]> {
    return this.service.getPlansBySupplier(user.organization_id, supplierId);
  }

  @Post(':id/duplicate')
  @Roles(...QC_WRITE_ROLES)
  @ApiOperation({ summary: 'Duplicate a quality control plan' })
  @ApiResponse({ status: 201, type: QualityControlPlan })
  duplicate(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { new_name?: string },
  ): Promise<QualityControlPlan> {
    return this.service.duplicatePlan(user.organization_id, id, user.id, body.new_name);
  }
}