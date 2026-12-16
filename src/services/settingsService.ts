import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  DEFAULT_CONTENT,
  DEFAULT_PAYMENT,
  DEFAULT_PRICING,
  DEFAULT_SITE,
} from '../config/defaults';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  ContentSettings,
  PaymentSettings,
  PricingSettings,
  SiteSettings,
} from '../types';

export type SettingKey = 'pricing' | 'content' | 'payment' | 'site';

function sanitizeImageUrl(raw: unknown): string {
  const val = String(raw || '').trim();
  if (!val) return '';
  if (
    val.startsWith('https://') ||
    val.startsWith('http://') ||
    val.startsWith('/') ||
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+$/i.test(val)
  ) {
    return val;
  }
  return '';
}

function normalizeSnapshotData<T>(key: SettingKey, raw: Record<string, unknown>, fallback: T): T {
  // If a pre-rebrand document exists in Firestore without the new schema keys,
  // merge safely with the new defaults so the public site immediately reflects Al-HUDA.
  if (key === 'pricing') {
    if (raw.prebookPrice === undefined || raw.regularPrice === undefined) {
      return fallback;
    }
    return { ...fallback, ...(raw as Partial<T>) };
  }
  if (key === 'content') {
    if (
      raw.prebookPriceLabel === undefined ||
      raw.wizardTitle === 'Al-Muneer Pre-booking'
    ) {
      return fallback;
    }
    return { ...fallback, ...(raw as Partial<T>) };
  }
  if (key === 'payment') {
    if (
      typeof raw.upiId === 'string' &&
      raw.upiId === 'almuneer@sbi'
    ) {
      return fallback;
    }
    return { ...fallback, ...(raw as Partial<T>) };
  }
  if (key === 'site') {
    if (raw.themeColors === undefined || raw.brandName === 'Noorul Ulama') {
      return fallback;
    }
    const base = fallback as unknown as SiteSettings;
    const rawSite = raw as Partial<SiteSettings>;
    return {
      ...base,
      ...rawSite,
      themeColors: {
        ...base.themeColors,
        ...(rawSite.themeColors || {}),
      },
    } as unknown as T;
  }
  return { ...fallback, ...(raw as Partial<T>) };
}

