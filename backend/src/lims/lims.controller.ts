import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { LimsService } from './lims.service';
import {
  CreateCertificateDto,
  CreateInstrumentDto,
  CreateSampleDto,
  CreateTestDto,
  HealthCheckDto,
  InstrumentCalibrateDto,
  SampleStatusDto,
  TestResultDto,
  TestStatusDto,
} from './dto';

@ApiTags('laboratory-information-management')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/lims')
export class LimsController {
  constructor(private readonly lims: LimsService) {}

  // ------------------------------------------------------------ Samples

  @Get('samples')
  @Roles('admin', 'owner', 'member', 'viewer')
  listSamples(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.lims.listSamples(user.organization_id, {
      status,
      priority,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('samples')
  @Roles('admin', 'owner', 'member')
  createSample(@CurrentUser() user: any, @Body() dto: CreateSampleDto) {
    return this.lims.createSample(user.sub, user.organization_id, dto);
  }

  @Get('samples/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getSample(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.lims.getSample(user.organization_id, id);
  }

  @Post('samples/:id/status')
  @Roles('admin', 'owner')
  setSampleStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SampleStatusDto,
  ) {
    return this.lims.setSampleStatus(user.sub, user.organization_id, id, dto.status);
  }

  @Get('samples/:id/health')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Compute sample health and aging' })
  sampleHealth(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('as_of') asOf?: string,
  ) {
    return this.lims.sampleHealth(user.organization_id, id, asOf);
  }

  // ------------------------------------------------------------------ Tests

  @Get('tests')
  @Roles('admin', 'owner', 'member', 'viewer')
  listTests(
    @CurrentUser() user: any,
    @Query('sampleId') sampleId?: string,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.lims.listTests(user.organization_id, {
      sampleId,
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('tests')
  @Roles('admin', 'owner', 'member')
  createTest(@CurrentUser() user: any, @Body() dto: CreateTestDto) {
    return this.lims.createTest(user.sub, user.organization_id, dto);
  }

  @Post('tests/:id/result')
  @Roles('admin', 'owner', 'member')
  recordTestResult(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TestResultDto,
  ) {
    return this.lims.recordTestResult(user.sub, user.organization_id, id, dto);
  }

  @Post('tests/:id/status')
  @Roles('admin', 'owner')
  setTestStatus(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TestStatusDto,
  ) {
    return this.lims.setTestStatus(user.sub, user.organization_id, id, dto.status);
  }

  // ---------------------------------------------------------- Instruments

  @Get('instruments')
  @Roles('admin', 'owner', 'member', 'viewer')
  listInstruments(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.lims.listInstruments(user.organization_id, {
      status,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('instruments')
  @Roles('admin', 'owner', 'member')
  createInstrument(@CurrentUser() user: any, @Body() dto: CreateInstrumentDto) {
    return this.lims.createInstrument(user.sub, user.organization_id, dto);
  }

  @Post('instruments/:id/calibrate')
  @Roles('admin', 'owner')
  calibrateInstrument(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InstrumentCalibrateDto,
  ) {
    return this.lims.calibrateInstrument(user.sub, user.organization_id, id, dto);
  }

  @Get('instruments/:id/due')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'Compute instrument calibration due status' })
  instrumentDue(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('as_of') asOf?: string,
  ) {
    return this.lims.instrumentDue(user.organization_id, id, asOf);
  }

  // --------------------------------------------------------- Certificates

  @Post('certificates')
  @Roles('admin', 'owner', 'member')
  createCertificate(@CurrentUser() user: any, @Body() dto: CreateCertificateDto) {
    return this.lims.createCertificate(user.sub, user.organization_id, dto);
  }

  @Get('certificates')
  @Roles('admin', 'owner', 'member', 'viewer')
  listCertificates(
    @CurrentUser() user: any,
    @Query('sampleId') sampleId?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.lims.listCertificates(user.organization_id, {
      sampleId,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  // --------------------------------------------------------------- Analytics

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'LIMS dashboard statistics' })
  dashboardStats(@CurrentUser() user: any) {
    return this.lims.dashboardStats(user.organization_id);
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
    return this.lims.listEvents(user.organization_id, {
      entityType,
      entityId,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }
}
