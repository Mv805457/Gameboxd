const json = (schema: object) => ({ required: true, content: { 'application/json': { schema } } });
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const response = (description: string) => ({ description });
const ok = {
  '200': response('Successful response'),
  '400': response('Invalid input'),
  '401': response('Authentication required'),
  '403': response('Forbidden'),
  '409': response('Conflict'),
  '503': response('Dependency unavailable'),
};
const bearer = [{ bearerAuth: [] }];
const write = [{ csrfHeader: [] }];
const securedWrite = [{ bearerAuth: [], csrfHeader: [] }];
const id = { name: 'id', in: 'path', required: true, schema: { type: 'string' } };
const sessionId = { name: 'sessionId', in: 'path', required: true, schema: { type: 'string' } };

// This describes implemented endpoints only; planned features are not advertised.
export const openapi = {
  openapi: '3.0.3',
  info: {
    title: 'GameLog API',
    version: '0.1.0',
    description:
      'Current implemented API. State-changing requests must include X-GameLog-Request: 1. Refresh tokens use an HttpOnly cookie.',
  },
  servers: [{ url: '/api/v1' }],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      csrfHeader: {
        type: 'apiKey',
        in: 'header',
        name: 'X-GameLog-Request',
        description: 'Enter the value 1.',
      },
    },
    schemas: {
      Registration: {
        type: 'object',
        required: ['email', 'username', 'password'],
        properties: {
          email: { type: 'string', format: 'email', example: 'player@example.test' },
          username: { type: 'string', minLength: 3, maxLength: 30, example: 'player_one' },
          password: { type: 'string', minLength: 12, maxLength: 128, format: 'password' },
        },
      },
      Login: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', format: 'email' },
          password: { type: 'string', format: 'password' },
        },
      },
      Email: {
        type: 'object',
        required: ['email'],
        properties: { email: { type: 'string', format: 'email' } },
      },
      Token: { type: 'object', required: ['token'], properties: { token: { type: 'string' } } },
      Reset: {
        type: 'object',
        required: ['token', 'password'],
        properties: {
          token: { type: 'string' },
          password: { type: 'string', minLength: 12, maxLength: 128, format: 'password' },
        },
      },
      ChangePassword: {
        type: 'object',
        required: ['currentPassword', 'newPassword'],
        properties: {
          currentPassword: { type: 'string', format: 'password' },
          newPassword: { type: 'string', minLength: 12, maxLength: 128, format: 'password' },
        },
      },
      DeleteAccount: {
        type: 'object',
        required: ['password'],
        properties: { password: { type: 'string', format: 'password' } },
      },
      CollectionCreate: {
        type: 'object',
        required: ['name'],
        properties: {
          name: { type: 'string', minLength: 1, maxLength: 100 },
          description: { type: 'string', maxLength: 1000, nullable: true },
          visibility: {
            type: 'string',
            enum: ['PRIVATE', 'FOLLOWERS', 'PUBLIC'],
            default: 'PRIVATE',
          },
        },
      },
      CollectionGameAdd: {
        type: 'object',
        required: ['externalId'],
        properties: { externalId: { type: 'integer', example: 3498 } },
      },
      ReportCreate: {
        type: 'object',
        required: ['targetType', 'targetId', 'reason'],
        properties: {
          targetType: { type: 'string', enum: ['USER', 'REVIEW', 'COMMENT'] },
          targetId: { type: 'string' },
          reason: { type: 'string', minLength: 10, maxLength: 1000 },
        },
      },
      ReportDecision: {
        type: 'object',
        required: ['status'],
        properties: { status: { type: 'string', enum: ['RESOLVED', 'DISMISSED'] } },
      },
      SuspendUser: {
        type: 'object',
        required: ['reason'],
        properties: { reason: { type: 'string', minLength: 10, maxLength: 1000 } },
      },
      LibraryAdd: {
        type: 'object',
        required: ['externalId', 'status'],
        properties: {
          externalId: { type: 'integer', example: 3498 },
          status: ref('LibraryStatus'),
        },
      },
      LibraryStatus: {
        type: 'string',
        enum: ['WISHLIST', 'PLANNED', 'PLAYING', 'COMPLETED', 'ON_HOLD', 'DROPPED', 'REPLAY'],
      },
      LibraryUpdate: {
        type: 'object',
        required: ['version'],
        properties: {
          version: { type: 'integer', minimum: 1 },
          status: ref('LibraryStatus'),
          ratingHalf: { type: 'integer', minimum: 1, maximum: 10, nullable: true },
          favorite: { type: 'boolean' },
          visibility: { type: 'string', enum: ['PRIVATE', 'FOLLOWERS', 'PUBLIC'] },
          notes: { type: 'string', maxLength: 5000, nullable: true },
          platform: { type: 'string', maxLength: 100, nullable: true },
          startedAt: { type: 'string', format: 'date', nullable: true },
          completedAt: { type: 'string', format: 'date', nullable: true },
          replayCount: { type: 'integer', minimum: 0, maximum: 1000 },
        },
      },
      LibraryBulk: {
        type: 'object',
        required: ['ids', 'status'],
        properties: {
          ids: { type: 'array', items: { type: 'string' }, maxItems: 100 },
          status: ref('LibraryStatus'),
        },
      },
      PlaySession: {
        type: 'object',
        required: ['playedAt', 'durationMin'],
        properties: {
          playedAt: { type: 'string', format: 'date-time' },
          durationMin: { type: 'integer', minimum: 1, maximum: 1440 },
          notes: { type: 'string', maxLength: 5000 },
          platform: { type: 'string', maxLength: 100 },
          progress: { type: 'integer', minimum: 0, maximum: 100 },
        },
      },
      Review: {
        type: 'object',
        required: ['externalId', 'ratingHalf', 'body'],
        properties: {
          externalId: { type: 'integer' },
          ratingHalf: {
            type: 'integer',
            minimum: 1,
            maximum: 10,
            description: 'Half-star units: 1 = 0.5 stars; 10 = 5 stars.',
          },
          body: { type: 'string', minLength: 1, maxLength: 10000 },
          spoiler: { type: 'boolean', default: false },
        },
      },
      Comment: {
        type: 'object',
        required: ['body'],
        properties: {
          body: { type: 'string', minLength: 1, maxLength: 2000 },
          parentId: { type: 'string', description: 'Optional parent comment in the same review.' },
        },
      },
    },
  },
  paths: {
    '/health': { get: { tags: ['Health'], summary: 'Liveness', responses: ok } },
    '/ready': { get: { tags: ['Health'], summary: 'Database readiness', responses: ok } },
    '/auth/username-available': {
      get: {
        tags: ['Authentication'],
        summary: 'Check username availability',
        parameters: [{ name: 'username', in: 'query', required: true, schema: { type: 'string' } }],
        responses: ok,
      },
    },
    '/auth/register': {
      post: {
        tags: ['Authentication'],
        summary: 'Register and send verification email',
        security: write,
        requestBody: json(ref('Registration')),
        responses: { ...ok, '201': response('Account created; verify email before login') },
      },
    },
    '/auth/verify-email': {
      post: {
        tags: ['Authentication'],
        summary: 'Consume verification token',
        security: write,
        requestBody: json(ref('Token')),
        responses: ok,
      },
    },
    '/auth/resend-verification': {
      post: {
        tags: ['Authentication'],
        summary: 'Request another verification email',
        security: write,
        requestBody: json(ref('Email')),
        responses: ok,
      },
    },
    '/auth/forgot-password': {
      post: {
        tags: ['Authentication'],
        summary: 'Request password reset',
        security: write,
        requestBody: json(ref('Email')),
        responses: ok,
      },
    },
    '/auth/reset-password': {
      post: {
        tags: ['Authentication'],
        summary: 'Consume reset token and revoke sessions',
        security: write,
        requestBody: json(ref('Reset')),
        responses: ok,
      },
    },
    '/auth/login': {
      post: {
        tags: ['Authentication'],
        summary: 'Sign in and set refresh cookie',
        security: write,
        requestBody: json(ref('Login')),
        responses: ok,
      },
    },
    '/auth/refresh': {
      post: {
        tags: ['Authentication'],
        summary: 'Rotate refresh cookie and return access token',
        security: write,
        responses: ok,
      },
    },
    '/auth/logout': {
      post: {
        tags: ['Authentication'],
        summary: 'Revoke current refresh session',
        security: write,
        responses: { ...ok, '204': response('Signed out') },
      },
    },
    '/auth/logout-all': {
      post: {
        tags: ['Authentication'],
        summary: 'Revoke all sessions',
        security: securedWrite,
        responses: { ...ok, '204': response('Sessions revoked') },
      },
    },
    '/auth/me': {
      get: { tags: ['Authentication'], summary: 'Current user', security: bearer, responses: ok },
      delete: {
        tags: ['Authentication'],
        summary: 'Delete current account with password confirmation',
        security: securedWrite,
        requestBody: json(ref('DeleteAccount')),
        responses: { ...ok, '204': response('Account deleted') },
      },
    },
    '/auth/change-password': {
      post: {
        tags: ['Authentication'],
        summary: 'Change password and revoke other sessions',
        security: securedWrite,
        requestBody: json(ref('ChangePassword')),
        responses: ok,
      },
    },
    '/auth/sessions': {
      get: {
        tags: ['Authentication'],
        summary: 'List active sessions for current user',
        security: bearer,
        responses: ok,
      },
    },
    '/auth/sessions/{id}': {
      delete: {
        tags: ['Authentication'],
        summary: 'Revoke one active session',
        security: securedWrite,
        parameters: [id],
        responses: { ...ok, '204': response('Session revoked') },
      },
    },
    '/games': {
      get: {
        tags: ['Games'],
        summary: 'Browse or search the external catalogue',
        parameters: ['search', 'page', 'page_size', 'ordering', 'genres', 'platforms', 'dates'].map(
          (name) => ({ name, in: 'query', required: false, schema: { type: 'string' } }),
        ),
        responses: ok,
      },
    },
    '/games/{id}': {
      get: {
        tags: ['Games'],
        summary: 'Get game details by RAWG ID',
        parameters: [id],
        responses: ok,
      },
    },
    '/games/{id}/similar': {
      get: {
        tags: ['Games'],
        summary: 'List catalogue games sharing genres with this game',
        parameters: [id],
        responses: ok,
      },
    },
    '/library': {
      get: {
        tags: ['Library'],
        summary: 'List the current user’s library',
        security: bearer,
        parameters: ['status', 'search', 'externalId', 'sort', 'page'].map((name) => ({
          name,
          in: 'query',
          required: false,
          schema: { type: 'string' },
        })),
        responses: ok,
      },
      post: {
        tags: ['Library'],
        summary: 'Add a game',
        security: securedWrite,
        requestBody: json(ref('LibraryAdd')),
        responses: { ...ok, '201': response('Entry created') },
      },
    },
    '/library/bulk': {
      patch: {
        tags: ['Library'],
        summary: 'Update the status of up to 100 library entries',
        security: securedWrite,
        requestBody: json(ref('LibraryBulk')),
        responses: ok,
      },
    },
    '/library/{id}': {
      patch: {
        tags: ['Library'],
        summary: 'Update an entry using its version',
        security: securedWrite,
        parameters: [id],
        requestBody: json(ref('LibraryUpdate')),
        responses: ok,
      },
      delete: {
        tags: ['Library'],
        summary: 'Remove an entry and its sessions',
        security: securedWrite,
        parameters: [id],
        responses: { ...ok, '204': response('Removed') },
      },
    },
    '/library/{id}/sessions': {
      get: {
        tags: ['Journal'],
        summary: 'List sessions for an entry',
        security: bearer,
        parameters: [id],
        responses: ok,
      },
      post: {
        tags: ['Journal'],
        summary: 'Log a play session',
        security: securedWrite,
        parameters: [id],
        requestBody: json(ref('PlaySession')),
        responses: { ...ok, '201': response('Session created') },
      },
    },
    '/library/sessions/{sessionId}': {
      patch: {
        tags: ['Journal'],
        summary: 'Edit a play session; fields are optional',
        security: securedWrite,
        parameters: [sessionId],
        requestBody: json({ ...ref('PlaySession'), description: 'Supply one or more fields.' }),
        responses: ok,
      },
      delete: {
        tags: ['Journal'],
        summary: 'Delete a play session',
        security: securedWrite,
        parameters: [sessionId],
        responses: { ...ok, '204': response('Session deleted') },
      },
    },
    '/analytics/summary': {
      get: {
        tags: ['Analytics'],
        summary: 'Aggregate current user’s library and sessions',
        security: bearer,
        responses: ok,
      },
    },
    '/analytics/activity': {
      get: {
        tags: ['Analytics'],
        summary: 'Daily and monthly playtime in a time zone',
        security: bearer,
        parameters: ['from', 'to', 'timeZone'].map((name) => ({
          name,
          in: 'query',
          required: true,
          schema: { type: 'string' },
        })),
        responses: ok,
      },
    },
    '/analytics/export.json': {
      get: {
        tags: ['Analytics'],
        summary: 'Download your profile, library, sessions and reviews as JSON',
        security: bearer,
        responses: ok,
      },
    },
    '/analytics/library.csv': {
      get: {
        tags: ['Analytics'],
        summary: 'Download your library as CSV',
        security: bearer,
        responses: ok,
      },
    },
    '/recommendations': {
      get: {
        tags: ['Recommendations'],
        summary: 'Rank catalogue games from the current user’s genre signals',
        security: bearer,
        responses: ok,
      },
    },
    '/reviews': {
      get: {
        tags: ['Reviews'],
        summary: 'List reviews and community rating',
        parameters: [
          { name: 'externalId', in: 'query', required: true, schema: { type: 'integer' } },
          { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1 } },
          {
            name: 'sort',
            in: 'query',
            schema: {
              type: 'string',
              enum: ['recent', 'liked', 'highest', 'lowest'],
              default: 'recent',
            },
          },
          { name: 'minRating', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 10 } },
          { name: 'maxRating', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 10 } },
          {
            name: 'spoilers',
            in: 'query',
            schema: { type: 'string', enum: ['include', 'exclude', 'only'], default: 'include' },
          },
          { name: 'friends', in: 'query', schema: { type: 'string', enum: ['true'] } },
        ],
        responses: ok,
      },
      put: {
        tags: ['Reviews'],
        summary: 'Create or update your review',
        security: securedWrite,
        requestBody: json(ref('Review')),
        responses: ok,
      },
    },
    '/reviews/{id}': {
      delete: {
        tags: ['Reviews'],
        summary: 'Delete your review',
        security: securedWrite,
        parameters: [id],
        responses: { ...ok, '204': response('Review deleted') },
      },
    },
    '/reviews/{id}/like': {
      put: {
        tags: ['Reviews'],
        summary: 'Mark helpful; repeated requests are idempotent',
        security: securedWrite,
        parameters: [id],
        responses: ok,
      },
      delete: {
        tags: ['Reviews'],
        summary: 'Remove your helpful vote',
        security: securedWrite,
        parameters: [id],
        responses: { ...ok, '204': response('Vote removed') },
      },
    },
    '/reviews/{id}/comments': {
      get: {
        tags: ['Comments'],
        summary: 'List visible comments',
        parameters: [id],
        responses: ok,
      },
      post: {
        tags: ['Comments'],
        summary: 'Add a comment or reply',
        security: securedWrite,
        parameters: [id],
        requestBody: json(ref('Comment')),
        responses: { ...ok, '201': response('Comment created') },
      },
    },
    '/comments/{id}': {
      patch: {
        tags: ['Comments'],
        summary: 'Edit your comment',
        security: securedWrite,
        parameters: [id],
        requestBody: json(ref('Comment')),
        responses: ok,
      },
      delete: {
        tags: ['Comments'],
        summary: 'Delete your comment and its replies',
        security: securedWrite,
        parameters: [id],
        responses: { ...ok, '204': response('Comment deleted') },
      },
    },
    '/users': {
      get: {
        tags: ['Users'],
        summary: 'Search users by name',
        parameters: [
          {
            name: 'search',
            in: 'query',
            required: true,
            schema: { type: 'string', minLength: 2, maxLength: 30 },
          },
        ],
        responses: ok,
      },
    },
    '/users/me': {
      patch: {
        tags: ['Users'],
        summary: 'Edit your profile and privacy',
        security: securedWrite,
        requestBody: json({
          type: 'object',
          properties: {
            displayName: { type: 'string', maxLength: 60, nullable: true },
            bio: { type: 'string', maxLength: 500, nullable: true },
            isPrivate: { type: 'boolean' },
          },
        }),
        responses: ok,
      },
    },
    '/users/{username}': {
      get: {
        tags: ['Users'],
        summary: 'View a profile subject to privacy and blocks',
        parameters: [{ name: 'username', in: 'path', required: true, schema: { type: 'string' } }],
        responses: ok,
      },
    },
    '/users/{username}/followers': {
      get: {
        tags: ['Social'],
        summary: 'List accepted followers respecting privacy and blocks',
        parameters: [{ name: 'username', in: 'path', required: true, schema: { type: 'string' } }],
        responses: ok,
      },
    },
    '/users/{username}/following': {
      get: {
        tags: ['Social'],
        summary: 'List followed users respecting privacy and blocks',
        parameters: [{ name: 'username', in: 'path', required: true, schema: { type: 'string' } }],
        responses: ok,
      },
    },
    '/users/{username}/collections': {
      get: {
        tags: ['Collections'],
        summary: 'List visible collections for a user',
        parameters: [{ name: 'username', in: 'path', required: true, schema: { type: 'string' } }],
        responses: ok,
      },
    },
    '/collections': {
      get: {
        tags: ['Collections'],
        summary: 'List current user’s collections',
        security: bearer,
        responses: ok,
      },
      post: {
        tags: ['Collections'],
        summary: 'Create a collection',
        security: securedWrite,
        requestBody: json(ref('CollectionCreate')),
        responses: { ...ok, '201': response('Collection created') },
      },
    },
    '/collections/{id}': {
      get: {
        tags: ['Collections'],
        summary: 'View a collection respecting visibility and blocks',
        parameters: [id],
        responses: ok,
      },
      patch: {
        tags: ['Collections'],
        summary: 'Update your collection',
        security: securedWrite,
        parameters: [id],
        requestBody: json(ref('CollectionCreate')),
        responses: ok,
      },
      delete: {
        tags: ['Collections'],
        summary: 'Delete your collection',
        security: securedWrite,
        parameters: [id],
        responses: { ...ok, '204': response('Collection deleted') },
      },
    },
    '/collections/{id}/games': {
      put: {
        tags: ['Collections'],
        summary: 'Add a game to your collection',
        security: securedWrite,
        parameters: [id],
        requestBody: json(ref('CollectionGameAdd')),
        responses: ok,
      },
    },
    '/collections/{id}/games/{externalId}': {
      delete: {
        tags: ['Collections'],
        summary: 'Remove a game from your collection',
        security: securedWrite,
        parameters: [
          id,
          { name: 'externalId', in: 'path', required: true, schema: { type: 'integer' } },
        ],
        responses: { ...ok, '204': response('Game removed') },
      },
    },
    '/users/{id}/follow': {
      put: {
        tags: ['Social'],
        summary: 'Follow or request to follow',
        security: securedWrite,
        parameters: [id],
        responses: ok,
      },
      delete: {
        tags: ['Social'],
        summary: 'Unfollow',
        security: securedWrite,
        parameters: [id],
        responses: { ...ok, '204': response('Unfollowed') },
      },
    },
    '/users/{id}/block': {
      put: {
        tags: ['Social'],
        summary: 'Block a user and remove follows in both directions',
        security: securedWrite,
        parameters: [id],
        responses: { ...ok, '204': response('Blocked') },
      },
      delete: {
        tags: ['Social'],
        summary: 'Unblock a user',
        security: securedWrite,
        parameters: [id],
        responses: { ...ok, '204': response('Unblocked') },
      },
    },
    '/social/requests': {
      get: {
        tags: ['Social'],
        summary: 'List pending follow requests',
        security: bearer,
        responses: ok,
      },
    },
    '/social/blocks': {
      get: { tags: ['Social'], summary: 'List users you blocked', security: bearer, responses: ok },
    },
    '/feed': {
      get: {
        tags: ['Social'],
        summary: 'Read followed players’ visible activity',
        security: bearer,
        parameters: [{ name: 'cursor', in: 'query', schema: { type: 'string' } }],
        responses: ok,
      },
    },
    '/social/requests/{id}/accept': {
      post: {
        tags: ['Social'],
        summary: 'Accept a follow request',
        security: securedWrite,
        parameters: [id],
        responses: { ...ok, '204': response('Accepted') },
      },
    },
    '/social/requests/{id}/reject': {
      post: {
        tags: ['Social'],
        summary: 'Reject a follow request',
        security: securedWrite,
        parameters: [id],
        responses: { ...ok, '204': response('Rejected') },
      },
    },
    '/notifications': {
      get: {
        tags: ['Notifications'],
        summary: 'List notifications and unread count',
        security: bearer,
        parameters: [{ name: 'cursor', in: 'query', schema: { type: 'string' } }],
        responses: ok,
      },
    },
    '/notifications/{id}/read': {
      patch: {
        tags: ['Notifications'],
        summary: 'Mark a notification read',
        security: securedWrite,
        parameters: [id],
        responses: { ...ok, '204': response('Marked read') },
      },
    },
    '/notifications/read-all': {
      post: {
        tags: ['Notifications'],
        summary: 'Mark all notifications read',
        security: securedWrite,
        responses: { ...ok, '204': response('Marked read') },
      },
    },
    '/reports': {
      post: {
        tags: ['Moderation'],
        summary: 'Report a user, review, or comment',
        security: securedWrite,
        requestBody: json(ref('ReportCreate')),
        responses: { ...ok, '201': response('Report submitted') },
      },
    },
    '/admin/overview': {
      get: {
        tags: ['Administration'],
        summary: 'Administrator-only counts',
        security: bearer,
        responses: ok,
      },
    },
    '/admin/reports': {
      get: {
        tags: ['Administration'],
        summary: 'Moderator/Admin report queue',
        security: bearer,
        parameters: [
          {
            name: 'status',
            in: 'query',
            schema: { type: 'string', enum: ['OPEN', 'RESOLVED', 'DISMISSED'], default: 'OPEN' },
          },
        ],
        responses: ok,
      },
    },
    '/admin/reports/{id}': {
      patch: {
        tags: ['Administration'],
        summary: 'Resolve or dismiss an open report',
        security: securedWrite,
        parameters: [id],
        requestBody: json(ref('ReportDecision')),
        responses: { ...ok, '204': response('Report updated') },
      },
    },
    '/admin/users': {
      get: {
        tags: ['Administration'],
        summary: 'Administrator user directory',
        security: bearer,
        parameters: [{ name: 'search', in: 'query', schema: { type: 'string' } }],
        responses: ok,
      },
    },
    '/admin/users/{id}/suspend': {
      post: {
        tags: ['Administration'],
        summary: 'Suspend a non-admin user and revoke sessions',
        security: securedWrite,
        parameters: [id],
        requestBody: json(ref('SuspendUser')),
        responses: { ...ok, '204': response('User suspended') },
      },
    },
    '/admin/users/{id}/restore': {
      post: {
        tags: ['Administration'],
        summary: 'Restore a suspended user',
        security: securedWrite,
        parameters: [id],
        responses: { ...ok, '204': response('User restored') },
      },
    },
    '/admin/reviews/{id}': {
      delete: {
        tags: ['Administration'],
        summary: 'Moderator/Admin review removal',
        security: securedWrite,
        parameters: [id],
        responses: { ...ok, '204': response('Review removed') },
      },
    },
    '/admin/comments/{id}': {
      delete: {
        tags: ['Administration'],
        summary: 'Moderator/Admin comment removal',
        security: securedWrite,
        parameters: [id],
        responses: { ...ok, '204': response('Comment removed') },
      },
    },
    '/admin/audit': {
      get: {
        tags: ['Administration'],
        summary: 'Administrator audit log',
        security: bearer,
        responses: ok,
      },
    },
    '/admin/jobs': {
      get: {
        tags: ['Administration'],
        summary: 'Recent background job runs',
        security: bearer,
        responses: ok,
      },
    },
    '/auth/oauth/providers': {
      get: {
        tags: ['Authentication'],
        summary: 'Report which OAuth providers are configured',
        responses: ok,
      },
    },
    '/auth/oauth/{provider}/start': {
      get: {
        tags: ['Authentication'],
        summary: 'Start Google or GitHub sign-in (redirect)',
        parameters: [
          {
            name: 'provider',
            in: 'path',
            required: true,
            schema: { type: 'string', enum: ['google', 'github'] },
          },
        ],
        responses: { ...ok, '302': response('Redirect to provider') },
      },
      post: {
        tags: ['Authentication'],
        summary: 'Start OAuth link or reauthentication for a signed-in user',
        security: securedWrite,
        parameters: [
          {
            name: 'provider',
            in: 'path',
            required: true,
            schema: { type: 'string', enum: ['google', 'github'] },
          },
        ],
        requestBody: json({
          type: 'object',
          properties: { mode: { type: 'string', enum: ['link', 'reauth'], default: 'link' } },
        }),
        responses: ok,
      },
    },
    '/auth/oauth/{provider}/callback': {
      get: {
        tags: ['Authentication'],
        summary: 'OAuth callback that exchanges the code and creates or links the account',
        parameters: [
          {
            name: 'provider',
            in: 'path',
            required: true,
            schema: { type: 'string', enum: ['google', 'github'] },
          },
          { name: 'code', in: 'query', schema: { type: 'string' } },
          { name: 'state', in: 'query', required: true, schema: { type: 'string' } },
        ],
        responses: { ...ok, '302': response('Redirect to web app') },
      },
    },
    '/search/history': {
      get: {
        tags: ['Search'],
        summary: 'List recent search history',
        security: bearer,
        responses: ok,
      },
      post: {
        tags: ['Search'],
        summary: 'Record a search query',
        security: securedWrite,
        requestBody: json({
          type: 'object',
          required: ['query'],
          properties: { query: { type: 'string', maxLength: 100 } },
        }),
        responses: { ...ok, '201': response('Recorded') },
      },
      delete: {
        tags: ['Search'],
        summary: 'Clear search history',
        security: securedWrite,
        responses: { ...ok, '204': response('Cleared') },
      },
    },
    '/search/saved': {
      get: {
        tags: ['Search'],
        summary: 'List saved searches',
        security: bearer,
        responses: ok,
      },
      post: {
        tags: ['Search'],
        summary: 'Save a search query',
        security: securedWrite,
        requestBody: json({
          type: 'object',
          required: ['name', 'query'],
          properties: {
            name: { type: 'string', maxLength: 100 },
            query: { type: 'object', additionalProperties: true },
          },
        }),
        responses: { ...ok, '201': response('Saved') },
      },
    },
    '/search/saved/{id}': {
      delete: {
        tags: ['Search'],
        summary: 'Delete a saved search',
        security: securedWrite,
        parameters: [id],
        responses: { ...ok, '204': response('Deleted') },
      },
    },
    '/journal': {
      get: {
        tags: ['Journal'],
        summary: 'Daily journal sessions, milestones, days, and months for a date range',
        security: bearer,
        parameters: [
          { name: 'from', in: 'query', required: true, schema: { type: 'string', format: 'date' } },
          { name: 'to', in: 'query', required: true, schema: { type: 'string', format: 'date' } },
          { name: 'timeZone', in: 'query', schema: { type: 'string', default: 'UTC' } },
        ],
        responses: ok,
      },
    },
    '/journal/calendar': {
      get: {
        tags: ['Journal'],
        summary: 'Calendar month view of play sessions',
        security: bearer,
        parameters: [
          {
            name: 'month',
            in: 'query',
            required: true,
            schema: { type: 'string', example: '2026-12' },
          },
          { name: 'timeZone', in: 'query', schema: { type: 'string', default: 'UTC' } },
        ],
        responses: ok,
      },
    },
    '/notifications/preferences': {
      get: {
        tags: ['Notifications'],
        summary: 'Read notification preferences',
        security: bearer,
        responses: ok,
      },
      patch: {
        tags: ['Notifications'],
        summary: 'Update notification preferences',
        security: securedWrite,
        requestBody: json({
          type: 'object',
          properties: {
            follow: { type: 'boolean' },
            followRequest: { type: 'boolean' },
            reviewLike: { type: 'boolean' },
            comment: { type: 'boolean' },
            reply: { type: 'boolean' },
            mention: { type: 'boolean' },
            releaseAlert: { type: 'boolean' },
          },
        }),
        responses: ok,
      },
    },
    '/users/me/avatar': {
      post: {
        tags: ['Profiles'],
        summary: 'Upload an avatar image (JPEG, PNG, WebP, GIF, max 5 MB)',
        security: securedWrite,
        responses: ok,
      },
    },
    '/users/me/banner': {
      post: {
        tags: ['Profiles'],
        summary: 'Upload a profile banner image (JPEG, PNG, WebP, GIF, max 5 MB)',
        security: securedWrite,
        responses: ok,
      },
    },
    '/users/{id}/mute': {
      put: {
        tags: ['Social'],
        summary: 'Mute a user so their activity is hidden from your feed',
        security: securedWrite,
        parameters: [id],
        responses: { ...ok, '204': response('Muted') },
      },
      delete: {
        tags: ['Social'],
        summary: 'Unmute a user',
        security: securedWrite,
        parameters: [id],
        responses: { ...ok, '204': response('Unmuted') },
      },
    },
    '/social/mutes': {
      get: {
        tags: ['Social'],
        summary: 'List muted users',
        security: bearer,
        responses: ok,
      },
    },
  },
};
