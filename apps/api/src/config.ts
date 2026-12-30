import 'dotenv/config';
import { z } from 'zod';

const environment = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  HOST: z.string().default('127.0.0.1'),
  WEB_ORIGIN: z.string().url().default('http://localhost:5173'),
  DATABASE_URL: z.string().min(1),
  DIRECT_URL: z.string().min(1),
  ACCESS_TOKEN_SECRET: z.string().min(32),
  RAWG_API_KEY: z.string().optional(),
  TEST_CATALOG: z.enum(['true', 'false']).default('false'),
  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().int().default(1025),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_SECURE: z.enum(['true', 'false']).default('false'),
  MAIL_FROM: z.string().default('GameLog <noreply@example.test>'),
  REDIS_URL: z.string().optional(),
});

export const config = environment.parse(process.env);
if (config.NODE_ENV === 'production' && config.WEB_ORIGIN.startsWith('http://')) {
  throw new Error('WEB_ORIGIN must use HTTPS in production');
}
if (
  config.NODE_ENV === 'production' &&
  config.ACCESS_TOKEN_SECRET === 'replace-with-a-long-random-secret-at-least-32-characters'
) {
  throw new Error('Set a unique ACCESS_TOKEN_SECRET in production');
}
if (config.TEST_CATALOG === 'true' && config.NODE_ENV !== 'test')
  throw new Error('The synthetic catalogue is available only in test mode');
