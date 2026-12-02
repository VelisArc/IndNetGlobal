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
import { RiskManagementService } from './risk-management.service';
import { CreateRiskDto, UpdateRiskDto, RiskQueryDto } from './dto';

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

@Controller('api/v1/private/risk-management')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class RiskManagementController {
  constructor(private readonly service: RiskManagementService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.getSummary(req.user.organization_id);
  }

  @Get()
  @Roles(...READ_ROLES)
  list(@Req() req: any, @Query() query: RiskQueryDto) {
    return this.service.list(req.user.organization_id, query);
  }

  @Get(':id')
  @Roles(...READ_ROLES)
  getById(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getById(req.user.organization_id, id);
  }

  @Post()
  @Roles(...WRITE_ROLES)
  create(@Req() req: any, @Body() dto: CreateRiskDto) {
    const actor: any = {
      id: req.user?.id,
      user_id: req.user?.user_id || req.user?.email,
      organization_id: req.user.organization_id,
    };
    return this.service.create(req.user.organization_id, actor, dto);
  }

  @Put(':id')
  @Roles(...WRITE_ROLES)
  update(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRiskDto) {
    const actor: any = {
      id: req.user?.id,
      user_id: req.user?.user_id || req.user?.email,
      organization_id: req.user.organization_id,
    };
    return this.service.update(req.user.organization_id, actor, id, dto);
  }

  @Delete(':id')
  @Roles(...WRITE_ROLES)
  remove(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    const actor: any = {
      id: req.user?.id,
      user_id: req.user?.user_id || req.user?.email,
      organization_id: req.user.organization_id,
    };
    return this.service.remove(req.user.organization_id, actor, id);
  }
}
