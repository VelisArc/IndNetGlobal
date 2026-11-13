// Load `.env` before any other module is evaluated. app.config/database.config
// are module-level constants, so without this the values are frozen to their
// defaults before ConfigModule has a chance to read the file.
import 'dotenv/config';

import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './filters/all-exceptions.filter';
import { EmailService } from './auth/services/email.service';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import * as express from 'express';
import { resolve } from 'path';
import { randomUUID } from 'crypto';
import helmet from 'helmet';
import compression from 'compression';
import { appConfig } from './config/app.config';
import { assertProductionConfiguration } from './config/production-policy';
import { RuntimeReadinessService } from './observability/runtime-readiness.service';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  assertProductionConfiguration(process.env);

  if (appConfig.maintenanceMode) {
    logger.warn('==================================================');
    logger.warn('  MAINTENANCE MODE IS ENABLED');
    logger.warn('  All API requests will return 503');
    logger.warn('==================================================');
  }

  // JWT_SECRET and JWT_REFRESH_SECRET are always required in any deployed mode.
  // A missing secret in production would silently fall back to an empty string
  // and allow any attacker to mint valid JWTs, so they are required at boot
  // time regardless of NODE_ENV.
  const requiredKeys: string[] = ['JWT_SECRET', 'JWT_REFRESH_SECRET'];
  const optionalKeys: string[] = [
    'RESEND_API_KEY',
    'SMTP_HOST',
    'SMTP_USER',
    'SMTP_PASS',
    'AWS_ACCESS_KEY_ID',
    'AWS_SECRET_ACCESS_KEY',
    'REDIS_URL',
    'ELASTICSEARCH_URL',
  ];

  for (const key of requiredKeys) {
    if (!process.env[key]) {
      throw new Error(
        `FATAL: Required environment variable "${key}" is not set.`,
      );
    }
  }

  for (const key of optionalKeys) {
    if (!process.env[key]) {
      logger.warn(
        `[config] Optional environment variable "${key}" is not set. Using default or empty value.`,
      );
    }
  }

  logger.log(`[config] App started in "${appConfig.nodeEnv}" mode`);
  logger.log(`[config] Port: ${appConfig.port}`);
  logger.log(
    `[config] Password: minLength=${appConfig.passwordMinLength}, requireSpecial=${appConfig.passwordRequireSpecialChars}`,
  );
  logger.log(
    `[config] OTP: length=${appConfig.otpLength}, expiry=${appConfig.otpExpiryMinutes}m`,
  );
  logger.log(
    `[config] Sessions: expiry=${appConfig.sessionExpiryHours}h, maxPerUser=${appConfig.maxSessionsPerUser}`,
  );
  logger.log(
    `[config] Upload: mimeTypes=${appConfig.uploadAllowedMimeTypes.join(',')}, maxFiles=${appConfig.uploadMaxFiles}`,
  );
  logger.log(
    `[config] Pagination: default=${appConfig.defaultPageSize}, max=${appConfig.maxPageSize}`,
  );
  logger.log(`[config] Cache TTL: ${appConfig.cacheTtlSeconds}s`);
  logger.log(
    `[config] Rate Limit: window=${appConfig.rateLimitWindowMs}ms, max=${appConfig.rateLimitMaxRequests}`,
  );
  logger.log(`[config] Trust proxy hops: ${appConfig.trustProxyHops}`);

  // Register the body parsers explicitly below. Nest enables its own parsers
  // by default; on Express 5 they leave `req.body` undefined when a request
  // carries no body, which made destructuring handlers crash with a 500.
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  app.enableShutdownHooks();
  const runtime = app.get(RuntimeReadinessService);
  app.use((req: any, res: any, next: () => void) => {
    // Authenticated and private API responses must never enter shared caches.
    if (
      req.headers.authorization ||
      req.headers['x-api-key'] ||
      /^\/api\/v1\/(?:private|auth|admin)(?:\/|$)/.test(req.path)
    ) {
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Pragma', 'no-cache');
    }
    if (
      runtime.draining &&
      !['/health', '/healthz', '/api/v1/health', '/api/v1/healthz'].includes(
        req.path,
      )
    ) {
      res.setHeader('Retry-After', '5');
      return res
        .status(503)
        .json({ statusCode: 503, message: 'Service is restarting' });
    }
    next();
  });

  // Correlation id for logs and error payloads. Correlate every request
  // across logs, error payloads and downstream services. Reuse an upstream
  // proxy id when it is present (Render/Cloudflare), but cap its length.
  app.use((req: any, res: any, next: () => void) => {
    const incoming = req.headers['x-request-id'];
    const requestId =
      typeof incoming === 'string' && /^[A-Za-z0-9._:-]{1,128}$/.test(incoming)
        ? incoming
        : randomUUID();
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    next();
  });

  // Express parses repeated keys (`?q=a&q=b`) and bracket syntax into arrays
  // and objects, which crashed string filters with `.trim is not a function`.
  // Every endpoint here expects scalar query values, so flatten them once and
  // shadow the prototype getter with a writable own property.
  app.use((req: any, _res: any, next: () => void) => {
    const parsed = req.query;
    if (parsed && typeof parsed === 'object') {
      const normalized: Record<string, string> = {};
      for (const [key, value] of Object.entries(parsed)) {
        if (Array.isArray(value)) {
          normalized[key] = String(value[0] ?? '');
        } else if (value !== null && typeof value === 'object') {
          normalized[key] = '';
        } else if (
          typeof value === 'string' ||
          typeof value === 'number' ||
          typeof value === 'boolean'
        ) {
          normalized[key] = String(value);
        } else {
          normalized[key] = '';
        }
      }
      Object.defineProperty(req, 'query', {
        value: normalized,
        writable: true,
        configurable: true,
        enumerable: true,
      });
    }
    next();
  });

  app
    .getHttpAdapter()
    .getInstance()
    .set('trust proxy', appConfig.trustProxyHops);

  app.use(compression());
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    }),
  );
  app.use(
    '/api/v1/webhooks/razorpay',
    express.raw({
      type: 'application/json',
      limit: process.env.WEBHOOK_BODY_LIMIT || '512kb',
    }),
  );
  app.use(express.json({ limit: process.env.JSON_BODY_LIMIT || '1mb' }));
  app.use(
    express.urlencoded({
      extended: true,
      limit: process.env.FORM_BODY_LIMIT || '1mb',
    }),
  );

  // Express 5 leaves `req.body` undefined when a request carries no parsable
  // body (for example a POST with no Content-Type). Handlers read properties
  // off the body directly, so every such request used to crash with a 500
  // TypeError instead of a validation error. Normalise the body to an empty
  // object; DTO validation then answers 400 with a useful message.
  app.use((req: any, _res: any, next: () => void) => {
    if (req.body === undefined) req.body = {};
    next();
  });

  // Body-parser failures happen in the Express layer, before Nest's exception
  // filter. Answer them with the same JSON envelope and never echo the raw
  // parser message (it can include a fragment of the request payload).
  app.use((err: any, req: any, res: any, next: (error?: any) => void) => {
    if (!err) return next();
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({
        statusCode: 400,
        error: 'Bad Request',
        message: 'Malformed request body',
        timestamp: new Date().toISOString(),
        path: String(req.originalUrl || req.url || '').split('?')[0],
        method: req.method,
        requestId: req.requestId,
      });
    }
    if (err.type === 'entity.too.large') {
      return res.status(413).json({
        statusCode: 413,
        error: 'Payload Too Large',
        message: 'Request body is too large',
        timestamp: new Date().toISOString(),
        path: String(req.originalUrl || req.url || '').split('?')[0],
        method: req.method,
        requestId: req.requestId,
      });
    }
    return next(err);
  });

  // Company document files are tenant-private. They are only reachable through
  // the authenticated `GET /private/documents/:id/download` endpoint, never by
  // guessing a public URL under `/uploads`.
  app.use('/uploads/documents', (_req, res) => {
    res.status(404).json({
      statusCode: 404,
      message: 'Document access requires authentication',
    });
  });

  // Chat attachments are tenant-private too: the membership-checked
  // `GET /private/chat/messages/:id/attachments/:index/download` endpoint is
  // the only supported path. Public static serving leaked attachments to
  // anyone holding a URL (removed participants, forwarded links, logs).
  app.use('/uploads/chat', (_req, res) => {
    res.status(404).json({
      statusCode: 404,
      message: 'Chat attachment access requires authentication',
    });
  });

  app.use(
    '/uploads',
    express.static(resolve(process.cwd(), appConfig.uploadDir), {
      dotfiles: 'deny',
      index: false,
      setHeaders: (res, filePath) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        // Images may render inline (chat previews); every other stored file is
        // forced to download so HTML/SVG can never execute as a document on
        // the API origin.
        res.setHeader(
          'Content-Disposition',
          /\.(?:png|jpe?g|gif|webp)$/i.test(filePath) ? 'inline' : 'attachment',
        );
        res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
        res.setHeader('Cache-Control', 'public, max-age=86400');
      },
    }),
  );

  const envOrigins = appConfig.corsOrigins
    .map((origin) => origin.trim())
    .filter(Boolean);

  const defaultOrigins = [
    ...(process.env.NODE_ENV === 'production'
      ? []
      : ['http://localhost:3000', 'http://localhost:3001']),
    'https://indnetglobal.pages.dev',
    'https://indnet.in',
    'https://www.indnet.in',
    'https://indnetglobal.com',
    'https://www.indnetglobal.com',
  ];

  const corsOrigins = Array.from(new Set([...envOrigins, ...defaultOrigins]));

  app.enableCors({
    origin: corsOrigins,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'x-api-key',
      'x-org-id',
      'x-session-id',
      'x-razorpay-signature',
      'x-razorpay-event-id',
      'x-request-id',
      'x-metrics-token',
      'Accept',
      'Origin',
      'X-Requested-With',
    ],
    exposedHeaders: ['X-Request-Id', 'Retry-After', 'Content-Disposition'],
  });

  // MAINTENANCE_MODE and the live `maintenance_mode` feature flag are enforced
  // by the global MaintenanceGuard, which receives the flag service through
  // Nest DI. Do not register a hand-built middleware instance here: it cannot
  // see live flags and produced a second, inconsistent check.
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter());

  const port = process.env.PORT ?? 3001;

  // Swagger / OpenAPI documentation
  const swaggerConfig = new DocumentBuilder()
    .setTitle('IndNetGlobal B2B Platform API')
    .setDescription(
      'API documentation for the IndNetGlobal industrial sourcing and B2B commerce platform',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .addApiKey({ type: 'apiKey', in: 'header', name: 'x-api-key' }, 'x-api-key')
    .addTag('auth', 'Authentication endpoints')
    .addTag('iam', 'Identity and Access Management')
    .addTag('catalog', 'Product catalog')
    .addTag('procurement', 'Procurement, RFQs, and quotes')
    .addTag('geo', 'Geo-commerce and location services')
    .addTag('shipment', 'Shipment and logistics')
    .addTag('payment', 'Payments and invoicing')
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);
  logger.log(`Swagger UI: http://localhost:${port}/api/docs`);
  await app.listen(port);
  const server = app.getHttpServer();
  server.keepAliveTimeout = Number(
    process.env.HTTP_KEEP_ALIVE_TIMEOUT_MS || 65000,
  );
  server.headersTimeout = Number(process.env.HTTP_HEADERS_TIMEOUT_MS || 66000);
  server.requestTimeout = Number(process.env.HTTP_REQUEST_TIMEOUT_MS || 300000);
  logger.log(`IndNetGlobal Backend running on http://localhost:${port}`);
  logger.log(`API Documentation: http://localhost:${port}/api/docs`);

  const emailService = app.get(EmailService);
  const cfg = emailService.getConfig();
  logger.log(
    `[boot] EmailService: configured=${cfg.configured} host=${cfg.host} port=${cfg.port} user=${cfg.user} from=${cfg.from} templates=${cfg.templateCount}`,
  );
  emailService
    .verifyConnection()
    .then((res) =>
      logger.log(
        `[boot] SMTP verify() result: ${res.ok ? 'OK' : 'FAILED'} ${
          res.error ? '- ' + res.error : ''
        }`,
      ),
    )
    .catch((err) => logger.error(`[boot] SMTP verify() threw: ${err.message}`));
}

bootstrap();
