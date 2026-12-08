import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { CalibrationService } from './calibration.service';
import {
  CreateCalInstrumentDto,
  ListCalInstrumentsDto,
  ListOotAssessmentsDto,
  RecordCalEventDto,
  ReviewOotAssessmentDto,
  UpdateCalInstrumentDto,
} from './dto';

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
  Role.APPROVER,
];

@ApiTags('Calibration & Metrology (ISO 17025)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/calibration')
export class CalibrationController {
  constructor(private readonly calibrationService: CalibrationService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get calibration & metrology dashboard summary' })
  getSummary(@Req() req: any) {
    return this.calibrationService.getSummary(req.user.organization_id);
  }

  @Post('scan-overdue')
  @Roles(...WRITE_ROLES)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Trigger overdue & due-soon calibration scan' })
  scanOverdue(@Req() req: any) {
    return this.calibrationService.scanOverdueForOrg(req.user.organization_id);
  }

  @Get('instruments')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List calibration instruments' })
  listInstruments(@Req() req: any, @Query() query: ListCalInstrumentsDto) {
    return this.calibrationService.listInstruments(
      req.user.organization_id,
      query,
    );
  }

  @Post('instruments')
  @Roles(...WRITE_ROLES)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register a new calibration instrument' })
  createInstrument(@Req() req: any, @Body() dto: CreateCalInstrumentDto) {
    return this.calibrationService.createInstrument(
      req.user.organization_id,
      req.user,
      dto,
    );
  }

  @Get('instruments/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({
    summary:
      'Get instrument details with history, TUR, drift trend, and interval recommendation',
  })
  getInstrument(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.calibrationService.getInstrument(req.user.organization_id, id);
  }

  @Put('instruments/:id')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Update a calibration instrument' })
  updateInstrument(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateCalInstrumentDto,
  ) {
    return this.calibrationService.updateInstrument(
      req.user.organization_id,
      id,
      req.user,
      dto,
    );
  }

  @Post('instruments/:id/events')
  @Roles(...WRITE_ROLES)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      'Record a calibration event, compute TUR/OOT/drift, and auto-create OOT assessment + NCR when out-of-tolerance',
  })
  recordEvent(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: RecordCalEventDto,
  ) {
    return this.calibrationService.recordEvent(
      req.user.organization_id,
      id,
      req.user,
      dto,
    );
  }

  @Get('oot-assessments')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List Out-of-Tolerance (OOT) impact assessments' })
  listOotAssessments(@Req() req: any, @Query() query: ListOotAssessmentsDto) {
    return this.calibrationService.listOotAssessments(
      req.user.organization_id,
      query,
    );
  }

  @Get('oot-assessments/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get an OOT impact assessment by id' })
  getOotAssessment(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.calibrationService.getOotAssessment(
      req.user.organization_id,
      id,
    );
  }

  @Put('oot-assessments/:id/review')
  @Roles(...WRITE_ROLES)
  @ApiOperation({
    summary: 'Review, assign CAPA, or close an OOT impact assessment',
  })
  reviewOotAssessment(
    @Req() req: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReviewOotAssessmentDto,
  ) {
    return this.calibrationService.reviewOotAssessment(
      req.user.organization_id,
      id,
      req.user,
      dto,
    );
  }
}
