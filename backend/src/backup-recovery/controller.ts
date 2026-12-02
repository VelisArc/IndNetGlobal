import {
  Body,
  Controller,
  Get,
  Post,
  Param,
  UseGuards,
  ParseUUIDPipe,
  Req,
} from '@nestjs/common';
import { BackupRecoveryService } from './service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

const brRoles = [Role.SUPER_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.ORG_ADMIN];

@Controller('api/v1/private/backup-recovery')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class BackupRecoveryController {
  constructor(private readonly br: BackupRecoveryService) {}

  @Get('jobs')
  @Roles(...brRoles)
  async jobs() {
    return this.br.listJobs();
  }

  @Post('jobs')
  @Roles(...brRoles)
  async createJob(@Req() req: any, @Body() body: any) {
    return this.br.createJob(body, req.user.id);
  }

  @Get('jobs/:id')
  @Roles(...brRoles)
  async getJob(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.br.getJob(id);
  }

  @Post('jobs/:id/cancel')
  @Roles(...brRoles)
  async cancelJob(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    await this.br.cancelJob(id);
    return { cancelled: true };
  }

  @Get('restore-points')
  @Roles(...brRoles)
  async restorePoints() {
    return this.br.listRestorePoints();
  }

  @Post('restore-points')
  @Roles(...brRoles)
  async createRestorePoint(@Req() req: any, @Body() body: any) {
    return this.br.createRestorePoint(body.backup_id, body.label, req.user.id);
  }

  @Get('drills')
  @Roles(...brRoles)
  async drills() {
    return this.br.listDrills();
  }

  @Post('drills')
  @Roles(...brRoles)
  async createDrill(@Req() req: any, @Body() body: any) {
    return this.br.createDrill(body, req.user.id);
  }

  @Post('drills/:id/complete')
  @Roles(...brRoles)
  async completeDrill(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.br.completeDrill(id, body);
  }
}
