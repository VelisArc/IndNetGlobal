import { Controller, Get, Post, Body, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { ZeroTrustSecurityService } from '../services/zero-trust-security.service';
import { MfaService, BackupCode } from '../services/mfa-service';

@Controller('api/v1/private/zero-trust-security')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ZeroTrustSecurityController {
  constructor(
    private readonly service: ZeroTrustSecurityService,
    private readonly mfaService: MfaService,
  ) {}

  @Get('policies')
  async listPolicies(@Req() req: any, @Query('orgId') orgId?: string) {
    return this.service.listPolicies(req.user?.organization_id || orgId);
  }

  @Post('policies')
  async createPolicy(@Req() req: any, @Query('orgId') orgId: string, @Body() body: any) {
    return this.service.createPolicy(req.user?.organization_id || orgId, body);
  }

  @Post('trust-score')
  async calculateTrustScore(@Body() body: { entityId: string; entityType: string }) {
    return this.service.calculateTrustScore(body.entityId, body.entityType);
  }

  @Post('mfa/setup')
  async setupMfa(@Req() req: any, @Query('userId') userId?: string, @Query('orgId') orgId?: string) {
    return this.mfaService.setupMfa(
      req.user?.id || req.user?.sub || userId,
      req.user?.organization_id || orgId,
    );
  }

  @Post('mfa/verify')
  verifyMfa(@Body() body: { secret: string; token: string }) {
    return this.mfaService.verifyToken(body.secret, body.token);
  }

  @Post('mfa/verify-backup')
  verifyMfaBackup(@Body() body: { code: string; backupCodes: BackupCode[] }) {
    return this.mfaService.verifyBackupCode(body.code, body.backupCodes || []);
  }
}