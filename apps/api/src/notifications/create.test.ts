import { describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { createNotification, createNotifications } from './create';

function fakeDb(responses: { recipient?: Record<string, unknown> | null; createdCount?: number }) {
  const calls = { findUnique: [] as unknown[], createMany: [] as unknown[] };
  const db = {
    user: {
      async findUnique(args: unknown) {
        calls.findUnique.push(args);
        return responses.recipient ?? null;
      },
    },
    notification: {
      async createMany(args: unknown) {
        calls.createMany.push(args);
        return { count: responses.createdCount ?? 1 };
      },
    },
  };
  return { db: db as unknown as PrismaClient, calls };
}

describe('preference-aware notification creation', () => {
  it('creates notifications whose kind has no preference mapping', async () => {
    const { db, calls } = fakeDb({ createdCount: 1 });
    await expect(
      createNotification(db, { userId: 'u1', kind: 'SYSTEM', data: { a: 1 }, dedupeKey: 'k' }),
    ).resolves.toBe(true);
    expect(calls.findUnique).toHaveLength(0);
    expect(calls.createMany).toHaveLength(1);
  });

  it('skips missing recipients and disabled preferences', async () => {
    const missing = fakeDb({ recipient: null });
    await expect(createNotification(missing.db, { userId: 'u1', kind: 'FOLLOW' })).resolves.toBe(
      false,
    );
    expect(missing.calls.createMany).toHaveLength(0);

    const disabled = fakeDb({ recipient: { notifyFollow: false } });
    await expect(createNotification(disabled.db, { userId: 'u1', kind: 'FOLLOW' })).resolves.toBe(
      false,
    );
    expect(disabled.calls.createMany).toHaveLength(0);

    const unset = fakeDb({ recipient: { notifyFollow: true } });
    await expect(createNotification(unset.db, { userId: 'u1', kind: 'FOLLOW' })).resolves.toBe(
      true,
    );
    expect(unset.calls.createMany).toHaveLength(1);
  });

  it('maps each supported notification kind to its preference field', async () => {
    const kinds: [string, string][] = [
      ['FOLLOW_REQUEST', 'notifyFollowRequest'],
      ['FOLLOW_ACCEPTED', 'notifyFollow'],
      ['REVIEW_LIKE', 'notifyReviewLike'],
      ['COMMENT', 'notifyComment'],
      ['REPLY', 'notifyReply'],
      ['MENTION', 'notifyMention'],
      ['RELEASE_ALERT', 'notifyReleaseAlert'],
    ];
    for (const [kind, field] of kinds) {
      const { db, calls } = fakeDb({ recipient: { [field]: true } });
      await expect(createNotification(db, { userId: 'u1', kind })).resolves.toBe(true);
      expect(calls.findUnique[0]).toMatchObject({ select: { [field]: true } });
    }
  });

  it('returns false when the database deduplicates the row', async () => {
    const { db } = fakeDb({ recipient: { notifyComment: true }, createdCount: 0 });
    await expect(createNotification(db, { userId: 'u1', kind: 'COMMENT' })).resolves.toBe(false);
  });

  it('counts only newly created rows in batch creation', async () => {
    const db = {
      user: {
        async findUnique() {
          return { notifyFollow: true };
        },
      },
      notification: {
        async createMany(args: { data: { dedupeKey: string | null }[] }) {
          return { count: args.data[0].dedupeKey === 'dup' ? 0 : 1 };
        },
      },
    } as unknown as PrismaClient;
    await expect(
      createNotifications(db, [
        { userId: 'u1', kind: 'FOLLOW', dedupeKey: 'one' },
        { userId: 'u1', kind: 'FOLLOW', dedupeKey: 'dup' },
        { userId: 'u1', kind: 'SYSTEM' },
      ]),
    ).resolves.toBe(2);
  });
});
