import { Module, Global } from '@nestjs/common';
import { ClientThrottlerGuard } from './client-throttler.guard';
import { OrgScopeGuard } from './org-scope.guard';

@Global()
@Module({
  providers: [ClientThrottlerGuard, OrgScopeGuard],
  exports: [ClientThrottlerGuard, OrgScopeGuard],
})
export class GuardsModule {}