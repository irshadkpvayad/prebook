import 'dotenv/config';
import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

export type MailLocale = 'en' | 'ml';

export interface SendMailOptions {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
}

export interface PaymentConfirmationParams {
  name: string;
  email: string;
  amount: number | string;
  utr?: string | null;
  locale?: MailLocale;
}

export interface MailSendResult {
  messageId: string;
  accepted: string[];
}

export interface MailVerifyResult {
  ok: boolean;
  configured: boolean;
  message: string;
}

// Switch to 'ml' when you want Malayalam as the default email language.
export const DEFAULT_MAIL_LOCALE: MailLocale = 'en';

interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

function readSmtpConfig(): SmtpConfig {
  const host = (process.env.SMTP_HOST || '').trim();
  const rawPort = Number(process.env.SMTP_PORT || 587);
  const port = Number.isFinite(rawPort) && rawPort > 0 ? rawPort : 587;
  const secureEnv = (process.env.SMTP_SECURE || '').trim().toLowerCase();
  const secure = secureEnv ? secureEnv === 'true' : port === 465;
  const user = (process.env.SMTP_USER || '').trim();
  const pass = process.env.SMTP_PASS || '';
  const from =
    (process.env.MAIL_FROM || '').trim() ||
    'Darul Huda Magazine Team <no-reply@example.com>';

  return { host, port, secure, user, pass, from };
}

export function isMailerConfigured(): boolean {
  const cfg = readSmtpConfig();
  return Boolean(cfg.host && cfg.user && cfg.pass);
}

let cachedTransporter: Transporter | null = null;
let cachedConfigKey = '';

function getTransporter(): Transporter {
  const cfg = readSmtpConfig();
  if (!cfg.host || !cfg.user || !cfg.pass) {
    throw new Error(
      'SMTP configuration is incomplete. Set SMTP_HOST, SMTP_USER, and SMTP_PASS in your environment.'
    );
  }

  const nextKey = `${cfg.host}|${cfg.port}|${cfg.secure}|${cfg.user}`;
  if (!cachedTransporter || cachedConfigKey !== nextKey) {
    cachedTransporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: {
        user: cfg.user,
        pass: cfg.pass,
      },
      pool: true,
      maxConnections: 3,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });
    cachedConfigKey = nextKey;
  }

  return cachedTransporter;
}

function sanitizeMailerError(err: unknown): string {
  const cfg = readSmtpConfig();
  const raw =
    err instanceof Error ? err.message : typeof err === 'string' ? err : 'Unknown SMTP error';
  let sanitized = raw;
  if (cfg.pass) {
    sanitized = sanitized.split(cfg.pass).join('[REDACTED]');
  }
  if (cfg.user) {
    sanitized = sanitized.split(cfg.user).join('[SMTP_USER]');
  }
  return sanitized;
}

function logMailerError(context: string, err: unknown): void {
  const safeMessage = sanitizeMailerError(err);
  const meta =
    err && typeof err === 'object'
      ? {
          code: (err as { code?: unknown }).code,
          command: (err as { command?: unknown }).command,
          responseCode: (err as { responseCode?: unknown }).responseCode,
        }
      : {};
  console.error(`[mailer] ${context}:`, safeMessage, meta);
}

function stripHeaderNewlines(value: string): string {
  return String(value || '')
    .replace(/[\r\n]+/g, ' ')
    .trim();
}

export function isValidEmailAddress(email: string): boolean {
  const clean = stripHeaderNewlines(email);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean) && clean.length <= 254;
}

function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function verifyMailer(): Promise<MailVerifyResult> {
  if (!isMailerConfigured()) {
    const msg =
      'SMTP credentials not configured yet (set SMTP_HOST, SMTP_USER, SMTP_PASS in .env).';
    console.warn(`[mailer] ${msg}`);
    return { ok: false, configured: false, message: msg };
  }

  const cfg = readSmtpConfig();
  try {
    const transporter = getTransporter();
    await transporter.verify();
    console.info(
      `[mailer] SMTP connection verified (${cfg.host}:${cfg.port}, secure=${cfg.secure}).`
    );
    return { ok: true, configured: true, message: 'SMTP connection verified.' };
  } catch (err) {
    logMailerError('SMTP verification failed', err);
    return {
      ok: false,
      configured: true,
      message: sanitizeMailerError(err),
    };
  }
}

