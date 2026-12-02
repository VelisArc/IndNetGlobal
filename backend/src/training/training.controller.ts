import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { TrainingService } from './training.service';
import {
  AssignmentStatusDto,
  CompleteAssignmentDto,
  ComplianceMatrixDto,
  CourseStatusDto,
  CreateAssignmentDto,
  CreateCourseDto,
  CreateRequirementDto,
  GenerateAssignmentsDto,
  GenerateWorkforceAssignmentsDto,
  RequirementStatusDto,
  RevokeCertificateDto,
  StartAssignmentDto,
  UpdateCourseDto,
  UpsertSkillDto,
} from './dto';

@ApiTags('training-certification')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/training')
export class TrainingController {
  constructor(private readonly training: TrainingService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Training dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.training.getDashboard(user.organization_id);
  }

  @Get('courses')
  @Roles('admin', 'owner', 'member', 'viewer')
  listCourses(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('category') category?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.training.listCourses(user.organization_id, {
      status,
      category,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('courses')
  @Roles('admin', 'owner', 'member')
  createCourse(@CurrentUser() user: any, @Body() dto: CreateCourseDto) {
    return this.training.createCourse(user.sub, user.organization_id, dto);
  }

  @Get('courses/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getCourse(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.training.getCourse(user.organization_id, id);
  }

  @Patch('courses/:id')
  @Roles('admin', 'owner', 'member')
  updateCourse(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCourseDto,
  ) {
    return this.training.updateCourse(user.sub, user.organization_id, id, dto);
  }

  @Post('courses/:id/status')
  @Roles('admin', 'owner')
  setCourseStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CourseStatusDto,
  ) {
    return this.training.setCourseStatus(user.sub, user.organization_id, id, dto.status);
  }

  @Get('requirements')
  @Roles('admin', 'owner', 'member', 'viewer')
  listRequirements(@CurrentUser() user: any, @Query('status') status?: string) {
    return this.training.listRequirements(user.organization_id, status);
  }

  @Post('requirements')
  @Roles('admin', 'owner', 'member')
  createRequirement(@CurrentUser() user: any, @Body() dto: CreateRequirementDto) {
    return this.training.createRequirement(user.sub, user.organization_id, dto);
  }

  @Patch('requirements/:id/status')
  @Roles('admin', 'owner')
  setRequirementStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RequirementStatusDto,
  ) {
    return this.training.setRequirementStatus(
      user.sub,
      user.organization_id,
      id,
      dto.status,
    );
  }

  @Get('assignments')
  @Roles('admin', 'owner', 'member', 'viewer')
  listAssignments(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('courseId') courseId?: string,
    @Query('assigneeRef') assigneeRef?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.training.listAssignments(user.organization_id, {
      status,
      courseId,
      assigneeRef,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('assignments')
  @Roles('admin', 'owner', 'member')
  createAssignment(@CurrentUser() user: any, @Body() dto: CreateAssignmentDto) {
    return this.training.createAssignment(user.sub, user.organization_id, dto);
  }

  @Post('assignments/generate')
  @Roles('admin', 'owner', 'member')
  generateAssignments(
    @CurrentUser() user: any,
    @Body() dto: GenerateAssignmentsDto,
  ) {
    return this.training.generateAssignments(user.sub, user.organization_id, dto);
  }

  @Post('assignments/generate-from-workforce')
  @Roles('admin', 'owner', 'member')
  @ApiOperation({ summary: 'Generate training assignments from the workforce roster' })
  generateAssignmentsFromWorkforce(
    @CurrentUser() user: any,
    @Body() dto: GenerateWorkforceAssignmentsDto,
  ) {
    return this.training.generateAssignmentsFromWorkforce(
      user.sub,
      user.organization_id,
      dto,
    );
  }

  @Get('assignments/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getAssignment(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.training.getAssignment(user.organization_id, id);
  }

  @Post('assignments/:id/start')
  @Roles('admin', 'owner', 'member')
  startAssignment(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: StartAssignmentDto,
  ) {
    return this.training.startAssignment(user.sub, user.organization_id, id, dto.notes);
  }

  @Post('assignments/:id/complete')
  @Roles('admin', 'owner', 'member')
  completeAssignment(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompleteAssignmentDto,
  ) {
    return this.training.completeAssignment(user.sub, user.organization_id, id, dto);
  }

  @Patch('assignments/:id/status')
  @Roles('admin', 'owner')
  setAssignmentStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignmentStatusDto,
  ) {
    return this.training.setAssignmentStatus(
      user.sub,
      user.organization_id,
      id,
      dto.status,
      dto.notes,
    );
  }

  @Get('certificates')
  @Roles('admin', 'owner', 'member', 'viewer')
  listCertificates(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('holderRef') holderRef?: string,
    @Query('courseId') courseId?: string,
  ) {
    return this.training.listCertificates(user.organization_id, {
      status,
      holderRef,
      courseId,
    });
  }

  @Get('certificates/expiring')
  @Roles('admin', 'owner', 'member', 'viewer')
  expiringCertificates(
    @CurrentUser() user: any,
    @Query('noticeDays') noticeDays = '30',
  ) {
    return this.training.expiringCertificates(
      user.organization_id,
      parseInt(noticeDays, 10),
    );
  }

  @Post('certificates/:id/revoke')
  @Roles('admin', 'owner')
  revokeCertificate(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RevokeCertificateDto,
  ) {
    return this.training.revokeCertificate(
      user.sub,
      user.organization_id,
      id,
      dto.reason,
    );
  }

  @Get('skills')
  @Roles('admin', 'owner', 'member', 'viewer')
  listSkills(@CurrentUser() user: any, @Query('holderRef') holderRef?: string) {
    return this.training.listSkills(user.organization_id, holderRef);
  }

  @Post('skills')
  @Roles('admin', 'owner', 'member')
  upsertSkill(@CurrentUser() user: any, @Body() dto: UpsertSkillDto) {
    return this.training.upsertSkill(user.sub, user.organization_id, dto);
  }

  @Get('skills/gaps')
  @Roles('admin', 'owner', 'member', 'viewer')
  skillGaps(@CurrentUser() user: any, @Query('holderRef') holderRef?: string) {
    return this.training.skillGaps(user.organization_id, holderRef);
  }

  @Get('compliance')
  @Roles('admin', 'owner', 'member', 'viewer')
  complianceOverview(@CurrentUser() user: any) {
    return this.training.complianceOverview(user.organization_id);
  }

  @Post('compliance/matrix')
  @Roles('admin', 'owner', 'member')
  complianceMatrix(
    @CurrentUser() user: any,
    @Body() dto: ComplianceMatrixDto,
  ) {
    return this.training.complianceMatrixFor(
      user.organization_id,
      dto.people || [],
      dto.as_of,
    );
  }

  @Get('compliance/workforce-matrix')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Calculate compliance for the current workforce roster' })
  workforceComplianceMatrix(
    @CurrentUser() user: any,
    @Query('as_of') asOf?: string,
    @Query('department') department?: string,
  ) {
    return this.training.workforceComplianceMatrix(user.organization_id, {
      as_of: asOf,
      department,
    });
  }

  @Get('events')
  @Roles('admin', 'owner', 'member', 'viewer')
  listEvents(
    @CurrentUser() user: any,
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '50',
  ) {
    return this.training.listEvents(user.organization_id, {
      entityType,
      entityId,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Get('seats')
  @Roles('admin', 'owner', 'member', 'viewer')
  checkSeats(
    @Query('capacity') capacity: string,
    @Query('enrolled') enrolled: string,
    @Query('requested') requested: string,
  ) {
    return this.training.checkSeats(
      parseInt(capacity, 10),
      parseInt(enrolled, 10),
      parseInt(requested, 10),
    );
  }
}
