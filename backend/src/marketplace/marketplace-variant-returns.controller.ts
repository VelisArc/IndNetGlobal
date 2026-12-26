import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { parsePagination } from '../utils/validation.util';
import { MarketplaceVariantReturnsService } from './marketplace-variant-returns.service';

@Controller('api/v1/private/marketplace/orders/:id/variant-returns')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.WORKSPACE_OWNER, Role.SUPER_ADMIN)
export class MarketplaceVariantReturnsController {
  constructor(private readonly returns: MarketplaceVariantReturnsService) {}

  @Get()
  history(@Param('id', ParseUUIDPipe) id: string, @Query('page') page: string, @Req() req: any) {
    const paging = parsePagination({ page, limit: '50' }, { defaultLimit: 50, maxLimit: 50 });
    return this.returns.history(req.user.organization_id, id, paging.page);
  }

  @Post()
  receive(@Param('id', ParseUUIDPipe) id: string,
    @Body() body: { request_id?: string; quantity?: number; reason?: string }, @Req() req: any) {
    return this.returns.receive(req.user.organization_id, req.user.id, id, body);
  }
}
