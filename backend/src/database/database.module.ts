import { Module, Global } from '@nestjs/common';

/**
 * Database support module.
 *
 * Schema reconciliation is performed by `SchemaBootstrapService` at boot and by
 * the baseline migration; `reconcileSchema()` is a pure function shared by both.
 */
@Global()
@Module({})
export class DatabaseModule {}
