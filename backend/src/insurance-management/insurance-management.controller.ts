import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '../auth/dto/login.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { InsurancePolicyStatus, InsuranceClaimStatus } from './entities';
import { InsuranceManagementService } from './insurance-management.service';
import type {
  AssessClaimDto,
  CoverageDto,
  CreatePolicyDto,
  FileClaimDto,
  SettleClaimDto,
} from './insurance-management.service';

const READ_ROLES = [
  Role.OWNER, Role.WORKSPACE_OWNER, Role.SUPER_ADMIN, Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER, Role.APPROVER, Role.VIEWER,
];
const WRITE_ROLES = [
  Role.OWNER, Role.WORKSPACE_OWNER, Role.SUPER_ADMIN, Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER, Role.APPROVER, Role.PLATFORM_FINANCE,
];

@ApiTags('Insurance Management')
@ApiBearerAuth()
@Controller('api/v1/private/insurance')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class InsuranceManagementController {
  constructor(private readonly service: InsuranceManagementService) {}

  @Get('stats')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Insurance portfolio statistics' })
  stats(@Req() req: any) {
    return this.service.getStats(req.user.organization_id);
  }

  @Post('policies')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create an insurance policy' })
  createPolicy(@Req() req: any, @Body() dto: CreatePolicyDto) {
    return this.service.createPolicy(req.user.organization_id, dto, req.user.id);
  }

  @Get('policies')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List insurance policies' })
  listPolicies(
    @Req() req: any,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('status') status?: string,
  ) {
    return this.service.listPolicies(req.user.organization_id, Number(page), Number(limit), status);
  }

  @Get('policies/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get an insurance policy' })
  getPolicy(@Req() req: any, @Param('id') id: string) {
    return this.service.getPolicy(req.user.organization_id, id);
  }

  @Post('policies/:id/status')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Transition an insurance policy' })
  changeStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { status: InsurancePolicyStatus },
  ) {
    return this.service.changePolicyStatus(req.user.organization_id, id, body.status, req.user.id);
  }

  @Post('policies/:id/premium/refresh')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Recompute earned premium as of a date' })
  refreshPremium(@Req() req: any, @Param('id') id: string, @Body() body: { as_of: string }) {
    return this.service.refreshEarnedPremium(req.user.organization_id, id, body.as_of, req.user.id);
  }

  @Post('policies/:id/coverages')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Add a coverage to a policy' })
  addCoverage(@Req() req: any, @Param('id') id: string, @Body() dto: CoverageDto) {
    return this.service.addCoverage(req.user.organization_id, id, dto, req.user.id);
  }

  @Get('policies/:id/coverages')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List policy coverages' })
  listCoverages(@Req() req: any, @Param('id') id: string) {
    return this.service.listCoverages(req.user.organization_id, id);
  }

  @Post('claims')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'File an insurance claim' })
  fileClaim(@Req() req: any, @Body() dto: FileClaimDto) {
    return this.service.fileClaim(req.user.organization_id, dto, req.user.id);
  }

  @Get('claims')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List insurance claims' })
  listClaims(
    @Req() req: any,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('status') status?: string,
    @Query('freight_booking_id') freightBookingId?: string,
  ) {
    return this.service.listClaims(req.user.organization_id, Number(page), Number(limit), status, freightBookingId);
  }

  @Get('claims/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get an insurance claim' })
  getClaim(@Req() req: any, @Param('id') id: string) {
    return this.service.getClaim(req.user.organization_id, id);
  }

  @Get('claims/:id/timeline')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get a claim event timeline' })
  timeline(@Req() req: any, @Param('id') id: string) {
    return this.service.getClaimTimeline(req.user.organization_id, id);
  }

  @Get('claims/:id/settlements')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List claim settlements' })
  settlements(@Req() req: any, @Param('id') id: string) {
    return this.service.getSettlements(req.user.organization_id, id);
  }

  @Get('claims/:id/assessments')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List a claim assessment history' })
  assessments(@Req() req: any, @Param('id') id: string) {
    return this.service.getClaimAssessments(req.user.organization_id, id);
  }

  @Post('claims/:id/transition')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Transition a claim to another status' })
  transition(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { status: InsuranceClaimStatus; reason?: string },
  ) {
    return this.service.moveClaim(req.user.organization_id, id, body.status, req.user.id, body.reason);
  }

  @Post('claims/:id/assess')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Assess a claim and compute the payable amount' })
  assess(@Req() req: any, @Param('id') id: string, @Body() dto: AssessClaimDto) {
    return this.service.assessClaim(req.user.organization_id, id, dto, req.user.id);
  }

  @Post('claims/:id/approve')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Approve an assessed claim' })
  approve(@Req() req: any, @Param('id') id: string) {
    return this.service.approveClaim(req.user.organization_id, id, req.user.id);
  }

  @Post('claims/:id/settle')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Record a claim settlement' })
  settle(@Req() req: any, @Param('id') id: string, @Body() dto: SettleClaimDto) {
    return this.service.settleClaim(req.user.organization_id, id, dto, req.user.id);
  }
}
