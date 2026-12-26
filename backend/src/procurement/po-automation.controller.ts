import { BadRequestException, Controller, Get, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { PoAutomationService } from './po-automation.service';

@Controller('api/v1/private/procurement/po-automation')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
export class PoAutomationController {
  constructor(private readonly automation: PoAutomationService) {}

  @Get()
  list(@Req() req: any, @Query('page') page?: string) {
    if (page !== undefined && !/^[1-9][0-9]{0,5}$/.test(page)) throw new BadRequestException('Invalid page');
    return this.automation.list(req.user.organization_id, page ? Number(page) : 1);
  }

  @Post(':id/retry')
  retry(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.automation.retry(req.user.organization_id, id, req.user.id);
  }
}
