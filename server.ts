import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createMailDeliveryReceipt,
  getFirestoreDoc,
  markBookingEmailSent,
  verifyFirebaseIdToken,
} from './server/lib/firebaseServerAuth.ts';
import {
  isMailerConfigured,
  isValidEmailAddress,
  sendPaymentConfirmation,
  verifyMailer,
  type MailLocale,
} from './server/lib/mailer.ts';
import {
  createRazorpayOrder,
  fetchRazorpayPayment,
  getRazorpayPublicConfig,
  isRazorpayConfigured,
  sanitizeRazorpayError,
  verifyRazorpaySignature,
  verifyRazorpayWebhookSignature,
} from './server/lib/razorpay.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;

interface MailDispatchOutcome {
  ok: boolean;
  sent: boolean;
  alreadySent?: boolean;
  reason?: string;
  messageId?: string;
  message?: string;
}

const inFlightByBookingId = new Map<string, Promise<MailDispatchOutcome>>();
const sentBookingCache = new Set<string>();

function isValidDocId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}

function isValidBookingRef(id: string): boolean {
  return /^[A-Z0-9-]{5,40}$/.test(id);
}

async function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  // Raw body webhook must be registered before express.json() for HMAC verification.
  app.post(
    '/api/razorpay/webhook',
    express.raw({ type: 'application/json', limit: '256kb' }),
    (req, res) => {
      const config = getRazorpayPublicConfig();
      if (!config.webhookConfigured) {
        res.status(503).json({
          ok: false,
          message: 'RAZORPAY_WEBHOOK_SECRET is not configured on the server.',
        });
        return;
      }

      const sigHeader = req.headers['x-razorpay-signature'];
      const signature = typeof sigHeader === 'string' ? sigHeader.trim() : '';
      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');

      if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
        res.status(401).json({ ok: false, message: 'Invalid webhook signature.' });
        return;
      }

      try {
        const payload = JSON.parse(rawBody.toString('utf8')) as {
          event?: string;
          payload?: {
            payment?: {
              entity?: {
                id?: string;
                order_id?: string;
                status?: string;
                amount?: number;
              };
            };
          };
        };
        const event = String(payload.event || 'unknown');
        const entity = payload.payload?.payment?.entity;
        console.info('[razorpay] Verified webhook event:', {
          event,
          paymentId: entity?.id || null,
          orderId: entity?.order_id || null,
          status: entity?.status || null,
        });
        res.json({ ok: true, received: true, event });
      } catch {
        res.status(400).json({ ok: false, message: 'Malformed webhook JSON payload.' });
      }
    }
  );

  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      mailConfigured: isMailerConfigured(),
      razorpayConfigured: isRazorpayConfigured(),
    });
  });

  app.get('/api/razorpay/config', (_req, res) => {
    res.json({
      ok: true,
      ...getRazorpayPublicConfig(),
    });
  });

  app.post('/api/razorpay/create-order', async (req, res) => {
    const pubConfig = getRazorpayPublicConfig();
    if (!pubConfig.configured || !pubConfig.keyId) {
      res.status(503).json({
        ok: false,
        reason: 'razorpay_not_configured',
        message:
          'Razorpay is not configured on the server. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env.',
      });
      return;
    }

    const copies = Math.round(Number(req.body?.copies || 0));
    const deliveryMethod =
      req.body?.deliveryMethod === 'postal'
        ? 'postal'
        : req.body?.deliveryMethod === 'pickup'
          ? 'pickup'
          : null;

    if (!Number.isFinite(copies) || copies < 1 || !deliveryMethod) {
      res.status(400).json({
        ok: false,
        message: 'Valid copies count and deliveryMethod (postal or pickup) are required.',
      });
      return;
    }

    try {
      const pricingDoc = await getFirestoreDoc('settings/pricing');
      const fields = pricingDoc.exists ? pricingDoc.fields : {};

      const prebookingOpen =
        typeof fields.prebookingOpen === 'boolean' ? fields.prebookingOpen : true;
      const enableOnlinePayment =
        typeof fields.enableOnlinePayment === 'boolean'
          ? fields.enableOnlinePayment
          : true;
      const enablePostalDelivery =
        typeof fields.enablePostalDelivery === 'boolean'
          ? fields.enablePostalDelivery
          : true;
      const enableDirectPickup =
        typeof fields.enableDirectPickup === 'boolean'
          ? fields.enableDirectPickup
          : true;
      const maxCopies =
        typeof fields.maxCopies === 'number' && fields.maxCopies > 0
          ? fields.maxCopies
          : 20;
      const prebookPrice =
        typeof fields.prebookPrice === 'number' && fields.prebookPrice >= 0
          ? fields.prebookPrice
          : 250;
      const postalCharge =
        typeof fields.postalCharge === 'number' && fields.postalCharge >= 0
          ? fields.postalCharge
          : 60;

      if (!prebookingOpen) {
        res.status(403).json({
          ok: false,
          message: 'Pre-booking is currently closed.',
        });
        return;
      }
      if (!enableOnlinePayment) {
        res.status(403).json({
          ok: false,
          message: 'Online payment is currently disabled.',
        });
        return;
      }
      if (copies > maxCopies) {
        res.status(400).json({
          ok: false,
          message: `Maximum ${maxCopies} copies allowed per booking.`,
        });
        return;
      }
      if (deliveryMethod === 'postal' && !enablePostalDelivery) {
        res.status(400).json({
          ok: false,
          message: 'Postal delivery is currently disabled.',
        });
        return;
      }
      if (deliveryMethod === 'pickup' && !enableDirectPickup) {
        res.status(400).json({
          ok: false,
          message: 'Direct pickup is currently disabled.',
        });
        return;
      }

      const resolvedDeliveryCharge = deliveryMethod === 'postal' ? postalCharge : 0;
      const totalRupees = copies * prebookPrice + resolvedDeliveryCharge;
      const amountPaise = Math.round(totalRupees * 100);

      if (amountPaise < 100) {
        res.status(400).json({
          ok: false,
          message: 'Payable amount must be at least ₹1 for online Razorpay checkout.',
        });
        return;
      }

      const rawHint =
        typeof req.body?.receiptHint === 'string'
          ? req.body.receiptHint.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24)
          : '';
      const receipt = rawHint
        ? `ALH-${rawHint}`.slice(0, 40)
        : `ALH-${Date.now()}`;

      const rawNotes =
        req.body?.notes && typeof req.body.notes === 'object'
          ? (req.body.notes as Record<string, unknown>)
          : {};
      const notes: Record<string, string> = {
        copies: String(copies),
        deliveryMethod,
      };
      for (const [k, v] of Object.entries(rawNotes).slice(0, 8)) {
        if (typeof v === 'string' && v.trim()) {
          notes[k.slice(0, 32)] = v.trim().slice(0, 120);
        }
      }

      const order = await createRazorpayOrder({
        amountPaise,
        receipt,
        notes,
      });

      res.json({
        ok: true,
        keyId: pubConfig.keyId,
        mode: pubConfig.mode,
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        receipt: order.receipt,
        totalRupees,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        message: sanitizeRazorpayError(err),
      });
    }
  });

  app.post('/api/razorpay/verify-payment', async (req, res) => {
    if (!isRazorpayConfigured()) {
      res.status(503).json({
        ok: false,
        verified: false,
        message: 'Razorpay is not configured on the server.',
      });
      return;
    }

    const orderId =
      typeof req.body?.razorpay_order_id === 'string'
        ? req.body.razorpay_order_id.trim()
        : '';
    const paymentId =
      typeof req.body?.razorpay_payment_id === 'string'
        ? req.body.razorpay_payment_id.trim()
        : '';
    const signature =
      typeof req.body?.razorpay_signature === 'string'
        ? req.body.razorpay_signature.trim()
        : '';

    if (
      !/^order_[a-zA-Z0-9]+$/.test(orderId) ||
      !/^pay_[a-zA-Z0-9]+$/.test(paymentId) ||
      !/^[a-fA-F0-9]{64}$/.test(signature)
    ) {
      res.status(400).json({
        ok: false,
        verified: false,
        message: 'Invalid Razorpay verification parameters.',
      });
      return;
    }

    const validSig = verifyRazorpaySignature({
      orderId,
      paymentId,
      signature,
    });

    if (!validSig) {
      res.status(400).json({
        ok: false,
        verified: false,
        message: 'Razorpay payment signature verification failed.',
      });
      return;
    }

    try {
      const payment = await fetchRazorpayPayment(paymentId);
      if (payment.orderId !== orderId) {
        res.status(400).json({
          ok: false,
          verified: false,
          message: 'Payment order ID mismatch.',
        });
        return;
      }
      if (
        payment.currency !== 'INR' ||
        (payment.status !== 'captured' && payment.status !== 'authorized')
      ) {
        res.status(409).json({
          ok: false,
          verified: false,
          message: `Payment is not captured yet (status: ${payment.status}).`,
        });
        return;
      }

      res.json({
        ok: true,
        verified: true,
        orderId: payment.orderId,
        paymentId: payment.id,
        status: payment.status,
        captured: payment.captured,
        method: payment.method,
        utr: payment.utr,
        amountPaise: payment.amount,
        amountRupees: Math.round((payment.amount / 100) * 100) / 100,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        verified: false,
        message: sanitizeRazorpayError(err),
      });
    }
  });

  app.post('/api/razorpay/admin-check', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';
    if (!token) {
      res.status(401).json({ ok: false, message: 'Authentication required.' });
      return;
    }

    const bookingDocId =
      typeof req.body?.bookingDocId === 'string'
        ? req.body.bookingDocId.trim()
        : '';
    if (!isValidDocId(bookingDocId)) {
      res.status(400).json({ ok: false, message: 'Invalid bookingDocId.' });
      return;
    }

    try {
      await verifyFirebaseIdToken(token);
      const bookingDoc = await getFirestoreDoc(`bookings/${bookingDocId}`, token);
      if (!bookingDoc.exists) {
        res.status(404).json({ ok: false, message: 'Booking not found.' });
        return;
      }
      const razorpayPaymentId = String(
        bookingDoc.fields.razorpayPaymentId || req.body?.razorpayPaymentId || ''
      ).trim();
      if (!razorpayPaymentId) {
        res.status(400).json({
          ok: false,
          message: 'No Razorpay payment ID is linked to this booking.',
        });
        return;
      }
      if (!isRazorpayConfigured()) {
        res.status(503).json({
          ok: false,
          message: 'Razorpay credentials are not configured on the server.',
        });
        return;
      }
      const payment = await fetchRazorpayPayment(razorpayPaymentId);
      res.json({ ok: true, payment });
    } catch (err) {
      res.status(400).json({
        ok: false,
        message: sanitizeRazorpayError(err),
      });
    }
  });

  app.post('/api/mail/test', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';
    if (!token) {
      res.status(401).json({ ok: false, message: 'Authentication required.' });
      return;
    }

    try {
      await verifyFirebaseIdToken(token);
    } catch {
      res.status(401).json({ ok: false, message: 'Invalid authentication token.' });
      return;
    }

    const to = typeof req.body?.to === 'string' ? req.body.to.trim() : '';
    const name =
      typeof req.body?.name === 'string' && req.body.name.trim()
        ? req.body.name.trim().slice(0, 120)
        : 'Test Subscriber';
    const amount = req.body?.amount ?? 180;
    const utr =
      typeof req.body?.utr === 'string' && req.body.utr.trim()
        ? req.body.utr.trim().slice(0, 100)
        : 'UTR-TEST-0001';
    const locale: MailLocale = req.body?.locale === 'ml' ? 'ml' : 'en';

    if (!isValidEmailAddress(to)) {
      res.status(400).json({ ok: false, message: 'Provide a valid recipient email address.' });
      return;
    }

    if (!isMailerConfigured()) {
      res.status(503).json({
        ok: false,
        message: 'SMTP is not configured. Set SMTP_HOST, SMTP_USER, and SMTP_PASS in .env.',
      });
      return;
    }

    try {
      const result = await sendPaymentConfirmation({
        name,
        email: to,
        amount,
        utr,
        locale,
      });
      res.json({ ok: true, messageId: result.messageId });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to send test email.';
      res.status(502).json({ ok: false, message: msg });
    }
  });

  app.post('/api/mail/payment-confirmation', async (req, res) => {
    const rawBookingId =
      typeof req.body?.bookingId === 'string' ? req.body.bookingId.trim().toUpperCase() : '';
    const rawDocId =
      typeof req.body?.bookingDocId === 'string' ? req.body.bookingDocId.trim() : '';
    const bodyEmail =
      typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const bodyUtr =
      typeof req.body?.utr === 'string' ? req.body.utr.trim().slice(0, 100) : '';
    const locale: MailLocale = req.body?.locale === 'ml' ? 'ml' : 'en';

    if (!isValidBookingRef(rawBookingId)) {
      res.status(400).json({ ok: false, sent: false, message: 'Invalid bookingId.' });
      return;
    }
    if (rawDocId && !isValidDocId(rawDocId)) {
      res.status(400).json({ ok: false, sent: false, message: 'Invalid bookingDocId.' });
      return;
    }

    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';

    let subscriberName = '';
    let subscriberEmail = '';
    let amount: number | string = 180;
    let utr = bodyUtr;
    let verifiedByAdmin = false;

    try {
      if (token) {
        await verifyFirebaseIdToken(token);
        if (!rawDocId) {
          res.status(400).json({
            ok: false,
            sent: false,
            message: 'bookingDocId is required for admin verification emails.',
          });
          return;
        }

        // Firestore REST read enforces isAdmin() via the caller's Firebase ID token.
        const bookingDoc = await getFirestoreDoc(`bookings/${rawDocId}`, token);
        if (!bookingDoc.exists) {
          res.status(404).json({ ok: false, sent: false, message: 'Booking not found.' });
          return;
        }

        const docBookingId = String(bookingDoc.fields.bookingId || '').toUpperCase();
        if (docBookingId !== rawBookingId) {
          res.status(400).json({ ok: false, sent: false, message: 'Booking ID mismatch.' });
          return;
        }

        const paymentStatus = String(bookingDoc.fields.paymentStatus || '');
        if (paymentStatus !== 'verified' && paymentStatus !== 'paid') {
          res.status(409).json({
            ok: false,
            sent: false,
            reason: 'not_verified',
            message: 'Confirmation email is sent only after payment is marked verified or paid.',
          });
          return;
        }

        if (bookingDoc.fields.confirmationEmailSent === true) {
          sentBookingCache.add(rawBookingId);
          res.json({ ok: true, sent: false, alreadySent: true });
          return;
        }

        subscriberName = String(bookingDoc.fields.fullName || 'Subscriber');
        subscriberEmail = String(bookingDoc.fields.email || bodyEmail || '').trim();
        amount =
          typeof bookingDoc.fields.totalAmount === 'number'
            ? bookingDoc.fields.totalAmount
            : 180;
        utr = String(bookingDoc.fields.utr || bodyUtr || rawBookingId).trim();
        verifiedByAdmin = true;
      } else {
        // Public online payment confirmation (only when bookingStatuses confirms online + paid/verified)
        const statusDoc = await getFirestoreDoc(`bookingStatuses/${rawBookingId}`);
        if (!statusDoc.exists) {
          res.status(404).json({ ok: false, sent: false, message: 'Booking status not found.' });
          return;
        }

        const paymentMethod = String(statusDoc.fields.paymentMethod || '');
        const paymentStatus = String(statusDoc.fields.paymentStatus || '');
        const campusId = statusDoc.fields.campusId;
        const statusPaymentId = String(statusDoc.fields.razorpayPaymentId || '').trim();

        if (
          paymentMethod !== 'online' ||
          (!campusId && !statusPaymentId) ||
          (paymentStatus !== 'paid' && paymentStatus !== 'verified')
        ) {
          res.status(403).json({
            ok: false,
            sent: false,
            reason: 'not_verified',
            message: 'Confirmation email requires a verified or online paid booking.',
          });
          return;
        }

        if (statusPaymentId && isRazorpayConfigured()) {
          const rzpPayment = await fetchRazorpayPayment(statusPaymentId);
          if (
            rzpPayment.status !== 'captured' &&
            rzpPayment.status !== 'authorized'
          ) {
            res.status(403).json({
              ok: false,
              sent: false,
              reason: 'not_verified',
              message: 'Razorpay payment is not captured.',
            });
            return;
          }
          if (!bodyUtr && rzpPayment.utr) {
            utr = rzpPayment.utr;
          }
        }

        subscriberName = String(statusDoc.fields.studentName || 'Subscriber');
        subscriberEmail = bodyEmail;
        amount =
          typeof statusDoc.fields.totalAmount === 'number'
            ? statusDoc.fields.totalAmount
            : 180;
        utr = utr || bodyUtr || rawBookingId;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authorization failed.';
      res.status(401).json({ ok: false, sent: false, message: msg });
      return;
    }

    if (!subscriberEmail || !isValidEmailAddress(subscriberEmail)) {
      res.json({
        ok: true,
        sent: false,
        reason: 'no_valid_email',
      });
      return;
    }

    if (sentBookingCache.has(rawBookingId)) {
      res.json({ ok: true, sent: false, alreadySent: true });
      return;
    }

    const existingPromise = inFlightByBookingId.get(rawBookingId);
    if (existingPromise) {
      await existingPromise.catch(() => null);
      res.json({ ok: true, sent: false, alreadySent: true });
      return;
    }

    const task = (async (): Promise<MailDispatchOutcome> => {
      const receiptDoc = await getFirestoreDoc(
        `mailDeliveryReceipts/${rawBookingId}`,
        verifiedByAdmin ? token : undefined
      );
      if (receiptDoc.exists) {
        sentBookingCache.add(rawBookingId);
        return { ok: true, sent: false, alreadySent: true };
      }

      if (!isMailerConfigured()) {
        return {
          ok: false,
          sent: false,
          reason: 'smtp_not_configured',
          message: 'SMTP credentials are not configured on the server.',
        };
      }

      const mailRes = await sendPaymentConfirmation({
        name: subscriberName,
        email: subscriberEmail,
        amount,
        utr,
        locale,
      });

      await createMailDeliveryReceipt(
        rawBookingId,
        utr || null,
        mailRes.messageId,
        verifiedByAdmin ? token : undefined
      );

      if (verifiedByAdmin && rawDocId && token) {
        await markBookingEmailSent(rawDocId, token);
      }

      sentBookingCache.add(rawBookingId);
      return {
        ok: true,
        sent: true,
        messageId: mailRes.messageId,
      };
    })();

    inFlightByBookingId.set(rawBookingId, task);

    try {
      const outcome = await task;
      if (!outcome.ok && outcome.reason === 'smtp_not_configured') {
        res.status(503).json(outcome);
        return;
      }
      res.json(outcome);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to dispatch confirmation email.';
      res.status(502).json({ ok: false, sent: false, message: msg });
    } finally {
      inFlightByBookingId.delete(rawBookingId);
    }
  });

  const distDir = path.resolve(__dirname, 'dist');
  const distIndex = path.join(distDir, 'index.html');
  const useStaticDist =
    process.env.NODE_ENV === 'production' ||
    (process.env.NODE_ENV !== 'development' && fs.existsSync(distIndex));

  if (useStaticDist) {
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(distIndex);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  return app;
}

const app = await createApp();

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[server] Listening on http://0.0.0.0:${PORT}`);
  void verifyMailer();
});
