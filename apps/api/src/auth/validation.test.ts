import { describe, expect, it } from 'vitest';
import { loginSchema, registerSchema } from './service';
import { hashPassword, tokenDigest, verifyPassword } from '../security';

describe('authentication primitives', () => {
  it('normalizes identities and rejects weak registration input', () => {
    expect(
      registerSchema.parse({
        email: ' USER@example.com ',
        username: 'Player_1',
        password: 'long-enough-password',
      }),
    ).toMatchObject({ email: 'user@example.com', username: 'player_1' });
    expect(
      registerSchema.safeParse({ email: 'bad', username: '!', password: 'short' }).success,
    ).toBe(false);
    expect(loginSchema.safeParse({ email: 'user@example.com', password: '' }).success).toBe(false);
  });
  it('hashes passwords and verifies only the correct password', async () => {
    const hash = await hashPassword('long-enough-password');
    expect(hash).toContain('$argon2id$');
    expect(await verifyPassword(hash, 'long-enough-password')).toBe(true);
    expect(await verifyPassword(hash, 'wrong-password')).toBe(false);
    expect(tokenDigest('one')).not.toBe(tokenDigest('two'));
  });
});
