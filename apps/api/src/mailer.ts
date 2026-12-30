import nodemailer from 'nodemailer';
import { config } from './config';

export interface Mailer {
  sendVerification(email: string, token: string): Promise<void>;
  sendPasswordReset(email: string, token: string): Promise<void>;
  sendEmail?(email: string, subject: string, text: string): Promise<void>;
}

export function createMailer(): Mailer {
  const transport =
    config.NODE_ENV === 'production'
      ? null
      : nodemailer.createTransport({
          host: config.SMTP_HOST,
          port: config.SMTP_PORT,
          secure: config.SMTP_SECURE === 'true',
          auth: config.SMTP_USER
            ? { user: config.SMTP_USER, pass: config.SMTP_PASSWORD }
            : undefined,
          disableFileAccess: true,
          disableUrlAccess: true,
        });
  async function deliver(email: string, subject: string, text: string) {
    if (transport) {
      await transport.sendMail({ from: config.MAIL_FROM, to: email, subject, text });
      return;
    }
    await sendResendEmail(config.RESEND_API_KEY!, config.MAIL_FROM, email, subject, text);
  }
  async function send(email: string, subject: string, path: string, token: string) {
    const url = new URL(path, config.WEB_ORIGIN);
    url.searchParams.set('token', token);
    await deliver(
      email,
      subject,
      `${subject}\n\n${url.toString()}\n\nIf you did not request this, you can ignore this email.`,
    );
  }
  return {
    sendVerification: (email, token) =>
      send(email, 'Verify your GameLog email', '/verify-email', token),
    sendPasswordReset: (email, token) =>
      send(email, 'Reset your GameLog password', '/reset-password', token),
    sendEmail: async (email, subject, text) => {
      await deliver(email, subject, text);
    },
  };
}

/** HTTPS transport avoids SMTP restrictions on free hosting. Never log provider responses or secrets. */
export async function sendResendEmail(
  key: string,
  from: string,
  to: string,
  subject: string,
  text: string,
) {
  let response: Response;
  try {
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject, text }),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new Error('Email service unavailable');
  }
  if (!response.ok) throw new Error('Email service unavailable');
}
