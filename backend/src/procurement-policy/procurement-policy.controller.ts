import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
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
import { ProcurementPolicyService } from './procurement-policy.service';
import type {
  CreateDelegationInput,
  CreateMatrixInput,
  CreatePolicyInput,
  EvaluateInput,
  PpActor,
} from './procurement-policy.service';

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
const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
];

@Controller('api/v1/private/procurement-policy')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ProcurementPolicyController {
  constructor(private readonly service: ProcurementPolicyService) {}

  private actor(req: any): PpActor {
    return { id: req.user.id || req.user.sub, organization_id: req.user.organization_id };
  }

  // Policies
  @Get('policies')
  @Roles(...READ_ROLES)
  listPolicies(@Req() req: any, @Query('status') status?: string, @Query('type') type?: string) {
    return this.service.listPolicies(req.user.organization_id, status, type);
  }

  @Post('policies')
  @Roles(...WRITE_ROLES)
  createPolicy(@Req() req: any, @Body() body: CreatePolicyInput) {
    return this.service.createPolicy(this.actor(req), body || {});
  }

  @Put('policies/:id')
  @Roles(...WRITE_ROLES)
  updatePolicy(@Req() req: any, @Param('id') id: string, @Body() body: CreatePolicyInput) {
    return this.service.updatePolicy(this.actor(req), id, body || {});
  }

  @Delete('policies/:id')
  @Roles(...WRITE_ROLES)
  deletePolicy(@Req() req: any, @Param('id') id: string) {
    return this.service.deletePolicy(this.actor(req), id);
  }

  // Matrices
  @Get('matrices')
  @Roles(...READ_ROLES)
  listMatrices(@Req() req: any, @Query('status') status?: string) {
    return this.service.listMatrices(req.user.organization_id, status);
  }

  @Post('matrices')
  @Roles(...WRITE_ROLES)
  createMatrix(@Req() req: any, @Body() body: CreateMatrixInput) {
    return this.service.createMatrix(this.actor(req), body || {});
  }

  @Put('matrices/:id')
  @Roles(...WRITE_ROLES)
  updateMatrix(@Req() req: any, @Param('id') id: string, @Body() body: CreateMatrixInput) {
    return this.service.updateMatrix(this.actor(req), id, body || {});
  }

  @Delete('matrices/:id')
  @Roles(...WRITE_ROLES)
  deleteMatrix(@Req() req: any, @Param('id') id: string) {
    return this.service.deleteMatrix(this.actor(req), id);
  }

  // Delegations
  @Get('delegations')
  @Roles(...READ_ROLES)
  listDelegations(@Req() req: any, @Query('status') status?: string) {
    return this.service.listDelegations(req.user.organization_id, status);
  }

  @Post('delegations')
  @Roles(...WRITE_ROLES)
  createDelegation(@Req() req: any, @Body() body: CreateDelegationInput) {
    return this.service.createDelegation(this.actor(req), body || {});
  }

  @Post('delegations/:id/revoke')
  @Roles(...WRITE_ROLES)
  revokeDelegation(@Req() req: any, @Param('id') id: string) {
    return this.service.revokeDelegation(this.actor(req), id);
  }

  // Evaluation
  @Post('evaluate')
  @Roles(...WRITE_ROLES)
  evaluate(@Req() req: any, @Body() body: EvaluateInput) {
    return this.service.evaluate(this.actor(req), body || {});
  }

  @Get('evaluations')
  @Roles(...READ_ROLES)
  listEvaluations(@Req() req: any, @Query('entity_type') entityType?: string, @Query('result') result?: string) {
    return this.service.listEvaluations(req.user.organization_id, entityType, result);
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summary(req.user.organization_id);
  }
}
