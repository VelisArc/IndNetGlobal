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
import { BlockchainSmartContractsService } from './blockchain-smart-contracts.service';
import {
  parseBoundedInt,
  parsePagination,
} from '../utils/validation.util';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
];

@Controller('api/v1/private/blockchain-smart-contracts')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class BlockchainSmartContractsController {
  constructor(
    private readonly contractService: BlockchainSmartContractsService,
  ) {}

  @Get('contracts')
  @Roles(...READ_ROLES)
  listContracts(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('contract_type') contractType?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const paging = parsePagination({ page, limit }, {
      defaultLimit: 50,
      maxLimit: 200,
    });
    return this.contractService.listContracts(req.user.organization_id, {
      status,
      contractType,
      page: paging.page,
      limit: paging.limit,
    });
  }

  @Post('contracts')
  @Roles(...WRITE_ROLES)
  createContract(@Req() req: any, @Body() body: any) {
    return this.contractService.createContract(req.user, body);
  }

  @Get('contracts/:id')
  @Roles(...READ_ROLES)
  getContract(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.contractService.getContract(req.user.organization_id, id);
  }

  @Post('contracts/:id/deploy')
  @Roles(...WRITE_ROLES)
  deployContract(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.contractService.deployContract(
      req.user.organization_id,
      id,
      req.user,
    );
  }

  @Post('contracts/:id/activate')
  @Roles(...WRITE_ROLES)
  activateContract(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.contractService.activateContract(
      req.user.organization_id,
      id,
      req.user,
    );
  }

  @Post('contracts/:id/execute')
  @Roles(...WRITE_ROLES)
  executeContract(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.contractService.executeContract(
      req.user.organization_id,
      id,
      req.user,
      body,
    );
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  getSummary(@Req() req: any) {
    return this.contractService.getSummary(req.user.organization_id);
  }

  @Get('active-contracts')
  @Roles(...READ_ROLES)
  getActiveContracts(@Req() req: any) {
    return this.contractService.getActiveContracts(req.user.organization_id);
  }

  @Post('contracts/:id/pause')
  @Roles(...WRITE_ROLES)
  pauseContract(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.contractService.pauseContract(
      req.user.organization_id,
      id,
      req.user,
    );
  }

  @Post('contracts/:id/revoke')
  @Roles(...WRITE_ROLES)
  revokeContract(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.contractService.revokeContract(
      req.user.organization_id,
      id,
      req.user,
    );
  }
}
