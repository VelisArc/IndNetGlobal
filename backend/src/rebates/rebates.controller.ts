import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Role } from '../auth/dto/login.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RebatesService } from './rebates.service';
import type { CreateAgreementDto, GenerateClaimDto } from './rebates.service';
import type { RebateCalculationResult } from './rebates-math.util';

const READ_ROLES = [
  Role.OWNER, Role.WORKSPACE_OWNER, Role.SUPER_ADMIN, Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER, Role.APPROVER, Role.VIEWER,
];
const WRITE_ROLES = [
  Role.OWNER, Role.WORKSPACE_OWNER, Role.SUPER_ADMIN, Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER,
];

@ApiTags('Supplier Rebates')
@ApiBearerAuth()
@Controller('api/v1/private/rebates')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class RebatesController {
  constructor(private readonly service: RebatesService) {}

  @Get('stats')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get rebate statistics' })
  getStats(@Req() req: any) {
    return this.service.getStats(req.user.organization_id);
  }

  @Post('agreements')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create a supplier rebate agreement' })
  createAgreement(@Req() req: any, @Body() dto: CreateAgreementDto) {
    return this.service.createAgreement(req.user.organization_id, dto, req.user.id);
  }

  @Get('agreements')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List rebate agreements' })
  listAgreements(
    @Req() req: any,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('status') status?: string,
  ) {
    return this.service.listAgreements(req.user.organization_id, page, limit, status);
  }

  @Get('agreements/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get a rebate agreement' })
  getAgreement(@Req() req: any, @Param('id') id: string) {
    return this.service.getAgreement(req.user.organization_id, id);
  }

  @Post('agreements/:id/activate')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Activate a draft rebate agreement' })
  activateAgreement(@Req() req: any, @Param('id') id: string) {
    return this.service.activateAgreement(req.user.organization_id, id, req.user.id);
  }

  @Post('agreements/:id/preview')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Preview rebate earnings for an agreement' })
  previewRebate(
    @Req() req: any,
    @Param('id') id: string,
    @Body() data: { eligible_spend: number; already_accrued?: number },
  ): Promise<RebateCalculationResult> {
    return this.service.previewRebate(
      req.user.organization_id,
      id,
      data.eligible_spend,
      data.already_accrued,
    );
  }

  @Post('agreements/:id/claims')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Generate a rebate claim for a period' })
  generateClaim(@Req() req: any, @Param('id') id: string, @Body() dto: GenerateClaimDto) {
    return this.service.generateClaim(req.user.organization_id, id, dto, req.user.id);
  }

  @Get('claims')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List rebate claims' })
  listClaims(
    @Req() req: any,
    @Query('agreement_id') agreementId: string | undefined,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.service.listClaims(req.user.organization_id, agreementId, page, limit);
  }

  @Post('claims/:id/approve')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Approve a pending rebate claim' })
  approveClaim(@Req() req: any, @Param('id') id: string) {
    return this.service.approveClaim(req.user.organization_id, id, req.user.id);
  }

  @Post('claims/:id/paid')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Mark an approved claim as paid' })
  markPaid(@Req() req: any, @Param('id') id: string) {
    return this.service.markPaid(req.user.organization_id, id, req.user.id);
  }
}
