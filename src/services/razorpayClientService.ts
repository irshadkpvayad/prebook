import { auth } from '../lib/firebase';
import type { DeliveryMethod, OnlineGatewayMode } from '../types';

export interface RazorpayConfigResponse {
  configured: boolean;
  keyId: string | null;
  mode: 'live' | 'test' | 'unconfigured';
  webhookConfigured: boolean;
  apiReachable?: boolean;
}

export interface RazorpayVerifiedResult {
  orderId: string;
  paymentId: string;
  status: string;
  captured: boolean;
  method: string;
  utr: string;
  amountPaise: number;
  amountRupees: number;
}

export interface RazorpayCheckoutParams {
  copies: number;
  deliveryMethod: DeliveryMethod;
  receiptHint?: string;
  brandName?: string;
  description?: string;
  themeColor?: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  notes?: Record<string, string>;
}

interface RazorpayHandlerSuccess {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayFailureResponse {
  error?: {
    description?: string;
    reason?: string;
    code?: string;
  };
}

interface RazorpayCheckoutInstance {
  open: () => void;
  on: (
    event: 'payment.failed',
    cb: (response: RazorpayFailureResponse) => void
  ) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayCheckoutInstance;
  }
}

export class RazorpayCancelledError extends Error {
  constructor(message = 'Payment cancelled before completion.') {
    super(message);
    this.name = 'RazorpayCancelledError';
  }
}

let cachedConfigPromise: Promise<RazorpayConfigResponse> | null = null;
let checkoutScriptPromise: Promise<void> | null = null;

export async function getRazorpayConfig(
  forceRefresh = false
): Promise<RazorpayConfigResponse> {
  if (!forceRefresh && cachedConfigPromise) {
    return cachedConfigPromise;
  }

  const req = fetch('/api/razorpay/config', {
    headers: { Accept: 'application/json' },
  })
    .then(async (res) => {
      const ct = res.headers.get('content-type') || '';
      if (!res.ok || !ct.includes('application/json')) {
        cachedConfigPromise = null;
        return {
          configured: false,
          keyId: null,
          mode: 'unconfigured' as const,
          webhookConfigured: false,
          apiReachable: false,
        };
      }
      const data = (await res.json()) as Partial<RazorpayConfigResponse>;
      return {
        configured: Boolean(data.configured),
        keyId: typeof data.keyId === 'string' ? data.keyId : null,
        mode:
          data.mode === 'live' || data.mode === 'test'
            ? data.mode
            : ('unconfigured' as const),
        webhookConfigured: Boolean(data.webhookConfigured),
        apiReachable: true,
      };
    })
    .catch(() => {
      cachedConfigPromise = null;
      return {
        configured: false,
        keyId: null,
        mode: 'unconfigured' as const,
        webhookConfigured: false,
        apiReachable: false,
      };
    });

  cachedConfigPromise = req;
  return req;
}

export function resolveEffectiveOnlineGateway(
  mode: OnlineGatewayMode | undefined,
  razorpayConfigured: boolean
): 'razorpay' | 'upi_qr' {
  if (mode === 'upi_qr') return 'upi_qr';
  if (mode === 'razorpay') return 'razorpay';
  return razorpayConfigured ? 'razorpay' : 'upi_qr';
}

export function loadRazorpayCheckoutScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Razorpay Checkout requires a browser environment.'));
  }
  if (window.Razorpay) {
    return Promise.resolve();
  }
  if (checkoutScriptPromise) {
    return checkoutScriptPromise;
  }

  checkoutScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          checkoutScriptPromise = null;
          reject(new Error('Failed to load Razorpay Checkout script.'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      checkoutScriptPromise = null;
      reject(new Error('Failed to load Razorpay Checkout. Please check your connection.'));
    };
    document.head.appendChild(script);
  });

  return checkoutScriptPromise;
}

