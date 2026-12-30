import { afterEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { AppError, errorHandler } from './errors';
import { config } from './config';
import { createRawgProvider } from './games/provider';

function mockRes() {
  const res = {
    statusCode: 0,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('errorHandler', () => {
  it('maps ZodError, AppError, Prisma conflicts, invalid JSON, body-too-large, and unknown errors', () => {
    const req = { id: 'req-1', log: { error: vi.fn() } } as never;
    const next = vi.fn();

    const r1 = mockRes();
    try {
      z.string().min(5).parse('no');
    } catch (err) {
      errorHandler(err, req, r1 as never, next);
    }
    expect(r1.statusCode).toBe(400);

    const r2 = mockRes();
    errorHandler(new AppError(404, 'MISSING', 'Gone'), req, r2 as never, next);
    expect(r2.statusCode).toBe(404);

    const r3 = mockRes();
    errorHandler(
      new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: '6' }),
      req,
      r3 as never,
      next,
    );
    expect(r3.statusCode).toBe(409);

    const r4 = mockRes();
    errorHandler(
      new Prisma.PrismaClientKnownRequestError('ser', { code: 'P2034', clientVersion: '6' }),
      req,
      r4 as never,
      next,
    );
    expect(r4.statusCode).toBe(409);

    const syntaxErr = new SyntaxError('bad json') as SyntaxError & { body: string };
    syntaxErr.body = '{';
    const r5 = mockRes();
    errorHandler(syntaxErr, req, r5 as never, next);
    expect(r5.statusCode).toBe(400);

    const r6 = mockRes();
    errorHandler({ type: 'entity.too.large' }, req, r6 as never, next);
    expect(r6.statusCode).toBe(413);

    const r7 = mockRes();
    errorHandler(new Error('boom'), req, r7 as never, next);
    expect(r7.statusCode).toBe(500);
    expect(r7.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.', requestId: 'req-1' },
    });
  });
});

describe('RAWG provider', () => {
  const originalKey = config.RAWG_API_KEY;
  afterEach(() => {
    config.RAWG_API_KEY = originalKey;
    vi.restoreAllMocks();
  });

  it('fails closed with 503 when RAWG_API_KEY is missing', async () => {
    config.RAWG_API_KEY = '';
    const provider = createRawgProvider();
    await expect(provider.list({ page: '1' })).rejects.toMatchObject({
      status: 503,
      code: 'GAME_PROVIDER_UNCONFIGURED',
    });
  });

  it('keeps search matches with incomplete optional catalogue metadata', async () => {
    config.RAWG_API_KEY = 'unit-test-key';
    const provider = createRawgProvider();
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      Response.json({
        count: 2,
        next: null,
        results: [
          { id: 1, name: 'Portal', stores: null, genres: null, tags: null },
          {
            id: 2,
            name: 'Portal 2',
            platforms: null,
            stores: [{ store: { id: 1, name: 'Steam' } }],
          },
        ],
      }),
    );
    const page = await provider.list({ search: 'Portal' });
    expect(page.results).toMatchObject([
      { externalId: 1, genres: [], stores: [], tags: [] },
      { externalId: 2, platforms: [], stores: [{ id: 1, name: 'Steam', url: null }] },
    ]);
  });

  it('still rejects search matches without a valid game identifier', async () => {
    config.RAWG_API_KEY = 'unit-test-key';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      Response.json({ count: 1, next: null, results: [{ name: 'Missing id' }] }),
    );
    await expect(createRawgProvider().list({ search: 'Portal' })).rejects.toMatchObject({
      code: 'GAME_PROVIDER_INVALID_RESPONSE',
    });
  });

  it('maps list/detail responses, retries 5xx, and handles 404 and invalid payloads', async () => {
    config.RAWG_API_KEY = 'unit-test-key';
    const provider = createRawgProvider();
    const raw = {
      id: 42,
      name: 'Portal',
      slug: 'portal',
      background_image: 'https://img.example/p.jpg',
      released: '2007-10-10',
      rating: 4.5,
      description_raw: 'Test chambers',
      website: 'https://example.test',
      genres: [{ id: 2, name: 'Shooter', slug: 'shooter' }],
      platforms: [{ platform: { id: 4, name: 'PC' } }],
      developers: [{ name: 'Valve' }],
      publishers: [{ name: 'Valve' }],
    };

    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('err', { status: 500 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ count: 1, next: null, results: [raw] }), { status: 200 }),
      );
    const page = await provider.list({ search: 'portal' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(page.results[0]).toMatchObject({
      externalId: 42,
      name: 'Portal',
      platforms: ['PC'],
      developers: ['Valve'],
    });

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(raw), { status: 200 }));
    expect((await provider.detail(42)).name).toBe('Portal');

    fetchMock.mockResolvedValueOnce(new Response('missing', { status: 404 }));
    await expect(provider.detail(999)).rejects.toMatchObject({
      status: 404,
      code: 'GAME_NOT_FOUND',
    });

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ bad: true }), { status: 200 }));
    await expect(provider.detail(42)).rejects.toMatchObject({
      status: 502,
      code: 'GAME_PROVIDER_INVALID_RESPONSE',
    });
  });
});
