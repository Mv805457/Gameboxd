import { Prisma, type PrismaClient } from '@prisma/client';

type NotifyDb = PrismaClient | Prisma.TransactionClient;

const preferenceFields: Record<
  string,
  keyof Pick<
    Prisma.UserSelect,
    | 'notifyFollow'
    | 'notifyFollowRequest'
    | 'notifyReviewLike'
    | 'notifyComment'
    | 'notifyReply'
    | 'notifyMention'
    | 'notifyReleaseAlert'
  >
> = {
  FOLLOW: 'notifyFollow',
  FOLLOW_REQUEST: 'notifyFollowRequest',
  FOLLOW_ACCEPTED: 'notifyFollow',
  REVIEW_LIKE: 'notifyReviewLike',
  COMMENT: 'notifyComment',
  REPLY: 'notifyReply',
  MENTION: 'notifyMention',
  RELEASE_ALERT: 'notifyReleaseAlert',
};

/**
 * Preference-aware notification creation. The recipient's stored preference
 * decides whether a row is written; database dedupe keys prevent duplicates.
 * Returns true when a new notification row was created.
 */
export async function createNotification(
  db: NotifyDb,
  input: {
    userId: string;
    actorId?: string | null;
    kind: string;
    data?: Prisma.InputJsonValue;
    dedupeKey?: string;
  },
): Promise<boolean> {
  const field = preferenceFields[input.kind];
  if (field) {
    const recipient = await db.user.findUnique({
      where: { id: input.userId },
      select: { [field]: true },
    });
    if (!recipient || (recipient as Record<string, unknown>)[field] === false) return false;
  }
  const created = await db.notification.createMany({
    data: [
      {
        userId: input.userId,
        actorId: input.actorId ?? null,
        kind: input.kind,
        data: input.data ?? {},
        dedupeKey: input.dedupeKey ?? null,
      },
    ],
    skipDuplicates: true,
  });
  return created.count > 0;
}

export async function createNotifications(
  db: NotifyDb,
  inputs: {
    userId: string;
    actorId?: string | null;
    kind: string;
    data?: Prisma.InputJsonValue;
    dedupeKey?: string;
  }[],
): Promise<number> {
  let created = 0;
  for (const input of inputs) {
    if (await createNotification(db, input)) created += 1;
  }
  return created;
}