export async function sendMail(
  options: SendMailOptions
): Promise<MailSendResult> {
  const to = stripHeaderNewlines(options.to);
  if (!isValidEmailAddress(to)) {
    throw new Error('Invalid recipient email address.');
  }

  const subject = stripHeaderNewlines(options.subject).slice(0, 200);
  if (!subject) {
    throw new Error('Email subject is required.');
  }

  const cfg = readSmtpConfig();
  const transporter = getTransporter();

  try {
    const info = await transporter.sendMail({
      from: cfg.from,
      to,
      subject,
      html: options.html,
      text: options.text,
      ...(options.replyTo ? { replyTo: stripHeaderNewlines(options.replyTo) } : {}),
    });

    console.info(`[mailer] Email dispatched (messageId=${info.messageId}).`);
    return {
      messageId: info.messageId,
      accepted: Array.isArray(info.accepted)
        ? info.accepted.map((item) => String(item))
        : [],
    };
  } catch (err) {
    logMailerError('Failed to send email', err);
    throw new Error(`Email delivery failed: ${sanitizeMailerError(err)}`);
  }
}

interface LocalizedConfirmationCopy {
  langAttr: string;
  brandTitle: string;
  badgeText: string;
  greeting: (name: string) => string;
  headline: string;
  confirmationSentence: (amountFormatted: string) => string;
  subscriberLabel: string;
  amountLabel: string;
  utrLabel: string;
  deliveryLabel: string;
  deliveryFreeValue: string;
  deliveryNote: string;
  footerNote: string;
  subject: (amountFormatted: string) => string;
}

const PAYMENT_CONFIRMATION_COPY: Record<MailLocale, LocalizedConfirmationCopy> = {
  en: {
    langAttr: 'en',
    brandTitle: 'Darul Huda Magazine',
    badgeText: 'Payment Confirmed',
    greeting: (name) => `Assalamu Alaikum ${name},`,
    headline: 'Subscription Payment Received',
    confirmationSentence: (amountFormatted) =>
      `Your payment of ₹${amountFormatted} for the Darul Huda magazine annual subscription has been received.`,
    subscriberLabel: 'Subscriber Name',
    amountLabel: 'Amount Paid',
    utrLabel: 'UTR / Reference No.',
    deliveryLabel: 'Delivery',
    deliveryFreeValue: 'Free Delivery',
    deliveryNote:
      'Delivery is free — there are no additional shipping charges for your subscription.',
    footerNote:
      'Thank you for supporting Darul Huda Magazine. Keep this email for your records.',
    subject: (amountFormatted) =>
      `Payment Confirmed (₹${amountFormatted}) — Darul Huda Magazine Annual Subscription`,
  },
  ml: {
    langAttr: 'ml',
    brandTitle: 'ദാറുൽ ഹുദാ മാഗസിൻ',
    badgeText: 'പേയ്‌മെന്റ് സ്ഥിരീകരിച്ചു',
    greeting: (name) => `അസ്സലാമു അലൈക്കും ${name},`,
    headline: 'വാർഷിക വരിസംഖ്യ ലഭിച്ചു',
    confirmationSentence: (amountFormatted) =>
      `ദാറുൽ ഹുദാ മാഗസിൻ വാർഷിക സബ്‌സ്‌ക്രിപ്‌ഷനായുള്ള ₹${amountFormatted} പേയ്‌മെന്റ് വിജയകരമായി ലഭിച്ചിരിക്കുന്നു.`,
    subscriberLabel: 'വരിക്കാരന്റെ പേര്',
    amountLabel: 'അടച്ച തുക',
    utrLabel: 'UTR / റഫറൻസ് നമ്പർ',
    deliveryLabel: 'ഡെലിവറി',
    deliveryFreeValue: 'സൗജന്യ ഡെലിവറി',
    deliveryNote:
      'ഡെലിവറി തികച്ചും സൗജന്യമാണ് — അധിക ഷിപ്പിംഗ് ചാർജുകൾ ഇല്ല.',
    footerNote:
      'ദാറുൽ ഹുദാ മാഗസിനൊപ്പം ചേർന്നതിന് നന്ദി. ഈ ഇമെയിൽ റഫറൻസിനായി സൂക്ഷിക്കുക.',
    subject: (amountFormatted) =>
      `പേയ്‌മെന്റ് സ്ഥിരീകരിച്ചു (₹${amountFormatted}) — ദാറുൽ ഹുദാ മാഗസിൻ`,
  },
};

function formatInrAmount(amount: number | string): string {
  const num = Number(amount);
  if (Number.isFinite(num)) {
    return Number.isInteger(num) ? String(num) : num.toFixed(2);
  }
  const fallback = String(amount || '180').replace(/[^\d.]/g, '');
  return fallback || '180';
}

