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
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { CustomsActor, CustomsService } from './customs.service';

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
];

@Controller('api/v1/private/customs')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class CustomsController {
  constructor(private readonly service: CustomsService) {}

  private actor(req: any): CustomsActor {
    return {
      id: req.user.id || req.user.sub,
      organization_id: req.user.organization_id,
    };
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  async summary(@Req() req: any) {
    return this.service.summary(this.actor(req));
  }

  @Get('dashboard')
  @Roles(...READ_ROLES)
  async dashboard(@Req() req: any) {
    return this.service.summary(this.actor(req));
  }

  @Get('declarations/export')
  @Roles(...READ_ROLES)
  async export(
    @Req() req: any,
    @Res() res: Response,
    @Query() query: any,
  ): Promise<void> {
    const csv = await this.service.exportDeclarations(
      this.actor(req),
      query || {},
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="customs-declarations.csv"',
    );
    res.send(csv);
  }

  @Get('declarations')
  @Roles(...READ_ROLES)
  async listDeclarations(@Req() req: any, @Query() query: any) {
    return this.service.listDeclarations(this.actor(req), query || {});
  }

  @Post('declarations')
  @Roles(...WRITE_ROLES)
  async createDeclaration(@Req() req: any, @Body() body: any) {
    return this.service.createDeclaration(this.actor(req), body || {});
  }

  @Get('declarations/:id')
  @Roles(...READ_ROLES)
  async getDeclaration(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getDeclaration(this.actor(req), id);
  }

  @Post('declarations/:id/transition')
  @Roles(...WRITE_ROLES)
  async transition(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.transitionDeclaration(this.actor(req), id, body || {});
  }

  @Post('declarations/:id/assess')
  @Roles(...WRITE_ROLES)
  async assess(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.assessDuty(this.actor(req), id, body || {});
  }

  @Post('declarations/:id/screen')
  @Roles(...WRITE_ROLES)
  async screen(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.screenDeclaration(this.actor(req), id, body || {});
  }

  @Post('declarations/:id/origin-certificate')
  @Roles(...WRITE_ROLES)
  async createCertificate(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.createOriginCertificate(
      this.actor(req),
      id,
      body || {},
    );
  }

  @Post('declarations/:id/risk')
  @Roles(...WRITE_ROLES)
  async recomputeRisk(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.recomputeRisk(this.actor(req), id);
  }

  @Get('classifications')
  @Roles(...READ_ROLES)
  async listClassifications(@Req() req: any, @Query() query: any) {
    return this.service.listClassifications(this.actor(req), query || {});
  }

  @Post('classifications')
  @Roles(...WRITE_ROLES)
  async createClassification(@Req() req: any, @Body() body: any) {
    return this.service.createClassification(this.actor(req), body || {});
  }

  @Patch('classifications/:id/status')
  @Roles(...WRITE_ROLES)
  async setClassificationStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.setClassificationStatus(
      this.actor(req),
      id,
      body || {},
    );
  }

  @Patch('certificates/:id/status')
  @Roles(...WRITE_ROLES)
  async setCertificateStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.setCertificateStatus(this.actor(req), id, body || {});
  }
}