import {
  Body,
  Controller,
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
import {
  PackagingComplianceActor,
  PackagingComplianceService,
} from './packaging-compliance.service';
import type {
  ApprovalDecision,
  ApproverRole,
  ChangeReason,
  ChangeState,
  MaterialCategory,
  PackagingLevel,
  PackagingSpecStatus,
  PackagingTestResult,
  PackagingTestType,
  Regulation,
  RegulationStatus,
} from './entities';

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

@Controller('api/v1/private/packaging-compliance')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class PackagingComplianceController {
  constructor(private readonly service: PackagingComplianceService) {}

  private actor(req: any): PackagingComplianceActor {
    return {
      id: req.user.id || req.user.sub,
      organization_id: req.user.organization_id,
    };
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summary(req.user.organization_id);
  }

  // ---------------------------------------------------------------- specs

  @Get('specs')
  @Roles(...READ_ROLES)
  specs(
    @Req() req: any,
    @Query('status') status?: PackagingSpecStatus,
    @Query('level') level?: PackagingLevel,
    @Query('product_id') productId?: string,
    @Query('product_category') productCategory?: string,
    @Query('parent_spec_id') parentId?: string,
  ) {
    return this.service.listSpecs(req.user.organization_id, {
      status,
      level,
      productId,
      productCategory,
      parentId,
    });
  }

  @Get('specs/:id')
  @Roles(...READ_ROLES)
  spec(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getSpec(req.user.organization_id, id);
  }

  @Post('specs')
  @Roles(...WRITE_ROLES)
  createSpec(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createSpec(this.actor(req), body || {});
  }

  @Patch('specs/:id')
  @Roles(...WRITE_ROLES)
  updateSpec(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateSpec(this.actor(req), id, body || {});
  }

  @Post('specs/:id/status')
  @Roles(...WRITE_ROLES)
  specStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: PackagingSpecStatus },
  ) {
    return this.service.transitionSpec(
      this.actor(req),
      id,
      body?.status as PackagingSpecStatus,
    );
  }

  @Post('specs/:id/activate')
  @Roles(...WRITE_ROLES)
  activateSpec(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.activateSpec(this.actor(req), id);
  }

  @Post('specs/:id/obsolete')
  @Roles(...WRITE_ROLES)
  obsoleteSpec(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.obsoleteSpec(this.actor(req), id, body || {});
  }

  @Get('specs/:id/compliance')
  @Roles(...READ_ROLES)
  specCompliance(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.specCompliance(req.user.organization_id, id);
  }

  @Get('specs/:id/scorecard')
  @Roles(...READ_ROLES)
  specScorecard(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.specScorecard(req.user.organization_id, id);
  }

  // ------------------------------------------------------------- materials

  @Get('materials')
  @Roles(...READ_ROLES)
  materials(
    @Req() req: any,
    @Query('category') category?: MaterialCategory,
    @Query('recyclable') recyclable?: string,
    @Query('supplier') supplier?: string,
  ) {
    return this.service.listMaterials(req.user.organization_id, {
      category,
      recyclable:
        recyclable === undefined || recyclable === '' ? undefined : recyclable === 'true',
      supplier,
    });
  }

  @Get('materials/:id')
  @Roles(...READ_ROLES)
  material(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getMaterial(req.user.organization_id, id);
  }

  @Post('materials')
  @Roles(...WRITE_ROLES)
  createMaterial(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createMaterial(this.actor(req), body || {});
  }

  @Patch('materials/:id')
  @Roles(...WRITE_ROLES)
  updateMaterial(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateMaterial(this.actor(req), id, body || {});
  }

  // ----------------------------------------------------------------- rules

  @Get('rules')
  @Roles(...READ_ROLES)
  rules(
    @Req() req: any,
    @Query('status') status?: RegulationStatus,
    @Query('regulation') regulation?: Regulation,
    @Query('jurisdiction') jurisdiction?: string,
  ) {
    return this.service.listRules(req.user.organization_id, {
      status,
      regulation,
      jurisdiction,
    });
  }

  @Get('rules/:id')
  @Roles(...READ_ROLES)
  rule(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getRule(req.user.organization_id, id);
  }

  @Post('rules')
  @Roles(...WRITE_ROLES)
  createRule(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createRule(this.actor(req), body || {});
  }

  @Patch('rules/:id')
  @Roles(...WRITE_ROLES)
  updateRule(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateRule(this.actor(req), id, body || {});
  }

  @Post('rules/:id/retire')
  @Roles(...WRITE_ROLES)
  retireRule(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.retireRule(this.actor(req), id);
  }

  // ----------------------------------------------------------------- tests

  @Get('tests')
  @Roles(...READ_ROLES)
  tests(
    @Req() req: any,
    @Query('spec_id') specId?: string,
    @Query('result') result?: PackagingTestResult,
    @Query('test_type') testType?: PackagingTestType,
  ) {
    return this.service.listTests(req.user.organization_id, {
      specId,
      result,
      testType,
    });
  }

  @Get('tests/:id')
  @Roles(...READ_ROLES)
  test(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getTest(req.user.organization_id, id);
  }

  @Post('tests')
  @Roles(...WRITE_ROLES)
  createTest(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createTest(this.actor(req), body || {});
  }

  @Post('tests/:id/retest')
  @Roles(...WRITE_ROLES)
  retest(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.retestTest(this.actor(req), id, body || {});
  }

  // ------------------------------------------------------------- approvals

  @Get('approvals')
  @Roles(...READ_ROLES)
  approvals(
    @Req() req: any,
    @Query('spec_id') specId?: string,
    @Query('market') market?: string,
    @Query('decision') decision?: ApprovalDecision,
    @Query('approver_role') approverRole?: ApproverRole,
  ) {
    return this.service.listApprovals(req.user.organization_id, {
      specId,
      market,
      decision,
      approverRole,
    });
  }

  @Get('approvals/:id')
  @Roles(...READ_ROLES)
  approval(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getApproval(req.user.organization_id, id);
  }

  @Post('approvals')
  @Roles(...WRITE_ROLES)
  createApproval(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createApproval(this.actor(req), body || {});
  }

  @Post('approvals/:id/decision')
  @Roles(...WRITE_ROLES)
  decideApproval(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.decideApproval(this.actor(req), id, body || {});
  }

  // --------------------------------------------------------------- changes

  @Get('changes')
  @Roles(...READ_ROLES)
  changes(
    @Req() req: any,
    @Query('spec_id') specId?: string,
    @Query('approval_state') state?: ChangeState,
    @Query('change_reason') reason?: ChangeReason,
  ) {
    return this.service.listChanges(req.user.organization_id, {
      specId,
      state,
      reason,
    });
  }

  @Get('changes/:id')
  @Roles(...READ_ROLES)
  change(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getChange(req.user.organization_id, id);
  }

  @Post('changes')
  @Roles(...WRITE_ROLES)
  createChange(@Req() req: any, @Body() body: Record<string, any>) {
    return this.service.createChange(this.actor(req), body || {});
  }

  @Patch('changes/:id')
  @Roles(...WRITE_ROLES)
  updateChange(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.updateChange(this.actor(req), id, body || {});
  }

  @Post('changes/:id/status')
  @Roles(...WRITE_ROLES)
  changeStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { approval_state?: ChangeState },
  ) {
    return this.service.transitionChange(
      this.actor(req),
      id,
      body?.approval_state as ChangeState,
      body || {},
    );
  }

  @Post('changes/:id/activate')
  @Roles(...WRITE_ROLES)
  activateChange(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.activateChange(this.actor(req), id);
  }

  @Post('changes/:id/rollback')
  @Roles(...WRITE_ROLES)
  rollbackChange(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.service.rollbackChange(this.actor(req), id, body || {});
  }

  @Get('specs/:specId/change-impact')
  @Roles(...READ_ROLES)
  changeImpact(@Req() req: any, @Param('specId', ParseUUIDPipe) specId: string) {
    return this.service.changeImpact(req.user.organization_id, specId);
  }
}