import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { AssistantService } from './assistant.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { FeatureFlagGuard } from '../platform-flags/feature-flag.guard';
import { RequiresFeatureFlag } from '../platform-flags/feature-flag.decorator';

@Controller('api/v1/private/assistant')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard, FeatureFlagGuard)
@RequiresFeatureFlag('ai_assistant_auto_suggest')
export class AssistantController {
  constructor(private readonly assistantService: AssistantService) {}

  @Get('overview')
  @Roles(
    Role.SUPER_ADMIN,
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
    Role.PRODUCT_DESIGNER,
    Role.VIEWER,
  )
  async overview(@Req() req: any) {
    return this.assistantService.getOverview(req.user.organization_id, req.user.role);
  }

  @Get('recommendations')
  @Roles(
    Role.SUPER_ADMIN,
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
    Role.PRODUCT_DESIGNER,
    Role.VIEWER,
  )
  async recommendations(@Req() req: any, @Query('limit') limit?: string) {
    const overview = await this.assistantService.getOverview(
      req.user.organization_id,
      req.user.role,
    );
    const n = Math.min(20, Math.max(1, Number(limit) || 8));
    return {
      generated_at: overview.generated_at,
      recommendations: overview.recommendations.slice(0, n),
    };
  }

  @Get('risk')
  @Roles(
    Role.SUPER_ADMIN,
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.APPROVER,
    Role.FINANCE_VIEWER,
    Role.PRODUCT_DESIGNER,
    Role.VIEWER,
  )
  async risk(@Req() req: any) {
    const overview = await this.assistantService.getOverview(
      req.user.organization_id,
      req.user.role,
    );
    return {
      generated_at: overview.generated_at,
      risk: overview.risk,
      watchlist: overview.watchlist,
    };
  }
}
