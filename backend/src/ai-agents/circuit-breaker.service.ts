import { Injectable } from '@nestjs/common';

type BreakerState = 'closed' | 'open' | 'half-open';

interface BreakerRecord {
  state: BreakerState;
  failures: number;
  openedAt?: number;
  successesInHalfOpen: number;
}

@Injectable()
export class CircuitBreakerService {
  private readonly breakers = new Map<string, BreakerRecord>();
  private readonly failureThreshold = 5;
  private readonly resetAfterMs = 30_000;
  private readonly halfOpenSuccessThreshold = 2;

  getCircuitBreaker(key: string): { isOpen: () => boolean; state: () => BreakerState } {
    return {
      isOpen: () => this.isOpen(key),
      state: () => this.state(key),
    };
  }

  isOpen(key: string): boolean {
    const breaker = this.getOrCreate(key);
    if (breaker.state === 'open' && Date.now() - (breaker.openedAt ?? 0) >= this.resetAfterMs) {
      breaker.state = 'half-open';
      breaker.successesInHalfOpen = 0;
    }
    return breaker.state === 'open';
  }

  state(key: string): BreakerState {
    this.isOpen(key);
    return this.getOrCreate(key).state;
  }

  recordFailure(key: string): void {
    const breaker = this.getOrCreate(key);
    breaker.failures += 1;
    if (breaker.state === 'half-open' || breaker.failures >= this.failureThreshold) {
      breaker.state = 'open';
      breaker.openedAt = Date.now();
      breaker.successesInHalfOpen = 0;
    }
  }

  recordSuccess(key: string): void {
    const breaker = this.getOrCreate(key);
    if (breaker.state === 'half-open') {
      breaker.successesInHalfOpen += 1;
      if (breaker.successesInHalfOpen >= this.halfOpenSuccessThreshold) {
        breaker.state = 'closed';
        breaker.failures = 0;
        breaker.openedAt = undefined;
      }
      return;
    }
    if (breaker.state === 'closed') breaker.failures = 0;
  }

  reset(key: string): void {
    this.breakers.delete(key);
  }

  private getOrCreate(key: string): BreakerRecord {
    let breaker = this.breakers.get(key);
    if (!breaker) {
      breaker = { state: 'closed', failures: 0, successesInHalfOpen: 0 };
      this.breakers.set(key, breaker);
    }
    return breaker;
  }
}
