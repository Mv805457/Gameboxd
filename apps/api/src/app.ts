import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import pinoHttp from 'pino-http';
import type { PrismaClient } from '@prisma/client';
import { authRoutes } from './auth/routes';
import type { OAuthClient } from './auth/oauth';
import { config } from './config';
import { AppError, errorHandler } from './errors';
import type { Mailer } from './mailer';
import { requireAuth, requireRole } from './security';
import { createRawgProvider, type GameProvider } from './games/provider';
import { gameRoutes } from './games/routes';
import { libraryRoutes } from './library/routes';
import { analyticsRoutes } from './analytics/routes';
import { commentRoutes, reviewRoutes } from './reviews/routes';
import swaggerUi from 'swagger-ui-express';
import { openapi } from './openapi';
import { createFixtureProvider } from './games/fixture';
import { socialRoutes, userRoutes } from './social/routes';
import { notificationRoutes } from './notifications/routes';
import { recommendationRoutes } from './recommendations/routes';
import { feedRoutes } from './social/feed';
import { moderationRoutes, reportRoutes } from './moderation/routes';
import { collectionRoutes, userCollectionRoutes } from './collections/routes';
import { searchRoutes } from './search/routes';
import { journalRoutes } from './journal/routes';
import type { CacheStore } from './cache';
import type { UploadStorage } from './storage';

export type AppOptions = {
  oauth?: OAuthClient;
  storage?: UploadStorage;
};

export function createApp(
  db: PrismaClient,
  mailer: Mailer,
  provider: GameProvider = config.TEST_CATALOG === 'true'
    ? createFixtureProvider()
    : createRawgProvider(),
  cache?: CacheStore,
  options: AppOptions = {},
) {
  const app = express();
  app.disable('x-powered-by');
  app.use(
    pinoHttp({
      level: config.NODE_ENV === 'test' ? 'silent' : 'info',
      genReqId: () => randomUUID(),
      redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers.set-cookie'],
    }),
  );
  app.use((req, res, next) => {
    res.setHeader('X-Request-Id', String(req.id));
    next();
  });
  app.use(helmet());
  app.use((req, _res, next) => {
    const origin = req.get('origin');
    if (origin && origin !== config.WEB_ORIGIN)
      return next(new AppError(403, 'ORIGIN_FORBIDDEN', 'Origin is not allowed.'));
    next();
  });
  app.use(
    cors({
      origin: config.WEB_ORIGIN,
      credentials: true,
      allowedHeaders: ['Content-Type', 'Authorization', 'X-GameLog-Request'],
    }),
  );
  app.use(express.json({ limit: '32kb' }));
  app.use(cookieParser());
  app.use('/api/v1', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.get('X-GameLog-Request') !== '1') {
      return next(new AppError(403, 'CSRF_CHECK_FAILED', 'Request could not be verified.'));
    }
    next();
  });
  app.get('/api/v1/health', (_req, res) => res.json({ data: { status: 'ok' } }));
  app.get('/api/v1/openapi.json', (_req, res) => res.json(openapi));
  app.use(
    '/api/v1/docs',
    helmet.contentSecurityPolicy({
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
      },
    }),
    swaggerUi.serve,
    swaggerUi.setup(openapi, { swaggerOptions: { withCredentials: true } }),
  );
  app.get('/api/v1/ready', async (_req, res) => {
    try {
      await db.$queryRaw`SELECT 1`;
    } catch {
      throw new AppError(503, 'DATABASE_UNAVAILABLE', 'Database is unavailable.');
    }
    const redis = cache ? await cache.ping() : 'disabled';
    let worker = 'disabled';
    if (config.WORKER_ENABLED === 'true' && cache) {
      const beat = await cache.get<{ at: number }>('gamelog:worker:heartbeat');
      worker = beat && Date.now() - beat.at < 60_000 ? 'connected' : 'unavailable';
    }
    res.json({ data: { status: 'ready', database: 'connected', redis, worker } });
  });
  app.use(
    '/api/v1/uploads',
    express.static(resolve(config.UPLOAD_DIR), {
      dotfiles: 'deny',
      index: false,
      fallthrough: true,
      maxAge: '7d',
    }),
  );
  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: config.NODE_ENV === 'test' ? 10_000 : 600,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
  });
  app.use('/api/v1', (req, res, next) => {
    if (req.path === '/health' || req.path === '/ready') {
      next();
      return;
    }
    apiLimiter(req, res, next);
  });
  app.use(
    '/api/v1/auth',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: config.NODE_ENV === 'test' ? 1000 : 60,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
    }),
    authRoutes(db, mailer, { oauth: options.oauth }),
  );
  app.use('/api/v1/games', gameRoutes(provider, cache));
  app.use('/api/v1/search', searchRoutes(db));
  app.use('/api/v1/journal', journalRoutes(db));
  app.use('/api/v1/library', libraryRoutes(db, provider));
  app.use('/api/v1/analytics', analyticsRoutes(db));
  app.use('/api/v1/reviews', reviewRoutes(db, provider));
  app.use('/api/v1/comments', commentRoutes(db));
  app.use('/api/v1/users', userRoutes(db, { storage: options.storage }));
  app.use('/api/v1/users', userCollectionRoutes(db));
  app.use('/api/v1/collections', collectionRoutes(db, provider));
  app.use('/api/v1/social', socialRoutes(db));
  app.use('/api/v1/notifications', notificationRoutes(db));
  app.use('/api/v1/recommendations', recommendationRoutes(db, provider));
  app.use('/api/v1/feed', feedRoutes(db));
  app.use('/api/v1/reports', reportRoutes(db));
  app.get('/api/v1/admin/overview', requireAuth(db), requireRole('ADMIN'), async (_req, res) => {
    const [users, games, reviews] = await Promise.all([
      db.user.count(),
      db.game.count(),
      db.review.count(),
    ]);
    res.json({ data: { users, games, reviews } });
  });
  app.get('/api/v1/admin/jobs', requireAuth(db), requireRole('ADMIN'), async (_req, res) => {
    const runs = await db.jobRun.findMany({
      orderBy: { startedAt: 'desc' },
      take: 50,
    });
    res.json({ data: runs });
  });
  app.use('/api/v1/admin', moderationRoutes(db));
  app.use((_req, _res, next) =>
    next(new AppError(404, 'NOT_FOUND', 'This resource was not found.')),
  );
  app.use(errorHandler);
  return app;
}
