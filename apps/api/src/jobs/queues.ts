import { Queue } from 'bullmq';
import type { ConnectionOptions } from 'bullmq';

export const JOB_QUEUE = 'gamelog-jobs';

export const SCHEDULED_JOBS = [
  { id: 'release-alerts', name: 'release-alerts', every: 60 * 60 * 1000 },
  { id: 'cleanup-expired', name: 'cleanup-expired', every: 6 * 60 * 60 * 1000 },
  { id: 'analytics-aggregate', name: 'analytics-aggregate', every: 24 * 60 * 60 * 1000 },
  {
    id: 'recommendations-generated',
    name: 'recommendations-generated',
    every: 24 * 60 * 60 * 1000,
  },
] as const;

export function redisConnectionOptions(redisUrl: string): ConnectionOptions {
  const url = new URL(redisUrl);
  const db = url.pathname && url.pathname.length > 1 ? Number(url.pathname.slice(1)) : undefined;
  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    ...(url.username ? { username: decodeURIComponent(url.username) } : {}),
    ...(url.password ? { password: decodeURIComponent(url.password) } : {}),
    ...(Number.isFinite(db) ? { db } : {}),
    ...(url.protocol === 'rediss:' ? { tls: {} } : {}),
    maxRetriesPerRequest: null,
  };
}

export function createJobQueue(redisUrl: string) {
  const queue = new Queue(JOB_QUEUE, {
    connection: redisConnectionOptions(redisUrl),
    defaultJobOptions: {
      attempts: 5,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: { count: 100 },
      removeOnFail: { count: 200 },
    },
  });
  return queue;
}

export async function registerSchedules(queue: Queue) {
  for (const job of SCHEDULED_JOBS) {
    await queue.upsertJobScheduler(
      `schedule-${job.id}`,
      { every: job.every },
      {
        name: job.name,
        data: {},
        opts: {
          attempts: 5,
          backoff: { type: 'exponential', delay: 2000 },
          removeOnComplete: { count: 50 },
          removeOnFail: { count: 100 },
        },
      },
    );
  }
}
