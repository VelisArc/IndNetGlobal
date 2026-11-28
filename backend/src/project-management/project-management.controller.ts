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
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

import { ProjectManagementService } from './services/project-management.service';
import {
  CreateProjectDto,
  UpdateProjectDto,
  ProjectQueryDto,
  UpdateProjectStatusDto,
  ProjectStatsDto,
} from './dto/project.dto';
import {
  CreateProjectTaskDto,
  UpdateProjectTaskDto,
  UpdateTaskStatusDto,
  AddWorklogDto,
  ProjectTaskQueryDto,
} from './dto/project-task.dto';
import {
  CreateProjectMilestoneDto,
  UpdateProjectMilestoneDto,
  ProjectMilestoneQueryDto,
} from './dto/project-milestone.dto';
import {
  CreateProjectResourceDto,
  UpdateProjectResourceDto,
  ProjectResourceQueryDto,
} from './dto/project-resource.dto';
import {
  CreateProjectRiskDto,
  UpdateProjectRiskDto,
  AssessRiskDto,
  UpdateRiskStatusDto,
  ProjectRiskQueryDto,
} from './dto/project-risk.dto';

@ApiTags('Project Management')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/v1/projects')
export class ProjectManagementController {
  constructor(private readonly projectService: ProjectManagementService) {}

  // ==================== PROJECT ENDPOINTS ====================

