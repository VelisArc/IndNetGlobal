import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { IdempotencyReceipt } from './entities/idempotency-receipt.entity';
import { IdempotencyService } from './idempotency.service';
import { IdempotencyController } from './idempotency.controller';
import { IdempotencyPrunerService } from './idempotency-pruner.service';
import { IdempotencyInterceptor } from './interceptors/idempotency.interceptor';

/**
 * The platform-wide idempotency layer.
 *
 * The module is global so that any module can inject `IdempotencyService`
 * without importing it, and so the interceptor can be attached to a route
 * with `@UseInterceptors(IdempotencyInterceptor)` alone.
 */
@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([IdempotencyReceipt]),
    AuditModule,
  ],
  controllers: [IdempotencyController],
  providers: [
    IdempotencyService,
    IdempotencyInterceptor,
    IdempotencyPrunerService,
  ],
  exports: [IdempotencyService, IdempotencyInterceptor],
})
export class IdempotencyModule {}
