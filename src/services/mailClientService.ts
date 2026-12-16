import { auth } from '../lib/firebase';

export interface TriggerPaymentConfirmationInput {
  bookingDocId?: string;
  bookingId: string;
  email?: string | null;
  utr?: string | null;
  locale?: 'en' | 'ml';
}

export interface TriggerPaymentConfirmationResult {
  ok: boolean;
  sent: boolean;
  alreadySent?: boolean;
  reason?: string;
  messageId?: string;
}

const clientInFlight = new Map<
  string,
  Promise<TriggerPaymentConfirmationResult>
>();

export async function triggerPaymentConfirmationEmail(
  params: TriggerPaymentConfirmationInput
): Promise<TriggerPaymentConfirmationResult> {
  const cleanBookingId = params.bookingId.trim().toUpperCase();
  const cleanEmail = (params.email || '').trim();
  if (!cleanBookingId) {
    return { ok: false, sent: false, reason: 'missing_booking_id' };
  }
  if (!cleanEmail) {
    return { ok: true, sent: false, reason: 'no_email' };
  }

  const existing = clientInFlight.get(cleanBookingId);
  if (existing) {
    return existing;
  }

  const reqPromise = (async (): Promise<TriggerPaymentConfirmationResult> => {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      const currentUser = auth.currentUser;
      if (currentUser) {
        const token = await currentUser.getIdToken();
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
      }

      const res = await fetch('/api/mail/payment-confirmation', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          bookingDocId: params.bookingDocId,
          bookingId: cleanBookingId,
          email: cleanEmail,
          utr: (params.utr || '').trim() || undefined,
          locale: params.locale || 'en',
        }),
      });

      const data = (await res
        .json()
        .catch(() => ({}))) as Partial<TriggerPaymentConfirmationResult>;
      return {
        ok: Boolean(res.ok && data.ok !== false),
        sent: Boolean(data.sent),
        alreadySent: Boolean(data.alreadySent),
        reason: data.reason,
        messageId: data.messageId,
      };
    } catch (err) {
      console.warn('Payment confirmation email trigger skipped:', err);
      return { ok: false, sent: false, reason: 'network_error' };
    }
  })();

  clientInFlight.set(cleanBookingId, reqPromise);
  try {
    return await reqPromise;
  } finally {
    clientInFlight.delete(cleanBookingId);
  }
}
