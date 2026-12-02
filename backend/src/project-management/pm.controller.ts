import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { PmService } from './services/pm.service';
import { parsePagination } from '../utils/validation.util';

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
];

@Controller('api/v1/private/project-management')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class PmController {
  constructor(private readonly pmService: PmService) {}

  @Get('projects')
  @Roles(...READ_ROLES)
  listProjects(
    @Req() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pagination = parsePagination({ page, limit }, { defaultLimit: 20, maxLimit: 100 });
    return this.pmService.listProjects(req.user.organization_id, {
      page: pagination.page,
      limit: pagination.limit,
    });
  }

  @Post('projects')
  @Roles(...WRITE_ROLES)
  createProject(@Req() req: any, @Body() body: any) {
    return this.pmService.createProject(req.user.organization_id, req.user.id, body);
  }

  @Get('projects/:id')
  @Roles(...READ_ROLES)
  getProject(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.pmService.getProject(req.user.organization_id, id);
  }

  @Patch('projects/:id')
  @Roles(...WRITE_ROLES)
  updateProject(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.pmService.updateProject(req.user.organization_id, id, req.user.id, body);
  }

  @Delete('projects/:id')
  @Roles(...WRITE_ROLES)
  deleteProject(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.pmService.deleteProject(req.user.organization_id, req.user.id, id);
  }

  @Get('tasks')
  @Roles(...READ_ROLES)
  listTasks(
    @Req() req: any,
    @Query('project_id') projectId?: string,
    @Query('status') status?: string,
    @Query('assignee_id') assigneeId?: string,
    @Query('board_column') boardColumn?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pagination = parsePagination({ page, limit }, { defaultLimit: 20, maxLimit: 100 });
    return this.pmService.listTasks(req.user.organization_id, {
      projectId, status, assigneeId, boardColumn,
      page: pagination.page, limit: pagination.limit,
    });
  }

  @Post('tasks')
  @Roles(...WRITE_ROLES)
  createTask(@Req() req: any, @Body() body: any) {
    return this.pmService.createTask(req.user.organization_id, req.user.id, body);
  }

  @Get('tasks/:id')
  @Roles(...READ_ROLES)
  getTask(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.pmService.getTask(req.user.organization_id, id);
  }

  @Patch('tasks/:id')
  @Roles(...WRITE_ROLES)
  updateTask(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.pmService.updateTask(req.user.organization_id, id, req.user.id, body);
  }

  @Delete('tasks/:id')
  @Roles(...WRITE_ROLES)
  deleteTask(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.pmService.deleteTask(req.user.organization_id, req.user.id, id);
  }

  @Patch('tasks/:id/move')
  @Roles(...WRITE_ROLES)
  moveTaskColumn(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { board_column: string; board_order: number },
  ) {
    return this.pmService.moveTaskColumn(req.user.organization_id, id, body.board_column, body.board_order, req.user.id);
  }

  @Get('sprints')
  @Roles(...READ_ROLES)
  listSprints(@Req() req: any, @Query('project_id') projectId?: string) {
    return this.pmService.listSprints(req.user.organization_id, projectId);
  }

  @Post('sprints')
  @Roles(...WRITE_ROLES)
  createSprint(@Req() req: any, @Body() body: { project_id: string; name: string; goal?: string }) {
    return this.pmService.createSprint(req.user.organization_id, body.project_id, req.user.id, body.name, body.goal);
  }

  @Get('stats')
  @Roles(...READ_ROLES)
  stats(@Req() req: any) {
    return this.pmService.getProjectStats(req.user.organization_id);
  }
}
