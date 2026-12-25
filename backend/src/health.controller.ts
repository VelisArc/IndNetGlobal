import * as crypto from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';
import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Post,
  ServiceUnavailableException,
  UnauthorizedException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from './auth/decorators/public.decorator';
import { verifyPassword } from './utils/hash.util';
import { RuntimeReadinessService } from './observability/runtime-readiness.service';

@Controller()
export class HealthController {
  /**
   * Build metadata is written by the deploy pipeline next to `dist/main.js`.
   * It is read once at boot so a deployed process reports the commit it was
   * actually built from instead of the development placeholder "local".
   */
  private readonly buildInfo: {
    version?: string;
    release?: string;
    commit?: string;
    built_at?: string;
  } = (() => {
    try {
      return JSON.parse(
        readFileSync(join(process.cwd(), 'build-info.json'), 'utf8'),
      );
    } catch {
      return {};
    }
  })();

  private readonly packageVersion: string = (() => {
    try {
      return JSON.parse(
        readFileSync(join(process.cwd(), 'package.json'), 'utf8'),
      ).version;
    } catch {
      return '0.0.0';
    }
  })();

  constructor(
    private readonly dataSource: DataSource,
    private readonly runtime: RuntimeReadinessService,
  ) {}

  private nonPlaceholder(value: string | undefined): string | undefined {
    const trimmed = String(value || '').trim();
    return trimmed && trimmed.toLowerCase() !== 'local' ? trimmed : undefined;
  }

  @Public()
  @SkipThrottle()
  @Header('Cache-Control', 'no-store')
  @Get(['healthz', 'health', 'api/v1/health', 'api/v1/healthz'])
  health() {
    const release = this.nonPlaceholder(process.env.RELEASE_VERSION);
    const version =
      this.buildInfo.version || release || this.packageVersion || '0.0.0';
    return {
      status: 'ok',
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      service: 'indnetglobal-backend',
      version,
      release:
        this.buildInfo.release || release || this.packageVersion || '0.0.0',
      commit:
        this.buildInfo.commit ||
        this.nonPlaceholder(process.env.GIT_COMMIT) ||
        this.nonPlaceholder(process.env.RENDER_GIT_COMMIT) ||
        null,
      built_at: this.buildInfo.built_at || null,
    };
  }

  @Public()
  @SkipThrottle()
  @Header('Cache-Control', 'no-store')
  @Get(['readyz', 'ready', 'api/v1/readyz', 'api/v1/ready'])
  async readiness() {
    if (this.runtime.draining)
      throw new ServiceUnavailableException('Service is restarting');
    const probe = await this.runtime.database();
    if (!probe.ok)
      throw new ServiceUnavailableException('Database is unavailable');
    const uploadsRequired = this.runtime.uploadsRequired();
    if (uploadsRequired && !(await this.runtime.uploads()).ok)
      throw new ServiceUnavailableException('Upload storage is unavailable');
    return {
      status: 'ready',
      database: 'ok',
      database_latency_ms: probe.latency,
      uploads: uploadsRequired ? 'ok' : 'not_checked',
      email_configured: Boolean(
        process.env.RESEND_API_KEY ||
        (process.env.SMTP_HOST &&
          process.env.SMTP_USER &&
          process.env.SMTP_PASS),
      ),
      redis_configured: Boolean(process.env.REDIS_URL),
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  @Public()
  @Post('api/v1/internal/auth-diagnostics')
  async authDiagnostics(
    @Headers('x-internal-api-key') apiKey: string | undefined,
    @Body() body: { email?: string; password?: string },
  ) {
    if (process.env.INTERNAL_DIAGNOSTICS_ENABLED !== 'true')
      throw new NotFoundException();
    const expectedKey = process.env.INTERNAL_API_KEY;
    const supplied = Buffer.from(typeof apiKey === 'string' ? apiKey : '');
    const expected = Buffer.from(expectedKey || '');
    if (
      !expectedKey ||
      !apiKey ||
      supplied.length !== expected.length ||
      !crypto.timingSafeEqual(supplied, expected)
    ) {
      throw new UnauthorizedException('Invalid internal API key');
    }

    const email =
      typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!email) {
      return { ok: false, reason: 'email_required' };
    }

    const rows = await this.dataSource.query(
      `
        SELECT
          u.id,
          u.email,
          u.status,
          u.email_verified,
          u.failed_login_attempts,
          u.locked_until,
          u.organization_id,
          u.role,
          u.created_at,
          u.updated_at,
          u.password_hash,
          o.name AS organization_name,
          o.status AS organization_status,
          o.type AS organization_type
        FROM iam_users u
        LEFT JOIN iam_organizations o ON o.id = u.organization_id
        WHERE lower(u.email) = lower($1)
        LIMIT 1
      `,
      [email],
    );

    const user = rows[0];
    if (!user) {
      return {
        ok: true,
        exists: false,
        reason: 'user_not_found_in_production_database',
      };
    }

    const sessionRows = await this.dataSource.query(
      `
        SELECT
          count(*) AS total,
          COALESCE(SUM(CASE WHEN is_active THEN 1 ELSE 0 END), 0) AS active,
          max(created_at) AS last_session_created,
          max(expires_at) AS max_expires_at
        FROM auth_sessions
        WHERE user_id = $1
      `,
      [user.id],
    );

    const passwordMatches =
      typeof body.password === 'string' && body.password.length > 0
        ? await verifyPassword(body.password, user.password_hash)
        : undefined;

    return {
      ok: true,
      exists: true,
      login_blocker:
        user.status !== 'active'
          ? 'user_not_active'
          : user.locked_until && new Date(user.locked_until) > new Date()
            ? 'account_locked'
            : passwordMatches === false
              ? 'password_mismatch'
              : null,
      password_matches: passwordMatches,
      user: {
        email: user.email,
        status: user.status,
        email_verified: user.email_verified,
        failed_login_attempts: user.failed_login_attempts,
        locked_until: user.locked_until,
        organization_id: user.organization_id,
        organization_name: user.organization_name,
        organization_status: user.organization_status,
        organization_type: user.organization_type,
        role: user.role,
        created_at: user.created_at,
        updated_at: user.updated_at,
        password_hash_type: String(user.password_hash || '').startsWith('$2')
          ? 'bcrypt'
          : 'legacy-sha256',
      },
      sessions: sessionRows[0] || {
        total: 0,
        active: 0,
        last_session_created: null,
        max_expires_at: null,
      },
    };
  }
}
