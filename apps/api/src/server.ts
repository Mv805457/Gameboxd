import { createApp } from './app';
import { config } from './config';
import { db } from './db';
import { createMailer } from './mailer';
import pino from 'pino';
import { createServer } from 'node:http';
import { attachRealtime } from './realtime/socket';
import { createCache } from './cache';

const logger = pino();
const cache = createCache(config.REDIS_URL);
const server = createServer(createApp(db, createMailer(), undefined, cache));
const realtime = attachRealtime(server, db);
server.listen(config.PORT, config.HOST, () => {
  logger.info({ port: config.PORT, host: config.HOST }, 'GameLog API listening');
});

let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  setTimeout(() => process.exit(1), 10_000).unref();
  try {
    await realtime.close();
    await cache.close();
    await db.$disconnect();
    process.exit(0);
  } catch (error) {
    logger.error({ err: error }, 'Shutdown failed');
    process.exit(1);
  }
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
