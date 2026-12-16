import type { Timestamp } from 'firebase/firestore';

export type DeliveryMethod = 'postal' | 'pickup';
export type PaymentMethod = 'online' | 'offline';
export type PaymentGateway = 'razorpay' | 'upi_qr' | 'offline';
export type OnlineGatewayMode = 'auto' | 'razorpay' | 'upi_qr';
export type PaymentStatus = 'pending' | 'verified' | 'paid' | 'rejected';
export type DeliveryStatus = 'pending' | 'dispatched' | 'delivered' | 'collected';

export interface Booking {
  id: string; // Firestore document ID
  bookingId: string; // Human-readable ID e.g. ALH-2026-0001
  fullName: string;
  place: string;
  phone: string;
  phone2: string;
  address: string;
  postOffice: string;
  pinCode: string;
  copies: number;
  pricePerCopy: number;
  regularPrice?: number;
  deliveryMethod: DeliveryMethod;
  deliveryCharge: number;
  paymentMethod: PaymentMethod;
  totalAmount: number;
  paymentStatus: PaymentStatus;
  deliveryStatus: DeliveryStatus;
  notes: string;
  isDarulHudaStudent?: boolean | null;
  campusId?: string | null;
  campusName?: string | null;
  admissionNumber?: string | null;
  departmentId?: string | null;
  departmentName?: string | null;
  classId?: string | null;
  className?: string | null;
  email?: string | null;
  utr?: string | null;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  paymentGateway?: PaymentGateway | null;
  confirmationEmailSent?: boolean;
  confirmationEmailSentAt?: Timestamp | Date | null;
  createdAt: Timestamp | Date | null;
  updatedAt: Timestamp | Date | null;
}

export interface BookingInput {
  bookingId?: string;
  fullName: string;
  place: string;
  phone: string;
  phone2: string;
  address: string;
  postOffice: string;
  pinCode: string;
  copies: number;
  pricePerCopy: number;
  regularPrice: number;
  deliveryMethod: DeliveryMethod;
  deliveryCharge: number;
  paymentMethod: PaymentMethod;
  totalAmount: number;
  paymentStatus?: PaymentStatus;
  deliveryStatus?: DeliveryStatus;
  notes?: string;
  isDarulHudaStudent?: boolean | null;
  campusId?: string | null;
  campusName?: string | null;
  admissionNumber?: string | null;
  departmentId?: string | null;
  departmentName?: string | null;
  classId?: string | null;
  className?: string | null;
  email?: string | null;
  utr?: string | null;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  paymentGateway?: PaymentGateway | null;
}

export interface BookingStatusRecord {
  bookingId: string;
  campusId: string | null;
  campusName: string | null;
  studentName: string;
  enrollmentNumber: string | null;
  departmentName: string | null;
  copies: number;
  deliveryMethod: DeliveryMethod;
  paymentMethod: PaymentMethod;
  totalAmount: number;
  paymentStatus: PaymentStatus;
  deliveryStatus: DeliveryStatus;
  razorpayPaymentId?: string | null;
  paymentGateway?: PaymentGateway | null;
  createdAt: Timestamp | Date | null;
  updatedAt: Timestamp | Date | null;
}

export interface StudentOrderRef {
  campusId: string;
  latestBookingId: string;
  bookingIds: string[];
  updatedAt: Timestamp | Date | null;
}

export interface Campus {
  id: string;
  name: string;
  nameMl: string;
  active: boolean;
  order: number;
  createdAt: Timestamp | Date | null;
  updatedAt: Timestamp | Date | null;
}

export interface StudentClass {
  id: string;
  name: string;
  nameMl: string;
  campusIds: string[];
  active: boolean;
  order: number;
  createdAt: Timestamp | Date | null;
  updatedAt: Timestamp | Date | null;
}

export interface Department {
  id: string;
  name: string;
  nameMl: string;
  campusIds: string[];
  active: boolean;
  order: number;
  createdAt: Timestamp | Date | null;
  updatedAt: Timestamp | Date | null;
}

export interface Student {
  id: string;
  campusId: string;
  campusName: string;
  name: string;
  enrollmentNumber: string;
  enrollmentNumberNormalized: string;
  departmentId: string | null;
  departmentName: string;
  createdAt: Timestamp | Date | null;
  updatedAt: Timestamp | Date | null;
}

export type FormFieldKey =
  | 'fullName'
  | 'place'
  | 'phone'
  | 'phone2'
  | 'address'
  | 'postOffice'
  | 'pinCode';

