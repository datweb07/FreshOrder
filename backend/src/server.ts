import 'dotenv/config';
import { getEnv } from './config/env';
import { buildApp } from './app';

async function start() {
  const env = getEnv();
  const app = await buildApp();

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, 'Shutting down FreshOrder API gracefully...');
    await app.close();
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));

  try {
    // Pre-warm PostgreSQL TLS pool connection at startup so first login meets AT-01 < 1.5s (BUG-005)
    await app.dbPool.query('SELECT 1');
    await app.listen({ port: env.PORT, host: env.HOST });
    app.log.info(`FreshOrder API listening on http://${env.HOST}:${env.PORT}`);
    app.log.info(`Swagger UI available at http://${env.HOST}:${env.PORT}/docs`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

void start();
