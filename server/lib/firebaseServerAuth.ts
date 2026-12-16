import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const configPath = path.resolve(__dirname, '../../firebase-applet-config.json');

let cachedConfig: FirebaseAppletConfig | null = null;

export function getFirebaseConfig(): FirebaseAppletConfig {
  if (cachedConfig) return cachedConfig;
  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = JSON.parse(raw) as Partial<FirebaseAppletConfig>;
  if (!parsed.projectId || !parsed.firestoreDatabaseId) {
    throw new Error('Missing projectId or firestoreDatabaseId in firebase-applet-config.json');
  }
  cachedConfig = {
    projectId: parsed.projectId,
    firestoreDatabaseId: parsed.firestoreDatabaseId,
  };
  return cachedConfig;
}

const CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }

  const res = await fetch(CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public certificates (${res.status})`);
  }
  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const match = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = match ? Number(match[1]) : 3600;
  cachedCerts = certs;
  certsExpiresAt = now + maxAgeSec * 1000;
  return certs;
}

function base64UrlDecode(segment: string): Buffer {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

export async function verifyFirebaseIdToken(
  idToken: string
): Promise<VerifiedFirebaseUser> {
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase ID token.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(base64UrlDecode(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token algorithm or missing kid.');
  }

  const certs = await getGooglePublicCerts();
  const cert = certs[header.kid];
  if (!cert) {
    throw new Error('Unknown Firebase signing certificate.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signature = base64UrlDecode(signatureB64);
  if (!verifier.verify(cert, signature)) {
    throw new Error('Invalid Firebase ID token signature.');
  }

  const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  };

  const { projectId } = getFirebaseConfig();
  const nowSec = Math.floor(Date.now() / 1000);

  if (payload.aud !== projectId) {
    throw new Error('Firebase token audience mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Firebase token issuer mismatch.');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Firebase token missing subject.');
  }
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Firebase token expired.');
  }
  if (payload.iat && payload.iat > nowSec + 300) {
    throw new Error('Firebase token issued in the future.');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : '',
    emailVerified: Boolean(payload.email_verified),
  };
}

export type FirestoreValue =
  | { stringValue: string }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { nullValue: null }
  | { timestampValue: string };

export interface ParsedFirestoreDoc {
  exists: boolean;
  fields: Record<string, string | number | boolean | null>;
}

function parseFirestoreFields(
  rawFields?: Record<string, Record<string, unknown>>
): Record<string, string | number | boolean | null> {
  const result: Record<string, string | number | boolean | null> = {};
  if (!rawFields) return result;
  for (const [key, val] of Object.entries(rawFields)) {
    if ('stringValue' in val) {
      result[key] = String(val.stringValue);
    } else if ('booleanValue' in val) {
      result[key] = Boolean(val.booleanValue);
    } else if ('integerValue' in val) {
      result[key] = Number(val.integerValue);
    } else if ('doubleValue' in val) {
      result[key] = Number(val.doubleValue);
    } else if ('timestampValue' in val) {
      result[key] = String(val.timestampValue);
    } else if ('nullValue' in val) {
      result[key] = null;
    }
  }
  return result;
}

function getFirestoreRestBase(): {
  projectId: string;
  databaseId: string;
  documentsBase: string;
} {
  const { projectId, firestoreDatabaseId } = getFirebaseConfig();
  return {
    projectId,
    databaseId: firestoreDatabaseId,
    documentsBase: `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${firestoreDatabaseId}/documents`,
  };
}

export async function getFirestoreDoc(
  docPath: string,
  idToken?: string
): Promise<ParsedFirestoreDoc> {
  const cleanPath = docPath.replace(/^\/+/, '');
  const { documentsBase } = getFirestoreRestBase();
  const headers: Record<string, string> = {};
  if (idToken) {
    headers.Authorization = `Bearer ${idToken}`;
  }

  const res = await fetch(`${documentsBase}/${cleanPath}`, { headers });
  if (res.status === 404) {
    return { exists: false, fields: {} };
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Firestore read failed (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    fields?: Record<string, Record<string, unknown>>;
  };
  return {
    exists: true,
    fields: parseFirestoreFields(data.fields),
  };
}

export async function createMailDeliveryReceipt(
  bookingId: string,
  utr: string | null,
  messageId: string,
  idToken?: string
): Promise<{ created: boolean }> {
  const cleanBookingId = bookingId.trim().toUpperCase().slice(0, 40);
  const { projectId, databaseId, documentsBase } = getFirestoreRestBase();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (idToken) {
    headers.Authorization = `Bearer ${idToken}`;
  }

  const body = {
    writes: [
      {
        update: {
          name: `projects/${projectId}/databases/${databaseId}/documents/mailDeliveryReceipts/${cleanBookingId}`,
          fields: {
            bookingId: { stringValue: cleanBookingId },
            utr: utr ? { stringValue: utr.trim().slice(0, 100) } : { nullValue: null },
            messageId: { stringValue: messageId.trim().slice(0, 200) },
          },
        },
        currentDocument: { exists: false },
        updateTransforms: [
          { fieldPath: 'sentAt', setToServerValue: 'REQUEST_TIME' },
        ],
      },
    ],
  };

  const res = await fetch(`${documentsBase}:commit`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  if (res.status === 400 || res.status === 409) {
    const errText = await res.text().catch(() => '');
    if (errText.includes('ALREADY_EXISTS') || res.status === 409) {
      return { created: false };
    }
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      `Failed to commit mailDeliveryReceipt (${res.status}): ${errText.slice(0, 200)}`
    );
  }

  return { created: true };
}

export async function markBookingEmailSent(
  bookingDocId: string,
  idToken: string
): Promise<void> {
  const cleanDocId = bookingDocId.trim();
  if (!cleanDocId) return;

  const { projectId, databaseId, documentsBase } = getFirestoreRestBase();
  const body = {
    writes: [
      {
        update: {
          name: `projects/${projectId}/databases/${databaseId}/documents/bookings/${cleanDocId}`,
          fields: {
            confirmationEmailSent: { booleanValue: true },
          },
        },
        updateMask: {
          fieldPaths: ['confirmationEmailSent'],
        },
        currentDocument: { exists: true },
        updateTransforms: [
          { fieldPath: 'confirmationEmailSentAt', setToServerValue: 'REQUEST_TIME' },
          { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
        ],
      },
    ],
  };

  const res = await fetch(`${documentsBase}:commit`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      `Failed to update booking email flag (${res.status}): ${errText.slice(0, 200)}`
    );
  }
}
