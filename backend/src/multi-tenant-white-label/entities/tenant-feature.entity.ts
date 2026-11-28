// Re-export the canonical feature mapping so the two packages cannot map the
// `tenant_features` table with incompatible columns.
export * from '../../multi-tenancy/entities/tenant-feature.entity';
