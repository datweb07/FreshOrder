import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import { Pool } from 'pg';

const port = Number(process.env.PORT ?? 4000);
const host = process.env.HOST ?? '0.0.0.0';
const frontendUrl = process.env.FRONTEND_URL ?? 'http://localhost:5173';

const pool = process.env.DATABASE_URL
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
      max: 10,
    })
  : null;

async function buildServer() {
  const app = Fastify({
    logger: {
      level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
    },
  });

  await app.register(helmet);
  await app.register(cors, {
    origin: frontendUrl,
    credentials: true,
  });

  // NFR-03: Health check endpoint (Render & keep-alive ping)
  app.get('/health', async (_request, reply) => {
    let databaseStatus: 'ok' | 'unconfigured' | 'error' = 'unconfigured';

    if (pool) {
      try {
        await pool.query('SELECT 1');
        databaseStatus = 'ok';
      } catch (err) {
        app.log.error({ err }, 'Database health check failed');
        databaseStatus = 'error';
      }
    }

    const statusCode = databaseStatus === 'error' ? 503 : 200;
    return reply.code(statusCode).send({
      status: statusCode === 200 ? 'ok' : 'degraded',
      service: 'freshorder-api',
      database: databaseStatus,
      timestamp: new Date().toISOString(),
    });
  });

  app.addHook('onClose', async () => {
    if (pool) {
      await pool.end();
    }
  });

  return app;
}

async function start() {
  const app = await buildServer();
  try {
    await app.listen({ port, host });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

void start();
