import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RateLimitController } from './controllers/rate-limit.controller';
import { RateLimitService } from './services/rate-limit.service';
import { RateLimit } from './entities/rate-limit.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([RateLimit]),
  ],
  controllers: [RateLimitController],
  providers: [RateLimitService],
  exports: [RateLimitService],
})
export class ApiGatewayAdvancedModule {}