export function subscribeSetting<T>(
  key: SettingKey,
  fallback: T,
  onData: (data: T) => void
): Unsubscribe {
  const path = `settings/${key}`;
  const docRef = doc(db, 'settings', key);
  return onSnapshot(
    docRef,
    (snap) => {
      if (snap.exists()) {
        onData(
          normalizeSnapshotData<T>(
            key,
            snap.data() as Record<string, unknown>,
            fallback
          )
        );
      } else {
        onData(fallback);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function saveSetting(
  key: 'pricing',
  data: PricingSettings
): Promise<void>;
export async function saveSetting(
  key: 'content',
  data: ContentSettings
): Promise<void>;
export async function saveSetting(
  key: 'payment',
  data: PaymentSettings
): Promise<void>;
export async function saveSetting(
  key: 'site',
  data: SiteSettings
): Promise<void>;
export async function saveSetting(
  key: SettingKey,
  data: PricingSettings | ContentSettings | PaymentSettings | SiteSettings
): Promise<void> {
  const path = `settings/${key}`;
  try {
    const cleanPayload = buildStrictSettingPayload(key, data);
    await setDoc(doc(db, 'settings', key), cleanPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function buildStrictSettingPayload(
  key: SettingKey,
  data: PricingSettings | ContentSettings | PaymentSettings | SiteSettings
): Record<string, unknown> {
  if (key === 'pricing') {
    const d = data as PricingSettings;
    return {
      regularPrice: Math.max(0, Number(d.regularPrice) || 0),
      prebookPrice: Math.max(0, Number(d.prebookPrice) || 0),
      postalCharge: Math.max(0, Number(d.postalCharge) || 0),
      maxCopies: Math.max(1, Math.min(1000, Math.round(Number(d.maxCopies) || 1))),
      enableOnlinePayment: Boolean(d.enableOnlinePayment),
      enableOfflinePayment: Boolean(d.enableOfflinePayment),
      enablePostalDelivery: Boolean(d.enablePostalDelivery),
      enableDirectPickup: Boolean(d.enableDirectPickup),
      prebookingOpen: Boolean(d.prebookingOpen),
      closedMessage: String(d.closedMessage || '').slice(0, 1000),
      askDarulHudaStudent:
        d.askDarulHudaStudent === undefined ? true : Boolean(d.askDarulHudaStudent),
      requireCampusSelection:
        d.requireCampusSelection === undefined
          ? true
          : Boolean(d.requireCampusSelection),
      requireAdmissionNumber:
        d.requireAdmissionNumber === undefined
          ? true
          : Boolean(d.requireAdmissionNumber),
      requireDepartmentSelection:
        d.requireDepartmentSelection === undefined
          ? true
          : Boolean(d.requireDepartmentSelection),
      requireClassSelection:
        d.requireClassSelection === undefined
          ? true
          : Boolean(d.requireClassSelection),
      formFields: d.formFields,
      updatedAt: serverTimestamp(),
    };
  }
  if (key === 'content') {
    const d = data as ContentSettings;
    return {
      wizardTitle: String(d.wizardTitle || '').slice(0, 200),
      welcomeTitle: String(d.welcomeTitle || '').slice(0, 200),
      welcomeTitleMl: String(d.welcomeTitleMl || '').slice(0, 200),
      welcomeSubtitle: String(d.welcomeSubtitle || '').slice(0, 500),
      welcomeSubtitleMl: String(d.welcomeSubtitleMl || '').slice(0, 500),
      regularPriceLabel: String(d.regularPriceLabel || '').slice(0, 100),
      prebookPriceLabel: String(d.prebookPriceLabel || '').slice(0, 100),
      prebookOfferBadge: String(d.prebookOfferBadge || '').slice(0, 100),
      instructions: (d.instructions || []).slice(0, 30),
      whatsappGroupUrl: String(d.whatsappGroupUrl || '').slice(0, 500),
      whatsappGroupLabel: String(d.whatsappGroupLabel || '').slice(0, 100),
      contactPhones: (d.contactPhones || []).slice(0, 10),
      postalDeliveryDescription: String(d.postalDeliveryDescription || '').slice(0, 300),
      directPickupDescription: String(d.directPickupDescription || '').slice(0, 300),
      offlineInfoEn: String(d.offlineInfoEn || '').slice(0, 1000),
      offlineInfoMl: String(d.offlineInfoMl || '').slice(0, 1000),
      offlineNoticeText: String(d.offlineNoticeText || '').slice(0, 1000),
      importantNotice: String(d.importantNotice || '').slice(0, 1000),
      importantNoticeMl: String(d.importantNoticeMl || '').slice(0, 1000),
      studentQuestionEn: String(
        d.studentQuestionEn ?? DEFAULT_CONTENT.studentQuestionEn
      ).slice(0, 300),
      studentQuestionMl: String(
        d.studentQuestionMl ?? DEFAULT_CONTENT.studentQuestionMl
      ).slice(0, 300),
      studentYesLabel: String(
        d.studentYesLabel ?? DEFAULT_CONTENT.studentYesLabel
      ).slice(0, 100),
      studentYesLabelMl: String(
        d.studentYesLabelMl ?? DEFAULT_CONTENT.studentYesLabelMl
      ).slice(0, 100),
      studentNoLabel: String(
        d.studentNoLabel ?? DEFAULT_CONTENT.studentNoLabel
      ).slice(0, 100),
      studentNoLabelMl: String(
        d.studentNoLabelMl ?? DEFAULT_CONTENT.studentNoLabelMl
      ).slice(0, 100),
      campusSelectLabel: String(
        d.campusSelectLabel ?? DEFAULT_CONTENT.campusSelectLabel
      ).slice(0, 200),
      campusSelectLabelMl: String(
        d.campusSelectLabelMl ?? DEFAULT_CONTENT.campusSelectLabelMl
      ).slice(0, 200),
      campusSelectPlaceholder: String(
        d.campusSelectPlaceholder ?? DEFAULT_CONTENT.campusSelectPlaceholder
      ).slice(0, 200),
      admissionNumberLabel: String(
        d.admissionNumberLabel ?? DEFAULT_CONTENT.admissionNumberLabel
      ).slice(0, 200),
      admissionNumberLabelMl: String(
        d.admissionNumberLabelMl ?? DEFAULT_CONTENT.admissionNumberLabelMl
      ).slice(0, 200),
      admissionNumberPlaceholder: String(
        d.admissionNumberPlaceholder ?? DEFAULT_CONTENT.admissionNumberPlaceholder
      ).slice(0, 200),
      enrollmentNumberLabel: String(
        d.enrollmentNumberLabel ?? DEFAULT_CONTENT.enrollmentNumberLabel
      ).slice(0, 200),
      enrollmentNumberLabelMl: String(
        d.enrollmentNumberLabelMl ?? DEFAULT_CONTENT.enrollmentNumberLabelMl
      ).slice(0, 200),
      enrollmentNumberPlaceholder: String(
        d.enrollmentNumberPlaceholder ??
          DEFAULT_CONTENT.enrollmentNumberPlaceholder
      ).slice(0, 200),
      departmentSelectLabel: String(
        d.departmentSelectLabel ?? DEFAULT_CONTENT.departmentSelectLabel
      ).slice(0, 200),
      departmentSelectLabelMl: String(
        d.departmentSelectLabelMl ?? DEFAULT_CONTENT.departmentSelectLabelMl
      ).slice(0, 200),
      departmentSelectPlaceholder: String(
        d.departmentSelectPlaceholder ??
          DEFAULT_CONTENT.departmentSelectPlaceholder
      ).slice(0, 200),
      classSelectLabel: String(
        d.classSelectLabel ?? DEFAULT_CONTENT.classSelectLabel
      ).slice(0, 200),
      classSelectLabelMl: String(
        d.classSelectLabelMl ?? DEFAULT_CONTENT.classSelectLabelMl
      ).slice(0, 200),
      classSelectPlaceholder: String(
        d.classSelectPlaceholder ?? DEFAULT_CONTENT.classSelectPlaceholder
      ).slice(0, 200),
      buttonLabels: d.buttonLabels,
      updatedAt: serverTimestamp(),
    };
  }
  if (key === 'payment') {
    const d = data as PaymentSettings;
    const gatewayMode =
      d.onlineGatewayMode === 'razorpay' || d.onlineGatewayMode === 'upi_qr'
        ? d.onlineGatewayMode
        : 'auto';
    return {
      qrImageUrl: sanitizeImageUrl(d.qrImageUrl).slice(0, 400000),
      upiId: String(d.upiId || '').slice(0, 200),
      upiName: String(d.upiName || '').slice(0, 200),
      whatsappNumber: String(d.whatsappNumber || '').slice(0, 30),
      whatsappMessageTemplate: String(d.whatsappMessageTemplate || '').slice(0, 2000),
      onlineGatewayMode: gatewayMode,
      updatedAt: serverTimestamp(),
    };
  }
  const d = data as SiteSettings;
  return {
    brandName: String(d.brandName || '').slice(0, 100),
    brandSubtitle: String(d.brandSubtitle || '').slice(0, 100),
    logoUrl: sanitizeImageUrl(d.logoUrl).slice(0, 400000),
    footerDescription: String(d.footerDescription || '').slice(0, 1000),
    navLinks: (d.navLinks || []).slice(0, 20),
    joinUsLabel: String(d.joinUsLabel || '').slice(0, 50),
    joinUsUrl: String(d.joinUsUrl || '').slice(0, 500),
    footerNavLinks: (d.footerNavLinks || []).slice(0, 20),
    footerResourceLinks: (d.footerResourceLinks || []).slice(0, 20),
    contactAddress: String(d.contactAddress || '').slice(0, 500),
    contactEmail: String(d.contactEmail || '').slice(0, 200),
    contactPhone: String(d.contactPhone || '').slice(0, 50),
    socialLinks: d.socialLinks,
    themeColors: d.themeColors || DEFAULT_SITE.themeColors,
    copyrightText: String(d.copyrightText || '').slice(0, 200),
    madeWithLoveText: String(d.madeWithLoveText || '').slice(0, 100),
    updatedAt: serverTimestamp(),
  };
}

let seededOnce = false;

/**
 * Seeds default settings and counter into Firestore if missing or un-migrated.
 * Existing bookings are never touched.
 */
export async function seedDefaultsIfMissing(): Promise<void> {
  if (seededOnce) return;
  seededOnce = true;

  const entries: Array<{
    key: SettingKey;
    data: PricingSettings | ContentSettings | PaymentSettings | SiteSettings;
  }> = [
    { key: 'pricing', data: DEFAULT_PRICING },
    { key: 'content', data: DEFAULT_CONTENT },
    { key: 'payment', data: DEFAULT_PAYMENT },
    { key: 'site', data: DEFAULT_SITE },
  ];

  for (const entry of entries) {
    const path = `settings/${entry.key}`;
    try {
      const ref = doc(db, 'settings', entry.key);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, buildStrictSettingPayload(entry.key, entry.data));
      } else {
        const raw = snap.data() as Record<string, unknown>;
        const needsFullReset =
          (entry.key === 'pricing' && raw.prebookPrice === undefined) ||
          (entry.key === 'content' &&
            (raw.prebookPriceLabel === undefined ||
              raw.wizardTitle === 'Al-Muneer Pre-booking')) ||
          (entry.key === 'payment' && raw.upiId === 'almuneer@sbi') ||
          (entry.key === 'site' &&
            (raw.themeColors === undefined ||
              raw.brandName === 'Noorul Ulama'));
        const needsQuestionUpgrade =
          entry.key === 'content' &&
          raw.studentQuestionEn ===
            'Are you a student of Darul Huda Islamic University?';
        const needsPatch =
          (entry.key === 'pricing' &&
            (raw.askDarulHudaStudent === undefined ||
              raw.requireCampusSelection === undefined ||
              raw.requireAdmissionNumber === undefined ||
              raw.requireDepartmentSelection === undefined ||
              raw.requireClassSelection === undefined)) ||
          (entry.key === 'content' &&
            (raw.studentQuestionEn === undefined ||
              raw.admissionNumberLabel === undefined ||
              raw.enrollmentNumberLabel === undefined ||
              raw.departmentSelectLabel === undefined ||
              raw.classSelectLabel === undefined ||
              needsQuestionUpgrade));
        if (needsFullReset) {
          await setDoc(ref, buildStrictSettingPayload(entry.key, entry.data));
        } else if (needsPatch) {
          const merged = {
            ...(entry.data as unknown as Record<string, unknown>),
            ...raw,
            ...(needsQuestionUpgrade
              ? { studentQuestionEn: DEFAULT_CONTENT.studentQuestionEn }
              : {}),
          } as unknown as PricingSettings | ContentSettings | PaymentSettings | SiteSettings;
          await setDoc(ref, buildStrictSettingPayload(entry.key, merged));
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  try {
    const counterRef = doc(db, 'counters', 'bookings');
    const counterSnap = await getDoc(counterRef);
    if (!counterSnap.exists()) {
      await setDoc(counterRef, { lastNumber: 0 });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'counters/bookings');
  }
}

/**
 * One-click reset of all settings documents (pricing, content, payment, site)
 * to the Al-HUDA default seed without deleting or modifying bookings.
 */
export async function resetAllSettingsToDefaults(): Promise<void> {
  const entries: Array<{
    key: SettingKey;
    data: PricingSettings | ContentSettings | PaymentSettings | SiteSettings;
  }> = [
    { key: 'pricing', data: DEFAULT_PRICING },
    { key: 'content', data: DEFAULT_CONTENT },
    { key: 'payment', data: DEFAULT_PAYMENT },
    { key: 'site', data: DEFAULT_SITE },
  ];

  for (const entry of entries) {
    const path = `settings/${entry.key}`;
    try {
      await setDoc(
        doc(db, 'settings', entry.key),
        buildStrictSettingPayload(entry.key, entry.data)
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
}
