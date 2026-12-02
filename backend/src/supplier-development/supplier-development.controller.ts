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
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { SupplierDevelopmentService } from './supplier-development.service';

const READ_ROLES = [
  Role.OWNER, Role.WORKSPACE_OWNER, Role.SUPER_ADMIN, Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER, Role.APPROVER, Role.FINANCE_VIEWER, Role.VIEWER,
];
const WRITE_ROLES = [
  Role.OWNER, Role.WORKSPACE_OWNER, Role.SUPER_ADMIN, Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER, Role.APPROVER,
];

@Controller('api/v1/private/supplier-development')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class SupplierDevelopmentController {
  constructor(private readonly svc: SupplierDevelopmentService) {}

  // ── Programs ─────────────────────────────────────────────────────────────────

  @Post('programs')
  @Roles(...WRITE_ROLES)
  createProgram(@Req() req: any, @Body() body: any) {
    return this.svc.createProgram(req.user.organization_id, req.user.id, body);
  }

  @Get('programs')
  @Roles(...READ_ROLES)
  listPrograms(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.svc.listPrograms(req.user.organization_id, {
      status,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('programs/:id')
  @Roles(...READ_ROLES)
  getProgram(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.getProgram(req.user.organization_id, id);
  }

  @Get('programs/:id/dashboard')
  @Roles(...READ_ROLES)
  getDashboard(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.getProgramDashboard(req.user.organization_id, id);
  }

  // ── Enrollments ───────────────────────────────────────────────────────────────

  @Patch('programs/:id')
  @Roles(...WRITE_ROLES)
  updateProgram(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.svc.updateProgram(req.user.organization_id, id, body);
  }

  @Post('programs/:id/enrollments')
  @Roles(...WRITE_ROLES)
  enrollSupplier(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) programId: string,
    @Body() body: any,
  ) {
    return this.svc.enrollSupplier(req.user.organization_id, programId, req.user.id, {
      supplier_id: body.supplier_id,
      supplierName: body.supplier_name,
      expectedGraduation: body.expected_graduation,
      mentorId: body.assigned_mentor_id,
      baselineScore: body.baseline_score,
    });
  }

  @Get('programs/:id/enrollments')
  @Roles(...READ_ROLES)
  listEnrollments(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) programId: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.svc.listEnrollments(req.user.organization_id, programId, {
      status,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Patch('enrollments/:id')
  @Roles(...WRITE_ROLES)
  updateEnrollment(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.svc.updateEnrollment(req.user.organization_id, id, body);
  }

  @Post('enrollments/:id/graduate')
  @Roles(...WRITE_ROLES)
  graduate(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.graduateEnrollment(req.user.organization_id, id, req.user.id);
  }

  // ── Assessments ───────────────────────────────────────────────────────────────

  @Post('enrollments/:id/assessments')
  @Roles(...WRITE_ROLES)
  createAssessment(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) enrollmentId: string,
    @Body() body: any,
  ) {
    return this.svc.createAssessment(req.user.organization_id, enrollmentId, req.user.id, body);
  }

  @Get('enrollments/:id/assessments')
  @Roles(...READ_ROLES)
  listAssessments(@Req() req: any, @Param('id', ParseUUIDPipe) enrollmentId: string) {
    return this.svc.listAssessments(req.user.organization_id, enrollmentId);
  }

  // ── Action Plans ──────────────────────────────────────────────────────────────

  @Post('enrollments/:id/actions')
  @Roles(...WRITE_ROLES)
  createActionPlan(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) enrollmentId: string,
    @Body() body: any,
  ) {
    return this.svc.createActionPlan(req.user.organization_id, enrollmentId, req.user.id, body);
  }

  @Get('enrollments/:id/actions')
  @Roles(...READ_ROLES)
  listActionPlans(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) enrollmentId: string,
    @Query('status') status?: string,
  ) {
    return this.svc.listActionPlans(req.user.organization_id, enrollmentId, { status });
  }

  @Patch('actions/:id')
  @Roles(...WRITE_ROLES)
  updateActionPlan(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.svc.updateActionPlan(req.user.organization_id, id, req.user.id, {
      status: body.status,
      completionNotes: body.completion_notes,
    });
  }

  // ── Trainings ─────────────────────────────────────────────────────────────────

  @Post('programs/:id/trainings')
  @Roles(...WRITE_ROLES)
  addTraining(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) programId: string,
    @Body() body: any,
  ) {
    return this.svc.addTraining(req.user.organization_id, programId, req.user.id, body);
  }

  @Get('programs/:id/trainings')
  @Roles(...READ_ROLES)
  listTrainings(@Req() req: any, @Param('id', ParseUUIDPipe) programId: string) {
    return this.svc.listTrainings(req.user.organization_id, programId);
  }

  // ── Attendance ────────────────────────────────────────────────────────────────

  @Post('trainings/:id/register/:enrollmentId')
  @Roles(...WRITE_ROLES)
  registerAttendance(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) trainingId: string,
    @Param('enrollmentId', ParseUUIDPipe) enrollmentId: string,
  ) {
    return this.svc.registerAttendance(req.user.organization_id, trainingId, enrollmentId, req.user.id);
  }

  @Patch('attendance/:id/result')
  @Roles(...WRITE_ROLES)
  recordAttendanceResult(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.svc.recordAttendanceResult(req.user.organization_id, id, req.user.id, {
      status: body.status,
      score: body.score,
      certificateUrl: body.certificate_url,
    });
  }
}