export function buildPaymentConfirmationEmail(params: PaymentConfirmationParams): {
  subject: string;
  html: string;
  text: string;
} {
  const locale: MailLocale = params.locale || DEFAULT_MAIL_LOCALE;
  const copy = PAYMENT_CONFIRMATION_COPY[locale] || PAYMENT_CONFIRMATION_COPY.en;

  const cleanName = (params.name || 'Subscriber').trim();
  const cleanUtr = (params.utr || '').trim() || 'Recorded / Verified';
  const amountFormatted = formatInrAmount(params.amount);

  const safeName = escapeHtml(cleanName);
  const safeUtr = escapeHtml(cleanUtr);
  const safeAmount = escapeHtml(amountFormatted);
  const confirmationLine = copy.confirmationSentence(amountFormatted);

  const subject = copy.subject(amountFormatted);

  const html = `<!DOCTYPE html>
<html lang="${copy.langAttr}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f8fafc;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
          <tr>
            <td style="height:4px;background-color:#0f766e;font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:28px 24px 24px 24px;">
              <div style="display:inline-block;padding:4px 10px;border-radius:6px;background-color:#ecfdf5;border:1px solid #a7f3d0;color:#047857;font-size:12px;font-weight:700;margin-bottom:14px;">
                ${escapeHtml(copy.badgeText)}
              </div>
              <h1 style="margin:0 0 8px 0;font-size:20px;line-height:1.3;color:#0f172a;">
                ${escapeHtml(copy.headline)}
              </h1>
              <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#334155;">
                ${escapeHtml(copy.greeting(cleanName))}
              </p>
              <p style="margin:0 0 20px 0;font-size:15px;line-height:1.6;color:#0f172a;font-weight:500;">
                ${escapeHtml(confirmationLine)}
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;margin-bottom:18px;">
                <tr>
                  <td style="padding:12px 16px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;">
                    ${escapeHtml(copy.subscriberLabel)}
                  </td>
                  <td align="right" style="padding:12px 16px;border-bottom:1px solid #e2e8f0;font-size:14px;font-weight:600;color:#0f172a;">
                    ${safeName}
                  </td>
                </tr>
                <tr>
                  <td style="padding:12px 16px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;">
                    ${escapeHtml(copy.amountLabel)}
                  </td>
                  <td align="right" style="padding:12px 16px;border-bottom:1px solid #e2e8f0;font-size:14px;font-weight:700;color:#0f766e;">
                    &#8377;${safeAmount}
                  </td>
                </tr>
                <tr>
                  <td style="padding:12px 16px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;">
                    ${escapeHtml(copy.utrLabel)}
                  </td>
                  <td align="right" style="padding:12px 16px;border-bottom:1px solid #e2e8f0;font-size:14px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-weight:600;color:#0f172a;">
                    ${safeUtr}
                  </td>
                </tr>
                <tr>
                  <td style="padding:12px 16px;font-size:13px;color:#64748b;">
                    ${escapeHtml(copy.deliveryLabel)}
                  </td>
                  <td align="right" style="padding:12px 16px;font-size:14px;font-weight:600;color:#047857;">
                    ${escapeHtml(copy.deliveryFreeValue)}
                  </td>
                </tr>
              </table>

              <div style="padding:12px 14px;border-radius:8px;background-color:#f0fdf4;border:1px solid #bbf7d0;font-size:13px;line-height:1.5;color:#166534;margin-bottom:20px;">
                ${escapeHtml(copy.deliveryNote)}
              </div>

              <p style="margin:0;font-size:12px;line-height:1.5;color:#64748b;">
                ${escapeHtml(copy.footerNote)}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    copy.brandTitle,
    '='.repeat(copy.brandTitle.length),
    '',
    copy.greeting(cleanName),
    '',
    confirmationLine,
    '',
    `${copy.subscriberLabel}: ${cleanName}`,
    `${copy.amountLabel}: ₹${amountFormatted}`,
    `${copy.utrLabel}: ${cleanUtr}`,
    `${copy.deliveryLabel}: ${copy.deliveryFreeValue}`,
    '',
    copy.deliveryNote,
    '',
    copy.footerNote,
  ].join('\n');

  return { subject, html, text };
}

export async function sendPaymentConfirmation(
  params: PaymentConfirmationParams
): Promise<MailSendResult> {
  const { subject, html, text } = buildPaymentConfirmationEmail(params);
  return sendMail({
    to: params.email,
    subject,
    html,
    text,
  });
}