  @Post()
  @ApiOperation({ summary: 'Create a new project' })
  @ApiResponse({ status: 201, description: 'Project created successfully' })
  async createProject(
    @Req() req: any,
    @Body() dto: CreateProjectDto,
  ) {
    return this.projectService.createProject(req.user.organization_id, req.user.id, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all projects with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'List of projects' })
  async getProjects(
    @Req() req: any,
    @Query() query: ProjectQueryDto,
  ) {
    return this.projectService.getProjects(req.user.organization_id, query);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Get project statistics' })
  @ApiResponse({ status: 200, description: 'Project statistics' })
  async getStats(@Req() req: any): Promise<ProjectStatsDto> {
    return this.projectService.getProjectStats(req.user.organization_id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a project by ID' })
  @ApiParam({ name: 'id', description: 'Project ID' })
  @ApiResponse({ status: 200, description: 'Project details' })
  @ApiResponse({ status: 404, description: 'Project not found' })
  async getProject(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    return this.projectService.getProject(req.user.organization_id, id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a project' })
  @ApiParam({ name: 'id', description: 'Project ID' })
  @ApiResponse({ status: 200, description: 'Project updated successfully' })
  @ApiResponse({ status: 404, description: 'Project not found' })
  async updateProject(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateProjectDto,
  ) {
    return this.projectService.updateProject(req.user.organization_id, req.user.id, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a project (initiation/planning only)' })
  @ApiParam({ name: 'id', description: 'Project ID' })
  @ApiResponse({ status: 204, description: 'Project deleted successfully' })
  @ApiResponse({ status: 404, description: 'Project not found' })
  async deleteProject(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    return this.projectService.deleteProject(req.user.organization_id, req.user.id, id);
  }

  @Put(':id/status')
  @ApiOperation({ summary: 'Update project status' })
  @ApiParam({ name: 'id', description: 'Project ID' })
  @ApiResponse({ status: 200, description: 'Project status updated' })
  async updateProjectStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateProjectStatusDto,
  ) {
    return this.projectService.updateProjectStatus(req.user.organization_id, req.user.id, id, dto);
  }

  // ==================== TASK ENDPOINTS ====================

  @Post(':id/tasks')
  @ApiOperation({ summary: 'Create a project task' })
  @ApiParam({ name: 'id', description: 'Project ID' })
  @ApiResponse({ status: 201, description: 'Task created successfully' })
  async createTask(
    @Req() req: any,
    @Param('id') projectId: string,
    @Body() dto: CreateProjectTaskDto,
  ) {
    return this.projectService.createTask(req.user.organization_id, req.user.id, projectId, dto);
  }

  @Get('tasks')
  @ApiOperation({ summary: 'Get all project tasks with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'List of tasks' })
  async getTasks(
    @Req() req: any,
    @Query() query: ProjectTaskQueryDto,
  ) {
    return this.projectService.getTasks(req.user.organization_id, query);
  }

  @Get('tasks/:taskId')
  @ApiOperation({ summary: 'Get a project task by ID' })
  @ApiParam({ name: 'taskId', description: 'Task ID' })
  @ApiResponse({ status: 200, description: 'Task details' })
  @ApiResponse({ status: 404, description: 'Task not found' })
  async getTask(
    @Req() req: any,
    @Param('taskId') taskId: string,
  ) {
    return this.projectService.getTask(req.user.organization_id, taskId);
  }

  @Put('tasks/:taskId')
  @ApiOperation({ summary: 'Update a project task' })
  @ApiParam({ name: 'taskId', description: 'Task ID' })
  @ApiResponse({ status: 200, description: 'Task updated successfully' })
  @ApiResponse({ status: 404, description: 'Task not found' })
  async updateTask(
    @Req() req: any,
    @Param('taskId') taskId: string,
    @Body() dto: UpdateProjectTaskDto,
  ) {
    return this.projectService.updateTask(req.user.organization_id, req.user.id, taskId, dto);
  }

  @Put('tasks/:taskId/status')
  @ApiOperation({ summary: 'Update task status' })
  @ApiParam({ name: 'taskId', description: 'Task ID' })
  @ApiResponse({ status: 200, description: 'Task status updated' })
  async updateTaskStatus(
    @Req() req: any,
    @Param('taskId') taskId: string,
    @Body() dto: UpdateTaskStatusDto,
  ) {
    return this.projectService.updateTaskStatus(req.user.organization_id, req.user.id, taskId, dto);
  }

  @Post('tasks/:taskId/worklogs')
  @ApiOperation({ summary: 'Add worklog to a task' })
  @ApiParam({ name: 'taskId', description: 'Task ID' })
  @ApiResponse({ status: 200, description: 'Worklog added successfully' })
  async addWorklog(
    @Req() req: any,
    @Param('taskId') taskId: string,
    @Body() dto: AddWorklogDto,
  ) {
    return this.projectService.addWorklog(req.user.organization_id, req.user.id, taskId, dto);
  }

  // ==================== MILESTONE ENDPOINTS ====================

  @Post(':id/milestones')
  @ApiOperation({ summary: 'Create a project milestone' })
  @ApiParam({ name: 'id', description: 'Project ID' })
  @ApiResponse({ status: 201, description: 'Milestone created successfully' })
  async createMilestone(
    @Req() req: any,
    @Param('id') projectId: string,
    @Body() dto: CreateProjectMilestoneDto,
  ) {
    return this.projectService.createMilestone(req.user.organization_id, req.user.id, projectId, dto);
  }

  @Get('milestones')
  @ApiOperation({ summary: 'Get all project milestones with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'List of milestones' })
  async getMilestones(
    @Req() req: any,
    @Query() query: ProjectMilestoneQueryDto,
  ) {
    return this.projectService.getMilestones(req.user.organization_id, query);
  }

  @Put('milestones/:milestoneId')
  @ApiOperation({ summary: 'Update a project milestone' })
  @ApiParam({ name: 'milestoneId', description: 'Milestone ID' })
  @ApiResponse({ status: 200, description: 'Milestone updated successfully' })
  @ApiResponse({ status: 404, description: 'Milestone not found' })
  async updateMilestone(
    @Req() req: any,
    @Param('milestoneId') milestoneId: string,
    @Body() dto: UpdateProjectMilestoneDto,
  ) {
    return this.projectService.updateMilestone(req.user.organization_id, req.user.id, milestoneId, dto);
  }

  // ==================== RESOURCE ENDPOINTS ====================

  @Post(':id/resources')
  @ApiOperation({ summary: 'Create a project resource' })
  @ApiParam({ name: 'id', description: 'Project ID' })
  @ApiResponse({ status: 201, description: 'Resource created successfully' })
  async createResource(
    @Req() req: any,
    @Param('id') projectId: string,
    @Body() dto: CreateProjectResourceDto,
  ) {
    return this.projectService.createResource(req.user.organization_id, req.user.id, projectId, dto);
  }

  @Get('resources')
  @ApiOperation({ summary: 'Get all project resources with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'List of resources' })
  async getResources(
    @Req() req: any,
    @Query() query: ProjectResourceQueryDto,
  ) {
    return this.projectService.getResources(req.user.organization_id, query);
  }

  @Put('resources/:resourceId')
  @ApiOperation({ summary: 'Update a project resource' })
  @ApiParam({ name: 'resourceId', description: 'Resource ID' })
  @ApiResponse({ status: 200, description: 'Resource updated successfully' })
  @ApiResponse({ status: 404, description: 'Resource not found' })
  async updateResource(
    @Req() req: any,
    @Param('resourceId') resourceId: string,
    @Body() dto: UpdateProjectResourceDto,
  ) {
    return this.projectService.updateResource(req.user.organization_id, req.user.id, resourceId, dto);
  }

  // ==================== RISK ENDPOINTS ====================

  @Post(':id/risks')
  @ApiOperation({ summary: 'Create a project risk' })
  @ApiParam({ name: 'id', description: 'Project ID' })
  @ApiResponse({ status: 201, description: 'Risk created successfully' })
  async createRisk(
    @Req() req: any,
    @Param('id') projectId: string,
    @Body() dto: CreateProjectRiskDto,
  ) {
    return this.projectService.createRisk(req.user.organization_id, req.user.id, projectId, dto);
  }

  @Get('risks')
  @ApiOperation({ summary: 'Get all project risks with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'List of risks' })
  async getRisks(
    @Req() req: any,
    @Query() query: ProjectRiskQueryDto,
  ) {
    return this.projectService.getRisks(req.user.organization_id, query);
  }

  @Post('risks/:riskId/assess')
  @ApiOperation({ summary: 'Assess a project risk' })
  @ApiParam({ name: 'riskId', description: 'Risk ID' })
  @ApiResponse({ status: 200, description: 'Risk assessed successfully' })
  async assessRisk(
    @Req() req: any,
    @Param('riskId') riskId: string,
    @Body() dto: AssessRiskDto,
  ) {
    return this.projectService.assessRisk(req.user.organization_id, req.user.id, riskId, dto);
  }

  @Put('risks/:riskId/status')
  @ApiOperation({ summary: 'Update risk status' })
  @ApiParam({ name: 'riskId', description: 'Risk ID' })
  @ApiResponse({ status: 200, description: 'Risk status updated' })
  async updateRiskStatus(
    @Req() req: any,
    @Param('riskId') riskId: string,
    @Body() dto: UpdateRiskStatusDto,
  ) {
    return this.projectService.updateRiskStatus(req.user.organization_id, req.user.id, riskId, dto);
  }
}
