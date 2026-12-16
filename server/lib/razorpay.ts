import 'dotenv/config';
import crypto from 'node:crypto';
import Razorpay from 'razorpay';

export interface RazorpayPublicConfig {
  configured: boolean;
  keyId: string | null;
  mode: 'live' | 'test' | 'unconfigured';
  webhookConfigured: boolean;
}

export interface CreateRazorpayOrderParams {
  amountPaise: number;
  receipt: string;
  notes?: Record<string, string>;
}

export interface RazorpayOrderSummary {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
}

export interface RazorpayPaymentSummary {
  id: string;
  orderId: string;
  amount: number;
  currency: string;
  status: string;
  method: string;
  captured: boolean;
  email: string;
  contact: string;
  utr: string;
}

function readRazorpayEnv(): {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
} {
  return {
    keyId: (process.env.RAZORPAY_KEY_ID || '').trim(),
    keySecret: (process.env.RAZORPAY_KEY_SECRET || '').trim(),
    webhookSecret: (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim(),
  };
}

export function isRazorpayConfigured(): boolean {
  const { keyId, keySecret } = readRazorpayEnv();
  return Boolean(keyId && keySecret);
}

export function getRazorpayPublicConfig(): RazorpayPublicConfig {
  const { keyId, keySecret, webhookSecret } = readRazorpayEnv();
  const configured = Boolean(keyId && keySecret);
  const mode: RazorpayPublicConfig['mode'] = !configured
    ? 'unconfigured'
    : keyId.startsWith('rzp_live_')
      ? 'live'
      : 'test';

  return {
    configured,
    keyId: configured ? keyId : null,
    mode,
    webhookConfigured: Boolean(webhookSecret),
  };
}

let cachedClient: Razorpay | null = null;
let cachedKeyId = '';

function getRazorpayClient(): Razorpay {
  const { keyId, keySecret } = readRazorpayEnv();
  if (!keyId || !keySecret) {
    throw new Error(
      'Razorpay is not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env.'
    );
  }
  if (!cachedClient || cachedKeyId !== keyId) {
    cachedClient = new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    });
    cachedKeyId = keyId;
  }
  return cachedClient;
}

export function sanitizeRazorpayError(err: unknown): string {
  const { keySecret, webhookSecret } = readRazorpayEnv();
  let msg = 'Razorpay request failed.';

  if (err && typeof err === 'object') {
    const maybeErr = err as {
      message?: unknown;
      description?: unknown;
      error?: { description?: unknown; code?: unknown; reason?: unknown };
    };
    if (typeof maybeErr.error?.description === 'string' && maybeErr.error.description) {
      msg = maybeErr.error.description;
    } else if (typeof maybeErr.description === 'string' && maybeErr.description) {
      msg = maybeErr.description;
    } else if (typeof maybeErr.message === 'string' && maybeErr.message) {
      msg = maybeErr.message;
    }
  } else if (typeof err === 'string' && err) {
    msg = err;
  }

  if (keySecret) msg = msg.split(keySecret).join('[REDACTED]');
  if (webhookSecret) msg = msg.split(webhookSecret).join('[REDACTED]');
  return msg.slice(0, 300);
}

function timingSafeHexEqual(aHex: string, bHex: string): boolean {
  const cleanA = String(aHex || '').trim().toLowerCase();
  const cleanB = String(bHex || '').trim().toLowerCase();
  if (!cleanA || cleanA.length !== cleanB.length) return false;
  if (!/^[a-f0-9]+$/.test(cleanA) || !/^[a-f0-9]+$/.test(cleanB)) {
    return false;
  }
  const bufA = Buffer.from(cleanA, 'hex');
  const bufB = Buffer.from(cleanB, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyRazorpaySignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const { keySecret } = readRazorpayEnv();
  if (!keySecret) return false;
  const orderId = String(params.orderId || '').trim();
  const paymentId = String(params.paymentId || '').trim();
  const signature = String(params.signature || '').trim();
  if (!orderId || !paymentId || !signature) return false;

  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  return timingSafeHexEqual(expected, signature);
}

export function verifyRazorpayWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string
): boolean {
  const { webhookSecret } = readRazorpayEnv();
  if (!webhookSecret || !rawBody || rawBody.length === 0) return false;
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');
  return timingSafeHexEqual(expected, signatureHeader);
}

export async function createRazorpayOrder(
  params: CreateRazorpayOrderParams
): Promise<RazorpayOrderSummary> {
  const client = getRazorpayClient();
  const amountPaise = Math.round(Number(params.amountPaise));
  if (!Number.isFinite(amountPaise) || amountPaise < 100) {
    throw new Error('Order amount must be at least ₹1 (100 paise).');
  }

  const cleanReceipt = String(params.receipt || `ALH-${Date.now()}`)
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 40);

  const cleanNotes: Record<string, string> = {};
  if (params.notes) {
    for (const [k, v] of Object.entries(params.notes).slice(0, 12)) {
      const cleanKey = String(k).trim().slice(0, 40);
      const cleanVal = String(v ?? '').trim().slice(0, 200);
      if (cleanKey && cleanVal) {
        cleanNotes[cleanKey] = cleanVal;
      }
    }
  }

  try {
    const order = await client.orders.create({
      amount: amountPaise,
      currency: 'INR',
      receipt: cleanReceipt,
      notes: cleanNotes,
    });

    return {
      id: String(order.id),
      amount: Number(order.amount),
      currency: String(order.currency || 'INR'),
      receipt: String(order.receipt || cleanReceipt),
      status: String(order.status || 'created'),
    };
  } catch (err) {
    throw new Error(sanitizeRazorpayError(err));
  }
}

export async function fetchRazorpayPayment(
  paymentId: string
): Promise<RazorpayPaymentSummary> {
  const cleanId = String(paymentId || '').trim();
  if (!/^pay_[a-zA-Z0-9]+$/.test(cleanId)) {
    throw new Error('Invalid Razorpay payment ID.');
  }

  const client = getRazorpayClient();
  try {
    const payment = await client.payments.fetch(cleanId);
    const acquirer = (payment as { acquirer_data?: Record<string, unknown> })
      .acquirer_data;
    const utrCandidate =
      (acquirer && typeof acquirer.rrn === 'string' && acquirer.rrn) ||
      (acquirer &&
        typeof acquirer.upi_transaction_id === 'string' &&
        acquirer.upi_transaction_id) ||
      (acquirer && typeof acquirer.auth_code === 'string' && acquirer.auth_code) ||
      cleanId;

    return {
      id: String(payment.id),
      orderId: String(payment.order_id || ''),
      amount: Number(payment.amount || 0),
      currency: String(payment.currency || 'INR'),
      status: String(payment.status || ''),
      method: String(payment.method || ''),
      captured: Boolean(payment.captured),
      email: typeof payment.email === 'string' ? payment.email : '',
      contact: typeof payment.contact === 'string' ? payment.contact : '',
      utr: String(utrCandidate).slice(0, 100),
    };
  } catch (err) {
    throw new Error(sanitizeRazorpayError(err));
  }
}
