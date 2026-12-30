import { describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { collaborativeScores } from './collaborative';

function fakeDb(responses: unknown[][]) {
  const calls: unknown[] = [];
  const db = {
    libraryEntry: {
      async findMany(args: unknown) {
        calls.push(args);
        return responses.shift() ?? [];
      },
    },
  };
  return { db: db as unknown as PrismaClient, calls };
}

describe('collaborative signal', () => {
  it('returns no scores when the viewer has no liked games', async () => {
    const { db, calls } = fakeDb([[]]);
    expect((await collaborativeScores(db, 'u1', new Set())).size).toBe(0);
    expect(calls).toHaveLength(1);
    const firstArgs = calls[0] as { where: { userId: string } };
    expect(firstArgs.where.userId).toBe('u1');
  });

  it('returns no scores when fewer than two neighbours share taste', async () => {
    const { db } = fakeDb([[{ gameId: 'g1' }], [{ userId: 'n1' }]]);
    expect((await collaborativeScores(db, 'u1', new Set())).size).toBe(0);
  });

  it('normalizes co-occurrence scores and skips excluded games', async () => {
    const { db } = fakeDb([
      [{ gameId: 'g1' }, { gameId: 'g2' }],
      [{ userId: 'n1' }, { userId: 'n2' }],
      [
        { gameId: 'g2', game: { rawgId: 100 } },
        { gameId: 'g3', game: { rawgId: 100 } },
        { gameId: 'g4', game: { rawgId: 200 } },
        { gameId: 'g5', game: { rawgId: 300 } },
      ],
    ]);
    const scores = await collaborativeScores(db, 'u1', new Set([300]));
    expect(scores.get(100)).toBe(1);
    expect(scores.get(200)).toBe(0.5);
    expect(scores.has(300)).toBe(false);
  });

  it('returns an empty map when all neighbour games are excluded', async () => {
    const { db } = fakeDb([
      [{ gameId: 'g1' }],
      [{ userId: 'n1' }, { userId: 'n2' }],
      [{ gameId: 'g2', game: { rawgId: 100 } }],
    ]);
    expect((await collaborativeScores(db, 'u1', new Set([100]))).size).toBe(0);
  });
});
