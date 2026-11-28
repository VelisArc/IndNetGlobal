import { Injectable } from '@nestjs/common';

interface RateWindow {
  startedAt: number;
  count: number;
}

@Injectable()
export class RateLimiterService {
  private readonly windows = new Map<string, RateWindow>();
  private readonly maxRequestsPerMinute = 60;
  private readonly windowMs = 60_000;

  async checkLimit(toolId: string, callerId: string): Promise<{ allowed: boolean; remaining: number; resetAt: Date }> {
    const now = Date.now();
    const key = `${toolId}:${callerId}`;
    let window = this.windows.get(key);
    if (!window || now - window.startedAt >= this.windowMs) {
      window = { startedAt: now, count: 0 };
      this.windows.set(key, window);
    }

    const allowed = window.count < this.maxRequestsPerMinute;
    if (allowed) window.count += 1;
    return {
      allowed,
      remaining: Math.max(0, this.maxRequestsPerMinute - window.count),
      resetAt: new Date(window.startedAt + this.windowMs),
    };
  }

  reset(toolId: string, callerId: string): void {
    this.windows.delete(`${toolId}:${callerId}`);
  }
}