export interface FormFieldConfig {
  enabled: boolean;
  required: boolean;
  label: string;
  placeholder: string;
}

export interface PricingSettings {
  regularPrice: number;
  prebookPrice: number;
  postalCharge: number;
  maxCopies: number;
  enableOnlinePayment: boolean;
  enableOfflinePayment: boolean;
  enablePostalDelivery: boolean;
  enableDirectPickup: boolean;
  prebookingOpen: boolean;
  closedMessage: string;
  askDarulHudaStudent: boolean;
  requireCampusSelection: boolean;
  requireAdmissionNumber: boolean;
  requireDepartmentSelection: boolean;
  requireClassSelection: boolean;
  formFields: Record<FormFieldKey, FormFieldConfig>;
  updatedAt?: Timestamp | Date | null;
}

export interface WizardInstruction {
  id: string;
  textMl: string;
  textEn: string;
  type: 'text' | 'whatsapp' | 'phones';
}

export interface ContentSettings {
  wizardTitle: string;
  welcomeTitle: string;
  welcomeTitleMl: string;
  welcomeSubtitle: string;
  welcomeSubtitleMl: string;
  regularPriceLabel: string;
  prebookPriceLabel: string;
  prebookOfferBadge: string;
  instructions: WizardInstruction[];
  whatsappGroupUrl: string;
  whatsappGroupLabel: string;
  contactPhones: string[];
  postalDeliveryDescription: string;
  directPickupDescription: string;
  offlineInfoEn: string;
  offlineInfoMl: string;
  offlineNoticeText: string;
  importantNotice: string;
  importantNoticeMl: string;
  studentQuestionEn: string;
  studentQuestionMl: string;
  studentYesLabel: string;
  studentYesLabelMl: string;
  studentNoLabel: string;
  studentNoLabelMl: string;
  campusSelectLabel: string;
  campusSelectLabelMl: string;
  campusSelectPlaceholder: string;
  admissionNumberLabel: string;
  admissionNumberLabelMl: string;
  admissionNumberPlaceholder: string;
  enrollmentNumberLabel: string;
  enrollmentNumberLabelMl: string;
  enrollmentNumberPlaceholder: string;
  departmentSelectLabel: string;
  departmentSelectLabelMl: string;
  departmentSelectPlaceholder: string;
  classSelectLabel: string;
  classSelectLabelMl: string;
  classSelectPlaceholder: string;
  buttonLabels: {
    back: string;
    continue: string;
    confirm: string;
    shareScreenshot: string;
    downloadReceipt: string;
  };
  updatedAt?: Timestamp | Date | null;
}

export interface PaymentSettings {
  qrImageUrl: string;
  upiId: string;
  upiName: string;
  whatsappNumber: string;
  whatsappMessageTemplate: string;
  onlineGatewayMode?: OnlineGatewayMode;
  updatedAt?: Timestamp | Date | null;
}

export interface NavLinkItem {
  label: string;
  href: string;
}

export interface PublicThemeColors {
  lightBg: string;
  lightBgTop: string;
  lightCard: string;
  lightBorder: string;
  lightHeading: string;
  lightSecondaryText: string;
  lightAccent: string;
  lightAccentHover: string;
  lightSecondaryAccent: string;
  darkBg: string;
  darkCard: string;
  darkBorder: string;
  darkAccent: string;
  darkSecondaryAccent: string;
}

export interface SiteSettings {
  brandName: string;
  brandSubtitle: string;
  logoUrl: string;
  footerDescription: string;
  navLinks: NavLinkItem[];
  joinUsLabel: string;
  joinUsUrl: string;
  footerNavLinks: NavLinkItem[];
  footerResourceLinks: NavLinkItem[];
  contactAddress: string;
  contactEmail: string;
  contactPhone: string;
  socialLinks: {
    instagram: string;
    facebook: string;
    youtube: string;
  };
  themeColors: PublicThemeColors;
  copyrightText: string;
  madeWithLoveText: string;
  updatedAt?: Timestamp | Date | null;
}

export interface AdminUser {
  uid: string;
  email: string;
  displayName: string;
  role: 'super_admin' | 'admin';
  addedBy: string;
  createdAt?: Timestamp | Date | null;
}

export interface AdminInvite {
  id: string;
  email: string;
  displayName: string;
  role: 'super_admin' | 'admin';
  addedBy: string;
  createdAt?: Timestamp | Date | null;
}
