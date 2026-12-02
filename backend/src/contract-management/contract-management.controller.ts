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
import { ContractManagementService } from './contract-management.service';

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

@Controller('api/v1/private/contracts')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ContractManagementController {
  constructor(private readonly service: ContractManagementService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.getSummary(req.user.organization_id);
  }

  @Get()
  @Roles(...READ_ROLES)
  list(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('owner_id') ownerId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('q') q?: string,
  ) {
    return this.service.listContracts(req.user.organization_id, {
      status, type, owner_id: ownerId, from, to, q,
    });
  }

  @Post()
  @Roles(...WRITE_ROLES)
  create(@Req() req: any, @Body() body: any) {
    return this.service.createContract(req.user, body);
  }

  @Get(':id')
  @Roles(...READ_ROLES)
  detail(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getContractDetail(req.user.organization_id, id);
  }

  @Post(':id')
  @Roles(...WRITE_ROLES)
  update(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.updateContract(req.user, id, body);
  }

  @Post(':id/submit')
  @Roles(...WRITE_ROLES)
  submit(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.submitForReview(req.user, id);
  }

  @Post(':id/approve')
  @Roles(...WRITE_ROLES)
  approve(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.approveContract(req.user, id);
  }

  @Post(':id/reject')
  @Roles(...WRITE_ROLES)
  reject(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.rejectContract(req.user, id, body);
  }

  @Post(':id/sign')
  @Roles(...WRITE_ROLES)
  sign(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.signContract(req.user, id);
  }

  @Post(':id/renew')
  @Roles(...WRITE_ROLES)
  renew(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.renewContract(req.user, id, body);
  }

  @Post(':id/terminate')
  @Roles(...WRITE_ROLES)
  terminate(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.terminateContract(req.user, id, body);
  }

  @Post(':id/suspend')
  @Roles(...WRITE_ROLES)
  suspend(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.suspendContract(req.user, id);
  }

  @Post(':id/amendment')
  @Roles(...WRITE_ROLES)
  amendment(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.createAmendment(req.user, id, body);
  }

  @Post(':id/alert')
  @Roles(...WRITE_ROLES)
  alert(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.createAlert(req.user, id, body);
  }

  @Post('alerts/:alertId/acknowledge')
  @Roles(...WRITE_ROLES)
  acknowledgeAlert(
    @Req() req: any,
    @Param('alertId', ParseUUIDPipe) alertId: string,
  ) {
    return this.service.acknowledgeAlert(req.user, alertId);
  }

  @Post('check-expirations')
  @Roles(...WRITE_ROLES)
  checkExpirations(@Req() req: any) {
    return this.service.checkExpirations(req.user.organization_id);
  }
}
