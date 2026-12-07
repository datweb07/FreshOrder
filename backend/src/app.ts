import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import type { Pool } from 'pg';
import { getEnv } from './config/env';
import { closePool, getPool } from './db/pool';
import { registerAuthPlugin } from './plugins/auth';
import { registerErrorHandler } from './plugins/error-handler';
import { registerSwaggerPlugin } from './plugins/swagger';
import { registerAdminRoutes } from './modules/admin/routes';
import { registerAuthRoutes } from './modules/auth/routes';
import { registerCatalogRoutes } from './modules/catalog/routes';
import { registerDebtRoutes } from './modules/debt/routes';
import { registerInventoryRoutes } from './modules/inventory/routes';
import { registerOrderRoutes } from './modules/orders/routes';
import { registerPaymentRoutes } from './modules/payments/routes';

declare module 'fastify' {
  interface FastifyInstance {
    dbPool: Pool;
  }
}

export interface BuildAppOptions {
  pool?: Pool;
  logger?: boolean;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const env = getEnv();
  const isTest = env.NODE_ENV === 'test';
  const dbPool = options.pool ?? getPool();

  const app = Fastify({
    logger:
      options.logger === false || isTest
        ? false
        : {
            level: env.NODE_ENV === 'production' ? 'info' : 'debug',
          },
  });

  app.decorate('dbPool', dbPool);

  // Security & CORS (NFR-02): allow configured FRONTEND_URL origin(s) only
  const allowedOrigins = env.FRONTEND_URL.split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  await app.register(helmet, {
    contentSecurityPolicy: false, // Allow Swagger UI assets at /docs
  });

  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin) {
        cb(null, true);
        return;
      }
      if (allowedOrigins.includes(origin)) {
        cb(null, true);
        return;
      }
      // Cleanly disallow unlisted origins without raising a 500 server error (BUG-006)
      cb(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  await app.register(rateLimit, {
    global: true,
    max: isTest ? 5000 : 200,
    timeWindow: '1 minute',
  });

  await registerSwaggerPlugin(app);
  await registerAuthPlugin(app);
  registerErrorHandler(app);

  // NFR-03: Health check endpoint
  app.get(
    '/health',
    {
      schema: {
        tags: ['Health'],
        summary: 'Kiểm tra trạng thái dịch vụ API và kết nối PostgreSQL (NFR-03)',
      },
    },
    async (_request, reply) => {
      try {
        await app.dbPool.query('SELECT 1');
        return reply.code(200).send({
          status: 'ok',
          service: 'freshorder-api',
          database: 'ok',
          timestamp: new Date().toISOString(),
        });
      } catch (err) {
        app.log.error({ err }, 'Database health check failed');
        return reply.code(503).send({
          status: 'degraded',
          service: 'freshorder-api',
          database: 'error',
          timestamp: new Date().toISOString(),
        });
      }
    },
  );

  // Register domain modules
  await registerAuthRoutes(app);
  await registerCatalogRoutes(app);
  await registerOrderRoutes(app);
  await registerPaymentRoutes(app);
  await registerDebtRoutes(app);
  await registerInventoryRoutes(app);
  await registerAdminRoutes(app);

  // Only close the default shared pool on close if caller did not supply a custom pool
  if (!options.pool) {
    app.addHook('onClose', async () => {
      await closePool();
    });
  }

  return app;
}
