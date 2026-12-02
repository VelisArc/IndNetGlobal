import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Query,
  Req,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { DigitalAssetsService } from './service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

const assetRoles = [
  Role.SUPER_ADMIN,
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.PRODUCT_DESIGNER,
  Role.VIEWER,
];

@Controller('api/v1/private/digital-assets')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class DigitalAssetsController {
  constructor(private readonly assets: DigitalAssetsService) {}

  @Post()
  @Roles(...assetRoles)
  async upload(@Req() req: any, @Body() body: any) {
    return this.assets.upload(req.user.organization_id, req.user.id, body);
  }

  @Get()
  @Roles(...assetRoles)
  async list(@Req() req: any, @Query() query: any) {
    return this.assets.list(req.user.organization_id, query);
  }

  @Get(':id')
  @Roles(...assetRoles)
  async get(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.assets.get(id, req.user.organization_id);
  }

  @Patch(':id')
  @Roles(...assetRoles)
  async update(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.assets.update(id, req.user.organization_id, req.user.id, body);
  }

  @Delete(':id')
  @Roles(...assetRoles)
  async remove(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    await this.assets.remove(id, req.user.organization_id);
    return { deleted: true };
  }
}
