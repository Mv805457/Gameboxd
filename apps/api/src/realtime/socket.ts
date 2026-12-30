import type { Server as HttpServer } from 'node:http';
import type { PrismaClient } from '@prisma/client';
import { Server } from 'socket.io';
import pino from 'pino';
import { config } from '../config';
import { authenticateAccessToken } from '../security';
import { realtimeEvents } from './events';

export function attachRealtime(server: HttpServer, db: PrismaClient) {
  const logger = pino();
  const io = new Server(server, {
    path: '/api/v1/socket.io',
    transports: ['websocket'],
    cors: { origin: config.WEB_ORIGIN, credentials: true },
    allowRequest: (req, callback) =>
      callback(null, !req.headers.origin || req.headers.origin === config.WEB_ORIGIN),
  });
  io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    if (typeof token !== 'string') return next(new Error('unauthorized'));
    void authenticateAccessToken(db, token)
      .then((identity) => {
        socket.data.identity = identity;
        next();
      })
      .catch(() => next(new Error('unauthorized')));
  });
  io.on('connection', (socket) => {
    const identity = socket.data.identity as {
      userId: string;
      sessionId: string;
      expiresAt: number;
    };
    void socket.join(`user:${identity.userId}`);
    void socket.join(`session:${identity.sessionId}`);
    const timeout = setTimeout(
      () => {
        socket.emit('auth:expired');
        socket.disconnect(true);
      },
      Math.max(0, identity.expiresAt - Date.now()),
    );
    socket.on('disconnect', () => clearTimeout(timeout));
  });
  const notify = (userId: string) => {
    void (async () => {
      const sockets = await io.in(`user:${userId}`).fetchSockets();
      await Promise.all(
        sockets.map(async (socket) => {
          try {
            const token = socket.handshake.auth.token;
            if (typeof token !== 'string') throw new Error('unauthorized');
            const identity = await authenticateAccessToken(db, token);
            if (identity.userId === userId) socket.emit('notifications:changed');
          } catch {
            socket.disconnect(true);
          }
        }),
      );
    })().catch(() => logger.error('Could not deliver realtime notification hint'));
  };
  const revokeSession = (sessionId: string) => {
    io.to(`session:${sessionId}`).emit('auth:revoked');
    io.in(`session:${sessionId}`).disconnectSockets(true);
  };
  const revokeUser = (userId: string) => {
    io.to(`user:${userId}`).emit('auth:revoked');
    io.in(`user:${userId}`).disconnectSockets(true);
  };
  realtimeEvents.on('notification', notify);
  realtimeEvents.on('session-revoked', revokeSession);
  realtimeEvents.on('user-sessions-revoked', revokeUser);
  return {
    io,
    close: () => {
      realtimeEvents.off('notification', notify);
      realtimeEvents.off('session-revoked', revokeSession);
      realtimeEvents.off('user-sessions-revoked', revokeUser);
      return new Promise<void>((resolve) => io.close(() => resolve()));
    },
  };
}
