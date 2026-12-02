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
import { RevenueRecognitionService } from './revenue-recognition.service';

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
  Role.FINANCE_VIEWER,
];

@Controller('api/v1/private/revenue-recognition')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class RevenueRecognitionController {
  constructor(
    private readonly revenueService: RevenueRecognitionService,
  ) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.revenueService.getSummary(req.user.organization_id);
  }

  @Get('contracts')
  @Roles(...READ_ROLES)
  listContracts(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('type') type?: string,
  ) {
    return this.revenueService.listContracts(req.user.organization_id, {
      status,
      type,
    });
  }

  @Post('contracts')
  @Roles(...WRITE_ROLES)
  createContract(@Req() req: any, @Body() body: any) {
    return this.revenueService.createContract(req.user, body);
  }

  @Get('contracts/:id')
  @Roles(...READ_ROLES)
  getContract(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.revenueService.getContract(req.user.organization_id, id);
  }

  @Post('contracts/:id/activate')
  @Roles(...WRITE_ROLES)
  activateContract(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.revenueService.activateContract(
      req.user.organization_id,
      id,
      req.user,
    );
  }

  @Post('contracts/:id/performance-obligations')
  @Roles(...WRITE_ROLES)
  createPerformanceObligation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.revenueService.createPerformanceObligation(
      req.user.organization_id,
      id,
      req.user,
      body,
    );
  }

  @Get('performance-obligations')
  @Roles(...READ_ROLES)
  listPerformanceObligations(
    @Req() req: any,
    @Query('contract_id') contractId?: string,
  ) {
    return this.revenueService.listPerformanceObligations(
      req.user.organization_id,
      contractId,
    );
  }

  @Post('performance-obligations/:poId/recognize')
  @Roles(...WRITE_ROLES)
  recognizeRevenue(
    @Req() req: any,
    @Param('poId', ParseUUIDPipe) poId: string,
    @Body() body: {
      recognition_date: string;
      recognized_amount: number;
      invoice_id?: string | null;
      invoice_number?: string | null;
      notes?: string;
    },
  ) {
    return this.revenueService.recognizeRevenue(
      req.user.organization_id,
      poId,
      req.user,
      body,
    );
  }

  @Get('recognition-schedules')
  @Roles(...READ_ROLES)
  listRecognitionSchedules(
    @Req() req: any,
    @Query('po_id') poId?: string,
  ) {
    return this.revenueService.listRecognitionSchedules(
      req.user.organization_id,
      poId,
    );
  }

  @Post('recognition-schedules/:id/reverse')
  @Roles(...WRITE_ROLES)
  reverseRecognition(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason: string; reversal_date?: string },
  ) {
    return this.revenueService.reverseRecognition(
      req.user.organization_id,
      id,
      req.user,
      body,
    );
  }
}
