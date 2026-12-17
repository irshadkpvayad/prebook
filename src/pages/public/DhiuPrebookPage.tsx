import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  Hash,
  Home,
  Loader2,
  Mail,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  Minus,
  Navigation,
  PackageCheck,
  Phone,
  Plus,
  Printer,
  ShieldCheck,
  Truck,
  XCircle,
} from 'lucide-react';
import { UpiQrCode } from '../../components/public/UpiQrCode';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import {
  createBooking,
  getStudentOrderIds,
  subscribeBookingStatus,
  subscribeBookingStatusesByIds,
} from '../../services/bookingService';
import {
  isDhPgCampusName,
  subscribeActiveCampuses,
} from '../../services/campusService';
import {
  getRazorpayConfig,
  RazorpayCancelledError,
  runRazorpayCheckoutFlow,
  type RazorpayConfigResponse,
} from '../../services/razorpayClientService';
import { lookupStudentByEnrollment } from '../../services/studentService';
import type {
  BookingStatusRecord,
  Campus,
  DeliveryMethod,
  PaymentGateway,
  PaymentMethod,
  PaymentStatus,
  Student,
} from '../../types';
import {
  lookupIndianPincode,
  type PostOfficeInfo,
} from '../../utils/pincodeLookup';
import {
  buildWhatsAppUrl,
  downloadBookingReceiptPng,
} from '../../utils/receiptGenerator';

interface ConfirmedDhiuBooking {
  bookingId: string;
  studentName: string;
  enrollmentNumber: string;
  campusName: string;
  departmentName: string;
  phone: string;
  deliveryMethod: DeliveryMethod;
  paymentMethod: PaymentMethod;
  paymentGateway?: PaymentGateway;
  razorpayPaymentId?: string | null;
  paymentStatus: PaymentStatus;
  copies: number;
  pricePerCopy: number;
  regularPrice: number;
  deliveryCharge: number;
  totalAmount: number;
  pinCode: string;
  district: string;
  postOffice: string;
  rms: string;
  place: string;
  address: string;
  createdAtText: string;
}

function isOrderConfirmed(status: PaymentStatus): boolean {
  return status === 'paid' || status === 'verified';
}

