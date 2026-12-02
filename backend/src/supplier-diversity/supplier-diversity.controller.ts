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
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { SupplierDiversityService } from './supplier-diversity.service';
import { BulkVerifyProfilesDto, BulkExportDto, CreateTenderRequirementDto, UpdateTenderRequirementDto, SetTenderStatusDto, UpdateProgramConfigDto } from './supplier-diversity-dto';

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

@Controller('api/v1/private/supplier-diversity')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class SupplierDiversityController {
  constructor(private readonly service: SupplierDiversityService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.getSummary(req.user.organization_id);
  }

  @Get('dashboard')
  @Roles(...READ_ROLES)
  dashboard(@Req() req: any) {
    return this.service.getDashboard(req.user.organization_id);
  }

  @Get('config')
  @Roles(...READ_ROLES)
  config(@Req() req: any) {
    return this.service.getConfigForOrg(req.user.organization_id);
  }

  @Patch('config')
  @Roles(...WRITE_ROLES)
  updateConfig(@Req() req: any, @Body() body: any) {
    return this.service.updateConfig(req.user, body);
  }

  @Get('profiles')
  @Roles(...READ_ROLES)
  listProfiles(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('verification') verification?: string,
    @Query('category') category?: string,
    @Query('q') q?: string,
  ) {
    return this.service.listProfiles(req.user.organization_id, {
      status,
      verification,
      category,
      q,
    });
  }

  @Get('profiles/export.csv')
  @Roles(...READ_ROLES)
  exportProfiles(@Req() req: any) {
    return this.service.exportProfilesCsv(req.user.organization_id);
  }

  @Post('profiles')
  @Roles(...WRITE_ROLES)
  createProfile(@Req() req: any, @Body() body: any) {
    return this.service.createProfile(req.user, body);
  }

  @Get('profiles/:id')
  @Roles(...READ_ROLES)
  profileDetail(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getProfileDetail(req.user.organization_id, id);
  }

  @Patch('profiles/:id')
  @Roles(...WRITE_ROLES)
  updateProfile(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.updateProfile(req.user, id, body);
  }

  @Post('profiles/:id/verify')
  @Roles(...WRITE_ROLES)
  verifyProfile(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.verifyProfile(req.user, id, body);
  }

  @Get('certifications')
  @Roles(...READ_ROLES)
  listCertifications(
    @Req() req: any,
    @Query('profile_id') profileId?: string,
  ) {
    return this.service.listCertifications(req.user.organization_id, profileId);
  }

  @Post('certifications')
  @Roles(...WRITE_ROLES)
  addCertification(@Req() req: any, @Body() body: any) {
    return this.service.addCertification(req.user, body);
  }

  @Post('certifications/:id/verify')
  @Roles(...WRITE_ROLES)
  verifyCertification(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.verifyCertification(req.user, id, body);
  }

  @Delete('certifications/:id')
  @Roles(...WRITE_ROLES)
  deleteCertification(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.deleteCertification(req.user, id);
  }

  @Post('certifications/sweep')
  @Roles(...WRITE_ROLES)
  sweep(@Req() req: any) {
    return this.service.expirySweep(req.user.organization_id);
  }

  @Get('goals')
  @Roles(...READ_ROLES)
  listGoals(@Req() req: any, @Query('status') status?: string) {
    return this.service.listGoals(req.user.organization_id, status);
  }

  @Post('goals')
  @Roles(...WRITE_ROLES)
  createGoal(@Req() req: any, @Body() body: any) {
    return this.service.createGoal(req.user, body);
  }

  @Patch('goals/:id/status')
  @Roles(...WRITE_ROLES)
  setGoalStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.setGoalStatus(req.user, id, body);
  }

  @Post('goals/:id/calculate')
  @Roles(...WRITE_ROLES)
  calculateGoal(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.calculateGoal(req.user.organization_id, id);
  }

  @Get('goals/:id/forecast')
  @Roles(...READ_ROLES)
  forecastGoal(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.forecastGoal(req.user.organization_id, id);
  }

  @Post('goals/recalculate')
  @Roles(...WRITE_ROLES)
  recalculateAll(@Req() req: any) {
    return this.service.recalculateAllGoals(req.user.organization_id);
  }

  @Get('tenders')
  @Roles(...READ_ROLES)
  listTenders(@Req() req: any, @Query('status') status?: string) {
    return this.service.listTenderRequirements(req.user.organization_id, status);
  }

  @Post('tenders')
  @Roles(...WRITE_ROLES)
  createTender(@Req() req: any, @Body() body: any) {
    return this.service.createTenderRequirement(req.user, body);
  }

  @Get('tenders/award-check/:rfxId')
  @Roles(...READ_ROLES)
  awardCheck(@Req() req: any, @Param('rfxId', ParseUUIDPipe) rfxId: string) {
    return this.service.checkAwardEligibility(req.user.organization_id, rfxId);
  }

  @Get('tenders/:id')
  @Roles(...READ_ROLES)
  tenderDetail(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getTenderRequirement(req.user.organization_id, id);
  }

  @Patch('tenders/:id')
  @Roles(...WRITE_ROLES)
  updateTender(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.updateTenderRequirement(req.user, id, body);
  }

  @Patch('tenders/:id/status')
  @Roles(...WRITE_ROLES)
  setTenderStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.setTenderStatus(req.user, id, body);
  }

  @Get('assessments')
  @Roles(...READ_ROLES)
  listAssessments(
    @Req() req: any,
    @Query('profile_id') profileId?: string,
  ) {
    return this.service.listAssessments(req.user.organization_id, profileId);
  }

  @Post('assessments')
  @Roles(...WRITE_ROLES)
  createAssessment(@Req() req: any, @Body() body: any) {
    return this.service.createAssessment(req.user, body);
  }

  // ============================================================================
  // BULK OPERATIONS
  // ============================================================================

  /** Bulk verify multiple diversity profiles */
  @Post('profiles/bulk-verify')
  @Roles(...WRITE_ROLES)
  bulkVerifyProfiles(@Req() req: any, @Body() body: BulkVerifyProfilesDto) {
    return this.service.bulkVerifyProfiles(req.user, body);
  }

  /** Bulk export diversity data as CSV */
  @Post('export/bulk')
  @Roles(...READ_ROLES)
  bulkExport(@Req() req: any, @Body() body: BulkExportDto) {
    return this.service.bulkExport(req.user.organization_id, body);
  }

  /** Export assessments as CSV */
  @Get('assessments/export.csv')
  @Roles(...READ_ROLES)
  exportAssessmentsCsv(@Req() req: any, @Query('profile_id') profileId?: string) {
    return this.service.exportAssessmentsCsv(req.user.organization_id, profileId);
  }

  // ============================================================================
  // DASHBOARD & ANALYTICS ENDPOINTS
  // ============================================================================

  /** Get detailed diversity analytics with trends */
  @Get('analytics')
  @Roles(...READ_ROLES)
  getAnalytics(@Req() req: any, @Query('period') period?: string) {
    return this.service.getAnalytics(req.user.organization_id, period);
  }

  /** Get certification expiry warnings */
  @Get('certifications/expiring')
  @Roles(...READ_ROLES)
  getExpiringCertifications(
    @Req() req: any,
    @Query('days') days?: number,
  ) {
    return this.service.getExpiringCertifications(req.user.organization_id, days);
  }

  /** Get diversity spend by category */
  @Get('spend-by-category')
  @Roles(...READ_ROLES)
  getSpendByCategory(@Req() req: any, @Query('period') period?: string) {
    return this.service.getSpendByCategory(req.user.organization_id, period);
  }

  /** Get top diverse suppliers */
  @Get('top-suppliers')
  @Roles(...READ_ROLES)
  getTopDiversitySuppliers(
    @Req() req: any,
    @Query('limit') limit?: number,
  ) {
    return this.service.getTopDiversitySuppliers(req.user.organization_id, limit || 10);
  }

  // ============================================================================
  // PROFILE MANAGEMENT - ENHANCED ENDPOINTS
  // ============================================================================

  /** Link supplier to diversity profile */
  @Post('profiles/:id/link-supplier')
  @Roles(...WRITE_ROLES)
  linkSupplier(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { supplier_id: string },
  ) {
    return this.service.linkSupplier(req.user, id, body.supplier_id);
  }

  /** Unlink supplier from diversity profile */
  @Post('profiles/:id/unlink-supplier')
  @Roles(...WRITE_ROLES)
  unlinkSupplier(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.unlinkSupplier(req.user, id);
  }

  /** Bulk update profile status */
  @Patch('profiles/bulk-status')
  @Roles(...WRITE_ROLES)
  bulkUpdateProfileStatus(
    @Req() req: any,
    @Body() body: { profile_ids: string[]; status: string },
  ) {
    return this.service.bulkUpdateProfileStatus(req.user, body.profile_ids, body.status);
  }

  // ============================================================================
  // TENDER REQUIREMENTS - ENHANCED ENDPOINTS
  // ============================================================================

  /** Create tender requirement */
  @Post('tenders')
  @Roles(...WRITE_ROLES)
  createTender(@Req() req: any, @Body() body: CreateTenderRequirementDto) {
    return this.service.createTenderRequirement(req.user, body);
  }

  /** Update tender requirement */
  @Get('tenders/:id')
  @Roles(...READ_ROLES)
  tenderDetail(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getTenderRequirement(req.user.organization_id, id);
  }

  @Patch('tenders/:id')
  @Roles(...WRITE_ROLES)
  updateTender(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateTenderRequirementDto,
  ) {
    return this.service.updateTenderRequirement(req.user, id, body);
  }

  @Patch('tenders/:id/status')
  @Roles(...WRITE_ROLES)
  setTenderStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SetTenderStatusDto,
  ) {
    return this.service.setTenderStatus(req.user, id, body);
  }

  /** Update tender supplier lists */
  @Patch('tenders/:id/participants')
  @Roles(...WRITE_ROLES)
  updateTenderParticipants(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { invited_supplier_ids?: string[]; diverse_participant_ids?: string[]; diverse_awarded_ids?: string[] },
  ) {
    return this.service.updateTenderParticipants(req.user, id, body);
  }

  // ============================================================================
  // PROGRAM CONFIGURATION - ENHANCED ENDPOINTS
  // ============================================================================

  /** Update program configuration */
  @Patch('config')
  @Roles(...WRITE_ROLES)
  updateConfig(@Req() req: any, @Body() body: UpdateProgramConfigDto) {
    return this.service.updateConfig(req.user, body);
  }

  /** Enable/disable program */
  @Patch('config/enable')
  @Roles(...WRITE_ROLES)
  toggleProgram(@Req() req: any, @Body() body: { enabled: boolean }) {
    return this.service.toggleProgram(req.user, body.enabled);
  }

  /** Get program metrics */
  @Get('config/metrics')
  @Roles(...READ_ROLES)
  getProgramMetrics(@Req() req: any) {
    return this.service.getProgramMetrics(req.user.organization_id);
  }
}
