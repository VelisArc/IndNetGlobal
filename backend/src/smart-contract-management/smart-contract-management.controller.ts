import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Query,
  Param,
  UseGuards,
  ParseUUIDPipe,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { SmartContractManagementService } from './smart-contract-management.service';

@ApiTags('smart-contract-management')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/smart-contract-management')
export class SmartContractManagementController {
  constructor(private readonly scm: SmartContractManagementService) {}

  // ------------------------------------------------------------ Smart Contracts

  @Post('contracts')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER, Role.LEGAL_COUNSEL)
  @ApiOperation({ summary: 'Create a smart contract' })
  createContract(@Req() req: any, @Body() dto: any) {
    return this.scm.createContract(req.user.organization_id, dto, req.user.id);
  }

  @Get('contracts')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER, Role.LEGAL_COUNSEL, Role.VIEWER)
  @ApiOperation({ summary: 'List smart contracts' })
  listContracts(@Req() req: any, @Query() query: any) {
    return this.scm.listContracts(req.user.organization_id, query);
  }

  @Get('contracts/:id')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER, Role.LEGAL_COUNSEL, Role.VIEWER)
  @ApiOperation({ summary: 'Get a smart contract' })
  getContract(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.scm.getContract(req.user.organization_id, id);
  }

  @Patch('contracts/:id')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER, Role.LEGAL_COUNSEL)
  @ApiOperation({ summary: 'Update a smart contract' })
  updateContract(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: any,
  ) {
    return this.scm.updateContract(req.user.organization_id, id, dto, req.user.id);
  }

  @Delete('contracts/:id')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER)
  @ApiOperation({ summary: 'Delete a smart contract' })
  deleteContract(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.scm.deleteContract(req.user.organization_id, id, req.user.id);
  }

  @Post('contracts/:id/compile')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Compile a smart contract' })
  compileContract(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.scm.compileContract(req.user.organization_id, id, req.user.id);
  }

  @Get('contracts/summary')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER, Role.LEGAL_COUNSEL, Role.VIEWER)
  @ApiOperation({ summary: 'Get smart contract summary' })
  getContractSummary(@Req() req: any) {
    return this.scm.getContractSummary(req.user.organization_id);
  }

  // ------------------------------------------------------------ Contract Deployments

  @Post('deployments')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Deploy a smart contract' })
  deployContract(@Req() req: any, @Body() dto: any) {
    return this.scm.deployContract(req.user.organization_id, dto, req.user.id);
  }

  @Get('deployments')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER, Role.LEGAL_COUNSEL, Role.VIEWER)
  @ApiOperation({ summary: 'List contract deployments' })
  listDeployments(@Req() req: any, @Query() query: any) {
    return this.scm.listDeployments(req.user.organization_id, query);
  }

  @Get('deployments/summary')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER, Role.LEGAL_COUNSEL, Role.VIEWER)
  @ApiOperation({ summary: 'Get deployment summary' })
  getDeploymentSummary(@Req() req: any) {
    return this.scm.getDeploymentSummary(req.user.organization_id);
  }

  // ------------------------------------------------------------ Contract Executions

  @Post('executions')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Execute a smart contract function' })
  executeContract(@Req() req: any, @Body() dto: any) {
    return this.scm.executeContract(req.user.organization_id, dto, req.user.id);
  }

  @Get('executions')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER, Role.LEGAL_COUNSEL, Role.VIEWER)
  @ApiOperation({ summary: 'List contract executions' })
  listExecutions(@Req() req: any, @Query() query: any) {
    return this.scm.listExecutions(req.user.organization_id, query);
  }

  @Get('executions/summary')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.PROCUREMENT_MANAGER, Role.LEGAL_COUNSEL, Role.VIEWER)
  @ApiOperation({ summary: 'Get execution summary' })
  getExecutionSummary(@Req() req: any) {
    return this.scm.getExecutionSummary(req.user.organization_id);
  }

  // ------------------------------------------------------------ Contract Audits

  @Post('audits')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.LEGAL_COUNSEL, Role.SECURITY_ADMIN)
  @ApiOperation({ summary: 'Create a contract audit' })
  createAudit(@Req() req: any, @Body() dto: any) {
    return this.scm.createAudit(req.user.organization_id, dto, req.user.id);
  }

  @Get('audits')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.LEGAL_COUNSEL, Role.SECURITY_ADMIN, Role.VIEWER)
  @ApiOperation({ summary: 'List contract audits' })
  listAudits(@Req() req: any, @Query() query: any) {
    return this.scm.listAudits(req.user.organization_id, query);
  }

  @Get('audits/summary')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.LEGAL_COUNSEL, Role.SECURITY_ADMIN, Role.VIEWER)
  @ApiOperation({ summary: 'Get audit summary' })
  getAuditSummary(@Req() req: any) {
    return this.scm.getAuditSummary(req.user.organization_id);
  }

  @Patch('audits/:id/complete')
  @Roles(Role.ORG_ADMIN, Role.OWNER, Role.WORKSPACE_OWNER, Role.LEGAL_COUNSEL, Role.SECURITY_ADMIN)
  @ApiOperation({ summary: 'Complete a contract audit' })
  completeAudit(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { summary: string },
  ) {
    return this.scm.completeAudit(req.user.organization_id, id, body.summary, req.user.id);
  }
}
