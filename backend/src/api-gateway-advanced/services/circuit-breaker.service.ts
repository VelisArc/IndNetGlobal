import {
  Injectable,
  Logger,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { CircuitBreaker } from '../entities/circuit-breaker.entity';
import { CircuitBreakerEvent } from '../entities/circuit-breaker-event.entity';
import {
  CircuitBreakerConfigDto,
  CircuitBreakerState,
  CircuitBreakerEventDto,
} from '../dtos/circuit-breaker.dto';

@Injectable()
export class CircuitBreakerService {
  private readonly logger = new Logger(CircuitBreakerService.name);
  private readonly circuitBreakers: Map<string, CircuitBreaker> = new Map();
  private readonly eventBuffer: CircuitBreakerEvent[] = [];

  constructor(
    @InjectRepository(CircuitBreaker)
    private readonly cbRepo: Repository<CircuitBreaker>,
    @InjectRepository(CircuitBreakerEvent)
    private readonly eventRepo: Repository<CircuitBreakerEvent>,
  ) {}

  // ============================================================
  // CIRCUIT BREAKER MANAGEMENT
  // ============================================================

  async create(config: CircuitBreakerConfigDto): Promise<CircuitBreaker> {
    const cb = this.cbRepo.create({
      name: config.name,
      description: config.description || null,
      failure_threshold: config.failureThreshold || 5,
      timeout_seconds: config.timeoutSeconds || 60,
      reset_timeout_seconds: config.resetTimeoutSeconds || 30,
      enabled: config.enabled ?? true,
      methods: config.methods || [],
      paths: config.paths || [],
      fallback_method: config.fallbackMethod || null,
      config: {
        ...config,
        threshold_type: config.thresholdType || 'count',
        failure_percentage: config.failurePercentage,
      },
    });

    const saved = await this.cbRepo.save(cb);
    this.circuitBreakers.set(cb.name, saved);
    this.logger.log(`Circuit breaker created: ${cb.name}`);

    return saved;
  }

  async list(): Promise<CircuitBreaker[]> {
    // First check in-memory cache, then load from DB
    const cached = Array.from(this.circuitBreakers.values());
    if (cached.length === 0) {
      return this.cbRepo.find();
    }
    return cached;
  }

  async get(name: string): Promise<CircuitBreaker | null> {
    const cached = this.circuitBreakers.get(name);
    if (cached) return cached;

    const fromDb = await this.cbRepo.findOne({ where: { name } });
    if (fromDb) this.circuitBreakers.set(name, fromDb);
    return fromDb;
  }

  async update(
    name: string,
    updates: Partial<CircuitBreakerConfigDto>,
  ): Promise<CircuitBreaker> {
    const cb = await this.get(name);
    if (!cb) throw new BadRequestException('Circuit breaker not found');

    if (updates.name) cb.name = updates.name;
    if (updates.description !== undefined) cb.description = updates.description;
    if (updates.failureThreshold !== undefined)
      cb.failure_threshold = updates.failureThreshold;
    if (updates.timeoutSeconds !== undefined) cb.timeout_seconds = updates.timeoutSeconds;
    if (updates.resetTimeoutSeconds !== undefined)
      cb.reset_timeout_seconds = updates.resetTimeoutSeconds;
    if (updates.enabled !== undefined) cb.enabled = updates.enabled;
    if (updates.methods !== undefined) cb.methods = updates.methods;
    if (updates.paths !== undefined) cb.paths = updates.paths;

    const saved = await this.cbRepo.save(cb);
    this.circuitBreakers.set(name, saved);

    return saved;
  }

  async delete(name: string): Promise<void> {
    const deleted = await this.cbRepo.delete({ name });
    if (deleted.affected === 0) {
      throw new BadRequestException('Circuit breaker not found');
    }

    this.circuitBreakers.delete(name);
    this.logger.log(`Circuit breaker deleted: ${name}`);
  }

  // ============================================================
  // CIRCUIT BREAKER STATE MANAGEMENT
  // ============================================================

  async recordSuccess(name: string): Promise<void> {
    const cb = this.circuitBreakers.get(name);
    if (!cb) return;

    cb.total_requests = (cb.total_requests || 0) + 1;
    await this.updateCircuitState(cb);
    await this.logEvent({
      name,
      event_type: 'success',
      message: 'Request succeeded',
    });
  }

  async recordFailure(
    name: string,
    options: {
      status_code?: number;
      path?: string;
      method?: string;
      message?: string;
    } = {},
  ): Promise<void> {
    const cb = this.circuitBreakers.get(name);
    if (!cb) return;

    cb.total_requests = (cb.total_requests || 0) + 1;
    cb.failure_count = (cb.failure_count || 0) + 1;
    cb.last_failure_at = new Date();

    await this.updateCircuitState(cb);
    await this.logEvent({
      name,
      event_type: 'failure',
      message: options.message || 'Request failed',
      status_code: options.status_code,
      path: options.path,
      method: options.method,
    });

    this.logger.warn(
      `Circuit breaker ${name} failure recorded. Count: ${cb.failure_count}/${cb.failure_threshold}`,
    );
  }

  async reset(name: string): Promise<void> {
    const cb = this.circuitBreakers.get(name);
    if (!cb) return;

    cb.state = CircuitBreakerState.CLOSED;
    cb.failure_count = 0;
    cb.opened_at = null;

    await this.cbRepo.save(cb);
    await this.logEvent({
      name,
      event_type: 'reset',
      message: 'Circuit breaker reset manually',
    });

    this.logger.log(`Circuit breaker ${name} reset`);
  }

  async attemptHalfOpen(name: string): Promise<boolean> {
    const cb = this.circuitBreakers.get(name);
    if (!cb) return false;

    if (cb.state !== CircuitBreakerState.OPEN) return false;

    const now = Date.now();
    const resetTimeoutMs = (cb.reset_timeout_seconds || 30) * 1000;

    if (now - (cb.opened_at?.getTime() || 0) < resetTimeoutMs) {
      return false;
    }

    cb.state = CircuitBreakerState.HALF_OPEN;
    cb.last_half_open_attempt = new Date();
    await this.cbRepo.save(cb);

    await this.logEvent({
      name,
      event_type: 'half_open_attempt',
      message: 'Attempting to close circuit breaker',
    });

    return true;
  }

  private async updateCircuitState(cb: CircuitBreaker): Promise<void> {
    if (!cb.enabled) {
      cb.state = CircuitBreakerState.CLOSED;
      cb.failure_count = 0;
      return;
    }

    const threshold = cb.failure_threshold || 5;
    const failurePercentage = cb.failure_percentage || 0;
    const thresholdType = cb.threshold_type || 'count';

    const shouldOpen =
      thresholdType === 'count'
        ? (cb.failure_count || 0) >= threshold
        : ((cb.failure_rate || 0) * 100) >= failurePercentage;

    if (shouldOpen && cb.state !== CircuitBreakerState.OPEN) {
      cb.state = CircuitBreakerState.OPEN;
      cb.opened_at = new Date();

      this.logger.error(
        `Circuit breaker ${cb.name} OPENED. Threshold: ${threshold}`,
      );
    }

    await this.cbRepo.save(cb);
  }

  // ============================================================
  // EVENT LOGGING
  // ============================================================

  private async logEvent(event: CircuitBreakerEventDto): Promise<void> {
    // Add to buffer for quick access
    this.eventBuffer.push({
      id: '',
      circuit_breaker_name: event.name,
      event_type: event.event_type,
      message: event.message,
      status_code: event.status_code || null,
      path: event.path || null,
      method: event.method || null,
      metadata: { related_request_id: '' },
      related_request_id: null,
      created_at: new Date(),
    } as any);

    // Keep buffer size limited
    if (this.eventBuffer.length > 1000) {
      this.eventBuffer.splice(0, 500);
    }

    // Persist to database
    const eventEntity = this.eventRepo.create(event as any);
    await this.eventRepo.save(eventEntity);

    // Clean up old events
    await this.eventRepo.delete({
      created_at: In([new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)]),
    });
  }

  // ============================================================
  // STATUS & METRICS
  // ============================================================

  async getStatus(name: string): Promise<CircuitBreakerStatusDto | null> {
    const cb = await this.get(name);
    if (!cb) return null;

    const totalRequests = cb.total_requests || 0;
    const failureRate =
      totalRequests > 0 ? (cb.failure_count || 0) / totalRequests : 0;

    return {
      name: cb.name,
      state: cb.state as CircuitBreakerState,
      failure_count: cb.failure_count || 0,
      total_requests: totalRequests,
      failure_rate: failureRate,
      last_failure_at: cb.last_failure_at?.toISOString() || null,
      opened_at: cb.opened_at?.toISOString() || null,
      last_half_open_attempt: cb.last_half_open_attempt?.toISOString() || null,
    };
  }

  async getEvents(
    name: string,
    limit: number = 100,
  ): Promise<CircuitBreakerEvent[]> {
    // Check buffer first for recent events
    const buffered = this.eventBuffer
      .filter((e) => e.circuit_breaker_name === name)
      .slice(-limit);

    if (buffered.length > 0) {
      return buffered;
    }

    return this.eventRepo.find({
      where: { circuit_breaker_name: name },
      order: { created_at: 'DESC' },
      take: limit,
    });
  }

  async getMetrics(
    organizationId: string,
    daysBack: number = 7,
  ): Promise<{
    total_circuit_breakers: number;
    open_count: number;
    half_open_count: number;
    closed_count: number;
  }> {
    const since = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000);

    const allCbs = await this.cbRepo.find();

    return {
      total_circuit_breakers: allCbs.length,
      open_count: allCbs.filter((cb) => cb.state === 'open').length,
      half_open_count: allCbs.filter((cb) => cb.state === 'half_open').length,
      closed_count: allCbs.filter(
        (cb) => cb.state === 'closed' || cb.state === 'open',
      ).length,
    };
  }
}

// Re-export the DTO type
export type CircuitBreakerStatusDto = {
  name: string;
  state: CircuitBreakerState;
  failure_count: number;
  total_requests: number;
  failure_rate: number;
  last_failure_at: string | null;
  opened_at: string | null;
  last_half_open_attempt: string | null;
};