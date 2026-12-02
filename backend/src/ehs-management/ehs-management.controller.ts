import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { EhsManagementService } from './ehs-management.service';
import {
  CreateEhsIncidentDto,
  UpdateEhsIncidentDto,
  EhsQueryDto,
  CreateEhsInspectionDto,
  UpdateEhsInspectionDto,
  CreateEhsTrainingDto,
  UpdateEhsTrainingDto,
} from './dto';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.PRODUCT_DESIGNER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
];

@Controller('api/v1/private/ehs')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class EhsManagementController {
  constructor(private readonly service: EhsManagementService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.getSummary(req.user.organization_id);
  }

  @Get('incidents')
  @Roles(...READ_ROLES)
  listIncidents(@Req() req: any, @Query() query: EhsQueryDto) {
    return this.service.listIncidents(req.user.organization_id, query);
  }

  @Get('incidents/:id')
  @Roles(...READ_ROLES)
  getIncident(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getIncidentById(req.user.organization_id, id);
  }

  @Post('incidents')
  @Roles(...WRITE_ROLES)
  createIncident(@Req() req: any, @Body() dto: CreateEhsIncidentDto) {
    const actor: any = {
      id: req.user?.id,
      user_id: req.user?.user_id || req.user?.email,
      organization_id: req.user.organization_id,
    };
    return this.service.createIncident(req.user.organization_id, actor, dto);
  }

  @Put('incidents/:id')
  @Roles(...WRITE_ROLES)
  updateIncident(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEhsIncidentDto,
  ) {
    const actor: any = {
      id: req.user?.id,
      user_id: req.user?.user_id || req.user?.email,
      organization_id: req.user.organization_id,
    };
    return this.service.updateIncident(req.user.organization_id, actor, id, dto);
  }

  @Delete('incidents/:id')
  @Roles(...WRITE_ROLES)
  removeIncident(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    const actor: any = {
      id: req.user?.id,
      user_id: req.user?.user_id || req.user?.email,
      organization_id: req.user.organization_id,
    };
    return this.service.removeIncident(req.user.organization_id, actor, id);
  }

  @Get('inspections')
  @Roles(...READ_ROLES)
  listInspections(@Req() req: any, @Query() query: EhsQueryDto) {
    return this.service.listInspections(req.user.organization_id, query);
  }

  @Post('inspections')
  @Roles(...WRITE_ROLES)
  createInspection(@Req() req: any, @Body() dto: CreateEhsInspectionDto) {
    const actor: any = {
      id: req.user?.id,
      user_id: req.user?.user_id || req.user?.email,
      organization_id: req.user.organization_id,
    };
    return this.service.createInspection(req.user.organization_id, actor, dto);
  }

  @Get('trainings')
  @Roles(...READ_ROLES)
  listTrainings(@Req() req: any, @Query() query: EhsQueryDto) {
    return this.service.listTrainings(req.user.organization_id, query);
  }

  @Post('trainings')
  @Roles(...WRITE_ROLES)
  createTraining(@Req() req: any, @Body() dto: CreateEhsTrainingDto) {
    const actor: any = {
      id: req.user?.id,
      user_id: req.user?.user_id || req.user?.email,
      organization_id: req.user.organization_id,
    };
    return this.service.createTraining(req.user.organization_id, actor, dto);
  }
}
