import { Prisma } from '@prisma/client';

// This filter is reused for public reviews, comments and social search.
export function visibleUser(viewer?: string): Prisma.UserWhereInput {
  return {
    suspendedAt: null,
    OR: viewer
      ? [
          { isPrivate: false },
          { id: viewer },
          { followers: { some: { followerId: viewer, status: 'ACCEPTED' } } },
        ]
      : [{ isPrivate: false }],
    ...(viewer
      ? { blocks: { none: { blockedId: viewer } }, blockedBy: { none: { blockerId: viewer } } }
      : {}),
  };
}
