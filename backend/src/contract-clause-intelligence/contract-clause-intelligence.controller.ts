import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { ContractClauseIntelligenceService } from './contract-clause-intelligence.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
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

@Controller('api/v1/private/contract-clause-intelligence')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ContractClauseIntelligenceController {
  constructor(private readonly cci: ContractClauseIntelligenceService) {}

  // ------------------------------------------------------------ Clauses
  @Get('clauses')
  @Roles(...READ_ROLES)
  listClauses(
    @Req() req: any,
    @Query('contract_id') contractId?: string,
    @Query('category') category?: string,
    @Query('risk_level') riskLevel?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.cci.listClauses(req.user.organization_id, {
      contract_id: contractId,
      category,
      risk_level: riskLevel,
      status,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('clauses/:id')
  @Roles(...READ_ROLES)
  getClause(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.cci.getClause(req.user.organization_id, id);
  }

  @Post('clauses/:id/review')
  @Roles(...WRITE_ROLES)
  reviewClause(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: {
      status: string;
      risk_level?: string;
      risk_score?: number;
      review_notes?: string;
      suggested_revision?: string;
    },
  ) {
    return this.cci.reviewClause(
      req.user,
      id,
      body.status,
      body.risk_level,
      body.risk_score,
      body.review_notes,
      body.suggested_revision,
    );
  }

  // ------------------------------------------------------------ Extraction
  @Post('extract')
  @Roles(...WRITE_ROLES)
  extractClauses(
    @Req() req: any,
    @Body() body: {
      contract_id: string;
      contract_name?: string;
      contract_text: string;
      method?: string;
    },
  ) {
    return this.cci.extractClauses(req.user, {
      contract_id: body.contract_id,
      contract_name: body.contract_name,
      contract_text: body.contract_text,
      method: body.method,
    });
  }

  @Get('extractions')
  @Roles(...READ_ROLES)
  listExtractions(
    @Req() req: any,
    @Query('contract_id') contractId?: string,
    @Query('status') status?: string,
  ) {
    return this.cci.listExtractions(req.user.organization_id, {
      contract_id: contractId,
      status,
    });
  }

  // ------------------------------------------------------------ Templates
  @Get('templates')
  @Roles(...READ_ROLES)
  listTemplates(
    @Req() req: any,
    @Query('category') category?: string,
    @Query('is_default') isDefault?: string,
  ) {
    return this.cci.listTemplates(req.user.organization_id, {
      category,
      is_default: isDefault === 'true',
    });
  }

  @Post('templates')
  @Roles(...WRITE_ROLES)
  createTemplate(@Req() req: any, @Body() body: any) {
    return this.cci.createTemplate(req.user, body);
  }

  // ------------------------------------------------------------ Dashboard
  @Get('dashboard')
  @Roles(...READ_ROLES)
  dashboard(@Req() req: any) {
    return this.cci.getDashboard(req.user.organization_id);
  }

  // ------------------------------------------------------------ Contract Summary
  @Get('contracts/:contractId/summary')
  @Roles(...READ_ROLES)
  contractSummary(@Req() req: any, @Param('contractId') contractId: string) {
    return this.cci.getContractSummary(req.user.organization_id, contractId);
  }
}
