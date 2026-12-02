import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApiGatewayAdvancedService } from './api-gateway-advanced.service';
import { ApiGatewayAdvancedController } from './api-gateway-advanced.controller';
import { ApiGatewayAdvancedScheduler } from './api-gateway-advanced.scheduler';
import { ApiGatewayEntity, ApiRouteEntity, ApiPolicyEntity, ApiConsumerEntity, ApiSubscriptionEntity, ApiKeyEntity, ApiAnalyticsEntity, ApiLogEntity } from './entities/api-gateway.entity';
import { RateLimitSnapshot } from './entities/rate-limit-snapshot.entity';
import { CircuitBreaker } from './entities/circuit-breaker.entity';
import { CircuitBreakerEvent } from './entities/circuit-breaker-event.entity';
import { RateLimitService } from './services/rate-limit.service';
import { CircuitBreakerService } from './services/circuit-breaker.service';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      ApiGatewayEntity,
      ApiRouteEntity,
      ApiPolicyEntity,
      ApiConsumerEntity,
      ApiSubscriptionEntity,
      ApiKeyEntity,
      ApiAnalyticsEntity,
      ApiLogEntity,
      // Advanced gateway entities
      RateLimitSnapshot,
      CircuitBreaker,
      CircuitBreakerEvent,
    ]),
  ],
  controllers: [ApiGatewayAdvancedController],
  providers: [
    ApiGatewayAdvancedService,
    ApiGatewayAdvancedScheduler,
    RateLimitService,
    CircuitBreakerService,
  ],
  exports: [
    ApiGatewayAdvancedService,
    RateLimitService,
    CircuitBreakerService,
  ],
})
export class ApiGatewayAdvancedExpandedModule {}