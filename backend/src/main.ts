import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './filters/all-exceptions.filter';
import { EmailService } from './auth/services/email.service';
import * as express from 'express';
import { join } from 'path';
import helmet from 'helmet';
import compression from 'compression';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();

  app.getHttpAdapter().getInstance().set('trust proxy', 1);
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

  app.use(
    '/uploads',
    express.static(join(process.cwd(), 'uploads'), {
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=86400');
      },
    }),
  );

  const envOrigins = (
    process.env.CORS_ORIGINS ||
    process.env.CORS_ORIGIN ||
    process.env.FRONTEND_URL ||
    ''
  )
    .split(',')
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
      'x-org-id',
      'x-session-id',
      'x-razorpay-signature',
      'x-razorpay-event-id',
    ],
  });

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
  await app.listen(port);
  const server = app.getHttpServer();
  server.keepAliveTimeout = Number(
    process.env.HTTP_KEEP_ALIVE_TIMEOUT_MS || 65000,
  );
  server.headersTimeout = Number(process.env.HTTP_HEADERS_TIMEOUT_MS || 66000);
  server.requestTimeout = Number(process.env.HTTP_REQUEST_TIMEOUT_MS || 300000);
  logger.log(`IndNetGlobal Backend running on http://localhost:${port}`);
  logger.log(`API Documentation: http://localhost:${port}/api/v1`);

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
