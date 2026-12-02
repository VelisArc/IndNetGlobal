import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { FavoritesService } from './favorites.service';
import type { FavoriteActor, SyncFavoritesInput } from './favorites.service';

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

@Controller('api/v1/private/favorites')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class FavoritesController {
  constructor(private readonly service: FavoritesService) {}

  private actor(req: any): FavoriteActor {
    return {
      id: req.user.id || req.user.sub,
      organization_id: req.user.organization_id,
    };
  }

  /** Exact contract consumed by /workspace/favorites. */
  @Get()
  @Roles(...READ_ROLES)
  list(@Req() req: any) {
    return this.service.list(req.user.organization_id, req.user.id || req.user.sub);
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summary(req.user.organization_id);
  }

  @Post()
  @Roles(...WRITE_ROLES)
  add(@Req() req: any, @Body() body: { product_id?: string }) {
    return this.service.add(this.actor(req), body?.product_id as string);
  }

  @Delete(':productId')
  @Roles(...WRITE_ROLES)
  remove(@Req() req: any, @Param('productId') productId: string) {
    return this.service.remove(this.actor(req), productId);
  }

  @Post('sync')
  @Roles(...WRITE_ROLES)
  sync(@Req() req: any, @Body() body: SyncFavoritesInput) {
    return this.service.sync(this.actor(req), body || {});
  }
}
