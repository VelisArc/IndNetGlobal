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
import { PostQuantumCryptoService } from './post-quantum-crypto.service';
import { parsePagination } from '../utils/validation.util';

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
  Role.APPROVER,
  Role.FINANCE_VIEWER,
];

@Controller('api/v1/private/post-quantum-crypto')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class PostQuantumCryptoController {
  constructor(private readonly pqcService: PostQuantumCryptoService) {}

  @Get('keys')
  @Roles(...READ_ROLES)
  listKeys(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('algorithm') algorithm?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const paging = parsePagination({ page, limit }, {
      defaultLimit: 50,
      maxLimit: 200,
    });
    return this.pqcService.listKeys(req.user.organization_id, {
      status,
      algorithm,
      page: paging.page,
      limit: paging.limit,
    });
  }

  @Post('keys')
  @Roles(...WRITE_ROLES)
  generateKey(@Req() req: any, @Body() body: any) {
    return this.pqcService.generateKey(req.user, body);
  }

  @Get('keys/:id')
  @Roles(...READ_ROLES)
  getKey(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.pqcService.getKey(req.user.organization_id, id);
  }

  @Post('keys/:id/rotate')
  @Roles(...WRITE_ROLES)
  rotateKey(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.pqcService.rotateKey(
      req.user,
      req.user.organization_id,
      id,
    );
  }

  @Post('keys/:id/revoke')
  @Roles(...WRITE_ROLES)
  revokeKey(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.pqcService.revokeKey(
      req.user,
      req.user.organization_id,
      id,
    );
  }

  @Post('keys/:id/operation')
  @Roles(...WRITE_ROLES)
  performOperation(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.pqcService.performOperation(
      req.user,
      req.user.organization_id,
      id,
      body,
    );
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  getSummary(@Req() req: any) {
    return this.pqcService.getSummary(req.user.organization_id);
  }
}
