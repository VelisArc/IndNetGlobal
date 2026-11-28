export { EntitlementsModule } from './entitlements.module';
export { EntitlementsService } from './entitlements.service';
export { EnhancedEntitlementsService } from './services/enhanced-entitlements.service';
export { FeatureRegistryService } from './services/feature-registry.service';
export { EntitlementsController } from './entitlements.controller';
export { FeatureEntitlement, FeatureCategory, FeatureAccessLevel, MeteringType } from './entities/feature-entitlement.entity';
export type { FeatureDefinition } from './entities/feature-entitlement.entity';
export type { EntitlementCheckResult, UsageRecord, FeatureEntitlementSummary } from './services/enhanced-entitlements.service';
