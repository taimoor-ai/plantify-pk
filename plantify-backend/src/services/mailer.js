import nodemailer from 'nodemailer';
import env from '../config/env.js';

let transporter;
function getTransporter() {
  if (!env.SMTP_HOST) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    });
  }
  return transporter;
}

/**
 * Sends an e-mail. Never throws: a mail failure must not break the request that triggered it
 * (and must not reveal whether an account exists). Failures are logged.
 * Without SMTP_HOST (development) the message is printed to the console.
 */
export async function sendMail({ to, subject, text }) {
  const t = getTransporter();
  if (!t) {
    console.log(`\n--- [DEV MAIL] to: ${to}\nsubject: ${subject}\n${text}\n---\n`);
    return { delivered: false, dev: true };
  }
  try {
    await t.sendMail({ from: env.MAIL_FROM, to, subject, text });
    return { delivered: true };
  } catch (err) {
    console.error(`[mail] failed to send "${subject}" to ${to}: ${err.message}`);
    return { delivered: false };
  }
}

const link = (path, token) => `${env.CLIENT_URL.replace(/\/$/, '')}${path}?token=${token}`;

export const sendVerificationEmail = (user, token) =>
  sendMail({
    to: user.email,
    subject: 'Verify your Plantify.pk e-mail',
    text:
      `Hello ${user.name},\n\nPlease verify your e-mail address:\n${link('/verify-email', token)}\n\n` +
      `This link expires in 24 hours. If you did not create an account, ignore this message.`,
  });

export const sendPasswordResetEmail = (user, token) =>
  sendMail({
    to: user.email,
    subject: 'Reset your Plantify.pk password',
    text:
      `Hello ${user.name},\n\nUse this link to choose a new password:\n${link('/reset-password', token)}\n\n` +
      `The link expires in 30 minutes and works once. If you did not request this, you can ignore this message; your password is unchanged.`,
  });
