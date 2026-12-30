import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendResendEmail } from './mailer';

describe('Resend HTTPS transport', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('sends the message via authenticated HTTPS', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    await sendResendEmail(
      'test-key',
      'GameLog <verified@example.com>',
      'user@example.com',
      'Verify',
      'link',
    );
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(options.headers.Authorization).toBe('Bearer test-key');
    expect(JSON.parse(options.body)).toEqual({
      from: 'GameLog <verified@example.com>',
      to: ['user@example.com'],
      subject: 'Verify',
      text: 'link',
    });
  });
  it('does not disclose provider errors or credentials', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
    await expect(sendResendEmail('secret', 'from', 'to', 'subject', 'text')).rejects.toThrow(
      'Email service unavailable',
    );
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('secret')));
    await expect(sendResendEmail('secret', 'from', 'to', 'subject', 'text')).rejects.toThrow(
      'Email service unavailable',
    );
  });
});
