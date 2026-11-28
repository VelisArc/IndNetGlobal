// Keep the white-label package on the canonical tenant model. A second entity
// named `tenants` caused TypeORM to load two incompatible schemas for one table.
export {
  Tenant,
  TenantStatus,
  TenantTier,
  TenantIsolationLevel,
} from '../../multi-tenancy/entities/tenant.entity';
export { TenantTier as TenantPlan } from '../../multi-tenancy/entities/tenant.entity';
