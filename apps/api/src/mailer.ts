import nodemailer from 'nodemailer';
import { config } from './config';

export interface Mailer {
  sendVerification(email: string, token: string): Promise<void>;
  sendPasswordReset(email: string, token: string): Promise<void>;
  sendEmail?(email: string, subject: string, text: string): Promise<void>;
}

export function createMailer(): Mailer {
  const transport = nodemailer.createTransport({
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure: config.SMTP_SECURE === 'true',
    requireTLS: config.NODE_ENV === 'production' && config.SMTP_SECURE !== 'true',
    auth: config.SMTP_USER ? { user: config.SMTP_USER, pass: config.SMTP_PASSWORD } : undefined,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  async function send(email: string, subject: string, path: string, token: string) {
    const url = new URL(path, config.WEB_ORIGIN);
    url.searchParams.set('token', token);
    await transport.sendMail({
      from: config.MAIL_FROM,
      to: email,
      subject,
      text: `${subject}\n\n${url.toString()}\n\nIf you did not request this, you can ignore this email.`,
    });
  }
  return {
    sendVerification: (email, token) =>
      send(email, 'Verify your GameLog email', '/verify-email', token),
    sendPasswordReset: (email, token) =>
      send(email, 'Reset your GameLog password', '/reset-password', token),
    sendEmail: async (email, subject, text) => {
      await transport.sendMail({ from: config.MAIL_FROM, to: email, subject, text });
    },
  };
}
