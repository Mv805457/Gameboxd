import { createHash, randomBytes, randomUUID } from 'node:crypto';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import type { PrismaClient, Role } from '@prisma/client';
import type { RequestHandler } from 'express';
import { config } from './config';
import { AppError } from './errors';

export const newToken = () => randomBytes(32).toString('base64url');
export const tokenDigest = (token: string) => createHash('sha256').update(token).digest('hex');
export const hashPassword = (password: string) => argon2.hash(password, { type: argon2.argon2id });
export const verifyPassword = (hash: string, password: string) => argon2.verify(hash, password);

export function signAccessToken(userId: string, sessionId: string): string {
  return jwt.sign({ sid: sessionId }, config.ACCESS_TOKEN_SECRET, {
    algorithm: 'HS256',
    expiresIn: '15m',
    subject: userId,
    issuer: 'gamelog',
    audience: 'gamelog-web',
    jwtid: randomUUID(),
  });
}

export async function authenticateAccessToken(db: PrismaClient, token: string) {
  let payload: jwt.JwtPayload;
  try {
    const verified = jwt.verify(token, config.ACCESS_TOKEN_SECRET, {
      algorithms: ['HS256'],
      issuer: 'gamelog',
      audience: 'gamelog-web',
    });
    if (
      typeof verified === 'string' ||
      typeof verified.sub !== 'string' ||
      typeof verified.sid !== 'string' ||
      typeof verified.exp !== 'number'
    )
      throw new Error('Invalid claims');
    payload = verified;
  } catch {
    throw new AppError(401, 'UNAUTHENTICATED', 'Your session has expired.');
  }
  const session = await db.session.findUnique({
    where: { id: payload.sid as string },
    include: { user: true },
  });
  if (
    !session ||
    session.userId !== payload.sub ||
    session.revokedAt ||
    session.expiresAt <= new Date() ||
    session.user.suspendedAt ||
    !session.user.emailVerifiedAt
  ) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Your session has expired.');
  }
  return {
    userId: session.userId,
    sessionId: session.id,
    role: session.user.role,
    expiresAt: payload.exp! * 1000,
  };
}

export function requireAuth(db: PrismaClient): RequestHandler {
  return async (req, _res, next) => {
    const header = req.get('authorization');
    if (!header?.startsWith('Bearer '))
      throw new AppError(401, 'UNAUTHENTICATED', 'Please sign in.');
    const identity = await authenticateAccessToken(db, header.slice(7));
    req.auth = { userId: identity.userId, sessionId: identity.sessionId, role: identity.role };
    next();
  };
}

export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth || !roles.includes(req.auth.role))
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission to do that.');
    next();
  };
}

export function optionalAuth(db: PrismaClient): RequestHandler {
  return async (req, res, next) => {
    if (!req.get('authorization')) {
      next();
      return;
    }
    await requireAuth(db)(req, res, next);
  };
}
