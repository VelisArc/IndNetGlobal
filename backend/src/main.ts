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
import { MaintenanceMiddleware } from './middleware/maintenance.middleware';

async function bootstrap() {
  const logger = new Logger('Bootstrap');

  if (appConfig.maintenanceMode) {
    logger.warn('==================================================');
    logger.warn('  MAINTENANCE MODE IS ENABLED');
    logger.warn('  All API requests will return 503');
    logger.warn('==================================================');
  }

  const requiredKeys: string[] = [];
  const optionalKeys: string[] = [
    'JWT_SECRET',
    'JWT_REFRESH_SECRET',
    'RESEND_API_KEY',
    'SMTP_HOST',
    'SMTP_USER',
    'SMTP_PASS',
    'TWILIO_SID',
    'TWILIO_TOKEN',
    'AWS_ACCESS_KEY_ID',
    'AWS_SECRET_ACCESS_KEY',
    'REDIS_URL',
    'ELASTICSEARCH_URL',
  ];

  if (appConfig.nodeEnv === 'production') {
    requiredKeys.push('JWT_SECRET', 'JWT_REFRESH_SECRET');
  }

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

  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();

  // Correlation id for logs and error payloads. Correlate every request
  // across logs, error payloads and downstream services. Reuse an upstream
  // proxy id when it is present (Render/Cloudflare), but cap its length.
  app.use((req: any, res: any, next: () => void) => {
    const incoming = req.headers['x-request-id'];
    const requestId =
      typeof incoming === 'string' && incoming.trim().length > 0
        ? incoming.trim().slice(0, 128)
        : randomUUID();
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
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

  // Company document files are tenant-private. They are only reachable through
  // the authenticated `GET /private/documents/:id/download` endpoint, never by
  // guessing a public URL under `/uploads`.
  app.use('/uploads/documents', (_req, res) => {
    res.status(404).json({
      statusCode: 404,
      message: 'Document access requires authentication',
    });
  });

  app.use(
    '/uploads',
    express.static(resolve(process.cwd(), appConfig.uploadDir), {
      dotfiles: 'deny',
      index: false,
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        // Force downloads for direct navigation so stored HTML/SVG can never
        // execute as a document on the API origin. <img> rendering is
        // unaffected.
        res.setHeader('Content-Disposition', 'attachment');
        res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
        res.setHeader('Cache-Control', 'public, max-age=86400');
      },
    }),
  );

  const envOrigins = appConfig.corsOrigins
    .map((origin) => origin.trim())
    .filter(Boolean);

  const defaultOrigins = [
    'http://localhost:3000',
    'http://localhost:3001',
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
    ],
  });

  // MAINTENANCE_MODE was previously only logged at boot: register the
  // middleware so the flag actually pauses the API while keeping probes open.
  const maintenance = new MaintenanceMiddleware();
  app.use((req: any, res: any, next: () => void) =>
    maintenance.use(req, res, next),
  );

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
