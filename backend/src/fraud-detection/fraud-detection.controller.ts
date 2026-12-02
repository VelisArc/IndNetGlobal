import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { FraudDetectionService } from './fraud-detection.service';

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

@Controller('api/v1/private/fraud-detection')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class FraudDetectionController {
  constructor(private readonly fraudDetectionService: FraudDetectionService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.fraudDetectionService.getSummary(req.user.organization_id);
  }

  @Get('rules')
  @Roles(...READ_ROLES)
  listRules(@Req() req: any) {
    return this.fraudDetectionService.listRules(req.user.organization_id);
  }

  @Post('rules')
  @Roles(...WRITE_ROLES)
  createRule(@Req() req: any, @Body() body: any) {
    return this.fraudDetectionService.createRule(req.user, body);
  }

  @Post('rules/:id/activate')
  @Roles(...WRITE_ROLES)
  activateRule(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.fraudDetectionService.activateRule(
      req.user.organization_id,
      id,
      req.user,
    );
  }

  @Post('rules/:id/pause')
  @Roles(...WRITE_ROLES)
  pauseRule(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.fraudDetectionService.pauseRule(
      req.user.organization_id,
      id,
      req.user,
    );
  }

  @Post('evaluate')
  @Roles(...WRITE_ROLES)
  evaluateTransaction(@Req() req: any, @Body() body: any) {
    return this.fraudDetectionService.evaluateTransaction(
      req.user.organization_id,
      body,
      req.user,
    );
  }

  @Get('alerts')
  @Roles(...READ_ROLES)
  listAlerts(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('reference_type') referenceType?: string,
  ) {
    return this.fraudDetectionService.listAlerts(req.user.organization_id, {
      status,
      reference_type: referenceType,
    });
  }

  @Get('alerts/:id')
  @Roles(...READ_ROLES)
  getAlert(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.fraudDetectionService.getAlert(req.user.organization_id, id);
  }

  @Post('alerts/:id/decide')
  @Roles(...WRITE_ROLES)
  decideAlert(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { decision: string; reason: string },
  ) {
    return this.fraudDetectionService.decideAlert(
      req.user.organization_id,
      id,
      req.user,
      body,
    );
  }

  @Post('cases')
  @Roles(...WRITE_ROLES)
  createCase(@Req() req: any, @Body() body: any) {
    return this.fraudDetectionService.createCase(req.user, body);
  }

  @Get('cases')
  @Roles(...READ_ROLES)
  listCases(@Req() req: any) {
    return this.fraudDetectionService.listCases(req.user.organization_id);
  }

  @Get('cases/:id')
  @Roles(...READ_ROLES)
  getCase(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.fraudDetectionService.getCase(req.user.organization_id, id);
  }

  @Post('cases/:id/resolve')
  @Roles(...WRITE_ROLES)
  resolveCase(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: {
      resolution: string;
      summary: string;
      financial_loss: number;
      recovered_amount: number;
      lessons_learned?: string;
    },
  ) {
    return this.fraudDetectionService.resolveCase(
      req.user.organization_id,
      id,
      req.user,
      body,
    );
  }
}
