import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  Param,
  Delete,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { WorkflowBuilderService } from '../services/workflow-builder.service';

@Controller('api/v1/private/automation/workflows')
@UseGuards(JwtAuthGuard, RolesGuard)
export class WorkflowBuilderController {
  constructor(private readonly service: WorkflowBuilderService) {}

  @Post()
  async createWorkflow(@Req() req: any, @Body() body: any, @Query('orgId') orgId?: string) {
    return this.service.createWorkflow(req.user?.organization_id || orgId, {
      name: body.name,
      description: body.description,
      nodes: body.nodes,
      edges: body.edges,
      isActive: body.isActive,
      createdBy: body.createdBy || req.user?.id,
    });
  }

  @Get()
  async listWorkflows(@Req() req: any, @Query('orgId') orgId?: string) {
    return this.service.listWorkflows(req.user?.organization_id || orgId);
  }

  @Get('node-types')
  async getNodeTypes() {
    return this.service.getAvailableNodeTypes();
  }

  @Get('executions')
  async listAllExecutions(
    @Req() req: any,
    @Query('orgId') orgId?: string,
    @Query('workflowId') workflowId?: string,
  ) {
    return this.service.listExecutions(req.user?.organization_id || orgId, workflowId);
  }

  @Post('validate')
  async validateWorkflow(@Body() body: any) {
    return this.service.validateWorkflow(body);
  }

  @Get(':id')
  async getWorkflow(@Req() req: any, @Param('id') id: string, @Query('orgId') orgId?: string) {
    return this.service.getWorkflow(id, req.user?.organization_id || orgId);
  }

  @Post(':id')
  async updateWorkflow(
    @Req() req: any,
    @Param('id') id: string,
    @Query('orgId') orgId: string | undefined,
    @Body() body: any,
  ) {
    return this.service.updateWorkflow(id, req.user?.organization_id || orgId, {
      name: body.name,
      description: body.description,
      nodes: body.nodes,
      edges: body.edges,
      isActive: body.isActive,
      version: body.version,
      createdBy: body.createdBy,
    });
  }

  @Delete(':id')
  async deleteWorkflow(@Req() req: any, @Param('id') id: string, @Query('orgId') orgId?: string) {
    return this.service.deleteWorkflow(id, req.user?.organization_id || orgId);
  }

  @Post(':id/execute')
  async executeWorkflow(
    @Req() req: any,
    @Param('id') id: string,
    @Query('orgId') orgId: string | undefined,
    @Body() body: any,
  ) {
    return this.service.executeWorkflow(id, req.user?.organization_id || orgId, body?.triggerData || {});
  }

  @Get(':id/executions')
  async listExecutions(
    @Req() req: any,
    @Param('id') id: string,
    @Query('orgId') orgId?: string,
  ) {
    return this.service.listExecutions(req.user?.organization_id || orgId, id);
  }
}