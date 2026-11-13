import {
  BeforeApplicationShutdown,
  Injectable,
  OnModuleDestroy,
} from '@nestjs/common';
import { DataSource } from 'typeorm';

type DatabaseProbe = { ok: boolean; latency: number };

/** Bound health probing to one database request, even when the pool stalls. */
@Injectable()
export class RuntimeReadinessService
  implements OnModuleDestroy, BeforeApplicationShutdown
{
  draining = false;
  private pending?: Promise<DatabaseProbe>;
  private cached?: DatabaseProbe & { at: number };
  constructor(private readonly db: DataSource) {}

  onModuleDestroy() {
    this.draining = true;
  }

  async beforeApplicationShutdown(signal?: string) {
    this.draining = true;
    if (!signal) return;
    const delay = Number(
      process.env.SHUTDOWN_DRAIN_MS ??
        (process.env.NODE_ENV === 'production' ? 1500 : 0),
    );
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
  }

  async database(): Promise<DatabaseProbe> {
    if (this.draining) return { ok: false, latency: 0 };
    if (this.pending !== undefined) return this.pending;
    if (
      this.cached &&
      Date.now() - this.cached.at < (this.cached.ok ? 250 : 1000)
    )
      return this.cached;
    const started = Date.now();
    let timedOut = false;
    let timer: NodeJS.Timeout;
    // Keep pending until the underlying query settles. A timeout must not
    // enqueue another query on every probe while the original still waits.
    const query = Promise.resolve().then(() => this.db.query('SELECT 1'));
    this.pending = Promise.race([
      query.then(
        () => true,
        () => false,
      ),
      new Promise<boolean>((resolve) => {
        timer = setTimeout(() => {
          timedOut = true;
          resolve(false);
        }, 4000);
      }),
    ]).then((ok) => {
      const result = { ok, latency: Date.now() - started, at: Date.now() };
      this.cached = result;
      return result;
    });
    const result = this.pending;
    void query
      .then(
        () => undefined,
        () => undefined,
      )
      .then(() => {
        clearTimeout(timer);
        // Let the probe result publish first; also retain timeout failure until
        // the next cache window instead of reporting a late query as healthy.
        void result.then(() => {
          this.pending = undefined;
          if (timedOut && this.cached) this.cached.at = Date.now();
        });
      });
    return result;
  }
}
