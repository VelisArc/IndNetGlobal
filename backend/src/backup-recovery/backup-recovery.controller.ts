import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Delete,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { BackupRecoveryService } from './backup-recovery.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

@Controller('api/v1/private/backup-recovery')
@UseGuards(JwtAuthGuard, RolesGuard)
export class BackupRecoveryController {
  constructor(private readonly service: BackupRecoveryService) {}

  // ==================== BACKUP JOBS ====================

  @Roles(Role.ADMIN, Role.MANAGER)
  @Post('jobs')
  createJob(@Body() body: any, @Req() req: any) {
    return this.service.createJob(req.user.organization_id, req.user.id, body);
  }

  @Roles(Role.ADMIN, Role.MANAGER, Role.USER)
  @Get('jobs')
  listJobs(@Req() req: any) {
    return this.service.listJobs(req.user.organization_id);
  }

  @Roles(Role.ADMIN, Role.MANAGER, Role.USER)
  @Get('jobs/:id')
  getJob(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getJob(req.user.organization_id, id);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Post('jobs/:id')
  updateJob(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.updateJob(req.user.organization_id, id, req.user.id, body);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Delete('jobs/:id')
  deleteJob(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.deleteJob(req.user.organization_id, id, req.user.id);
  }

  // ==================== BACKUP RUNS ====================

  @Roles(Role.ADMIN, Role.MANAGER)
  @Post('runs')
  runBackup(@Body() body: any, @Req() req: any) {
    return this.service.runBackup(req.user.organization_id, req.user.id, body);
  }

  @Roles(Role.ADMIN, Role.MANAGER, Role.USER)
  @Get('runs')
  listRuns(@Req() req: any, @Query('jobId') jobId?: string) {
    return this.service.listRuns(req.user.organization_id, jobId);
  }

  // ==================== RESTORE POINTS ====================

  @Roles(Role.ADMIN, Role.MANAGER)
  @Post('restore-points')
  createRestorePoint(@Body() body: any, @Req() req: any) {
    return this.service.createRestorePoint(req.user.organization_id, req.user.id, body);
  }

  @Roles(Role.ADMIN, Role.MANAGER, Role.USER)
  @Get('restore-points')
  listRestorePoints(@Req() req: any) {
    return this.service.listRestorePoints(req.user.organization_id);
  }

  // ==================== DISASTER RECOVERY PLANS ====================

  @Roles(Role.ADMIN, Role.MANAGER)
  @Post('dr-plans')
  createDRPlan(@Body() body: any, @Req() req: any) {
    return this.service.createDRPlan(req.user.organization_id, req.user.id, body);
  }

  @Roles(Role.ADMIN, Role.MANAGER, Role.USER)
  @Get('dr-plans')
  listDRPlans(@Req() req: any) {
    return this.service.listDRPlans(req.user.organization_id);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Post('dr-plans/:id/drill')
  executeDrill(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.executeDrill(req.user.organization_id, req.user.id, { ...body, plan_id: id });
  }

  // ==================== ANALYTICS ====================

  @Roles(Role.ADMIN, Role.MANAGER, Role.USER)
  @Get('analytics')
  getAnalytics(@Req() req: any) {
    return this.service.getAnalytics(req.user.organization_id);
  }
}
