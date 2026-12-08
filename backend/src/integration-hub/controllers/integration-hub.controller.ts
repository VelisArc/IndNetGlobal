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
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { OrganizationContext } from '../../iam/decorators/organization-context.decorator';
import { IntegrationHubService } from '../services/integration-hub.service';
import {
  ConnectorEntity,
  ConnectorCategory,
  ConnectorType,
  AuthType,
} from '../entities/connector.entity';
import {
  ConnectorInstanceEntity,
  InstanceStatus,
  InstanceEnvironment,
} from '../entities/connector-instance.entity';
import {
  IntegrationFlowEntity,
  FlowStatus,
  FlowTriggerType,
} from '../entities/integration-flow.entity';
import {
  IntegrationExecutionEntity,
  ExecutionStatus,
} from '../entities/integration-execution.entity';
import {
  DataMappingEntity,
  MappingType,
  FieldType,
} from '../entities/data-mapping.entity';
import {
  TransformationEntity,
  TransformationType,
} from '../entities/transformation.entity';
import {
  ConnectorHealthEntity,
  HealthStatus,
} from '../entities/connector-health.entity';
import {
  SyncScheduleEntity,
  ScheduleStatus,
  SyncMode,
} from '../entities/sync-schedule.entity';

@ApiTags('Integration Hub')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller(['integration-hub', 'api/v1/private/integration-hub'])
export class IntegrationHubController {
  constructor(private readonly integrationService: IntegrationHubService) {}

  // ==================== CONNECTOR MANAGEMENT ====================

  @Post('connectors/from-template/:templateId')
  @Roles('admin', 'operator', 'developer', 'org_admin', 'super_admin', 'owner')
  @ApiOperation({ summary: 'Instantiate a connector from a built-in template' })
  async createConnectorFromTemplate(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('templateId') templateId: string,
    @Body() body: Record<string, any>,
  ): Promise<ConnectorEntity> {
    return this.integrationService.createConnectorFromTemplate(
      organizationId,
      user?.id || user?.sub,
      templateId,
      body,
    );
  }