export async function runRazorpayCheckoutFlow(
  params: RazorpayCheckoutParams
): Promise<RazorpayVerifiedResult> {
  await loadRazorpayCheckoutScript();
  if (!window.Razorpay) {
    throw new Error('Razorpay Checkout failed to initialize.');
  }

  const orderRes = await fetch('/api/razorpay/create-order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      copies: params.copies,
      deliveryMethod: params.deliveryMethod,
      receiptHint: params.receiptHint,
      notes: params.notes,
    }),
  });

  const orderCt = orderRes.headers.get('content-type') || '';
  if (!orderCt.includes('application/json')) {
    throw new Error(
      'Razorpay API (/api/razorpay/create-order) is unreachable on this host. Ensure the backend API and RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET environment variables are deployed.'
    );
  }

  const orderData = (await orderRes.json().catch(() => ({}))) as {
    ok?: boolean;
    keyId?: string;
    orderId?: string;
    amount?: number;
    currency?: string;
    message?: string;
  };

  if (
    !orderRes.ok ||
    !orderData.ok ||
    !orderData.keyId ||
    !orderData.orderId ||
    !orderData.amount
  ) {
    throw new Error(
      orderData.message || 'Could not initialize Razorpay order. Please try again.'
    );
  }

  return new Promise<RazorpayVerifiedResult>((resolve, reject) => {
    let settled = false;

    const rzp = new window.Razorpay!({
      key: orderData.keyId,
      amount: orderData.amount,
      currency: orderData.currency || 'INR',
      name: params.brandName || 'Darul Huda Students Union',
      description:
        params.description ||
        `Al-HUDA Magazine (${params.copies} ${params.copies === 1 ? 'copy' : 'copies'})`,
      order_id: orderData.orderId,
      prefill: {
        name: params.prefill?.name || '',
        email: params.prefill?.email || '',
        contact: params.prefill?.contact || '',
      },
      notes: params.notes || {},
      theme: {
        color: params.themeColor || '#D97706',
      },
      modal: {
        ondismiss: () => {
          if (settled) return;
          settled = true;
          reject(new RazorpayCancelledError());
        },
      },
      handler: async (response: RazorpayHandlerSuccess) => {
        if (settled) return;
        settled = true;
        try {
          const verifyRes = await fetch('/api/razorpay/verify-payment', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            }),
          });
          const verifyData = (await verifyRes.json().catch(() => ({}))) as Partial<
            RazorpayVerifiedResult & { ok?: boolean; verified?: boolean; message?: string }
          >;
          if (!verifyRes.ok || !verifyData.ok || !verifyData.verified) {
            throw new Error(
              verifyData.message || 'Payment verification failed on the server.'
            );
          }
          resolve({
            orderId: verifyData.orderId || response.razorpay_order_id,
            paymentId: verifyData.paymentId || response.razorpay_payment_id,
            status: verifyData.status || 'captured',
            captured: Boolean(verifyData.captured ?? true),
            method: verifyData.method || 'online',
            utr: verifyData.utr || response.razorpay_payment_id,
            amountPaise: Number(verifyData.amountPaise || orderData.amount),
            amountRupees: Number(
              verifyData.amountRupees || Number(orderData.amount) / 100
            ),
          });
        } catch (err) {
          reject(
            err instanceof Error
              ? err
              : new Error('Payment verification failed.')
          );
        }
      },
    });

    rzp.on('payment.failed', (failure) => {
      if (settled) return;
      settled = true;
      const msg =
        failure?.error?.description ||
        failure?.error?.reason ||
        'Payment failed. Please try again.';
      reject(new Error(msg));
    });

    rzp.open();
  });
}

export async function adminCheckRazorpayPayment(
  bookingDocId: string,
  razorpayPaymentId?: string
): Promise<{
  id: string;
  orderId: string;
  amount: number;
  currency: string;
  status: string;
  method: string;
  captured: boolean;
  utr: string;
}> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    throw new Error('Admin sign-in required.');
  }

  const res = await fetch('/api/razorpay/admin-check', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ bookingDocId, razorpayPaymentId }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    message?: string;
    payment?: {
      id: string;
      orderId: string;
      amount: number;
      currency: string;
      status: string;
      method: string;
      captured: boolean;
      utr: string;
    };
  };

  if (!res.ok || !data.ok || !data.payment) {
    throw new Error(data.message || 'Could not fetch Razorpay payment status.');
  }
  return data.payment;
}
