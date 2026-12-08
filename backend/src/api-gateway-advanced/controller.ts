import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Patch,
  Body,
  Param,
  Query,
  Req,
  Headers,
  HttpCode,
  HttpStatus,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { RateLimitService } from './services/rate-limit.service';
import { CircuitBreakerService } from './services/circuit-breaker.service';
import {
  RateLimitPolicyDto,
  CreateRateLimitSnapshotDto,
} from './dtos/rate-limit.dto';
import {
  CircuitBreakerConfigDto,
  CircuitBreakerEventDto,
} from './dtos/circuit-breaker.dto';

@Controller('api/v1/admin')
export class ApiGatewayAdvancedController {
  constructor(
    private readonly rateLimitService: RateLimitService,
    private readonly circuitBreakerService: CircuitBreakerService,
  ) {}

  // ============================================================
  // RATE LIMITING ENDPOINTS
  // ============================================================

  @Post('rate-limits/policies')
  async createPolicy(@Body() policy: RateLimitPolicyDto) {
    return this.rateLimitService.createPolicy(policy);
  }

  @Get('rate-limits/policies')
  async listPolicies() {
    return this.rateLimitService.listPolicies();
  }

  @Get('rate-limits/policies/:name')
  async getPolicy(@Param('name') name: string) {
    const policy = await this.rateLimitService.getPolicy(name);
    if (!policy) throw new NotFoundException('Policy not found');
    return policy;
  }

  @Patch('rate-limits/policies/:name')
  async updatePolicy(
    @Param('name') name: string,
    @Body() updates: Partial<RateLimitPolicyDto>,
  ) {
    return this.rateLimitService.updatePolicy(name, updates);
  }

  @Delete('rate-limits/policies/:name')
  async deletePolicy(@Param('name') name: string) {
    await this.rateLimitService.deletePolicy(name);
    return { deleted: true };
  }

  @Post('rate-limits/check')
  async checkRateLimit(@Body() body: CreateRateLimitSnapshotDto) {
    return this.rateLimitService.checkPolicyLimit(body.policy_name, {
      client_ip: body.client_ip,
      user_id: body.user_id,
      organization_id: body.organization_id,
    });
  }

  @Get('rate-limits/metrics')
  async getRateLimitMetrics(@Query('days') days?: string) {
    return this.rateLimitService.getRateLimits(
      'organization-placeholder',
      days ? String(parseInt(days, 10)) : '7',
    );
  }

  // ============================================================
  // CIRCUIT BREAKER ENDPOINTS
  // ============================================================

  @Post('circuit-breakers')
  async createCircuitBreaker(@Body() config: CircuitBreakerConfigDto) {
    return this.circuitBreakerService.create(config);
  }

  @Get('circuit-breakers')
  async listCircuitBreakers() {
    return this.circuitBreakerService.list();
  }

  @Get('circuit-breakers/:name')
  async getCircuitBreaker(@Param('name') name: string) {
    const cb = await this.circuitBreakerService.get(name);
    if (!cb) throw new NotFoundException('Circuit breaker not found');
    return cb;
  }

  @Patch('circuit-breakers/:name')
  async updateCircuitBreaker(
    @Param('name') name: string,
    @Body() updates: Partial<CircuitBreakerConfigDto>,
  ) {
    return this.circuitBreakerService.update(name, updates);
  }

  @Delete('circuit-breakers/:name')
  async deleteCircuitBreaker(@Param('name') name: string) {
    await this.circuitBreakerService.delete(name);
    return { deleted: true };
  }

  @Post('circuit-breakers/:name/reset')
  async resetCircuitBreaker(@Param('name') name: string) {
    await this.circuitBreakerService.reset(name);
    return { reset: true };
  }

  @Post('circuit-breakers/:name/events')
  async recordEvent(
    @Param('name') name: string,
    @Body() event: CircuitBreakerEventDto,
  ) {
    await this.circuitBreakerService.recordFailure(name, event);
    return { recorded: true };
  }

  @Get('circuit-breakers/:name/events')
  async getCircuitBreakerEvents(
    @Param('name') name: string,
    @Query('limit') limit = '100',
  ) {
    return this.circuitBreakerService.getEvents(
      name,
      parseInt(limit, 10),
    );
  }

  @Get('circuit-breakers/:name/status')
  async getCircuitBreakerStatus(@Param('name') name: string) {
    const status = await this.circuitBreakerService.getStatus(name);
    if (!status) throw new NotFoundException('Circuit breaker not found');
    return status;
  }

  @Get('circuit-breakers/metrics')
  async getCircuitBreakerMetrics(@Query('days') days?: string) {
    const daysBack = days ? parseInt(days, 10) : 7;
    return this.circuitBreakerService.getMetrics(
      'organization-placeholder',
      Number.isNaN(daysBack) ? 7 : daysBack,
    );
  }

  // ============================================================
  // GATEWAY HEALTH & METRICS
  // ============================================================

  @Get('gateway/health')
  async getHealth() {
    const policies = await this.rateLimitService.listPolicies();
    const circuitBreakers = await this.circuitBreakerService.list();

    const openCbs = circuitBreakers.filter((cb) => cb.state === 'open');
    const halfOpenCbs = circuitBreakers.filter((cb) => cb.state === 'half_open');

    return {
      status: openCbs.length > 0 ? 'degraded' : 'healthy',
      timestamp: new Date().toISOString(),
      services: {
        rate_limiting: {
          configured_policies: policies.length,
          status: 'operational',
        },
        circuit_breakers: {
          total: circuitBreakers.length,
          open: openCbs.length,
          half_open: halfOpenCbs.length,
          status: openCbs.length > 5 ? 'degraded' : 'operational',
        },
      },
    };
  }

  @Get('gateway/metrics')
  async getGatewayMetrics(@Query('days') days?: string) {
    const rateLimitMetrics = await this.rateLimitService.getRateLimits(
      'organization-placeholder',
      days ? String(parseInt(days, 10)) : '7',
    );

    const daysBack = days ? parseInt(days, 10) : 7;
    const cbMetrics = await this.circuitBreakerService.getMetrics(
      'organization-placeholder',
      Number.isNaN(daysBack) ? 7 : daysBack,
    );

    return {
      rate_limits: rateLimitMetrics,
      circuit_breakers: cbMetrics,
      generated_at: new Date().toISOString(),
    };
  }
}