  @Post('connectors')
  @Roles('admin', 'operator', 'developer', 'org_admin', 'super_admin', 'owner')
  @ApiOperation({ summary: 'Create a new connector' })
  @ApiResponse({ status: 201, description: 'Connector created successfully' })
  async createConnector(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Body() body: {
      name: string;
      slug?: string;
      description?: string;
      category?: ConnectorCategory;
      connectorType?: ConnectorType;
      isSystem?: boolean;
      baseConfiguration?: ConnectorEntity['baseConfiguration'];
      authConfiguration?: ConnectorEntity['authConfiguration'];
      capabilities?: ConnectorEntity['capabilities'];
      dataModel?: ConnectorEntity['dataModel'];
      metadata?: ConnectorEntity['metadata'];
      testing?: ConnectorEntity['testing'];
      tags?: string[];
    },
  ): Promise<ConnectorEntity> {
    const slug =
      body.slug ||
      `${(body.name || 'connector').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
    return this.integrationService.createConnector(
      organizationId,
      user?.id || user?.sub,
      {
        ...body,
        slug,
        category: body.category || ConnectorCategory.CUSTOM,
        connectorType: body.connectorType || ConnectorType.REST_API,
      },
    );
  }

  @Get('connectors')
  @Roles('admin', 'operator', 'developer', 'viewer', 'org_admin', 'super_admin', 'owner')
  @ApiOperation({ summary: 'List all connectors' })
  @ApiResponse({ status: 200, description: 'List of connectors' })
  async listConnectors(
    @OrganizationContext() organizationId: string,
    @Query('category') category?: ConnectorCategory,
    @Query('connectorType') connectorType?: ConnectorType,
    @Query('isSystem') isSystem?: boolean,
    @Query('isActive') isActive?: boolean,
    @Query('tags') tags?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ): Promise<{ data: ConnectorEntity[]; total: number; page: number; limit: number }> {
    return this.integrationService.listConnectors(organizationId, {
      category,
      connectorType,
      isSystem,
      isActive,
      tags: tags?.split(',') || [],
      page,
      limit,
    });
  }

  @Get('connectors/:connectorId/logs')
  @Roles('admin', 'operator', 'developer', 'viewer', 'org_admin', 'super_admin', 'owner')
  @ApiOperation({ summary: 'Get connector execution and health logs' })
  async getConnectorLogs(
    @OrganizationContext() organizationId: string,
    @Param('connectorId') connectorId: string,
    @Query('limit') limit?: string,
  ) {
    return this.integrationService.getConnectorLogs(
      organizationId,
      connectorId,
      limit ? Number(limit) : 50,
    );
  }

  @Post('connectors/:connectorId/test')
  @Roles('admin', 'operator', 'developer', 'org_admin', 'super_admin', 'owner')
  @ApiOperation({ summary: 'Test connector connectivity' })
  async testConnector(
    @OrganizationContext() organizationId: string,
    @Param('connectorId') connectorId: string,
  ) {
    return this.integrationService.testConnector(organizationId, connectorId);
  }

  @Post('connectors/:connectorId/sync')
  @Roles('admin', 'operator', 'developer', 'org_admin', 'super_admin', 'owner')
  @ApiOperation({ summary: 'Trigger connector synchronization' })
  async syncConnector(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('connectorId') connectorId: string,
    @Body() body: Record<string, any>,
  ) {
    return this.integrationService.syncConnector(
      organizationId,
      connectorId,
      user?.id || user?.sub,
      body,
    );
  }

  @Get('connectors/:connectorId')
  @Roles('admin', 'operator', 'developer', 'viewer', 'org_admin', 'super_admin', 'owner')
  @ApiOperation({ summary: 'Get connector by ID' })
  @ApiResponse({ status: 200, description: 'Connector details' })
  async getConnector(
    @OrganizationContext() organizationId: string,
    @Param('connectorId') connectorId: string,
  ): Promise<ConnectorEntity> {
    return this.integrationService.getConnector(organizationId, connectorId);
  }

  @Put('connectors/:connectorId')
  @Roles('admin', 'operator', 'developer', 'org_admin', 'super_admin', 'owner')
  @ApiOperation({ summary: 'Update connector' })
  @ApiResponse({ status: 200, description: 'Connector updated successfully' })
  async updateConnector(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('connectorId') connectorId: string,
    @Body() body: Partial<ConnectorEntity>,
  ): Promise<ConnectorEntity> {
    return this.integrationService.updateConnector(
      organizationId,
      connectorId,
      user?.id || user?.sub,
      body,
    );
  }

  @Delete('connectors/:connectorId')
  @Roles('admin', 'org_admin', 'super_admin', 'owner')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete connector' })
  @ApiResponse({ status: 204, description: 'Connector deleted successfully' })
  async deleteConnector(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: any,
    @Param('connectorId') connectorId: string,
  ): Promise<void> {
    return this.integrationService.deleteConnector(
      organizationId,
      connectorId,
      user?.id || user?.sub,
    );
  }

  // ==================== CONNECTOR INSTANCE MANAGEMENT ====================

  @Post('instances')
  @Roles('admin', 'operator', 'developer')
  @ApiOperation({ summary: 'Create a new connector instance' })
  @ApiResponse({ status: 201, description: 'Instance created successfully' })
  async createInstance(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
    @Body() body: {
      connectorId: string;
      name: string;
      description?: string;
      environment: InstanceEnvironment;
      configuration?: ConnectorInstanceEntity['configuration'];
      authCredentials?: ConnectorInstanceEntity['authCredentials'];
      featureFlags?: ConnectorInstanceEntity['featureFlags'];
      tags?: string[];
    },
  ): Promise<ConnectorInstanceEntity> {
    return this.integrationService.createInstance(organizationId, userId, body);
  }

  @Get('instances')
  @Roles('admin', 'operator', 'developer', 'viewer')
  @ApiOperation({ summary: 'List all connector instances' })
  @ApiResponse({ status: 200, description: 'List of instances' })
  async listInstances(
    @CurrentUser('organizationId') organizationId: string,
    @Query('connectorId') connectorId?: string,
    @Query('environment') environment?: InstanceEnvironment,
    @Query('status') status?: InstanceStatus,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ): Promise<{ data: ConnectorInstanceEntity[]; total: number; page: number; limit: number }> {
    return this.integrationService.listInstances(organizationId, {
      connectorId,
      environment,
      status,
      page,
      limit,
    });
  }

  @Get('instances/:instanceId')
  @Roles('admin', 'operator', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get instance by ID' })
  @ApiResponse({ status: 200, description: 'Instance details' })
  async getInstance(
    @CurrentUser('organizationId') organizationId: string,
    @Param('instanceId') instanceId: string,
  ): Promise<ConnectorInstanceEntity> {
    return this.integrationService.getInstance(organizationId, instanceId);
  }

  @Post('instances/:instanceId/test')
  @Roles('admin', 'operator', 'developer')
  @ApiOperation({ summary: 'Test instance connection' })
  @ApiResponse({ status: 200, description: 'Connection test result' })
  async testInstanceConnection(
    @CurrentUser('organizationId') organizationId: string,
    @Param('instanceId') instanceId: string,
  ) {
    return this.integrationService.testInstanceConnection(organizationId, instanceId);
  }

  @Post('instances/:instanceId/activate')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Activate instance' })
  @ApiResponse({ status: 200, description: 'Instance activated' })
  async activateInstance(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
    @Param('instanceId') instanceId: string,
  ): Promise<ConnectorInstanceEntity> {
    return this.integrationService.activateInstance(organizationId, instanceId, userId);
  }

  @Post('instances/:instanceId/deactivate')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Deactivate instance' })
  @ApiResponse({ status: 200, description: 'Instance deactivated' })
  async deactivateInstance(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
    @Param('instanceId') instanceId: string,
    @Body() body: { reason?: string },
  ): Promise<ConnectorInstanceEntity> {
    return this.integrationService.deactivateInstance(organizationId, instanceId, userId, body.reason);
  }

  // ==================== INTEGRATION FLOW MANAGEMENT ====================

  @Post('flows')
  @Roles('admin', 'operator', 'developer')
  @ApiOperation({ summary: 'Create a new integration flow' })
  @ApiResponse({ status: 201, description: 'Flow created successfully' })
  async createFlow(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
    @Body() body: {
      name: string;
      description?: string;
      sourceInstanceId: string;
      targetInstanceId: string;
      triggerType: FlowTriggerType;
      triggerConfig?: IntegrationFlowEntity['triggerConfig'];
      sourceConfig?: IntegrationFlowEntity['sourceConfig'];
      targetConfig?: IntegrationFlowEntity['targetConfig'];
      transformations?: IntegrationFlowEntity['transformations'];
      dataMappings?: IntegrationFlowEntity['dataMappings'];
      errorHandling?: IntegrationFlowEntity['errorHandling'];
      monitoring?: IntegrationFlowEntity['monitoring'];
      scheduling?: IntegrationFlowEntity['scheduling'];
      tags?: string[];
    },
  ): Promise<IntegrationFlowEntity> {
    return this.integrationService.createFlow(organizationId, userId, body);
  }

  @Get('flows')
  @Roles('admin', 'operator', 'developer', 'viewer')
  @ApiOperation({ summary: 'List all integration flows' })
  @ApiResponse({ status: 200, description: 'List of flows' })
  async listFlows(
    @CurrentUser('organizationId') organizationId: string,
    @Query('status') status?: FlowStatus,
    @Query('triggerType') triggerType?: FlowTriggerType,
    @Query('sourceInstanceId') sourceInstanceId?: string,
    @Query('targetInstanceId') targetInstanceId?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ): Promise<{ data: IntegrationFlowEntity[]; total: number; page: number; limit: number }> {
    return this.integrationService.listFlows(organizationId, {
      status,
      triggerType,
      sourceInstanceId,
      targetInstanceId,
      page,
      limit,
    });
  }

  @Get('flows/:flowId')
  @Roles('admin', 'operator', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get flow by ID' })
  @ApiResponse({ status: 200, description: 'Flow details' })
  async getFlow(
    @CurrentUser('organizationId') organizationId: string,
    @Param('flowId') flowId: string,
  ): Promise<IntegrationFlowEntity> {
    return this.integrationService.getFlow(organizationId, flowId);
  }

  @Post('flows/:flowId/validate')
  @Roles('admin', 'operator', 'developer')
  @ApiOperation({ summary: 'Validate flow configuration' })
  @ApiResponse({ status: 200, description: 'Validation result' })
  async validateFlow(
    @CurrentUser('organizationId') organizationId: string,
    @Param('flowId') flowId: string,
  ): Promise<IntegrationFlowEntity> {
    return this.integrationService.validateFlow(organizationId, flowId);
  }

  @Post('flows/:flowId/deploy')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Deploy flow' })
  @ApiResponse({ status: 200, description: 'Flow deployed' })
  async deployFlow(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
    @Param('flowId') flowId: string,
  ): Promise<IntegrationFlowEntity> {
    return this.integrationService.deployFlow(organizationId, flowId, userId);
  }

  @Post('flows/:flowId/execute')
  @Roles('admin', 'operator', 'developer')
  @ApiOperation({ summary: 'Execute flow manually' })
  @ApiResponse({ status: 201, description: 'Flow execution started' })
  async executeFlow(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
    @Param('flowId') flowId: string,
    @Body() body: { trigger?: { type: 'manual' | 'scheduled' | 'webhook' | 'event' | 'retry'; payload?: Record<string, any> } },
  ): Promise<IntegrationExecutionEntity> {
    return this.integrationService.executeFlow(organizationId, flowId, userId, body.trigger || { type: 'manual' });
  }

  @Get('flows/:flowId/executions')
  @Roles('admin', 'operator', 'developer', 'viewer')
  @ApiOperation({ summary: 'List flow executions' })
  @ApiResponse({ status: 200, description: 'List of executions' })
  async listExecutions(
    @CurrentUser('organizationId') organizationId: string,
    @Param('flowId') flowId: string,
    @Query('status') status?: ExecutionStatus,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ): Promise<{ data: IntegrationExecutionEntity[]; total: number; page: number; limit: number }> {
    return this.integrationService.listExecutions(organizationId, { flowId, status, page, limit });
  }

  @Get('executions/:executionId')
  @Roles('admin', 'operator', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get execution by ID' })
  @ApiResponse({ status: 200, description: 'Execution details' })
  async getExecution(
    @CurrentUser('organizationId') organizationId: string,
    @Param('executionId') executionId: string,
  ): Promise<IntegrationExecutionEntity> {
    return this.integrationService.getExecution(organizationId, executionId);
  }

  // ==================== DATA MAPPING ====================

  @Post('mappings')
  @Roles('admin', 'operator', 'developer')
  @ApiOperation({ summary: 'Create a new data mapping' })
  @ApiResponse({ status: 201, description: 'Mapping created' })
  async createMapping(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
    @Body() body: {
      name: string;
      description?: string;
      connectorId?: string;
      flowId?: string;
      sourceEntity: string;
      targetEntity: string;
      sourceField: string;
      targetField: string;
      mappingType?: MappingType;
      sourceFieldType?: FieldType;
      targetFieldType?: FieldType;
      transformation?: DataMappingEntity['transformation'];
      condition?: DataMappingEntity['condition'];
      defaultValue?: any;
      required?: boolean;
      validation?: DataMappingEntity['validation'];
      tags?: string[];
    },
  ): Promise<DataMappingEntity> {
    return this.integrationService.createMapping(organizationId, userId, body);
  }

  @Post('mappings/:mappingId/test')
  @Roles('admin', 'operator', 'developer')
  @ApiOperation({ summary: 'Test a data mapping' })
  @ApiResponse({ status: 200, description: 'Test results' })
  async testMapping(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('id') userId: string,
    @Param('mappingId') mappingId: string,
    @Body() body: { testCases: Array<{ input: any; expectedOutput: any }> },
  ): Promise<DataMappingEntity> {
    return this.integrationService.testMapping(organizationId, mappingId, body.testCases, userId);
  }

  // ==================== HEALTH MONITORING ====================

  @Get('instances/:instanceId/health')
  @Roles('admin', 'operator', 'developer', 'viewer')
  @ApiOperation({ summary: 'Get instance health' })
  @ApiResponse({ status: 200, description: 'Health check result' })
  async getInstanceHealth(
    @CurrentUser('organizationId') organizationId: string,
    @Param('instanceId') instanceId: string,
  ): Promise<ConnectorHealthEntity> {
    return this.integrationService.checkInstanceHealth(instanceId);
  }

  @Post('instances/:instanceId/health/check')
  @Roles('admin', 'operator', 'developer')
  @ApiOperation({ summary: 'Trigger health check' })
  @ApiResponse({ status: 200, description: 'Health check completed' })
  async triggerHealthCheck(
    @CurrentUser('organizationId') organizationId: string,
    @Param('instanceId') instanceId: string,
  ): Promise<ConnectorHealthEntity> {
    return this.integrationService.checkInstanceHealth(instanceId);
  }

  // ==================== SYNC SCHEDULES ====================

  @Post('sync-schedules')
  @Roles('admin', 'operator', 'developer')
  @ApiOperation({ summary: 'Create a sync schedule' })
  @ApiResponse({ status: 201, description: 'Schedule created' })
  async createSyncSchedule(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
    @Body() body: {
      instanceId: string;
      name: string;
      description?: string;
      syncMode: SyncMode;
      schedule: SyncScheduleEntity['schedule'];
      syncConfig: SyncScheduleEntity['syncConfig'];
      notifications?: SyncScheduleEntity['notifications'];
      errorHandling?: SyncScheduleEntity['errorHandling'];
      tags?: string[];
    },
  ): Promise<SyncScheduleEntity> {
    return this.integrationService.createSyncSchedule(organizationId, userId, body);
  }

  @Post('sync-schedules/:scheduleId/activate')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Activate sync schedule' })
  @ApiResponse({ status: 200, description: 'Schedule activated' })
  async activateSchedule(
    @CurrentUser('organizationId') organizationId: string,
    @Param('scheduleId') scheduleId: string,
  ): Promise<SyncScheduleEntity> {
    return this.integrationService.activateSchedule(organizationId, scheduleId);
  }

  @Get('instances/:instanceId/sync-schedules')
  @Roles('admin', 'operator', 'developer', 'viewer')
  @ApiOperation({ summary: 'List sync schedules for instance' })
  @ApiResponse({ status: 200, description: 'List of schedules' })
  async listSyncSchedules(
    @CurrentUser('organizationId') organizationId: string,
    @Param('instanceId') instanceId: string,
  ) {
    return this.integrationService.listSyncSchedules(organizationId, instanceId);
  }
}