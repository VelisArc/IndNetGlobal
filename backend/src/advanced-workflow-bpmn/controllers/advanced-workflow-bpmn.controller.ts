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
import { AdvancedWorkflowBpmnService } from '../services/advanced-workflow-bpmn.service';
import {
  CreateProcessDefinitionDto,
  UpdateProcessDefinitionDto,
  ListProcessDefinitionsDto,
  ProcessDefinitionResponseDto,
} from '../dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

@ApiTags('Advanced Workflow BPMN')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/advanced-workflow-bpmn')
export class AdvancedWorkflowBpmnController {
  constructor(private readonly service: AdvancedWorkflowBpmnService) {}

  @Post('process-definitions')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a BPMN process definition' })
  @ApiResponse({ status: 201, type: ProcessDefinitionResponseDto })
  async createDefinition(
    @Req() req: any,
    @Body() dto: CreateProcessDefinitionDto,
  ): Promise<ProcessDefinitionResponseDto> {
    return this.service.createDefinition(dto, req.orgId, req.user?.id);
  }

  @Get('process-definitions')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'List BPMN process definitions' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200 })
  async listDefinitions(
    @Req() req: any,
    @Query() dto: ListProcessDefinitionsDto,
  ): Promise<any> {
    return this.service.listDefinitions(dto, req.orgId);
  }

  @Get('process-definitions/:id')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a BPMN process definition by id' })
  @ApiResponse({ status: 200, type: ProcessDefinitionResponseDto })
  async getDefinition(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<ProcessDefinitionResponseDto> {
    return this.service.getDefinition(id, req.orgId);
  }

  @Put('process-definitions/:id')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update a BPMN process definition' })
  @ApiResponse({ status: 200, type: ProcessDefinitionResponseDto })
  async updateDefinition(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateProcessDefinitionDto,
  ): Promise<ProcessDefinitionResponseDto> {
    return this.service.updateDefinition(id, dto, req.orgId);
  }

  @Delete('process-definitions/:id')
  @Roles('owner', 'admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a BPMN process definition' })
  async deleteDefinition(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.service.deleteDefinition(id, req.orgId);
  }

  @Post('process-definitions/:id/instances')
  @Roles('owner', 'admin', 'member')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Start a process instance' })
  @ApiResponse({ status: 201 })
  async startInstance(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: any,
  ): Promise<any> {
    return this.service.startInstance(
      id,
      req.orgId,
      req.user?.id,
      body?.variables,
    );
  }

  @Get('stats')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiOperation({ summary: 'Get workflow statistics' })
  @ApiResponse({ status: 200 })
  async getStats(@Req() req: any): Promise<any> {
    return this.service.getStats(req.orgId);
  }
}
