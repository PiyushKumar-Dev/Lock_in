import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { pinoHttp } from 'pino-http';
import { randomUUID } from 'node:crypto';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { sanitize } from './middleware/sanitize.js';
import { apiLimiter, authLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { MOUNTS } from './routes.js';
import { healthRouter } from './modules/health/router.js';
import { openApiDocument } from './openapi/document.js';

export function createApp() {
  const cfg = env();
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', cfg.TRUST_PROXY);
  app.set('query parser', 'simple'); // ?a[b]=c stays a string, never an object

  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const id = (req.headers['x-request-id'] as string) || randomUUID();
        res.setHeader('x-request-id', id);
        return id;
      },
      autoLogging: { ignore: (req) => req.url === '/health' },
    }),
  );
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, cb) => cb(null, !origin || cfg.appOrigins.includes(origin)),
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      maxAge: 600,
    }),
  );
  // An old-tracker backup can be a few MB; everything else stays small. (The first parser to run wins.)
  app.use('/api/v1/import', express.json({ limit: '8mb' }));
  app.use(express.json({ limit: '200kb' }));
  app.use(cookieParser());
  app.use(sanitize);

  app.use('/health', healthRouter());

  const v1 = express.Router();
  v1.use(apiLimiter({ max: cfg.API_RATE_LIMIT_MAX, windowMin: cfg.API_RATE_LIMIT_WINDOW_MIN }));

  // Routes that check a password, send email or do heavy work share a strict per-IP counter.
  const limiter = authLimiter({ max: cfg.AUTH_RATE_LIMIT_MAX, windowMin: cfg.AUTH_RATE_LIMIT_WINDOW_MIN });
  for (const path of [
    '/auth/signup',
    '/auth/login',
    '/auth/forgot-password',
    '/auth/reset-password',
    '/auth/verify-email',
    '/auth/resend-verification',
    '/auth/change-password',
    '/account',
    '/import',
  ]) {
    v1.use(path, limiter);
  }
  for (const [prefix, router] of MOUNTS) v1.use(prefix, router());
  app.use('/api/v1', v1);

  // API reference. Off in production unless API_DOCS=true (it maps every route for anyone curious).
  if (cfg.apiDocs) {
    // Swagger UI needs inline scripts/styles, so relax CSP for /api/docs only.
    app.use(
      '/api/docs',
      helmet({ contentSecurityPolicy: false }),
      swaggerUi.serve,
      swaggerUi.setup(openApiDocument(), { customSiteTitle: 'Lock-in API' }),
    );
    app.get('/api/openapi.json', (_req, res) => {
      res.json(openApiDocument());
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
