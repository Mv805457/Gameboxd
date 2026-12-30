import { createServer } from 'node:http';
import { Worker } from 'bullmq';
import IORedis from 'ioredis';
import pino from 'pino';
import { config } from './config';
import { db } from './db';
import { createMailer } from './mailer';
import { createRawgProvider } from './games/provider';
import { createFixtureProvider } from './games/fixture';
import { createJobProcessor } from './jobs/processors';
import { runTrackedJob } from './jobs/runner';
import {
  JOB_QUEUE,
  createJobQueue,
  redisConnectionOptions,
  registerSchedules,
} from './jobs/queues';

const logger = pino({ name: 'gamelog-worker' });
const heartbeatKey = 'gamelog:worker:heartbeat';

if (!config.REDIS_URL) {
  logger.fatal('REDIS_URL is required to run the background worker');
  process.exit(1);
}

const redisUrl = config.REDIS_URL;
const queue = createJobQueue(redisUrl);
const heartbeat = new IORedis(redisUrl, { maxRetriesPerRequest: 1, lazyConnect: true });
heartbeat.on('error', (error) =>
  logger.warn({ err: error.message }, 'Heartbeat Redis unavailable'),
);
void heartbeat.connect().catch(() => {});

const provider = config.TEST_CATALOG === 'true' ? createFixtureProvider() : createRawgProvider();
const processJob = createJobProcessor({ db, mailer: createMailer(), provider });

const worker = new Worker(
  JOB_QUEUE,
  async (job) => {
    const tracked = await runTrackedJob(
      db,
      job.name,
      {
        jobId: job.id ? `${job.name}:${job.id}:attempt-${job.attemptsMade}` : undefined,
        attempts: job.attemptsMade + 1,
      },
      () => processJob(job.name, (job.data ?? {}) as Record<string, unknown>),
    );
    if (tracked.skipped) logger.info({ jobId: job.id, name: job.name }, 'Duplicate job skipped');
    return tracked.skipped ? { skipped: true } : tracked.result;
  },
  {
    connection: redisConnectionOptions(redisUrl),
    concurrency: 2,
    lockDuration: 60_000,
  },
);

worker.on('completed', (job) => logger.info({ jobId: job.id, name: job.name }, 'Job completed'));
worker.on('failed', (job, error) =>
  logger.error({ jobId: job?.id, name: job?.name, err: error.message }, 'Job failed'),
);
worker.on('error', (error) => logger.error({ err: error.message }, 'Worker error'));

let lastHeartbeat = 0;
let lastRedisError = 0;
async function beat() {
  try {
    await heartbeat.set(
      heartbeatKey,
      JSON.stringify({ at: Date.now(), pid: process.pid }),
      'EX',
      30,
    );
    lastHeartbeat = Date.now();
  } catch {
    // Retry on the next tick; worker health goes unavailable if Redis is down.
    lastRedisError = Date.now();
  }
}
void beat();
const heartbeatTimer = setInterval(() => void beat(), 10_000);

let schedulesReady = false;
registerSchedules(queue)
  .then(() => {
    schedulesReady = true;
    logger.info('Scheduled jobs registered');
  })
  .catch((error) => logger.error({ err: error.message }, 'Could not register schedules'));

const healthPort = Number(process.env.WORKER_PORT ?? 3002);
const healthServer = createServer((req, res) => {
  if (req.url !== '/health') {
    res.writeHead(404).end();
    return;
  }
  const healthy = Date.now() - lastHeartbeat < 60_000 && Date.now() - lastRedisError > 15_000;
  res.writeHead(healthy ? 200 : 503, { 'Content-Type': 'application/json' });
  res.end(
    JSON.stringify({
      data: {
        status: healthy ? 'ok' : 'degraded',
        worker: healthy ? 'connected' : 'unavailable',
        schedules: schedulesReady,
        lastHeartbeat: lastHeartbeat ? new Date(lastHeartbeat).toISOString() : null,
      },
    }),
  );
});
healthServer.listen(healthPort, '0.0.0.0', () =>
  logger.info({ port: healthPort }, 'Worker health server listening'),
);

let stopping = false;
async function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  logger.info({ signal }, 'Worker shutting down');
  setTimeout(() => process.exit(1), 15_000).unref();
  try {
    clearInterval(heartbeatTimer);
    healthServer.close();
    await worker.close();
    await queue.close();
    await heartbeat.del(heartbeatKey).catch(() => {});
    heartbeat.disconnect();
    await db.$disconnect();
    process.exit(0);
  } catch (error) {
    logger.error({ err: error }, 'Worker shutdown failed');
    process.exit(1);
  }
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
