import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { SoxService } from './sox.service';
import {
  CreateControlDto,
  CreateDeficiencyDto,
  CreateSodRuleDto,
  RecordTestDto,
  ResolveConflictDto,
  ScanSodDto,
  UpdateDeficiencyDto,
} from './dto';

@ApiTags('sox-compliance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/sox')
export class SoxController {
  constructor(private readonly sox: SoxService) {}

  @Get('dashboard')
  @Roles('admin', 'owner', 'member', 'viewer')
  @ApiOperation({ summary: 'SOX / ICFR control dashboard' })
  dashboard(@CurrentUser() user: any) {
    return this.sox.getDashboard(user.organization_id);
  }

  @Get('controls')
  @Roles('admin', 'owner', 'member', 'viewer')
  listControls(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('category') category?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.sox.listControls(user.organization_id, {
      status,
      category,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });
  }

  @Post('controls')
  @Roles('admin', 'owner', 'member')
  createControl(@CurrentUser() user: any, @Body() dto: CreateControlDto) {
    return this.sox.createControl(user.sub, user.organization_id, dto);
  }

  @Get('controls/:id')
  @Roles('admin', 'owner', 'member', 'viewer')
  getControl(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.sox.getControl(user.organization_id, id);
  }

  @Post('controls/:id/activate')
  @Roles('admin', 'owner', 'member')
  activateControl(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.sox.activateControl(user.sub, user.organization_id, id);
  }

  @Post('controls/:id/retire')
  @Roles('admin', 'owner')
  retireControl(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.sox.retireControl(user.sub, user.organization_id, id);
  }

  @Post('controls/:id/tests')
  @Roles('admin', 'owner', 'member')
  recordTest(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordTestDto,
  ) {
    return this.sox.recordTest(user.sub, user.organization_id, id, dto);
  }

  @Get('tests')
  @Roles('admin', 'owner', 'member', 'viewer')
  listTests(@CurrentUser() user: any, @Query('controlId') controlId?: string) {
    return this.sox.listTests(user.organization_id, controlId);
  }

  @Post('controls/:id/deficiencies')
  @Roles('admin', 'owner', 'member')
  createDeficiency(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateDeficiencyDto,
  ) {
    return this.sox.createDeficiency(user.sub, user.organization_id, id, dto);
  }

  @Get('deficiencies')
  @Roles('admin', 'owner', 'member', 'viewer')
  listDeficiencies(
    @CurrentUser() user: any,
    @Query('status') status?: string,
    @Query('severity') severity?: string,
  ) {
    return this.sox.listDeficiencies(user.organization_id, { status, severity });
  }

  @Post('deficiencies/:id')
  @Roles('admin', 'owner', 'member')
  updateDeficiency(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDeficiencyDto,
  ) {
    return this.sox.updateDeficiency(user.sub, user.organization_id, id, dto);
  }

  @Post('controls/:id/assess-deficiency')
  @Roles('admin', 'owner', 'member')
  assessDeficiency(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.sox.assessDeficiency(user.sub, user.organization_id, id, body);
  }

  @Get('sod/rules')
  @Roles('admin', 'owner', 'member', 'viewer')
  listSodRules(@CurrentUser() user: any) {
    return this.sox.listSodRules(user.organization_id);
  }

  @Post('sod/rules')
  @Roles('admin', 'owner')
  createSodRule(@CurrentUser() user: any, @Body() dto: CreateSodRuleDto) {
    return this.sox.createSodRule(user.sub, user.organization_id, dto);
  }

  @Post('sod/scan')
  @Roles('admin', 'owner', 'member')
  scanSod(@CurrentUser() user: any, @Body() dto: ScanSodDto) {
    return this.sox.scanSod(user.sub, user.organization_id, dto);
  }

  @Get('sod/conflicts')
  @Roles('admin', 'owner', 'member', 'viewer')
  listSodConflicts(@CurrentUser() user: any, @Query('status') status?: string) {
    return this.sox.listSodConflicts(user.organization_id, status);
  }

  @Post('sod/conflicts/:id/resolve')
  @Roles('admin', 'owner')
  resolveSodConflict(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResolveConflictDto,
  ) {
    return this.sox.resolveSodConflict(user.sub, user.organization_id, id, dto);
  }

  @Get('events')
  @Roles('admin', 'owner', 'member', 'viewer')
  listEvents(@CurrentUser() user: any, @Query('entityType') entityType?: string) {
    return this.sox.listEvents(user.organization_id, entityType);
  }

  @Get('deficiencies/export')
  @Roles('admin', 'owner', 'member')
  exportDeficiencies(@CurrentUser() user: any) {
    return this.sox.exportDeficiencyRegister(user.organization_id);
  }
}