export const DhiuPrebookPage: React.FC = () => {
  const { pricing, content, payment, site } = useSettings();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const bookingParam = (searchParams.get('booking') || '').trim().toUpperCase();

  // Active campuses (used to resolve DH PG Campus)
  const [activeCampuses, setActiveCampuses] = useState<Campus[]>([]);
  const [campusesLoading, setCampusesLoading] = useState(true);

  // Student lookup state (scoped to DH PG Campus)
  const [enrollmentNumber, setEnrollmentNumber] = useState('');
  const [matchedStudent, setMatchedStudent] = useState<Student | null>(null);
  const [studentLoading, setStudentLoading] = useState(false);
  const [studentNotFound, setStudentNotFound] = useState(false);
  const [studentOrders, setStudentOrders] = useState<BookingStatusRecord[]>([]);
  const lookupReqRef = useRef(0);

  // Contact & Quantity
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [copies, setCopies] = useState(1);

  // Pickup / Delivery ("postal" = By Post, "pickup" = By Hand)
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod | null>(
    null
  );

  // Postal Address fields (only required when deliveryMethod === 'postal')
  const [pinCode, setPinCode] = useState('');
  const [pinLoading, setPinLoading] = useState(false);
  const [pinError, setPinError] = useState('');
  const [fetchedPostOffices, setFetchedPostOffices] = useState<
    PostOfficeInfo[]
  >([]);
  const [manualPostOfficeMode, setManualPostOfficeMode] = useState(false);
  const [district, setDistrict] = useState('');
  const [postOffice, setPostOffice] = useState('');
  const [rms, setRms] = useState('');
  const [place, setPlace] = useState('');
  const [address, setAddress] = useState('');
  const lastAutoPlaceRef = useRef('');

  // Payment Method ("online" = Pay Online, "offline" = Pay to Office)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>(
    null
  );
  const [utr, setUtr] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [razorpayConfig, setRazorpayConfig] =
    useState<RazorpayConfigResponse | null>(null);
  const [razorpayConfigLoading, setRazorpayConfigLoading] = useState(true);

  // Submission & Confirmation
  const [formTouched, setFormTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedBooking, setConfirmedBooking] =
    useState<ConfirmedDhiuBooking | null>(null);
  const [liveStatus, setLiveStatus] = useState<BookingStatusRecord | null>(
    null
  );
  const [liveStatusLoading, setLiveStatusLoading] = useState(false);

  useEffect(() => {
    const unsubCampuses = subscribeActiveCampuses((list) => {
      setActiveCampuses(list);
      setCampusesLoading(false);
    });
    void getRazorpayConfig(true)
      .then(setRazorpayConfig)
      .finally(() => setRazorpayConfigLoading(false));
    return () => {
      unsubCampuses();
    };
  }, []);

  const effectiveOnlineGateway =
    payment.onlineGatewayMode === 'upi_qr' ? 'upi_qr' : 'razorpay';

  useEffect(() => {
    if (copies > pricing.maxCopies) {
      setCopies(pricing.maxCopies);
    }
  }, [pricing.maxCopies, copies]);

  useEffect(() => {
    if (deliveryMethod === 'postal' && !pricing.enablePostalDelivery) {
      setDeliveryMethod(null);
    }
    if (deliveryMethod === 'pickup' && !pricing.enableDirectPickup) {
      setDeliveryMethod(null);
    }
    if (paymentMethod === 'online' && !pricing.enableOnlinePayment) {
      setPaymentMethod(null);
    }
    if (paymentMethod === 'offline' && !pricing.enableOfflinePayment) {
      setPaymentMethod(null);
    }
  }, [pricing, deliveryMethod, paymentMethod]);

  // Resolve DH PG Campus strictly for /dhiu
  const dhPgCampus = useMemo(
    () =>
      activeCampuses.find((c) => isDhPgCampusName(c.name)) ||
      activeCampuses.find((c) => /\b(dh\s*pg|dhiu)\b/i.test(c.name)) ||
      null,
    [activeCampuses]
  );

  // Debounced student lookup scoped directly to DH PG Campus
  useEffect(() => {
    const trimmed = enrollmentNumber.trim();
    if (!trimmed || !dhPgCampus) {
      lookupReqRef.current += 1;
      setMatchedStudent(null);
      setStudentLoading(false);
      setStudentNotFound(false);
      return;
    }

    const reqId = ++lookupReqRef.current;
    setStudentLoading(true);
    setStudentNotFound(false);
    let cancelled = false;

    const timer = window.setTimeout(async () => {
      try {
        const student = await lookupStudentByEnrollment(dhPgCampus.id, trimmed);
        if (cancelled || reqId !== lookupReqRef.current) return;
        setMatchedStudent(student);
        setStudentNotFound(!student);
      } catch (err) {
        if (!cancelled && reqId === lookupReqRef.current) {
          console.error('Student lookup failed:', err);
          setMatchedStudent(null);
          setStudentNotFound(true);
        }
      } finally {
        if (!cancelled && reqId === lookupReqRef.current) {
          setStudentLoading(false);
        }
      }
    }, 240);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [enrollmentNumber, dhPgCampus]);

  // Subscribe live to existing booking statuses for the matched DH PG Campus student
  useEffect(() => {
    if (!dhPgCampus || !matchedStudent) {
      setStudentOrders([]);
      return;
    }

    let cancelled = false;
    let unsubStatuses: (() => void) | null = null;

    getStudentOrderIds(dhPgCampus.id, matchedStudent.enrollmentNumber)
      .then((ids) => {
        if (cancelled) return;
        if (ids.length === 0) {
          setStudentOrders([]);
          return;
        }
        unsubStatuses = subscribeBookingStatusesByIds(ids, (records) => {
          if (!cancelled) setStudentOrders(records);
        });
      })
      .catch(() => {
        if (!cancelled) setStudentOrders([]);
      });

    return () => {
      cancelled = true;
      if (unsubStatuses) unsubStatuses();
    };
  }, [dhPgCampus, matchedStudent]);

  // Subscribe live to the active / ?booking= order status so admin approval updates it in real time
  const activeOrderId = confirmedBooking?.bookingId || bookingParam;
  useEffect(() => {
    if (!activeOrderId) {
      setLiveStatus(null);
      setLiveStatusLoading(false);
      return;
    }
    setLiveStatusLoading(true);
    const unsub = subscribeBookingStatus(activeOrderId, (record) => {
      setLiveStatus(record);
      setLiveStatusLoading(false);
    });
    return () => unsub();
  }, [activeOrderId]);

  // Automatic PIN Code Lookup when 6 digits are entered
  useEffect(() => {
    const cleanPin = pinCode.replace(/\D/g, '');
    if (deliveryMethod !== 'postal') {
      setPinLoading(false);
      setPinError('');
      return;
    }
    if (cleanPin.length < 6) {
      setPinLoading(false);
      setPinError('');
      setFetchedPostOffices([]);
      setManualPostOfficeMode(false);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;
    setPinLoading(true);
    setPinError('');

    const timer = window.setTimeout(async () => {
      try {
        const res = await lookupIndianPincode(cleanPin, controller.signal);
        if (cancelled) return;
        if (!res.found) {
          setFetchedPostOffices([]);
          setManualPostOfficeMode(false);
          setPinError(res.message || 'No post office found for this pincode');
        } else {
          setPinError('');
          setFetchedPostOffices(res.postOffices);
          setManualPostOfficeMode(false);
          setDistrict(res.district);
          setPostOffice(res.postOffices[0]?.name || '');
          setRms(res.rms);
          if (!place.trim() || place.trim() === lastAutoPlaceRef.current) {
            setPlace(res.place);
            lastAutoPlaceRef.current = res.place;
          }
        }
      } catch (err) {
        if (!cancelled && (err as Error).name !== 'AbortError') {
          setFetchedPostOffices([]);
          setPinError('Could not fetch pincode details. Please fill manually.');
        }
      } finally {
        if (!cancelled) setPinLoading(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
    };
    // Intentionally omit `place` so typing into place does not re-trigger PIN fetch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pinCode, deliveryMethod]);

  const handleSelectPostOffice = (poName: string) => {
    if (poName === '__manual__') {
      setManualPostOfficeMode(true);
      setPostOffice('');
      return;
    }
    setManualPostOfficeMode(false);
    setPostOffice(poName);
    const info = fetchedPostOffices.find((p) => p.name === poName);
    if (info) {
      if (info.district) setDistrict(info.district);
      const nextRms =
        (info.division && info.division.toUpperCase() !== 'NA'
          ? info.division
          : '') ||
        (info.region && info.region.toUpperCase() !== 'NA'
          ? info.region
          : '') ||
        (info.block && info.block.toUpperCase() !== 'NA' ? info.block : '');
      if (nextRms) setRms(nextRms);
      const nextPlace =
        (info.block && info.block.toUpperCase() !== 'NA' ? info.block : '') ||
        info.name;
      if (!place.trim() || place.trim() === lastAutoPlaceRef.current) {
        setPlace(nextPlace);
        lastAutoPlaceRef.current = nextPlace;
      }
    }
  };

  // Calculations
  const unitPrice = pricing.prebookPrice;
  const regularUnitPrice = pricing.regularPrice;
  const deliveryCharge =
    deliveryMethod === 'postal' ? pricing.postalCharge : 0;
  const subtotal = copies * unitPrice;
  const totalPayable = subtotal + deliveryCharge;

  // Field Validations
  const phoneDigits = phone.replace(/\D/g, '');
  const phoneValid =
    /^[6-9]\d{9}$/.test(phoneDigits) || /^\d{10}$/.test(phoneDigits);
  const cleanEmail = email.trim();
  const emailValid =
    !cleanEmail || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);
  const cleanPin = pinCode.replace(/\D/g, '');
  const pinValid = /^\d{6}$/.test(cleanPin);

  const validationError = useMemo(() => {
    if (!matchedStudent) {
      return 'Enter a valid enrollment number to verify your student record.';
    }
    if (!phoneValid) {
      return 'Enter a valid 10-digit mobile number.';
    }
    if (!emailValid) {
      return 'Enter a valid email address or leave it blank.';
    }
    if (!deliveryMethod) {
      return 'Please select pickup method (By Post or By Hand).';
    }
    if (deliveryMethod === 'postal') {
      if (!pinValid) return 'Enter a valid 6-digit PIN code.';
      if (!district.trim()) return 'District is required for postal delivery.';
      if (!postOffice.trim())
        return 'Post office (P.O) is required for postal delivery.';
      if (!address.trim())
        return 'Delivery address (house/street) is required for postal delivery.';
    }
    if (!paymentMethod) {
      return 'Please select a payment method (Pay Online or Pay to Office).';
    }
    return null;
  }, [
    matchedStudent,
    phoneValid,
    emailValid,
    deliveryMethod,
    pinValid,
    district,
    postOffice,
    address,
    paymentMethod,
  ]);

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(payment.upiId);
      setCopiedUpi(true);
      showToast('UPI ID copied to clipboard', 'success');
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      showToast('Please copy the UPI ID manually', 'info');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormTouched(true);
    if (validationError || !matchedStudent || !deliveryMethod || !paymentMethod) {
      showToast(validationError || 'Please complete all required fields.', 'error');
      return;
    }

    const isPostal = deliveryMethod === 'postal';
    const resolvedPlace = isPostal
      ? (place.trim() || district.trim() || postOffice.trim() || '-').slice(
          0,
          120
        )
      : (matchedStudent.campusName || '-').slice(0, 120);

    const addressParts = isPostal
      ? [
          address.trim(),
          rms.trim() ? `RMS: ${rms.trim()}` : '',
          district.trim() ? `District: ${district.trim()}` : '',
        ].filter(Boolean)
      : ['By Hand Pickup'];

    const resolvedAddress = addressParts.join(', ').slice(0, 500);
    const resolvedPostOffice = isPostal
      ? postOffice.trim().slice(0, 120)
      : '-';
    const resolvedPin = isPostal ? cleanPin : '000000';
    const resolvedPhone = phoneDigits.slice(-10);

    const initialPaymentStatus: PaymentStatus =
      paymentMethod === 'online' ? 'paid' : 'pending';

    setSubmitting(true);
    try {
      let resolvedGateway: PaymentGateway =
        paymentMethod === 'offline' ? 'offline' : effectiveOnlineGateway;
      let razorpayOrderId: string | null = null;
      let razorpayPaymentId: string | null = null;
      let resolvedUtr: string | null =
        paymentMethod === 'online' ? utr.trim() || null : null;

      if (paymentMethod === 'online' && effectiveOnlineGateway === 'razorpay') {
        const latestCfg = razorpayConfig?.configured
          ? razorpayConfig
          : await getRazorpayConfig(true);
        setRazorpayConfig(latestCfg);

        if (!latestCfg.configured) {
          showToast(
            latestCfg.apiReachable === false
              ? 'Razorpay API endpoint is unreachable on this deployment. Deploy the /api backend and set RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET.'
              : 'Razorpay is not configured on the server yet. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in your server environment variables.',
            'error'
          );
          return;
        }

        const rzpResult = await runRazorpayCheckoutFlow({
          copies,
          deliveryMethod,
          receiptHint: matchedStudent.enrollmentNumber,
          brandName: site.brandName,
          description: `${content.wizardTitle} — ${matchedStudent.campusName}`,
          themeColor: '#EF4444',
          prefill: {
            name: matchedStudent.name,
            email: cleanEmail,
            contact: resolvedPhone,
          },
          notes: {
            flow: 'dhiu_pg_campus',
            enrollment: matchedStudent.enrollmentNumber,
            campus: matchedStudent.campusName,
          },
        });

        resolvedGateway = 'razorpay';
        razorpayOrderId = rzpResult.orderId;
        razorpayPaymentId = rzpResult.paymentId;
        resolvedUtr = rzpResult.utr || resolvedUtr;
      }

      const result = await createBooking(
        {
          fullName: matchedStudent.name,
          place: resolvedPlace,
          phone: resolvedPhone,
          phone2: '',
          address: resolvedAddress,
          postOffice: resolvedPostOffice,
          pinCode: resolvedPin,
          copies,
          pricePerCopy: unitPrice,
          regularPrice: regularUnitPrice,
          deliveryMethod,
          deliveryCharge,
          paymentMethod,
          paymentStatus: initialPaymentStatus,
          paymentGateway: resolvedGateway,
          razorpayOrderId,
          razorpayPaymentId,
          totalAmount: totalPayable,
          email: cleanEmail || null,
          utr: resolvedUtr,
          isDarulHudaStudent: true,
          campusId: matchedStudent.campusId,
          campusName: matchedStudent.campusName,
          admissionNumber: matchedStudent.enrollmentNumber,
          departmentId: matchedStudent.departmentId,
          departmentName: matchedStudent.departmentName,
          classId: null,
          className: null,
        },
        true
      );

      setConfirmedBooking({
        bookingId: result.bookingId,
        studentName: matchedStudent.name,
        enrollmentNumber: matchedStudent.enrollmentNumber,
        campusName: matchedStudent.campusName,
        departmentName: matchedStudent.departmentName,
        phone: resolvedPhone,
        deliveryMethod,
        paymentMethod,
        paymentGateway: resolvedGateway,
        razorpayPaymentId,
        paymentStatus: initialPaymentStatus,
        copies,
        pricePerCopy: unitPrice,
        regularPrice: regularUnitPrice,
        deliveryCharge,
        totalAmount: totalPayable,
        pinCode: resolvedPin,
        district: district.trim(),
        postOffice: resolvedPostOffice,
        rms: rms.trim(),
        place: resolvedPlace,
        address: resolvedAddress,
        createdAtText: new Intl.DateTimeFormat('en-IN', {
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(new Date()),
      });
      setSearchParams({ booking: result.bookingId }, { replace: true });
      showToast(
        paymentMethod === 'online'
          ? `Order ${result.bookingId} confirmed!`
          : `Order ${result.bookingId} submitted — pending admin approval.`,
        paymentMethod === 'online' ? 'success' : 'info'
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      if (err instanceof RazorpayCancelledError) {
        showToast('Payment cancelled. Your booking was not submitted.', 'info');
      } else {
        console.error(err);
        showToast(
          err instanceof Error && err.message
            ? err.message
            : 'Could not save your booking. Please check your connection and try again.',
          'error'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setConfirmedBooking(null);
    setLiveStatus(null);
    if (bookingParam) {
      setSearchParams({}, { replace: true });
    }
    setEnrollmentNumber('');
    setMatchedStudent(null);
    setStudentNotFound(false);
    setStudentOrders([]);
    setPhone('');
    setEmail('');
    setCopies(1);
    setDeliveryMethod(null);
    setPinCode('');
    setPinError('');
    setFetchedPostOffices([]);
    setManualPostOfficeMode(false);
    setDistrict('');
    setPostOffice('');
    setRms('');
    setPlace('');
    setAddress('');
    lastAutoPlaceRef.current = '';
    setPaymentMethod(null);
    setUtr('');
    setFormTouched(false);
  };

  if (!pricing.prebookingOpen && !confirmedBooking && !bookingParam) {
    return (
      <div className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="max-w-lg w-full rounded-2xl bg-white dark:bg-[#1A1538] border border-slate-200 dark:border-[#2E2756] shadow-sm p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 flex items-center justify-center mx-auto text-amber-600 dark:text-amber-400">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-[#0F172A] dark:text-[#F5F3FF]">
            {content.wizardTitle}
          </h1>
          <p className="text-sm text-slate-600 dark:text-[#B7B2D9]">
            {pricing.closedMessage}
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#EF4444] hover:underline"
          >
            <Home className="w-4 h-4" />
            <span>Return to Main Pre-booking</span>
          </Link>
        </div>
      </div>
    );
  }

  if (confirmedBooking || bookingParam) {
    if (!confirmedBooking && liveStatusLoading) {
      return (
        <div className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#1A1538] border border-slate-200 dark:border-[#2E2756] shadow-sm p-8 text-center space-y-3">
            <Loader2 className="w-7 h-7 animate-spin text-[#EF4444] mx-auto" />
            <p className="text-sm text-slate-600 dark:text-[#B7B2D9]">
              Loading order status for {bookingParam}...
            </p>
          </div>
        </div>
      );
    }

    if (!confirmedBooking && !liveStatus) {
      return (
        <div className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#1A1538] border border-slate-200 dark:border-[#2E2756] shadow-sm p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 flex items-center justify-center mx-auto text-[#DC2626] dark:text-red-400">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-[#0F172A] dark:text-[#F5F3FF]">
              Order Not Found
            </h1>
            <p className="text-sm text-slate-600 dark:text-[#B7B2D9]">
              No booking status was found for reference {bookingParam}.
            </p>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[#EF4444] hover:bg-[#DC2626] text-white text-sm font-semibold transition-colors"
            >
              Back to Pre-booking
            </button>
          </div>
        </div>
      );
    }

    const displayOrder = {
      bookingId:
        confirmedBooking?.bookingId || liveStatus?.bookingId || bookingParam,
      studentName:
        confirmedBooking?.studentName || liveStatus?.studentName || '',
      enrollmentNumber:
        confirmedBooking?.enrollmentNumber ||
        liveStatus?.enrollmentNumber ||
        '',
      campusName:
        confirmedBooking?.campusName ||
        liveStatus?.campusName ||
        'DH PG Campus',
      departmentName:
        confirmedBooking?.departmentName || liveStatus?.departmentName || '',
      deliveryMethod:
        confirmedBooking?.deliveryMethod ||
        liveStatus?.deliveryMethod ||
        'pickup',
      paymentMethod:
        confirmedBooking?.paymentMethod ||
        liveStatus?.paymentMethod ||
        'offline',
      paymentGateway:
        confirmedBooking?.paymentGateway ||
        liveStatus?.paymentGateway ||
        undefined,
      razorpayPaymentId:
        confirmedBooking?.razorpayPaymentId ||
        liveStatus?.razorpayPaymentId ||
        null,
      paymentStatus:
        liveStatus?.paymentStatus ||
        confirmedBooking?.paymentStatus ||
        'pending',
      copies: confirmedBooking?.copies || liveStatus?.copies || 1,
      totalAmount: confirmedBooking?.totalAmount ?? liveStatus?.totalAmount ?? 0,
    };

    const confirmed = isOrderConfirmed(displayOrder.paymentStatus);
    const rejected = displayOrder.paymentStatus === 'rejected';
    const waUrl = buildWhatsAppUrl(payment, {
      bookingId: displayOrder.bookingId,
      fullName: displayOrder.studentName,
      copies: displayOrder.copies,
      amount: displayOrder.totalAmount,
    });

    return (
      <div className="flex-1 py-8 sm:py-12 px-4">
        <div className="max-w-xl mx-auto rounded-2xl bg-white dark:bg-[#1A1538] border border-slate-200 dark:border-[#2E2756] shadow-sm overflow-hidden">
          <div
            className={`h-1.5 ${
              confirmed
                ? 'bg-emerald-500'
                : rejected
                  ? 'bg-[#DC2626]'
                  : 'bg-amber-500'
            }`}
          />
          <div className="p-6 sm:p-8 space-y-6">
            <div className="text-center space-y-2.5">
              {confirmed ? (
                <div className="w-14 h-14 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 flex items-center justify-center mx-auto text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
              ) : rejected ? (
                <div className="w-14 h-14 rounded-full bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 flex items-center justify-center mx-auto text-[#DC2626] dark:text-red-400">
                  <XCircle className="w-8 h-8" />
                </div>
              ) : (
                <div className="w-14 h-14 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 flex items-center justify-center mx-auto text-amber-600 dark:text-amber-400">
                  <Clock className="w-8 h-8" />
                </div>
              )}

              <h1 className="text-2xl font-bold text-[#0F172A] dark:text-[#F5F3FF]">
                {confirmed
                  ? 'Order Confirmed'
                  : rejected
                    ? 'Order Not Approved'
                    : 'Order Pending'}
              </h1>

              <p className="text-sm text-slate-600 dark:text-[#B7B2D9]">
                {confirmed
                  ? displayOrder.paymentMethod === 'online'
                    ? `Your ${displayOrder.campusName} online payment booking is confirmed.`
                    : `Your payment has been approved by admin. Your ${displayOrder.campusName} booking is now confirmed.`
                  : rejected
                    ? 'Your payment could not be verified. Please contact the union office.'
                    : `Your ${displayOrder.campusName} booking is pending payment at the office. Once admin approves your payment, it will update to Confirmed.`}
              </p>

              <div className="inline-flex flex-col items-center px-5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0F0B24] border border-slate-200 dark:border-[#2E2756]">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-[#B7B2D9]">
                  Booking Reference ID
                </span>
                <span className="text-xl font-bold font-mono text-[#0F172A] dark:text-[#F5F3FF] tabular-nums mt-0.5">
                  {displayOrder.bookingId}
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-[#F9FAFB] dark:bg-[#0F0B24]/70 border border-slate-200 dark:border-[#2E2756] p-4 space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-4 pb-2 border-b border-slate-200 dark:border-[#2E2756]">
                <span className="text-slate-500 dark:text-[#B7B2D9]">
                  Order Status
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-xs font-semibold ${
                    confirmed
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                      : rejected
                        ? 'bg-red-50 dark:bg-red-500/15 border-red-200 dark:border-red-500/30 text-[#DC2626] dark:text-red-300'
                        : 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {confirmed
                    ? 'Confirmed'
                    : rejected
                      ? 'Rejected'
                      : 'Pending Approval'}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500 dark:text-[#B7B2D9]">Name</span>
                <span className="font-semibold text-[#0F172A] dark:text-[#F5F3FF] text-right">
                  {displayOrder.studentName}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500 dark:text-[#B7B2D9]">
                  Enrollment No.
                </span>
                <span className="font-mono font-semibold text-[#0F172A] dark:text-[#F5F3FF] tabular-nums text-right">
                  {displayOrder.enrollmentNumber}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500 dark:text-[#B7B2D9]">
                  Department
                </span>
                <span className="font-medium text-[#0F172A] dark:text-[#F5F3FF] text-right">
                  {displayOrder.departmentName || '—'}
                </span>
              </div>
              {confirmedBooking?.phone && (
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500 dark:text-[#B7B2D9]">
                    Phone
                  </span>
                  <span className="font-medium text-[#0F172A] dark:text-[#F5F3FF] tabular-nums text-right">
                    {confirmedBooking.phone}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <span className="text-slate-500 dark:text-[#B7B2D9]">
                  Delivery
                </span>
                <span className="font-medium text-[#0F172A] dark:text-[#F5F3FF] text-right">
                  {displayOrder.deliveryMethod === 'postal'
                    ? 'By Post'
                    : 'By Hand'}
                </span>
              </div>
              {confirmedBooking &&
                confirmedBooking.deliveryMethod === 'postal' && (
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-500 dark:text-[#B7B2D9]">
                      Address
                    </span>
                    <span className="font-medium text-[#0F172A] dark:text-[#F5F3FF] text-right">
                      {confirmedBooking.address}, {confirmedBooking.postOffice}{' '}
                      ({confirmedBooking.pinCode})
                    </span>
                  </div>
                )}
              <div className="flex justify-between gap-4">
                <span className="text-slate-500 dark:text-[#B7B2D9]">
                  Payment
                </span>
                <span className="font-medium text-[#0F172A] dark:text-[#F5F3FF] text-right">
                  {displayOrder.paymentGateway === 'razorpay'
                    ? 'Pay Online (Razorpay)'
                    : displayOrder.paymentMethod === 'online'
                      ? 'Pay Online (UPI)'
                      : 'Pay to Office'}
                </span>
              </div>
              {displayOrder.razorpayPaymentId && (
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500 dark:text-[#B7B2D9]">
                    Razorpay Payment ID
                  </span>
                  <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300 text-right">
                    {displayOrder.razorpayPaymentId}
                  </span>
                </div>
              )}
              <div className="pt-2.5 border-t border-slate-200 dark:border-[#2E2756] flex items-center justify-between font-bold text-[#0F172A] dark:text-[#F5F3FF] tabular-nums">
                <span>Total Amount ({displayOrder.copies} copies)</span>
                <span className="text-lg text-[#EF4444]">
                  Rs {displayOrder.totalAmount}
                </span>
              </div>
            </div>

            {!confirmed && !rejected && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 px-4 py-3 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
                Complete your payment at the office. You can keep this page open
                or enter your enrollment number on this page anytime later to see
                your confirmed status.
              </div>
            )}

            <div className="space-y-3">
              {displayOrder.paymentMethod === 'online' &&
                displayOrder.paymentGateway !== 'razorpay' && (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-slate-950 font-semibold text-sm transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>{content.buttonLabels.shareScreenshot}</span>
                  </a>
                )}

              <div
                className={`grid grid-cols-1 ${
                  confirmedBooking ? 'sm:grid-cols-2' : ''
                } gap-3`}
              >
                {confirmedBooking && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      downloadBookingReceiptPng({
                        bookingId: confirmedBooking.bookingId,
                        fullName: confirmedBooking.studentName,
                        place: confirmedBooking.place,
                        phone: confirmedBooking.phone,
                        address: confirmedBooking.address,
                        postOffice: confirmedBooking.postOffice,
                        pinCode: confirmedBooking.pinCode,
                        copies: confirmedBooking.copies,
                        pricePerCopy: confirmedBooking.pricePerCopy,
                        regularPrice: confirmedBooking.regularPrice,
                        deliveryMethod: confirmedBooking.deliveryMethod,
                        deliveryCharge: confirmedBooking.deliveryCharge,
                        paymentMethod: confirmedBooking.paymentMethod,
                        totalAmount: confirmedBooking.totalAmount,
                        isDarulHudaStudent: true,
                        campusName: confirmedBooking.campusName,
                        admissionNumber: confirmedBooking.enrollmentNumber,
                        departmentName: confirmedBooking.departmentName,
                        hasDepartments: true,
                        createdAtText: confirmedBooking.createdAtText,
                        brandName: site.brandName,
                        contactAddress: site.contactAddress,
                      });
                    }}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#EF4444] hover:bg-[#DC2626] text-white font-semibold text-sm transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download Receipt</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-[#2E2756] bg-white dark:bg-[#0F0B24] text-[#0F172A] dark:text-[#F5F3FF] hover:border-slate-300 font-medium text-sm transition-colors no-print"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print</span>
                </button>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-[#2E2756] flex items-center justify-between text-xs no-print">
              <Link
                to="/"
                className="text-slate-500 dark:text-[#B7B2D9] hover:text-[#0F172A] dark:hover:text-white"
              >
                Standard Pre-booking
              </Link>
              <button
                type="button"
                onClick={handleReset}
                className="font-semibold text-[#EF4444] hover:underline"
              >
                Book another copy
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 py-6 sm:py-10 px-4">
      <div className="max-w-xl mx-auto rounded-2xl bg-white dark:bg-[#1A1538] border border-slate-200 dark:border-[#2E2756] shadow-sm overflow-hidden">
        {/* Clean Header */}
        <div className="px-6 pt-6 pb-4 border-b border-slate-100 dark:border-[#2E2756] flex items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#111827] dark:text-[#F5F3FF]">
              {content.wizardTitle} — DH PG Campus
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-[#B7B2D9] mt-0.5 tabular-nums">
              {dhPgCampus?.name || 'DH PG Campus'} · Student pre-booking · Rs{' '}
              {unitPrice} per copy
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5" noValidate>
          {!campusesLoading && !dhPgCampus && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-amber-800 dark:text-amber-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                DH PG Campus is currently unavailable. Please contact the union
                office.
              </span>
            </div>
          )}

          {/* 1. Enrollment Number */}
          <div className="space-y-1.5">
            <label
              htmlFor="dhiu-enrollment"
              className="block text-sm font-semibold text-[#111827] dark:text-[#F5F3FF]"
            >
              Enrollment Number
            </label>
            <div className="flex items-center gap-2.5 px-3.5 h-12 rounded-xl bg-[#F3F4F6] dark:bg-[#0F0B24] border border-transparent focus-within:border-[#EF4444] focus-within:bg-white dark:focus-within:bg-[#130E2E] transition-colors">
              <Hash className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                id="dhiu-enrollment"
                type="text"
                maxLength={50}
                value={enrollmentNumber}
                onChange={(e) => setEnrollmentNumber(e.target.value)}
                placeholder="Enter your DH PG Campus enrollment number"
                disabled={!campusesLoading && !dhPgCampus}
                className="w-full bg-transparent text-sm text-[#111827] dark:text-[#F5F3FF] placeholder:text-slate-400 focus:outline-none tabular-nums disabled:opacity-50"
              />
              {studentLoading && (
                <Loader2 className="w-4 h-4 animate-spin text-[#EF4444] shrink-0" />
              )}
            </div>

            {studentNotFound && !studentLoading && enrollmentNumber.trim() && (
              <p className="text-xs text-[#DC2626] dark:text-red-400">
                No DH PG Campus student found for this enrollment number
              </p>
            )}
          </div>

          {/* Auto Name & Department as Read-Only Labels */}
          {matchedStudent && (
            <div className="space-y-3" aria-live="polite">
              <div className="rounded-xl bg-[#F9FAFB] dark:bg-[#0F0B24] border border-slate-200 dark:border-[#2E2756] px-4 py-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-0.5">
                  <span className="block text-xs font-medium text-slate-500 dark:text-[#B7B2D9]">
                    Student Name
                  </span>
                  <span className="block text-sm font-bold text-[#111827] dark:text-[#F5F3FF]">
                    {matchedStudent.name}
                  </span>
                </div>
                <div className="space-y-0.5">
                  <span className="block text-xs font-medium text-slate-500 dark:text-[#B7B2D9]">
                    Department
                  </span>
                  <span className="block text-sm font-semibold text-[#111827] dark:text-[#F5F3FF]">
                    {matchedStudent.departmentName || 'Not assigned'}
                  </span>
                </div>
              </div>

              {studentOrders.length > 0 && (
                <div className="rounded-xl bg-white dark:bg-[#130E2E] border border-slate-200 dark:border-[#2E2756] p-3.5 space-y-2">
                  <div className="text-xs font-semibold text-slate-500 dark:text-[#B7B2D9]">
                    Your Previous Bookings ({studentOrders.length})
                  </div>
                  <div className="space-y-2">
                    {studentOrders.map((ord) => {
                      const ordConfirmed = isOrderConfirmed(ord.paymentStatus);
                      const ordRejected = ord.paymentStatus === 'rejected';
                      return (
                        <div
                          key={ord.bookingId}
                          className="flex items-center justify-between gap-3 rounded-lg bg-[#F9FAFB] dark:bg-[#0F0B24] border border-slate-200 dark:border-[#2E2756] px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-mono font-bold text-[#111827] dark:text-[#F5F3FF] tabular-nums">
                              {ord.bookingId}
                            </div>
                            <div className="text-slate-500 dark:text-[#B7B2D9] tabular-nums">
                              {ord.copies} {ord.copies === 1 ? 'copy' : 'copies'}{' '}
                              · Rs {ord.totalAmount} ·{' '}
                              {ord.paymentMethod === 'online'
                                ? 'Pay Online'
                                : 'Pay to Office'}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-semibold ${
                                ordConfirmed
                                  ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                                  : ordRejected
                                    ? 'bg-red-50 dark:bg-red-500/15 border-red-200 dark:border-red-500/30 text-[#DC2626] dark:text-red-300'
                                    : 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {ordConfirmed ? (
                                <CheckCircle2 className="w-3 h-3" />
                              ) : ordRejected ? (
                                <XCircle className="w-3 h-3" />
                              ) : (
                                <Clock className="w-3 h-3" />
                              )}
                              <span>
                                {ordConfirmed
                                  ? 'Confirmed'
                                  : ordRejected
                                    ? 'Rejected'
                                    : 'Pending'}
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setSearchParams(
                                  { booking: ord.bookingId },
                                  { replace: false }
                                )
                              }
                              className="font-semibold text-[#EF4444] hover:underline"
                            >
                              View
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 2. Phone & Copies */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2 space-y-1.5">
              <label
                htmlFor="dhiu-phone"
                className="block text-sm font-semibold text-[#111827] dark:text-[#F5F3FF]"
              >
                Phone
              </label>
              <div className="flex items-center gap-2.5 px-3.5 h-12 rounded-xl bg-[#F3F4F6] dark:bg-[#0F0B24] border border-transparent focus-within:border-[#EF4444] focus-within:bg-white dark:focus-within:bg-[#130E2E] transition-colors">
                <Phone className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  id="dhiu-phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="w-full bg-transparent text-sm text-[#111827] dark:text-[#F5F3FF] placeholder:text-slate-400 focus:outline-none tabular-nums"
                />
              </div>
              {formTouched && !phoneValid && (
                <p className="text-xs text-[#DC2626] dark:text-red-400">
                  Enter a valid 10-digit mobile number
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <span className="block text-sm font-semibold text-[#111827] dark:text-[#F5F3FF]">
                Copies
              </span>
              <div className="flex items-center justify-between px-2 h-12 rounded-xl bg-[#F3F4F6] dark:bg-[#0F0B24]">
                <button
                  type="button"
                  aria-label="Decrease copies"
                  onClick={() => setCopies((c) => Math.max(1, c - 1))}
                  disabled={copies <= 1}
                  className="w-9 h-9 rounded-lg bg-white dark:bg-[#1A1538] border border-slate-200 dark:border-[#2E2756] flex items-center justify-center text-[#111827] dark:text-[#F5F3FF] disabled:opacity-40"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="text-sm font-bold text-[#111827] dark:text-[#F5F3FF] tabular-nums">
                  {copies}
                </span>
                <button
                  type="button"
                  aria-label="Increase copies"
                  onClick={() =>
                    setCopies((c) => Math.min(pricing.maxCopies, c + 1))
                  }
                  disabled={copies >= pricing.maxCopies}
                  className="w-9 h-9 rounded-lg bg-white dark:bg-[#1A1538] border border-slate-200 dark:border-[#2E2756] flex items-center justify-center text-[#111827] dark:text-[#F5F3FF] disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Email (optional, used for payment confirmation) */}
          <div className="space-y-1.5">
            <label
              htmlFor="dhiu-email"
              className="block text-sm font-semibold text-[#111827] dark:text-[#F5F3FF]"
            >
              Email{' '}
              <span className="text-xs font-normal text-slate-400">
                (optional — for payment confirmation email)
              </span>
            </label>
            <div className="flex items-center gap-2.5 px-3.5 h-12 rounded-xl bg-[#F3F4F6] dark:bg-[#0F0B24] border border-transparent focus-within:border-[#EF4444] focus-within:bg-white dark:focus-within:bg-[#130E2E] transition-colors">
              <Mail className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                id="dhiu-email"
                type="email"
                maxLength={200}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full bg-transparent text-sm text-[#111827] dark:text-[#F5F3FF] placeholder:text-slate-400 focus:outline-none"
              />
            </div>
            {formTouched && !emailValid && (
              <p className="text-xs text-[#DC2626] dark:text-red-400">
                Enter a valid email address
              </p>
            )}
          </div>

          {/* 3. Pickup / Delivery Option (By Post / By Hand) */}
          <div className="space-y-2">
            <span className="block text-sm font-semibold text-[#111827] dark:text-[#F5F3FF]">
              Pickup Method
            </span>
            <div className="grid grid-cols-2 gap-3">
              {pricing.enablePostalDelivery && (
                <button
                  type="button"
                  onClick={() => setDeliveryMethod('postal')}
                  className={`min-h-[68px] rounded-xl p-3 border text-center flex flex-col items-center justify-center gap-1 transition-all ${
                    deliveryMethod === 'postal'
                      ? 'border-[#EF4444] bg-red-50/70 dark:bg-red-500/15 text-[#DC2626] dark:text-red-400'
                      : 'border-slate-200 dark:border-[#2E2756] bg-white dark:bg-[#0F0B24] text-slate-600 dark:text-[#B7B2D9] hover:border-slate-300'
                  }`}
                >
                  <Truck className="w-5 h-5" />
                  <span className="text-sm font-semibold">By Post</span>
                  {pricing.postalCharge > 0 && (
                    <span className="text-[11px] opacity-80 tabular-nums">
                      +Rs {pricing.postalCharge} postal charge
                    </span>
                  )}
                </button>
              )}

              {pricing.enableDirectPickup && (
                <button
                  type="button"
                  onClick={() => setDeliveryMethod('pickup')}
                  className={`min-h-[68px] rounded-xl p-3 border text-center flex flex-col items-center justify-center gap-1 transition-all ${
                    deliveryMethod === 'pickup'
                      ? 'border-[#EF4444] bg-red-50/70 dark:bg-red-500/15 text-[#DC2626] dark:text-red-400'
                      : 'border-slate-200 dark:border-[#2E2756] bg-white dark:bg-[#0F0B24] text-slate-600 dark:text-[#B7B2D9] hover:border-slate-300'
                  }`}
                >
                  <PackageCheck className="w-5 h-5" />
                  <span className="text-sm font-semibold">By Hand</span>
                  <span className="text-[11px] opacity-80">
                    Direct pickup · Free
                  </span>
                </button>
              )}
            </div>
            {formTouched && !deliveryMethod && (
              <p className="text-xs text-[#DC2626] dark:text-red-400">
                Please select By Post or By Hand
              </p>
            )}
          </div>

          {/* 4. Address Fields (Only when By Post is selected) */}
          {deliveryMethod === 'postal' && (
            <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-[#2E2756]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* PIN */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="dhiu-pin"
                    className="block text-sm font-semibold text-[#111827] dark:text-[#F5F3FF]"
                  >
                    PIN
                  </label>
                  <div className="flex items-center gap-2.5 px-3.5 h-12 rounded-xl bg-[#F3F4F6] dark:bg-[#0F0B24] border border-transparent focus-within:border-[#EF4444] focus-within:bg-white dark:focus-within:bg-[#130E2E] transition-colors">
                    <Hash className="w-4 h-4 text-slate-400 shrink-0" />
                    <input
                      id="dhiu-pin"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={pinCode}
                      onChange={(e) =>
                        setPinCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                      }
                      placeholder="6-digit PIN"
                      className="w-full bg-transparent text-sm text-[#111827] dark:text-[#F5F3FF] placeholder:text-slate-400 focus:outline-none tabular-nums"
                    />
                    {pinLoading && (
                      <Loader2 className="w-4 h-4 animate-spin text-[#EF4444] shrink-0" />
                    )}
                  </div>
                  {pinError && (
                    <p className="text-xs text-slate-500 dark:text-[#B7B2D9]">
                      {pinError}
                    </p>
                  )}
                  {formTouched && !pinValid && !pinError && (
                    <p className="text-xs text-[#DC2626] dark:text-red-400">
                      Enter a valid 6-digit PIN code
                    </p>
                  )}
                </div>

                {/* District */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="dhiu-district"
                    className="block text-sm font-semibold text-[#111827] dark:text-[#F5F3FF]"
                  >
                    District
                  </label>
                  <div className="flex items-center gap-2.5 px-3.5 h-12 rounded-xl bg-[#F3F4F6] dark:bg-[#0F0B24] border border-transparent focus-within:border-[#EF4444] focus-within:bg-white dark:focus-within:bg-[#130E2E] transition-colors">
                    <MapIcon className="w-4 h-4 text-slate-400 shrink-0" />
                    <input
                      id="dhiu-district"
                      type="text"
                      maxLength={100}
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      placeholder="District"
                      className="w-full bg-transparent text-sm text-[#111827] dark:text-[#F5F3FF] placeholder:text-slate-400 focus:outline-none"
                    />
                  </div>
                </div>

                {/* P.O */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="dhiu-po"
                    className="block text-sm font-semibold text-[#111827] dark:text-[#F5F3FF]"
                  >
                    P.O
                  </label>
                  {fetchedPostOffices.length > 1 && !manualPostOfficeMode ? (
                    <div className="flex items-center gap-2.5 px-3.5 h-12 rounded-xl bg-[#F3F4F6] dark:bg-[#0F0B24] border border-transparent focus-within:border-[#EF4444] focus-within:bg-white dark:focus-within:bg-[#130E2E] transition-colors">
                      <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                      <select
                        id="dhiu-po"
                        value={postOffice}
                        onChange={(e) => handleSelectPostOffice(e.target.value)}
                        className="w-full bg-transparent text-sm text-[#111827] dark:text-[#F5F3FF] focus:outline-none"
                      >
                        {fetchedPostOffices.map((po) => (
                          <option key={po.name} value={po.name}>
                            {po.name}
                          </option>
                        ))}
                        <option value="__manual__">
                          Other (enter manually)...
                        </option>
                      </select>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2.5 px-3.5 h-12 rounded-xl bg-[#F3F4F6] dark:bg-[#0F0B24] border border-transparent focus-within:border-[#EF4444] focus-within:bg-white dark:focus-within:bg-[#130E2E] transition-colors">
                      <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                      <input
                        id="dhiu-po"
                        type="text"
                        maxLength={120}
                        value={postOffice}
                        onChange={(e) => setPostOffice(e.target.value)}
                        placeholder="Post office"
                        className="w-full bg-transparent text-sm text-[#111827] dark:text-[#F5F3FF] placeholder:text-slate-400 focus:outline-none"
                      />
                    </div>
                  )}
                </div>

                {/* RMS */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="dhiu-rms"
                    className="block text-sm font-semibold text-[#111827] dark:text-[#F5F3FF]"
                  >
                    RMS
                  </label>
                  <div className="flex items-center gap-2.5 px-3.5 h-12 rounded-xl bg-[#F3F4F6] dark:bg-[#0F0B24] border border-transparent focus-within:border-[#EF4444] focus-within:bg-white dark:focus-within:bg-[#130E2E] transition-colors">
                    <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                    <input
                      id="dhiu-rms"
                      type="text"
                      maxLength={100}
                      value={rms}
                      onChange={(e) => setRms(e.target.value)}
                      placeholder="RMS"
                      className="w-full bg-transparent text-sm text-[#111827] dark:text-[#F5F3FF] placeholder:text-slate-400 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Place */}
              <div className="space-y-1.5">
                <label
                  htmlFor="dhiu-place"
                  className="block text-sm font-semibold text-[#111827] dark:text-[#F5F3FF]"
                >
                  Place
                </label>
                <div className="flex items-center gap-2.5 px-3.5 h-12 rounded-xl bg-[#F3F4F6] dark:bg-[#0F0B24] border border-transparent focus-within:border-[#EF4444] focus-within:bg-white dark:focus-within:bg-[#130E2E] transition-colors">
                  <Navigation className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    id="dhiu-place"
                    type="text"
                    maxLength={120}
                    value={place}
                    onChange={(e) => setPlace(e.target.value)}
                    placeholder="Town / Place"
                    className="w-full bg-transparent text-sm text-[#111827] dark:text-[#F5F3FF] placeholder:text-slate-400 focus:outline-none"
                  />
                </div>
              </div>

              {/* Delivery Address */}
              <div className="space-y-1.5">
                <label
                  htmlFor="dhiu-address"
                  className="block text-sm font-semibold text-[#111827] dark:text-[#F5F3FF]"
                >
                  Address
                </label>
                <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-xl bg-[#F3F4F6] dark:bg-[#0F0B24] border border-transparent focus-within:border-[#EF4444] focus-within:bg-white dark:focus-within:bg-[#130E2E] transition-colors">
                  <Home className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  <textarea
                    id="dhiu-address"
                    rows={2}
                    maxLength={350}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="House name, street, landmark"
                    className="w-full bg-transparent text-sm text-[#111827] dark:text-[#F5F3FF] placeholder:text-slate-400 focus:outline-none resize-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 5. Payment Method (Pay Online / Pay to Office) */}
          <div className="space-y-2">
            <span className="block text-sm font-semibold text-[#111827] dark:text-[#F5F3FF]">
              Payment Method
            </span>
            <div className="grid grid-cols-2 gap-3">
              {pricing.enableOnlinePayment && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('online')}
                  className={`min-h-[76px] rounded-xl p-3.5 border text-center flex flex-col items-center justify-center gap-1.5 transition-all ${
                    paymentMethod === 'online'
                      ? 'border-[#EF4444] bg-red-50/70 dark:bg-red-500/15 text-[#DC2626] dark:text-red-400'
                      : 'border-slate-200 dark:border-[#2E2756] bg-white dark:bg-[#0F0B24] text-slate-600 dark:text-[#B7B2D9] hover:border-slate-300'
                  }`}
                >
                  <CreditCard className="w-5 h-5" />
                  <span className="text-sm font-semibold">Pay Online</span>
                </button>
              )}

              {pricing.enableOfflinePayment && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('offline')}
                  className={`min-h-[76px] rounded-xl p-3.5 border text-center flex flex-col items-center justify-center gap-1.5 transition-all ${
                    paymentMethod === 'offline'
                      ? 'border-[#EF4444] bg-red-50/70 dark:bg-red-500/15 text-[#DC2626] dark:text-red-400'
                      : 'border-slate-200 dark:border-[#2E2756] bg-white dark:bg-[#0F0B24] text-slate-600 dark:text-[#B7B2D9] hover:border-slate-300'
                  }`}
                >
                  <Home className="w-5 h-5" />
                  <span className="text-sm font-semibold">Pay to Office</span>
                </button>
              )}
            </div>
            {formTouched && !paymentMethod && (
              <p className="text-xs text-[#DC2626] dark:text-red-400">
                Please select a payment method
              </p>
            )}
          </div>

          {/* Inline Razorpay or UPI QR Panel when Pay Online is selected */}
          {paymentMethod === 'online' &&
            (effectiveOnlineGateway === 'razorpay' ? (
              <div className="rounded-xl bg-[#F9FAFB] dark:bg-[#0F0B24] border border-slate-200 dark:border-[#2E2756] p-5 text-center space-y-3">
                <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-500/15 text-[#EF4444] flex items-center justify-center mx-auto">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-[#111827] dark:text-[#F5F3FF]">
                    Pay Online via Razorpay · Rs {totalPayable}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-[#B7B2D9] mt-0.5">
                    Supports UPI, Cards, NetBanking, and Wallets with instant
                    order confirmation.
                  </p>
                </div>
                {razorpayConfigLoading ? (
                  <p className="text-xs text-slate-500 dark:text-[#B7B2D9] flex items-center justify-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Checking Razorpay gateway status...</span>
                  </p>
                ) : !razorpayConfig?.configured ? (
                  <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-lg p-3 text-left leading-relaxed">
                    {razorpayConfig?.apiReachable === false
                      ? 'Razorpay backend (/api/razorpay/config) is not reachable on this host yet. Redeploy with the /api serverless functions and add RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET in your hosting Environment Variables.'
                      : 'Razorpay server keys are not configured on this host yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in your server .env / Vercel Environment Variables.'}
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="rounded-xl bg-[#F9FAFB] dark:bg-[#0F0B24] border border-slate-200 dark:border-[#2E2756] p-5 text-center space-y-4">
                <div>
                  <div className="text-sm font-bold text-[#111827] dark:text-[#F5F3FF]">
                    Scan to Pay · Rs {totalPayable}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-[#B7B2D9] mt-0.5">
                    Pay using Google Pay, PhonePe, or any UPI app, then confirm
                    below.
                  </p>
                </div>

                <UpiQrCode
                  qrImageUrl={payment.qrImageUrl}
                  upiId={payment.upiId}
                  amount={totalPayable}
                />

                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white dark:bg-[#1A1538] border border-slate-200 dark:border-[#2E2756] text-xs">
                  <span className="text-slate-500 dark:text-[#B7B2D9]">
                    UPI ID:
                  </span>
                  <span className="font-mono font-semibold text-[#111827] dark:text-[#F5F3FF]">
                    {payment.upiId}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyUpi}
                    aria-label="Copy UPI ID"
                    className="p-1 text-[#EF4444] hover:opacity-80"
                  >
                    {copiedUpi ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {content.importantNotice && (
                  <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-lg p-3 text-left leading-relaxed">
                    {content.importantNotice}
                  </p>
                )}

                <div className="text-left space-y-1.5 pt-1">
                  <label
                    htmlFor="dhiu-utr"
                    className="block text-xs font-semibold text-[#111827] dark:text-[#F5F3FF]"
                  >
                    UTR / UPI Transaction ID{' '}
                    <span className="font-normal text-slate-400">
                      (optional)
                    </span>
                  </label>
                  <div className="flex items-center gap-2.5 px-3.5 h-11 rounded-xl bg-white dark:bg-[#130E2E] border border-slate-200 dark:border-[#2E2756] focus-within:border-[#EF4444] transition-colors">
                    <Hash className="w-4 h-4 text-slate-400 shrink-0" />
                    <input
                      id="dhiu-utr"
                      type="text"
                      maxLength={100}
                      value={utr}
                      onChange={(e) => setUtr(e.target.value)}
                      placeholder="Enter 12-digit UTR or UPI ref no."
                      className="w-full bg-transparent text-sm text-[#111827] dark:text-[#F5F3FF] placeholder:text-slate-400 focus:outline-none tabular-nums"
                    />
                  </div>
                </div>
              </div>
            ))}

          {/* Amount Breakdown */}
          <div className="rounded-xl bg-[#F9FAFB] dark:bg-[#0F0B24] border border-slate-200 dark:border-[#2E2756] px-4 py-3 space-y-1.5 text-xs sm:text-sm tabular-nums">
            <div className="flex justify-between text-slate-600 dark:text-[#B7B2D9]">
              <span>
                Copies ({copies} × Rs {unitPrice})
              </span>
              <span className="font-medium text-[#111827] dark:text-[#F5F3FF]">
                Rs {subtotal}
              </span>
            </div>
            {deliveryMethod === 'postal' && (
              <div className="flex justify-between text-slate-600 dark:text-[#B7B2D9]">
                <span>Postal Charge</span>
                <span className="font-medium text-[#111827] dark:text-[#F5F3FF]">
                  Rs {deliveryCharge}
                </span>
              </div>
            )}
            <div className="pt-1.5 border-t border-slate-200 dark:border-[#2E2756] flex justify-between font-bold text-[#111827] dark:text-[#F5F3FF]">
              <span>Total Payable</span>
              <span className="text-base text-[#EF4444]">Rs {totalPayable}</span>
            </div>
          </div>

          {formTouched && validationError && (
            <p className="text-xs text-[#DC2626] dark:text-red-400 font-medium text-center">
              {validationError}
            </p>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            disabled={submitting}
            className="w-full h-12 rounded-xl bg-[#EF4444] hover:bg-[#DC2626] disabled:opacity-60 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2 shadow-xs"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>
                  {paymentMethod === 'online' &&
                  effectiveOnlineGateway === 'razorpay'
                    ? 'Processing Payment...'
                    : 'Submitting...'}
                </span>
              </>
            ) : (
              <span>
                {paymentMethod === 'online' &&
                effectiveOnlineGateway === 'razorpay'
                  ? `Pay & Confirm · Rs ${totalPayable}`
                  : `Confirm Pre-booking · Rs ${totalPayable}`}
              </span>
            )}
          </button>

          <div className="text-center text-xs text-slate-500 dark:text-[#B7B2D9] pt-1">
            Not using enrollment auto-fill?{' '}
            <Link
              to="/"
              className="font-semibold text-[#EF4444] hover:underline"
            >
              Open Standard Form
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
};
