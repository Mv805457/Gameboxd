import { Prisma, type PrismaClient } from '@prisma/client';

/**
 * Execute a job handler and persist a JobRun row for admin monitoring.
 * When jobId is provided, the unique constraint on JobRun.jobId prevents
 * duplicate execution of the same logical job.
 */
export async function runTrackedJob<T>(
  db: PrismaClient,
  name: string,
  options: { jobId?: string; attempts?: number },
  handler: () => Promise<T>,
): Promise<{ skipped: true } | { skipped: false; result: T }> {
  let runId: string;
  try {
    const run = await db.jobRun.create({
      data: {
        name,
        jobId: options.jobId ?? null,
        status: 'RUNNING',
        attempts: options.attempts ?? 1,
      },
      select: { id: true },
    });
    runId = run.id;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return { skipped: true };
    }
    throw error;
  }
  try {
    const result = await handler();
    await db.jobRun.update({
      where: { id: runId },
      data: {
        status: 'COMPLETED',
        finishedAt: new Date(),
        meta: JSON.parse(JSON.stringify(result ?? {})) as Prisma.InputJsonValue,
      },
    });
    return { skipped: false, result };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await db.jobRun.update({
      where: { id: runId },
      data: {
        status: 'FAILED',
        finishedAt: new Date(),
        error: message.slice(0, 2000),
      },
    });
    throw error;
  }
}
