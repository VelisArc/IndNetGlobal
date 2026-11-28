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
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { MasterDataService, CreateMasterRecordDto, CreateHierarchyDto, CreateDataQualityRuleDto, CreateStewardshipDto, CreateWorkflowDto } from './master-data.service';
import * as __decoratedTypes0 from './master-data.service';
import { EntityType, RecordStatus, ChangeType, MatchStatus, HierarchyType, DataQualityRuleType, DataQualitySeverity, StewardshipRole, StewardshipStatus, WorkflowStatus, WorkflowInstanceStatus } from './entities/master-data.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

@ApiTags('Master Data Management')
@ApiBearerAuth()
@Controller('api/v1/master-data')
@UseGuards(JwtAuthGuard, RolesGuard)
export class MasterDataController {
  constructor(private readonly masterDataService: MasterDataService) {}

  // ==================== MASTER RECORDS ====================

  @Post('records')
  @Roles('admin', 'data_steward', 'data_owner')
  @ApiOperation({ summary: 'Create a master record' })
  async createMasterRecord(
    @CurrentUser() user: User,
    @Body() dto: __decoratedTypes0.CreateMasterRecordDto,
  ) {
    return this.masterDataService.createMasterRecord(user.organization_id, user.id, dto);
  }

  @Get('records')
  @Roles('admin', 'data_steward', 'data_owner', 'viewer')
  @ApiOperation({ summary: 'Get master records' })
  @ApiQuery({ name: 'entity_type', enum: EntityType, required: false })
  @ApiQuery({ name: 'status', enum: RecordStatus, required: false })
  @ApiQuery({ name: 'steward_id', required: false })
  @ApiQuery({ name: 'source_system', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getMasterRecords(
    @CurrentUser() user: User,
    @Query('entity_type') entity_type?: EntityType,
    @Query('status') status?: RecordStatus,
    @Query('steward_id') steward_id?: string,
    @Query('source_system') source_system?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.masterDataService.getMasterRecords(user.organization_id, {
      entity_type,
      status,
      steward_id,
      source_system,
      page: page || 1,
      limit: limit || 50,
    });
  }

  @Get('records/:id')
  @Roles('admin', 'data_steward', 'data_owner', 'viewer')
  @ApiOperation({ summary: 'Get master record by ID' })
  async getMasterRecord(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.masterDataService.getMasterRecord(user.organization_id, id);
  }

  @Put('records/:id')
  @Roles('admin', 'data_steward', 'data_owner')
  @ApiOperation({ summary: 'Update master record' })
  async updateMasterRecord(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: Partial<CreateMasterRecordDto>,
    @Query('change_reason') change_reason?: string,
  ) {
    return this.masterDataService.updateMasterRecord(user.organization_id, id, user.id, dto, change_reason);
  }

  @Post('records/find-duplicates')
  @Roles('admin', 'data_steward')
  @ApiOperation({ summary: 'Find potential duplicate records' })
  @ApiQuery({ name: 'entity_type', enum: EntityType, required: true })
  @ApiQuery({ name: 'threshold', required: false, type: Number })
  async findPotentialDuplicates(
    @CurrentUser() user: User,
    @Query('entity_type') entity_type: EntityType,
    @Query('threshold') threshold?: number,
  ) {
    return this.masterDataService.findPotentialDuplicates(user.organization_id, entity_type, threshold || 80);
  }

  @Put('matches/:id/confirm')
  @Roles('admin', 'data_steward')
  @ApiOperation({ summary: 'Confirm or reject a match' })
  async confirmMatch(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: { action: 'CONFIRM' | 'REJECT' },
  ) {
    return this.masterDataService.confirmMatch(user.organization_id, id, user.id, dto.action);
  }

  // ==================== HIERARCHIES ====================

  @Post('hierarchies')
  @Roles('admin', 'data_steward', 'data_owner')
  @ApiOperation({ summary: 'Create a hierarchy' })
  async createHierarchy(
    @CurrentUser() user: User,
    @Body() dto: __decoratedTypes0.CreateHierarchyDto,
  ) {
    return this.masterDataService.createHierarchy(user.organization_id, user.id, dto);
  }

  @Get('hierarchies')
  @Roles('admin', 'data_steward', 'data_owner', 'viewer')
  @ApiOperation({ summary: 'Get hierarchies' })
  @ApiQuery({ name: 'hierarchy_type', enum: HierarchyType, required: false })
  async getHierarchies(
    @CurrentUser() user: User,
    @Query('hierarchy_type') hierarchy_type?: HierarchyType,
  ) {
    return this.masterDataService.getHierarchies(user.organization_id, hierarchy_type);
  }

  @Get('hierarchies/:id')
  @Roles('admin', 'data_steward', 'data_owner', 'viewer')
  @ApiOperation({ summary: 'Get hierarchy by ID' })
  async getHierarchy(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.masterDataService.getHierarchy(user.organization_id, id);
  }

  @Post('hierarchies/:id/nodes')
  @Roles('admin', 'data_steward', 'data_owner')
  @ApiOperation({ summary: 'Add node to hierarchy' })
  async addHierarchyNode(
    @CurrentUser() user: User,
    @Param('id') hierarchyId: string,
    @Body() dto: {
      parent_node_id?: string;
      master_record_id?: string;
      level?: number;
      sort_order?: number;
      properties?: Record<string, any>;
    },
  ) {
    return this.masterDataService.addHierarchyNode(user.organization_id, hierarchyId, user.id, dto);
  }

  // ==================== DATA QUALITY ====================

  @Post('data-quality/rules')
  @Roles('admin', 'data_steward')
  @ApiOperation({ summary: 'Create a data quality rule' })
  async createDataQualityRule(
    @CurrentUser() user: User,
    @Body() dto: __decoratedTypes0.CreateDataQualityRuleDto,
  ) {
    return this.masterDataService.createDataQualityRule(user.organization_id, user.id, dto);
  }

  @Get('data-quality/rules')
  @Roles('admin', 'data_steward', 'data_owner', 'viewer')
  @ApiOperation({ summary: 'Get data quality rules' })
  @ApiQuery({ name: 'entity_type', enum: EntityType, required: false })
  async getDataQualityRules(
    @CurrentUser() user: User,
    @Query('entity_type') entity_type?: EntityType,
  ) {
    return this.masterDataService.getDataQualityRules(user.organization_id, entity_type);
  }

  @Post('data-quality/run')
  @Roles('admin', 'data_steward')
  @ApiOperation({ summary: 'Run data quality checks' })
  async runDataQualityChecks(
    @CurrentUser() user: User,
    @Body() dto: { entity_type: EntityType; date?: string },
  ) {
    return this.masterDataService.runDataQualityChecks(user.organization_id, user.id, dto.entity_type, dto.date ? new Date(dto.date) : new Date());
  }

  @Get('data-quality/results')
  @Roles('admin', 'data_steward', 'data_owner', 'viewer')
  @ApiOperation({ summary: 'Get data quality results' })
  @ApiQuery({ name: 'entity_type', enum: EntityType, required: false })
  @ApiQuery({ name: 'date_from', required: false })
  @ApiQuery({ name: 'date_to', required: false })
  async getDataQualityResults(
    @CurrentUser() user: User,
    @Query('entity_type') entity_type?: EntityType,
    @Query('date_from') date_from?: string,
    @Query('date_to') date_to?: string,
  ) {
    return this.masterDataService.getDataQualityResults(user.organization_id, entity_type, date_from ? new Date(date_from) : undefined, date_to ? new Date(date_to) : undefined);
  }

  // ==================== STEWARDSHIP ====================

  @Post('stewardships')
  @Roles('admin', 'data_owner')
  @ApiOperation({ summary: 'Create a stewardship assignment' })
  async createStewardship(
    @CurrentUser() user: User,
    @Body() dto: __decoratedTypes0.CreateStewardshipDto,
  ) {
    return this.masterDataService.createStewardship(user.organization_id, user.id, dto);
  }

  @Get('stewardships')
  @Roles('admin', 'data_steward', 'data_owner', 'viewer')
  @ApiOperation({ summary: 'Get stewardship assignments' })
  @ApiQuery({ name: 'entity_type', enum: EntityType, required: false })
  @ApiQuery({ name: 'steward_id', required: false })
  async getStewardships(
    @CurrentUser() user: User,
    @Query('entity_type') entity_type?: EntityType,
    @Query('steward_id') steward_id?: string,
  ) {
    return this.masterDataService.getStewardships(user.organization_id, entity_type, steward_id);
  }

  // ==================== WORKFLOWS ====================

  @Post('workflows')
  @Roles('admin', 'data_steward')
  @ApiOperation({ summary: 'Create a workflow' })
  async createWorkflow(
    @CurrentUser() user: User,
    @Body() dto: __decoratedTypes0.CreateWorkflowDto,
  ) {
    return this.masterDataService.createWorkflow(user.organization_id, user.id, dto);
  }

  @Get('workflows/:id')
  @Roles('admin', 'data_steward', 'data_owner', 'viewer')
  @ApiOperation({ summary: 'Get workflow by ID' })
  async getWorkflow(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.masterDataService.getWorkflow(user.organization_id, id);
  }

  @Post('workflows/:id/start')
  @Roles('admin', 'data_steward', 'data_owner')
  @ApiOperation({ summary: 'Start a workflow instance' })
  async startWorkflow(
    @CurrentUser() user: User,
    @Param('id') workflowId: string,
    @Body() dto: { record_id: string; form_data?: Record<string, any> },
  ) {
    return this.masterDataService.startWorkflow(user.organization_id, user.id, workflowId, dto.record_id, dto.form_data);
  }

  @Put('workflow-instances/:id/step')
  @Roles('admin', 'data_steward', 'data_owner')
  @ApiOperation({ summary: 'Process a workflow step' })
  async processWorkflowStep(
    @CurrentUser() user: User,
    @Param('id') instanceId: string,
    @Body() dto: { action: 'APPROVE' | 'REJECT' | 'RETURN'; comments?: string },
  ) {
    return this.masterDataService.processWorkflowStep(user.organization_id, instanceId, user.id, dto.action, dto.comments);
  }
}