import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  Home,
  IndianRupee,
  Loader2,
  MessageCircle,
  Minus,
  Package,
  Phone,
  Plus,
  Printer,
  Sparkles,
  Truck,
} from 'lucide-react';
import { SearchableCampusSelect } from '../../components/SearchableCampusSelect';
import { SearchableClassSelect } from '../../components/SearchableClassSelect';
import { SearchableDepartmentSelect } from '../../components/SearchableDepartmentSelect';
import { UpiQrCode } from '../../components/public/UpiQrCode';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import {
  createBooking,
  getNextBookingPreviewId,
} from '../../services/bookingService';
import {
  isDhPgCampusName,
  subscribeActiveCampuses,
} from '../../services/campusService';
import { subscribeActiveClasses } from '../../services/classService';
import { subscribeActiveDepartments } from '../../services/departmentService';
import { lookupStudentByEnrollment } from '../../services/studentService';
import type {
  Campus,
  DeliveryMethod,
  Department,
  PaymentMethod,
  PricingSettings,
  Student,
  StudentClass,
} from '../../types';
import {
  buildWhatsAppUrl,
  downloadBookingReceiptPng,
} from '../../utils/receiptGenerator';

interface PersonalFormValues {
  fullName: string;
  place: string;
  phone: string;
  phone2: string;
  email: string;
  address: string;
  postOffice: string;
  pinCode: string;
}

function buildPersonalSchema(pricing: PricingSettings) {
  const fields = pricing.formFields;

  const strField = (key: keyof typeof fields, minMsg: string) =>
    fields[key]?.enabled && fields[key]?.required
      ? z.string().trim().min(1, minMsg).max(500)
      : z.string().trim().max(500);

  const phoneField = (key: 'phone' | 'phone2') => {
    const isReq = Boolean(fields[key]?.enabled && fields[key]?.required);
    return z
      .string()
      .trim()
      .refine(
        (val) => {
          if (!val) return !isReq;
          const digits = val.replace(/\D/g, '');
          return /^[6-9]\d{9}$/.test(digits) || /^\d{10}$/.test(digits);
        },
        { message: 'Enter a valid 10-digit Indian mobile number' }
      )
      .transform((val) => val.replace(/\D/g, '').slice(-10));
  };

  const pinReq = Boolean(fields.pinCode?.enabled && fields.pinCode?.required);

  return z.object({
    fullName: strField('fullName', 'Full name is required'),
    place: strField('place', 'Place is required'),
    phone: phoneField('phone'),
    phone2: phoneField('phone2'),
    email: z
      .string()
      .trim()
      .max(200)
      .refine((val) => !val || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), {
        message: 'Enter a valid email address',
      }),
    address: strField('address', 'Address is required'),
    postOffice: strField('postOffice', 'Post office is required'),
    pinCode: z
      .string()
      .trim()
      .refine(
        (val) => {
          if (!val) return !pinReq;
          return /^\d{6}$/.test(val);
        },
        { message: 'Enter a valid 6-digit PIN code' }
      ),
  });
}

const CONFETTI_PIECES = [
  { left: '12%', delay: '0s', color: '#D97706' },
  { left: '22%', delay: '0.15s', color: '#7C1D3F' },
  { left: '34%', delay: '0.08s', color: '#F59E0B' },
  { left: '46%', delay: '0.22s', color: '#1E1B4B' },
  { left: '58%', delay: '0.05s', color: '#15803D' },
  { left: '68%', delay: '0.18s', color: '#D97706' },
  { left: '78%', delay: '0.1s', color: '#7C1D3F' },
  { left: '88%', delay: '0.25s', color: '#F59E0B' },
];

export const PrebookWizardPage: React.FC = () => {
  const { pricing, content, payment, site } = useSettings();
  const { showToast } = useToast();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [copies, setCopies] = useState<number>(1);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>(
    null
  );
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod | null>(
    null
  );
  const [activeCampuses, setActiveCampuses] = useState<Campus[]>([]);
  const [campusesLoading, setCampusesLoading] = useState(true);
  const [activeClasses, setActiveClasses] = useState<StudentClass[]>([]);
  const [classesLoading, setClassesLoading] = useState(true);
  const [activeDepartments, setActiveDepartments] = useState<Department[]>([]);
  const [departmentsLoading, setDepartmentsLoading] = useState(true);
  const [isDarulHudaStudent, setIsDarulHudaStudent] = useState<boolean | null>(
    null
  );
  const [selectedCampusId, setSelectedCampusId] = useState<string | null>(null);
  const [admissionNumber, setAdmissionNumber] = useState<string>('');
  const [selectedDepartmentId, setSelectedDepartmentId] = useState<
    string | null
  >(null);
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
  const [studentTouched, setStudentTouched] = useState(false);
  const [campusTouched, setCampusTouched] = useState(false);
  const [admissionTouched, setAdmissionTouched] = useState(false);
  const [departmentTouched, setDepartmentTouched] = useState(false);
  const [classTouched, setClassTouched] = useState(false);
  const [previewBookingId, setPreviewBookingId] =
    useState<string>('ALH-2026-0001');
  const [confirmedBooking, setConfirmedBooking] = useState<{
    bookingId: string;
    details: PersonalFormValues;
    copies: number;
    pricePerCopy: number;
    regularPrice: number;
    deliveryMethod: DeliveryMethod;
    deliveryCharge: number;
    paymentMethod: PaymentMethod;
    totalAmount: number;
    isDarulHudaStudent: boolean | null;
    campusId: string | null;
    campusName: string | null;
    admissionNumber: string | null;
    departmentId: string | null;
    departmentName: string | null;
    classId: string | null;
    className: string | null;
    hasDepartments: boolean;
    createdAtText: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [utr, setUtr] = useState('');
  const [matchedStudent, setMatchedStudent] = useState<Student | null>(null);
  const [studentLookupLoading, setStudentLookupLoading] = useState(false);
  const autoFilledNameRef = useRef<string | null>(null);
  const lookupRequestIdRef = useRef(0);

  const schema = useMemo(() => buildPersonalSchema(pricing), [pricing]);

  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    reset,
    watch,
    formState: { errors, isValid },
  } = useForm<PersonalFormValues>({
    resolver: zodResolver(schema),
    mode: 'onChange',
    defaultValues: {
      fullName: '',
      place: '',
      phone: '',
      phone2: '',
      email: '',
      address: '',
      postOffice: '',
      pinCode: '',
    },
  });

  const watchedValues = watch();

  useEffect(() => {
    if (copies > pricing.maxCopies) {
      setCopies(pricing.maxCopies);
    }
  }, [pricing.maxCopies, copies]);

  useEffect(() => {
    if (paymentMethod === 'online' && !pricing.enableOnlinePayment) {
      setPaymentMethod(null);
    }
    if (paymentMethod === 'offline' && !pricing.enableOfflinePayment) {
      setPaymentMethod(null);
    }
    if (deliveryMethod === 'postal' && !pricing.enablePostalDelivery) {
      setDeliveryMethod(null);
    }
    if (deliveryMethod === 'pickup' && !pricing.enableDirectPickup) {
      setDeliveryMethod(null);
    }
  }, [pricing, paymentMethod, deliveryMethod]);

  useEffect(() => {
    const unsubCampuses = subscribeActiveCampuses((list) => {
      setActiveCampuses(list);
      setCampusesLoading(false);
    });
    const unsubClasses = subscribeActiveClasses((list) => {
      setActiveClasses(list);
      setClassesLoading(false);
    });
    const unsubDepartments = subscribeActiveDepartments((list) => {
      setActiveDepartments(list);
      setDepartmentsLoading(false);
    });
    return () => {
      unsubCampuses();
      unsubClasses();
      unsubDepartments();
    };
  }, []);

  const mainCampuses = useMemo(
    () => activeCampuses.filter((c) => !isDhPgCampusName(c.name)),
    [activeCampuses]
  );

  useEffect(() => {
    if (
      selectedCampusId &&
      !campusesLoading &&
      !mainCampuses.some((c) => c.id === selectedCampusId)
    ) {
      setSelectedCampusId(null);
    }
  }, [mainCampuses, campusesLoading, selectedCampusId]);

  const selectedCampus = useMemo(
    () => mainCampuses.find((c) => c.id === selectedCampusId) || null,
    [mainCampuses, selectedCampusId]
  );

  const availableDepartmentsForCampus = useMemo(() => {
    if (selectedCampusId) {
      return activeDepartments.filter((dept) =>
        dept.campusIds.includes(selectedCampusId)
      );
    }
    if (mainCampuses.length === 0 && !pricing.requireCampusSelection) {
      return activeDepartments;
    }
    return [];
  }, [
    activeDepartments,
    selectedCampusId,
    mainCampuses.length,
    pricing.requireCampusSelection,
  ]);

  const availableClassesForCampus = useMemo(() => {
    if (selectedCampusId) {
      return activeClasses.filter((cls) =>
        cls.campusIds.includes(selectedCampusId)
      );
    }
    if (mainCampuses.length === 0 && !pricing.requireCampusSelection) {
      return activeClasses;
    }
    return [];
  }, [
    activeClasses,
    selectedCampusId,
    mainCampuses.length,
    pricing.requireCampusSelection,
  ]);

  const hasDepartments = availableDepartmentsForCampus.length > 0;
  const hasClasses = availableClassesForCampus.length > 0;
  const showDepartmentField = hasDepartments;
  const showDepartmentSelect =
    showDepartmentField && !matchedStudent?.departmentName;
  const showClassField = !(hasDepartments && !hasClasses);

  useEffect(() => {
    const trimmedEnrollment = admissionNumber.trim();
    if (
      !pricing.askDarulHudaStudent ||
      isDarulHudaStudent !== true ||
      !selectedCampusId ||
      !trimmedEnrollment
    ) {
      lookupRequestIdRef.current += 1;
      setMatchedStudent(null);
      setStudentLookupLoading(false);
      return;
    }

    const requestId = ++lookupRequestIdRef.current;
    setStudentLookupLoading(true);
    let cancelled = false;

    const timer = window.setTimeout(async () => {
      try {
        const student = await lookupStudentByEnrollment(
          selectedCampusId,
          trimmedEnrollment
        );
        if (cancelled || requestId !== lookupRequestIdRef.current) return;
        setMatchedStudent(student);
        if (student) {
          const currentName = getValues('fullName').trim();
          if (!currentName || currentName === autoFilledNameRef.current) {
            setValue('fullName', student.name, { shouldValidate: true });
            autoFilledNameRef.current = student.name;
          }
        }
      } catch (err) {
        if (!cancelled && requestId === lookupRequestIdRef.current) {
          console.error('Failed to look up student:', err);
          setMatchedStudent(null);
        }
      } finally {
        if (!cancelled && requestId === lookupRequestIdRef.current) {
          setStudentLookupLoading(false);
        }
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    pricing.askDarulHudaStudent,
    isDarulHudaStudent,
    selectedCampusId,
    admissionNumber,
    getValues,
    setValue,
  ]);

  useEffect(() => {
    if (
      selectedDepartmentId &&
      !departmentsLoading &&
      !availableDepartmentsForCampus.some((d) => d.id === selectedDepartmentId)
    ) {
      setSelectedDepartmentId(null);
      setDepartmentTouched(false);
    }
  }, [availableDepartmentsForCampus, departmentsLoading, selectedDepartmentId]);

  useEffect(() => {
    if (
      selectedClassId &&
      !classesLoading &&
      (!showClassField ||
        !availableClassesForCampus.some((cls) => cls.id === selectedClassId))
    ) {
      setSelectedClassId(null);
      setClassTouched(false);
    }
  }, [
    availableClassesForCampus,
    classesLoading,
    selectedClassId,
    showClassField,
  ]);

  const selectedDepartment = useMemo(
    () =>
      availableDepartmentsForCampus.find((d) => d.id === selectedDepartmentId) ||
      null,
    [availableDepartmentsForCampus, selectedDepartmentId]
  );

  const selectedClass = useMemo(
    () => availableClassesForCampus.find((c) => c.id === selectedClassId) || null,
    [availableClassesForCampus, selectedClassId]
  );

  useEffect(() => {
    if (step === 4) {
      getNextBookingPreviewId().then(setPreviewBookingId);
    }
  }, [step]);

  const unitPrice = pricing.prebookPrice;
  const regularUnitPrice = pricing.regularPrice;
  const savingsPerCopy = Math.max(0, regularUnitPrice - unitPrice);
  const copiesSubtotal = copies * unitPrice;
  const activeDeliveryMethod: DeliveryMethod =
    paymentMethod === 'offline' ? 'pickup' : deliveryMethod || 'pickup';
  const deliveryCharge =
    paymentMethod === 'online' && deliveryMethod === 'postal'
      ? pricing.postalCharge
      : 0;
  const totalPayable = copiesSubtotal + deliveryCharge;

  const studentQuestionError = useMemo(() => {
    if (!pricing.askDarulHudaStudent) return null;
    if (isDarulHudaStudent === null) {
      return 'Please select Yes or No to continue.';
    }
    return null;
  }, [pricing.askDarulHudaStudent, isDarulHudaStudent]);

  const campusSelectionError = useMemo(() => {
    if (!pricing.askDarulHudaStudent || isDarulHudaStudent !== true) return null;
    if (mainCampuses.length === 0) {
      return pricing.requireCampusSelection
        ? 'No campuses are available right now. Please contact the union office.'
        : null;
    }
    if (!selectedCampusId) {
      return 'Please select your campus to continue.';
    }
    return null;
  }, [
    pricing.askDarulHudaStudent,
    pricing.requireCampusSelection,
    isDarulHudaStudent,
    mainCampuses.length,
    selectedCampusId,
  ]);

  const admissionNumberError = useMemo(() => {
    if (!pricing.askDarulHudaStudent || isDarulHudaStudent !== true) return null;
    const trimmed = admissionNumber.trim();
    const useEnrollmentTerm =
      hasDepartments || Boolean(matchedStudent?.departmentName);
    if (trimmed.length > 50) {
      return useEnrollmentTerm
        ? 'Enrollment number must be 50 characters or fewer.'
        : 'Admission number must be 50 characters or fewer.';
    }
    if (pricing.requireAdmissionNumber && !trimmed) {
      return useEnrollmentTerm
        ? 'Please enter your enrollment number to continue.'
        : 'Please enter your admission number to continue.';
    }
    return null;
  }, [
    pricing.askDarulHudaStudent,
    pricing.requireAdmissionNumber,
    isDarulHudaStudent,
    admissionNumber,
    hasDepartments,
    matchedStudent,
  ]);

  const departmentSelectionError = useMemo(() => {
    if (!pricing.askDarulHudaStudent || isDarulHudaStudent !== true) return null;
    if (matchedStudent?.departmentName) return null;
    if (!showDepartmentSelect) return null;
    if (!selectedDepartmentId && pricing.requireDepartmentSelection) {
      return 'Please select your department to continue.';
    }
    return null;
  }, [
    pricing.askDarulHudaStudent,
    pricing.requireDepartmentSelection,
    isDarulHudaStudent,
    matchedStudent,
    showDepartmentSelect,
    selectedDepartmentId,
  ]);

  const classSelectionError = useMemo(() => {
    if (!pricing.askDarulHudaStudent || isDarulHudaStudent !== true) return null;
    if (!showClassField) return null;
    if (mainCampuses.length > 0 && !selectedCampusId) {
      return null; // Wait for campus selection first
    }
    if (availableClassesForCampus.length === 0) {
      return pricing.requireClassSelection
        ? 'No classes are assigned to this campus yet. Please contact the union office.'
        : null;
    }
    if (!selectedClassId) {
      return 'Please select your class to continue.';
    }
    return null;
  }, [
    pricing.askDarulHudaStudent,
    pricing.requireClassSelection,
    isDarulHudaStudent,
    showClassField,
    mainCampuses.length,
    selectedCampusId,
    availableClassesForCampus.length,
    selectedClassId,
  ]);

  const canContinueStep2 =
    isValid &&
    !studentQuestionError &&
    !campusSelectionError &&
    !admissionNumberError &&
    !departmentSelectionError &&
    !classSelectionError;

  const studentSummaryText = useMemo(() => {
    if (!pricing.askDarulHudaStudent || isDarulHudaStudent === null) {
      return null;
    }
    if (isDarulHudaStudent) {
      const details: string[] = [];
      if (selectedCampus) details.push(selectedCampus.name);
      if (admissionNumber.trim()) {
        details.push(
          `${hasDepartments || matchedStudent?.departmentName ? 'Enr' : 'Adm'}: ${admissionNumber.trim()}`
        );
      }
      const effectiveDepartmentName =
        matchedStudent?.departmentName ||
        (showDepartmentField && selectedDepartment
          ? selectedDepartment.name
          : null);
      if (effectiveDepartmentName) {
        details.push(effectiveDepartmentName);
      }
      if (showClassField && selectedClass) {
        details.push(selectedClass.name);
      }
      return details.length > 0 ? `Yes (${details.join(' · ')})` : 'Yes';
    }
    return 'No';
  }, [
    pricing.askDarulHudaStudent,
    isDarulHudaStudent,
    selectedCampus,
    admissionNumber,
    hasDepartments,
    matchedStudent,
    showDepartmentField,
    selectedDepartment,
    showClassField,
    selectedClass,
  ]);

  const canContinueStep3 = useMemo(() => {
    if (!paymentMethod) return false;
    if (paymentMethod === 'offline') return true;
    return deliveryMethod === 'postal' || deliveryMethod === 'pickup';
  }, [paymentMethod, deliveryMethod]);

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

  const onStep2Submit = () => {
    setStudentTouched(true);
    setCampusTouched(true);
    setAdmissionTouched(true);
    setDepartmentTouched(true);
    setClassTouched(true);
    if (!canContinueStep2) return;
    setStep(3);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleConfirmBooking = async () => {
    if (!paymentMethod) return;
    const formValues = getValues();
    const resolvedDelivery: DeliveryMethod =
      paymentMethod === 'online' && deliveryMethod ? deliveryMethod : 'pickup';
    const resolvedDeliveryCharge =
      paymentMethod === 'online' && resolvedDelivery === 'postal'
        ? pricing.postalCharge
        : 0;
    const finalTotal = copies * unitPrice + resolvedDeliveryCharge;
    const finalIsStudent = pricing.askDarulHudaStudent
      ? isDarulHudaStudent
      : null;
    const finalCampusId =
      finalIsStudent && selectedCampus ? selectedCampus.id : null;
    const finalCampusName =
      finalIsStudent && selectedCampus ? selectedCampus.name : null;
    const finalAdmissionNumber =
      finalIsStudent && admissionNumber.trim()
        ? admissionNumber.trim()
        : null;
    const finalDepartmentId = finalIsStudent
      ? matchedStudent?.departmentId ||
        (showDepartmentField && selectedDepartment
          ? selectedDepartment.id
          : null)
      : null;
    const finalDepartmentName = finalIsStudent
      ? matchedStudent?.departmentName ||
        (showDepartmentField && selectedDepartment
          ? selectedDepartment.name
          : null)
      : null;
    const finalClassId =
      finalIsStudent && showClassField && selectedClass
        ? selectedClass.id
        : null;
    const finalClassName =
      finalIsStudent && showClassField && selectedClass
        ? selectedClass.name
        : null;

    setSubmitting(true);
    try {
      const resolvedGateway =
        paymentMethod === 'offline' ? 'offline' : 'upi_qr';
      const resolvedUtr = paymentMethod === 'online' ? utr.trim() || null : null;

      const result = await createBooking(
        {
          fullName: formValues.fullName || 'Customer',
          place: formValues.place || '-',
          phone: formValues.phone || '0000000000',
          phone2: formValues.phone2 || '',
          address: formValues.address || '-',
          postOffice: formValues.postOffice || '-',
          pinCode: formValues.pinCode || '000000',
          copies,
          pricePerCopy: unitPrice,
          regularPrice: regularUnitPrice,
          deliveryMethod: resolvedDelivery,
          deliveryCharge: resolvedDeliveryCharge,
          paymentMethod,
          paymentStatus: 'pending',
          paymentGateway: resolvedGateway,
          totalAmount: finalTotal,
          email: formValues.email || null,
          utr: resolvedUtr,
          isDarulHudaStudent: finalIsStudent,
          campusId: finalCampusId,
          campusName: finalCampusName,
          admissionNumber: finalAdmissionNumber,
          departmentId: finalDepartmentId,
          departmentName: finalDepartmentName,
          classId: finalClassId,
          className: finalClassName,
        },
        true
      );

      setConfirmedBooking({
        bookingId: result.bookingId,
        details: formValues,
        copies,
        pricePerCopy: unitPrice,
        regularPrice: regularUnitPrice,
        deliveryMethod: resolvedDelivery,
        deliveryCharge: resolvedDeliveryCharge,
        paymentMethod,
        totalAmount: finalTotal,
        isDarulHudaStudent: finalIsStudent,
        campusId: finalCampusId,
        campusName: finalCampusName,
        admissionNumber: finalAdmissionNumber,
        departmentId: finalDepartmentId,
        departmentName: finalDepartmentName,
        classId: finalClassId,
        className: finalClassName,
        hasDepartments: Boolean(
          finalIsStudent && (hasDepartments || matchedStudent?.departmentName)
        ),
        createdAtText: new Intl.DateTimeFormat('en-IN', {
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(new Date()),
      });
      showToast(`Booking ${result.bookingId} confirmed!`, 'success');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      console.error(err);
      showToast(
        err instanceof Error && err.message
          ? err.message
          : 'Could not save your booking. Please check your connection and try again.',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetWizard = () => {
    setConfirmedBooking(null);
    setStep(1);
    setCopies(1);
    setPaymentMethod(null);
    setDeliveryMethod(null);
    setIsDarulHudaStudent(null);
    setSelectedCampusId(null);
    setAdmissionNumber('');
    setSelectedDepartmentId(null);
    setSelectedClassId(null);
    setStudentTouched(false);
    setCampusTouched(false);
    setAdmissionTouched(false);
    setDepartmentTouched(false);
    setClassTouched(false);
    setMatchedStudent(null);
    setStudentLookupLoading(false);
    setUtr('');
    autoFilledNameRef.current = null;
    reset();
  };

  const toTelHref = (raw: string) => `tel:${raw.replace(/[^+\d]/g, '')}`;

  // Pre-booking closed state
  if (!pricing.prebookingOpen && !confirmedBooking) {
    return (
      <div className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="max-w-[670px] w-full rounded-2xl bg-white dark:bg-[#1A1538] border border-[#EADFC8] dark:border-[#2E2756] shadow-xl p-8 text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-[#FEF3C7] dark:bg-amber-500/15 border border-[#D97706]/40 flex items-center justify-center mx-auto text-[#B45309] dark:text-amber-400">
            <AlertCircle className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-bold font-serif-display text-[var(--pub-heading)] dark:text-[#F5F3FF]">
            {content.wizardTitle}
          </h1>
          <p className="text-[var(--pub-muted)] dark:text-[#B7B2D9] leading-relaxed max-w-md mx-auto">
            {pricing.closedMessage}
          </p>
          {content.contactPhones.length > 0 && (
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              {content.contactPhones.map((phone) => (
                <a
                  key={phone}
                  href={toTelHref(phone)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FFFBF5] dark:bg-[#0F0B24] border border-[#EADFC8] dark:border-[#2E2756] text-sm font-medium text-[var(--pub-heading)] dark:text-[#F5F3FF] hover:border-[var(--pub-accent)] tabular-nums"
                >
                  <Phone className="w-4 h-4 text-[var(--pub-accent)]" />
                  <span>{phone}</span>
                </a>
              ))}
            </div>
          )}
          <div className="pt-2">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--pub-accent)] hover:underline"
            >
              <Home className="w-4 h-4" />
              <span>Return Home</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Confirmed Booking Success View
  if (confirmedBooking) {
    const waUrl = buildWhatsAppUrl(payment, {
      bookingId: confirmedBooking.bookingId,
      fullName: confirmedBooking.details.fullName,
      copies: confirmedBooking.copies,
      amount: confirmedBooking.totalAmount,
    });
    const savedEach = Math.max(
      0,
      confirmedBooking.regularPrice - confirmedBooking.pricePerCopy
    );
    const totalSaved = savedEach * confirmedBooking.copies;

    return (
      <div className="flex-1 py-8 sm:py-12 px-4">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="relative max-w-[670px] mx-auto rounded-2xl bg-white dark:bg-[#1A1538] border border-[#EADFC8] dark:border-[#2E2756] shadow-xl overflow-hidden"
        >
          {/* Confetti Burst */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-28 overflow-hidden no-print"
            aria-hidden="true"
          >
            {CONFETTI_PIECES.map((c, idx) => (
              <span
                key={idx}
                style={{
                  left: c.left,
                  animationDelay: c.delay,
                  backgroundColor: c.color,
                }}
                className="confetti-piece absolute top-2 w-2.5 h-2.5 rounded-sm opacity-0"
              />
            ))}
          </div>

          <div className="h-1.5 bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#7C1D3F]" />
          <div className="p-6 sm:p-8 space-y-6 relative">
            <div className="text-center space-y-3">
              <motion.div
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                className="w-16 h-16 rounded-full bg-[#15803D]/15 border border-[#15803D]/40 flex items-center justify-center mx-auto text-[#15803D] dark:text-emerald-400"
              >
                <CheckCircle2 className="w-9 h-9" />
              </motion.div>
              <h1 className="text-2xl sm:text-3xl font-bold font-serif-display text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                Booking Confirmed
              </h1>
              <p className="text-sm text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                Your Al-HUDA pre-booking has been recorded successfully.
              </p>
              <div className="inline-flex flex-col items-center px-6 py-3 rounded-2xl bg-[#FFF3D6] dark:bg-[#2E2756]/70 border border-[#D97706]/50">
                <span className="text-[11px] uppercase tracking-wider font-semibold text-[#7C1D3F] dark:text-[#FB7185]">
                  Booking Reference ID
                </span>
                <span className="text-xl sm:text-2xl font-bold font-mono-num text-[var(--pub-heading)] dark:text-[#F59E0B] mt-0.5">
                  {confirmedBooking.bookingId}
                </span>
              </div>

              {savedEach > 0 && (
                <div>
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#15803D]/10 border border-[#15803D]/30 text-[#15803D] dark:text-emerald-300 text-xs font-semibold">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      You saved Rs {savedEach} per copy
                      {confirmedBooking.copies > 1
                        ? ` (Total Rs ${totalSaved} saved)`
                        : ''}
                    </span>
                  </span>
                </div>
              )}
            </div>

            {/* Summary Card */}
            <div className="rounded-2xl bg-[#FFFBF5] dark:bg-[#0F0B24]/70 border border-[#EADFC8] dark:border-[#2E2756] p-5 space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <span className="text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                  Name
                </span>
                <span className="font-semibold text-[var(--pub-heading)] dark:text-[#F5F3FF] text-right">
                  {confirmedBooking.details.fullName}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                  Phone
                </span>
                <span className="font-medium text-[var(--pub-heading)] dark:text-[#F5F3FF] tabular-nums text-right">
                  {confirmedBooking.details.phone}
                  {confirmedBooking.details.phone2
                    ? ` / ${confirmedBooking.details.phone2}`
                    : ''}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                  Place &amp; PIN
                </span>
                <span className="font-medium text-[var(--pub-heading)] dark:text-[#F5F3FF] text-right">
                  {confirmedBooking.details.place} ·{' '}
                  {confirmedBooking.details.postOffice} (
                  {confirmedBooking.details.pinCode})
                </span>
              </div>
              {typeof confirmedBooking.isDarulHudaStudent === 'boolean' && (
                <>
                  <div className="flex justify-between gap-4">
                    <span className="text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                      Darul Huda Student
                    </span>
                    <span className="font-medium text-[var(--pub-heading)] dark:text-[#F5F3FF] text-right">
                      {confirmedBooking.isDarulHudaStudent ? 'Yes' : 'No'}
                    </span>
                  </div>
                  {confirmedBooking.isDarulHudaStudent &&
                    confirmedBooking.campusName && (
                      <div className="flex justify-between gap-4">
                        <span className="text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                          Campus
                        </span>
                        <span className="font-medium text-[var(--pub-heading)] dark:text-[#F5F3FF] text-right">
                          {confirmedBooking.campusName}
                        </span>
                      </div>
                    )}
                  {confirmedBooking.isDarulHudaStudent &&
                    confirmedBooking.admissionNumber && (
                      <div className="flex justify-between gap-4">
                        <span className="text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                          {confirmedBooking.hasDepartments ||
                          confirmedBooking.departmentName
                            ? 'Enrollment No.'
                            : 'Admission No.'}
                        </span>
                        <span className="font-medium font-mono-num text-[var(--pub-heading)] dark:text-[#F5F3FF] text-right">
                          {confirmedBooking.admissionNumber}
                        </span>
                      </div>
                    )}
                  {confirmedBooking.isDarulHudaStudent &&
                    confirmedBooking.departmentName && (
                      <div className="flex justify-between gap-4">
                        <span className="text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                          Department
                        </span>
                        <span className="font-medium text-[var(--pub-heading)] dark:text-[#F5F3FF] text-right">
                          {confirmedBooking.departmentName}
                        </span>
                      </div>
                    )}
                  {confirmedBooking.isDarulHudaStudent &&
                    confirmedBooking.className && (
                      <div className="flex justify-between gap-4">
                        <span className="text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                          Class
                        </span>
                        <span className="font-medium text-[var(--pub-heading)] dark:text-[#F5F3FF] text-right">
                          {confirmedBooking.className}
                        </span>
                      </div>
                    )}
                </>
              )}
              <div className="flex justify-between gap-4">
                <span className="text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                  Payment Method
                </span>
                <span className="font-medium text-[var(--pub-heading)] dark:text-[#F5F3FF] text-right">
                  {confirmedBooking.paymentMethod === 'online'
                    ? 'Online Payment (UPI)'
                    : 'Offline Payment (Al-HUDA Stall / Office)'}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                  Delivery Method
                </span>
                <span className="font-medium text-[var(--pub-heading)] dark:text-[#F5F3FF] text-right">
                  {confirmedBooking.deliveryMethod === 'postal'
                    ? 'Postal Delivery'
                    : 'Direct Pickup'}
                </span>
              </div>
              <div className="pt-3 border-t border-[#EADFC8] dark:border-[#2E2756] space-y-1.5">
                <div className="flex justify-between text-[var(--pub-muted)] dark:text-[#B7B2D9] tabular-nums">
                  <span>
                    Copies ({confirmedBooking.copies} × Rs{' '}
                    {confirmedBooking.pricePerCopy})
                  </span>
                  <span className="font-medium text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                    Rs{' '}
                    {confirmedBooking.copies * confirmedBooking.pricePerCopy}
                  </span>
                </div>
                {confirmedBooking.deliveryCharge > 0 && (
                  <div className="flex justify-between text-[var(--pub-muted)] dark:text-[#B7B2D9] tabular-nums">
                    <span>Postal Delivery Charge</span>
                    <span className="font-medium text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                      Rs {confirmedBooking.deliveryCharge}
                    </span>
                  </div>
                )}
                <div className="flex justify-between items-center pt-2 text-base font-bold text-[var(--pub-heading)] dark:text-[#F5F3FF] tabular-nums">
                  <span>Total Amount</span>
                  <span className="text-xl text-[var(--pub-accent)]">
                    Rs {confirmedBooking.totalAmount}
                  </span>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="space-y-3">
              {confirmedBooking.paymentMethod === 'online' && (
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3.5 rounded-full bg-[#25D366] hover:bg-[#1ebe5d] text-slate-950 font-semibold text-sm transition-colors shadow-sm"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>{content.buttonLabels.shareScreenshot}</span>
                </a>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    downloadBookingReceiptPng({
                      bookingId: confirmedBooking.bookingId,
                      fullName: confirmedBooking.details.fullName,
                      place: confirmedBooking.details.place,
                      phone: confirmedBooking.details.phone,
                      phone2: confirmedBooking.details.phone2,
                      address: confirmedBooking.details.address,
                      postOffice: confirmedBooking.details.postOffice,
                      pinCode: confirmedBooking.details.pinCode,
                      copies: confirmedBooking.copies,
                      pricePerCopy: confirmedBooking.pricePerCopy,
                      regularPrice: confirmedBooking.regularPrice,
                      deliveryMethod: confirmedBooking.deliveryMethod,
                      deliveryCharge: confirmedBooking.deliveryCharge,
                      paymentMethod: confirmedBooking.paymentMethod,
                      totalAmount: confirmedBooking.totalAmount,
                      isDarulHudaStudent: confirmedBooking.isDarulHudaStudent,
                      campusName: confirmedBooking.campusName,
                      admissionNumber: confirmedBooking.admissionNumber,
                      departmentName: confirmedBooking.departmentName,
                      hasDepartments: confirmedBooking.hasDepartments,
                      className: confirmedBooking.className,
                      createdAtText: confirmedBooking.createdAtText,
                      brandName: site.brandName,
                      contactAddress: site.contactAddress,
                    });
                  }}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-[var(--pub-accent)] hover:bg-[var(--pub-accent-hover)] text-white font-semibold text-sm transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>{content.buttonLabels.downloadReceipt}</span>
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full border border-[#EADFC8] dark:border-[#2E2756] bg-[#FFFBF5] dark:bg-[#0F0B24] text-[var(--pub-heading)] dark:text-[#F5F3FF] hover:border-[var(--pub-accent)] font-medium text-sm transition-colors no-print"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print / Save PDF</span>
                </button>
              </div>
            </div>

            <div className="pt-2 border-t border-[#EADFC8] dark:border-[#2E2756] flex items-center justify-between text-sm no-print">
              <Link
                to="/"
                className="text-[var(--pub-muted)] dark:text-[#B7B2D9] hover:text-[var(--pub-heading)] dark:hover:text-white transition-colors"
              >
                Back to Home
              </Link>
              <button
                type="button"
                onClick={handleResetWizard}
                className="font-semibold text-[var(--pub-accent)] hover:underline"
              >
                Book another copy
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex-1 py-8 sm:py-12 px-4">
      <div className="max-w-[670px] mx-auto rounded-2xl bg-white dark:bg-[#1A1538] border border-[#EADFC8] dark:border-[#2E2756] shadow-xl shadow-amber-950/5 dark:shadow-black/40 overflow-hidden">
        {/* Wizard Header with subtle Islamic Geometric Pattern */}
        <div className="relative px-6 sm:px-8 pt-6 pb-5 border-b border-[#EADFC8] dark:border-[#2E2756] space-y-5 overflow-hidden">
          <div
            className="pointer-events-none absolute inset-0 islamic-geo-pattern opacity-80"
            aria-hidden="true"
          />
          <div className="relative flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Link
                to="/"
                aria-label="Back to home"
                className="w-9 h-9 rounded-xl bg-[#FFFBF5] dark:bg-[#0F0B24] border border-[#EADFC8] dark:border-[#2E2756] flex items-center justify-center text-[var(--pub-heading)] dark:text-[#F5F3FF] hover:text-[var(--pub-accent)] hover:border-[var(--pub-accent)] transition-colors shrink-0"
              >
                <Home className="w-4 h-4" />
              </Link>
              <h1 className="text-lg sm:text-xl font-bold font-serif-display text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                {content.wizardTitle}
              </h1>
            </div>
            <span className="text-xs sm:text-sm font-medium text-[var(--pub-muted)] dark:text-[#B7B2D9] tabular-nums whitespace-nowrap">
              Step {step} of 4
            </span>
          </div>

          {/* 4-Step Numbered Stepper */}
          <div
            className="relative flex items-center justify-between gap-2"
            aria-label="Progress"
          >
            {[
              { num: 1, label: 'Welcome' },
              { num: 2, label: 'Details' },
              { num: 3, label: 'Payment' },
              { num: 4, label: 'Confirm' },
            ].map((item, idx) => {
              const completed = step > item.num;
              const active = step === item.num;
              return (
                <React.Fragment key={item.num}>
                  <div className="flex items-center gap-2 shrink-0">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                        completed
                          ? 'bg-[var(--pub-accent)] text-white shadow-sm'
                          : active
                            ? 'bg-[#FFF3D6] dark:bg-[#2E2756] border-2 border-[var(--pub-accent)] text-[var(--pub-accent)] shadow-[0_0_14px_rgba(217,119,6,0.22)]'
                            : 'bg-slate-100 dark:bg-[#0F0B24] border border-slate-300 dark:border-[#2E2756] text-slate-400 dark:text-[#B7B2D9]/60'
                      }`}
                    >
                      {completed ? <Check className="w-4 h-4" /> : item.num}
                    </div>
                    <span
                      className={`hidden sm:inline text-xs font-medium ${
                        active
                          ? 'text-[var(--pub-heading)] dark:text-[#F5F3FF] font-semibold'
                          : completed
                            ? 'text-[var(--pub-accent)]'
                            : 'text-slate-400 dark:text-[#B7B2D9]/60'
                      }`}
                    >
                      {item.label}
                    </span>
                  </div>
                  {idx < 3 && (
                    <div
                      className={`h-0.5 flex-1 rounded-full transition-colors ${
                        step > item.num
                          ? 'bg-[var(--pub-accent)]'
                          : 'bg-slate-200 dark:bg-[#2E2756]'
                      }`}
                    />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Wizard Body with smooth AnimatePresence step transition */}
        <div className="p-6 sm:p-8 overflow-hidden">
          <AnimatePresence mode="wait">
            {/* STEP 1: WELCOME */}
            {step === 1 && (
              <motion.div
                key="step-1"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-6"
              >
                <div className="space-y-1.5">
                  <h2 className="text-2xl font-bold font-serif-display text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                    {content.welcomeTitle}
                  </h2>
                  <p className="text-sm text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                    {content.welcomeSubtitle}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#FFFBF5] dark:bg-[#0F0B24]/60 border border-[#EADFC8] dark:border-[#2E2756] p-5 space-y-4">
                  {content.instructions.map((inst, idx) => (
                    <div key={inst.id} className="flex items-start gap-3.5">
                      <span className="w-7 h-7 rounded-full bg-[#FFF3D6] dark:bg-[#2E2756] border border-[#D97706]/40 text-[var(--pub-accent)] flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 tabular-nums">
                        {idx + 1}
                      </span>
                      <div className="flex-1 space-y-2 text-sm sm:text-[15px] text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                        <p className="font-malayalam leading-relaxed">
                          {inst.textMl}
                        </p>
                        {inst.textEn && (
                          <p className="text-xs text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                            {inst.textEn}
                          </p>
                        )}
                        {inst.type === 'whatsapp' &&
                          content.whatsappGroupUrl.trim() !== '' && (
                            <div>
                              <a
                                href={content.whatsappGroupUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#25D366] hover:bg-[#1ebe5d] text-slate-950 text-xs sm:text-sm font-semibold transition-colors shadow-xs"
                              >
                                <MessageCircle className="w-4 h-4" />
                                <span>{content.whatsappGroupLabel}</span>
                              </a>
                            </div>
                          )}
                        {inst.type === 'phones' &&
                          content.contactPhones.length > 0 && (
                            <div className="flex flex-wrap gap-2.5 pt-0.5">
                              {content.contactPhones.map((phone) => (
                                <a
                                  key={phone}
                                  href={toTelHref(phone)}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white dark:bg-[#1A1538] border border-[#EADFC8] dark:border-[#2E2756] text-xs sm:text-sm font-semibold text-[var(--pub-secondary)] dark:text-[#FB7185] hover:border-[var(--pub-accent)] transition-colors tabular-nums"
                                >
                                  <Phone className="w-3.5 h-3.5 text-[var(--pub-accent)]" />
                                  <span>{phone}</span>
                                </a>
                              ))}
                            </div>
                          )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* New Pre-booking Pricing Block */}
                <div className="rounded-2xl bg-[#FFF3D6]/75 dark:bg-[#2E2756]/55 border border-[#D97706]/35 px-5 py-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-4 text-sm">
                    <span className="text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                      {content.regularPriceLabel}
                    </span>
                    <span className="text-base font-semibold text-[var(--pub-muted)] dark:text-[#B7B2D9] line-through tabular-nums">
                      Rs {pricing.regularPrice}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#D97706]/20">
                    <div className="flex items-center gap-2.5">
                      <span className="text-sm sm:text-base font-semibold text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                        {content.prebookPriceLabel}
                      </span>
                      {content.prebookOfferBadge && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#7C1D3F] dark:bg-[#FB7185]/20 text-white dark:text-[#FB7185] text-[11px] font-semibold">
                          {content.prebookOfferBadge}
                        </span>
                      )}
                    </div>
                    <span className="text-2xl font-bold text-[var(--pub-accent)] tabular-nums">
                      Rs {pricing.prebookPrice}
                    </span>
                  </div>
                </div>
              </motion.div>
            )}

            {/* STEP 2: PERSONAL DETAILS */}
            {step === 2 && (
              <motion.form
                key="step-2"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                id="personal-details-form"
                onSubmit={handleSubmit(onStep2Submit)}
                className="space-y-5"
                noValidate
              >
                <div className="space-y-1">
                  <h2 className="text-xl font-bold font-serif-display text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                    Personal Details
                  </h2>
                  <p className="text-sm text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                    Provide accurate contact and delivery information.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {pricing.formFields.fullName.enabled && (
                    <div className="sm:col-span-2 space-y-1.5">
                      <label
                        htmlFor="fullName"
                        className="block text-sm font-medium text-[var(--pub-heading)] dark:text-[#F5F3FF]"
                      >
                        {pricing.formFields.fullName.label}
                        {pricing.formFields.fullName.required && (
                          <span className="text-[#DC2626] ml-1">*</span>
                        )}
                      </label>
                      <input
                        id="fullName"
                        type="text"
                        placeholder={pricing.formFields.fullName.placeholder}
                        {...register('fullName')}
                        className="w-full px-4 py-2.5 rounded-xl bg-[#FFFBF5] dark:bg-[#0F0B24] border border-[#EADFC8] dark:border-[#2E2756] text-[var(--pub-heading)] dark:text-[#F5F3FF] placeholder:text-[#5B5780]/60 dark:placeholder:text-[#B7B2D9]/50 focus:outline-none focus:ring-2 focus:ring-[#D97706]/40 focus:border-[var(--pub-accent)] text-sm"
                      />
                      {errors.fullName && (
                        <p className="text-xs text-[#DC2626]">
                          {errors.fullName.message}
                        </p>
                      )}
                    </div>
                  )}

                  {pricing.formFields.place.enabled && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="place"
                        className="block text-sm font-medium text-[var(--pub-heading)] dark:text-[#F5F3FF]"
                      >
                        {pricing.formFields.place.label}
                        {pricing.formFields.place.required && (
                          <span className="text-[#DC2626] ml-1">*</span>
                        )}
                      </label>
                      <input
                        id="place"
                        type="text"
                        placeholder={pricing.formFields.place.placeholder}
                        {...register('place')}
                        className="w-full px-4 py-2.5 rounded-xl bg-[#FFFBF5] dark:bg-[#0F0B24] border border-[#EADFC8] dark:border-[#2E2756] text-[var(--pub-heading)] dark:text-[#F5F3FF] placeholder:text-[#5B5780]/60 dark:placeholder:text-[#B7B2D9]/50 focus:outline-none focus:ring-2 focus:ring-[#D97706]/40 focus:border-[var(--pub-accent)] text-sm"
                      />
                      {errors.place && (
                        <p className="text-xs text-[#DC2626]">
                          {errors.place.message}
                        </p>
                      )}
                    </div>
                  )}

                  {pricing.formFields.phone.enabled && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="phone"
                        className="block text-sm font-medium text-[var(--pub-heading)] dark:text-[#F5F3FF]"
                      >
                        {pricing.formFields.phone.label}
                        {pricing.formFields.phone.required && (
                          <span className="text-[#DC2626] ml-1">*</span>
                        )}
                      </label>
                      <input
                        id="phone"
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        placeholder={pricing.formFields.phone.placeholder}
                        {...register('phone')}
                        className="w-full px-4 py-2.5 rounded-xl bg-[#FFFBF5] dark:bg-[#0F0B24] border border-[#EADFC8] dark:border-[#2E2756] text-[var(--pub-heading)] dark:text-[#F5F3FF] placeholder:text-[#5B5780]/60 dark:placeholder:text-[#B7B2D9]/50 focus:outline-none focus:ring-2 focus:ring-[#D97706]/40 focus:border-[var(--pub-accent)] text-sm tabular-nums"
                      />
                      {errors.phone && (
                        <p className="text-xs text-[#DC2626]">
                          {errors.phone.message}
                        </p>
                      )}
                    </div>
                  )}

                  {pricing.formFields.phone2.enabled && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="phone2"
                        className="block text-sm font-medium text-[var(--pub-heading)] dark:text-[#F5F3FF]"
                      >
                        {pricing.formFields.phone2.label}
                        {pricing.formFields.phone2.required && (
                          <span className="text-[#DC2626] ml-1">*</span>
                        )}
                      </label>
                      <input
                        id="phone2"
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        placeholder={pricing.formFields.phone2.placeholder}
                        {...register('phone2')}
                        className="w-full px-4 py-2.5 rounded-xl bg-[#FFFBF5] dark:bg-[#0F0B24] border border-[#EADFC8] dark:border-[#2E2756] text-[var(--pub-heading)] dark:text-[#F5F3FF] placeholder:text-[#5B5780]/60 dark:placeholder:text-[#B7B2D9]/50 focus:outline-none focus:ring-2 focus:ring-[#D97706]/40 focus:border-[var(--pub-accent)] text-sm tabular-nums"
                      />
                      {errors.phone2 && (
                        <p className="text-xs text-[#DC2626]">
                          {errors.phone2.message}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="sm:col-span-2 space-y-1.5">
                    <label
                      htmlFor="email"
                      className="block text-sm font-medium text-[var(--pub-heading)] dark:text-[#F5F3FF]"
                    >
                      Email{' '}
                      <span className="text-xs font-normal text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                        (optional — for payment confirmation email)
                      </span>
                    </label>
                    <input
                      id="email"
                      type="email"
                      maxLength={200}
                      placeholder="name@example.com"
                      {...register('email')}
                      className="w-full px-4 py-2.5 rounded-xl bg-[#FFFBF5] dark:bg-[#0F0B24] border border-[#EADFC8] dark:border-[#2E2756] text-[var(--pub-heading)] dark:text-[#F5F3FF] placeholder:text-[#5B5780]/60 dark:placeholder:text-[#B7B2D9]/50 focus:outline-none focus:ring-2 focus:ring-[#D97706]/40 focus:border-[var(--pub-accent)] text-sm"
                    />
                    {errors.email && (
                      <p className="text-xs text-[#DC2626]">
                        {errors.email.message}
                      </p>
                    )}
                  </div>

                  {pricing.formFields.address.enabled && (
                    <div className="sm:col-span-2 space-y-1.5">
                      <label
                        htmlFor="address"
                        className="block text-sm font-medium text-[var(--pub-heading)] dark:text-[#F5F3FF]"
                      >
                        {pricing.formFields.address.label}
                        {pricing.formFields.address.required && (
                          <span className="text-[#DC2626] ml-1">*</span>
                        )}
                      </label>
                      <textarea
                        id="address"
                        rows={3}
                        placeholder={pricing.formFields.address.placeholder}
                        {...register('address')}
                        className="w-full px-4 py-2.5 rounded-xl bg-[#FFFBF5] dark:bg-[#0F0B24] border border-[#EADFC8] dark:border-[#2E2756] text-[var(--pub-heading)] dark:text-[#F5F3FF] placeholder:text-[#5B5780]/60 dark:placeholder:text-[#B7B2D9]/50 focus:outline-none focus:ring-2 focus:ring-[#D97706]/40 focus:border-[var(--pub-accent)] text-sm resize-none"
                      />
                      {errors.address && (
                        <p className="text-xs text-[#DC2626]">
                          {errors.address.message}
                        </p>
                      )}
                    </div>
                  )}

                  {pricing.formFields.postOffice.enabled && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="postOffice"
                        className="block text-sm font-medium text-[var(--pub-heading)] dark:text-[#F5F3FF]"
                      >
                        {pricing.formFields.postOffice.label}
                        {pricing.formFields.postOffice.required && (
                          <span className="text-[#DC2626] ml-1">*</span>
                        )}
                      </label>
                      <input
                        id="postOffice"
                        type="text"
                        placeholder={pricing.formFields.postOffice.placeholder}
                        {...register('postOffice')}
                        className="w-full px-4 py-2.5 rounded-xl bg-[#FFFBF5] dark:bg-[#0F0B24] border border-[#EADFC8] dark:border-[#2E2756] text-[var(--pub-heading)] dark:text-[#F5F3FF] placeholder:text-[#5B5780]/60 dark:placeholder:text-[#B7B2D9]/50 focus:outline-none focus:ring-2 focus:ring-[#D97706]/40 focus:border-[var(--pub-accent)] text-sm"
                      />
                      {errors.postOffice && (
                        <p className="text-xs text-[#DC2626]">
                          {errors.postOffice.message}
                        </p>
                      )}
                    </div>
                  )}

                  {pricing.formFields.pinCode.enabled && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="pinCode"
                        className="block text-sm font-medium text-[var(--pub-heading)] dark:text-[#F5F3FF]"
                      >
                        {pricing.formFields.pinCode.label}
                        {pricing.formFields.pinCode.required && (
                          <span className="text-[#DC2626] ml-1">*</span>
                        )}
                      </label>
                      <input
                        id="pinCode"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        placeholder={pricing.formFields.pinCode.placeholder}
                        {...register('pinCode')}
                        className="w-full px-4 py-2.5 rounded-xl bg-[#FFFBF5] dark:bg-[#0F0B24] border border-[#EADFC8] dark:border-[#2E2756] text-[var(--pub-heading)] dark:text-[#F5F3FF] placeholder:text-[#5B5780]/60 dark:placeholder:text-[#B7B2D9]/50 focus:outline-none focus:ring-2 focus:ring-[#D97706]/40 focus:border-[var(--pub-accent)] text-sm tabular-nums"
                      />
                      {errors.pinCode && (
                        <p className="text-xs text-[#DC2626]">
                          {errors.pinCode.message}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Darul Huda Student & Campus Selection (after Pin Code, before Number of Copies) */}
                {pricing.askDarulHudaStudent && (
                  <div className="rounded-2xl bg-[#FFFBF5] dark:bg-[#0F0B24]/70 border border-[#EADFC8] dark:border-[#2E2756] p-5 space-y-4">
                    <div className="space-y-1">
                      <div className="text-sm font-semibold text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                        {content.studentQuestionEn}
                        <span className="text-[#DC2626] ml-1">*</span>
                      </div>
                      {content.studentQuestionMl && (
                        <div className="font-malayalam text-xs sm:text-sm text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                          {content.studentQuestionMl}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setIsDarulHudaStudent(true);
                          setStudentTouched(true);
                        }}
                        className={`rounded-xl px-4 py-3 border text-left transition-all flex items-center justify-between gap-2 ${
                          isDarulHudaStudent === true
                            ? 'bg-[#FFF3D6] dark:bg-[#2E2756]/80 border-[var(--pub-accent)] shadow-[0_0_20px_rgba(217,119,6,0.18)]'
                            : 'bg-white dark:bg-[#1A1538] border-[#EADFC8] dark:border-[#2E2756] hover:border-[var(--pub-accent)]/60'
                        }`}
                      >
                        <div>
                          <div className="text-sm font-bold text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                            {content.studentYesLabel}
                          </div>
                          {content.studentYesLabelMl && (
                            <div className="font-malayalam text-xs text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                              {content.studentYesLabelMl}
                            </div>
                          )}
                        </div>
                        {isDarulHudaStudent === true && (
                          <span className="w-5 h-5 rounded-full bg-[var(--pub-accent)] text-white flex items-center justify-center shrink-0">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsDarulHudaStudent(false);
                          setSelectedCampusId(null);
                          setAdmissionNumber('');
                          setSelectedDepartmentId(null);
                          setSelectedClassId(null);
                          setMatchedStudent(null);
                          setStudentLookupLoading(false);
                          if (
                            autoFilledNameRef.current &&
                            getValues('fullName').trim() ===
                              autoFilledNameRef.current
                          ) {
                            setValue('fullName', '', { shouldValidate: true });
                          }
                          autoFilledNameRef.current = null;
                          setStudentTouched(true);
                          setCampusTouched(false);
                          setAdmissionTouched(false);
                          setDepartmentTouched(false);
                          setClassTouched(false);
                        }}
                        className={`rounded-xl px-4 py-3 border text-left transition-all flex items-center justify-between gap-2 ${
                          isDarulHudaStudent === false
                            ? 'bg-[#FFF3D6] dark:bg-[#2E2756]/80 border-[var(--pub-accent)] shadow-[0_0_20px_rgba(217,119,6,0.18)]'
                            : 'bg-white dark:bg-[#1A1538] border-[#EADFC8] dark:border-[#2E2756] hover:border-[var(--pub-accent)]/60'
                        }`}
                      >
                        <div>
                          <div className="text-sm font-bold text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                            {content.studentNoLabel}
                          </div>
                          {content.studentNoLabelMl && (
                            <div className="font-malayalam text-xs text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                              {content.studentNoLabelMl}
                            </div>
                          )}
                        </div>
                        {isDarulHudaStudent === false && (
                          <span className="w-5 h-5 rounded-full bg-[var(--pub-accent)] text-white flex items-center justify-center shrink-0">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                      </button>
                    </div>

                    {studentTouched && studentQuestionError && (
                      <p className="text-xs text-[#DC2626]">
                        {studentQuestionError}
                      </p>
                    )}

                    <AnimatePresence initial={false}>
                      {isDarulHudaStudent === true && (
                        <motion.div
                          initial={{ opacity: 0, y: -6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{
                            duration: 0.18,
                            ease: [0.16, 1, 0.3, 1],
                          }}
                          className="pt-3 border-t border-[#EADFC8] dark:border-[#2E2756] space-y-4"
                        >
                          {/* Campus Selector */}
                          <div className="space-y-2">
                            <label
                              htmlFor="campus-select"
                              className="block space-y-0.5"
                            >
                              <span className="block text-sm font-semibold text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                                {content.campusSelectLabel}
                                {(mainCampuses.length > 0 ||
                                  pricing.requireCampusSelection) && (
                                  <span className="text-[#DC2626] ml-1">*</span>
                                )}
                              </span>
                              {content.campusSelectLabelMl && (
                                <span className="block font-malayalam text-xs text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                                  {content.campusSelectLabelMl}
                                </span>
                              )}
                            </label>

                            <SearchableCampusSelect
                              id="campus-select"
                              variant="public"
                              campuses={mainCampuses}
                              value={selectedCampusId}
                              onChange={(campus) => {
                                const nextCampusId = campus ? campus.id : null;
                                setSelectedCampusId(nextCampusId);
                                setMatchedStudent(null);
                                setCampusTouched(true);
                                if (
                                  selectedDepartmentId &&
                                  (!nextCampusId ||
                                    !activeDepartments.some(
                                      (d) =>
                                        d.id === selectedDepartmentId &&
                                        d.campusIds.includes(nextCampusId)
                                    ))
                                ) {
                                  setSelectedDepartmentId(null);
                                  setDepartmentTouched(false);
                                }
                                if (
                                  selectedClassId &&
                                  (!nextCampusId ||
                                    !activeClasses.some(
                                      (c) =>
                                        c.id === selectedClassId &&
                                        c.campusIds.includes(nextCampusId)
                                    ))
                                ) {
                                  setSelectedClassId(null);
                                  setClassTouched(false);
                                }
                              }}
                              placeholder={content.campusSelectPlaceholder}
                              emptyText="No campuses available"
                              error={
                                campusTouched && campusSelectionError
                                  ? campusSelectionError
                                  : undefined
                              }
                            />

                            {campusSelectionError &&
                              (campusTouched || mainCampuses.length === 0) && (
                                <p className="text-xs text-[#DC2626]">
                                  {campusSelectionError}
                                </p>
                              )}
                          </div>

                          {/* Admission / Enrollment Number, Department & Class Selection */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div
                              className={`space-y-2 ${
                                (showDepartmentSelect && showClassField) ||
                                (!showDepartmentSelect && !showClassField)
                                  ? 'sm:col-span-2'
                                  : ''
                              }`}
                            >
                              <label
                                htmlFor="admissionNumber"
                                className="block space-y-0.5"
                              >
                                <span className="block text-sm font-semibold text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                                  {hasDepartments ||
                                  Boolean(matchedStudent?.departmentName)
                                    ? content.enrollmentNumberLabel
                                    : content.admissionNumberLabel}
                                  {pricing.requireAdmissionNumber && (
                                    <span className="text-[#DC2626] ml-1">*</span>
                                  )}
                                </span>
                                {(hasDepartments ||
                                Boolean(matchedStudent?.departmentName)
                                  ? content.enrollmentNumberLabelMl
                                  : content.admissionNumberLabelMl) && (
                                  <span className="block font-malayalam text-xs text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                                    {hasDepartments ||
                                    Boolean(matchedStudent?.departmentName)
                                      ? content.enrollmentNumberLabelMl
                                      : content.admissionNumberLabelMl}
                                  </span>
                                )}
                              </label>

                              <input
                                id="admissionNumber"
                                type="text"
                                maxLength={50}
                                value={admissionNumber}
                                onChange={(e) => {
                                  setAdmissionNumber(e.target.value);
                                  setAdmissionTouched(true);
                                }}
                                onBlur={() => setAdmissionTouched(true)}
                                placeholder={
                                  hasDepartments ||
                                  Boolean(matchedStudent?.departmentName)
                                    ? content.enrollmentNumberPlaceholder
                                    : content.admissionNumberPlaceholder
                                }
                                className={`w-full px-4 py-2.5 rounded-xl bg-[#FFFBF5] dark:bg-[#0F0B24] border text-[var(--pub-heading)] dark:text-[#F5F3FF] placeholder:text-[#5B5780]/60 dark:placeholder:text-[#B7B2D9]/50 focus:outline-none focus:ring-2 focus:ring-[#D97706]/40 text-sm tabular-nums ${
                                  admissionTouched && admissionNumberError
                                    ? 'border-[#DC2626]'
                                    : 'border-[#EADFC8] dark:border-[#2E2756] focus:border-[var(--pub-accent)]'
                                }`}
                              />

                              {studentLookupLoading && (
                                <div className="flex items-center gap-1.5 text-xs text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--pub-accent)]" />
                                  <span>Checking student record...</span>
                                </div>
                              )}

                              {admissionTouched && admissionNumberError && (
                                <p className="text-xs text-[#DC2626]">
                                  {admissionNumberError}
                                </p>
                              )}
                            </div>

                            {showDepartmentSelect && (
                              <div className="space-y-2">
                                <label
                                  htmlFor="department-select"
                                  className="block space-y-0.5"
                                >
                                  <span className="block text-sm font-semibold text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                                    {content.departmentSelectLabel}
                                    {pricing.requireDepartmentSelection && (
                                      <span className="text-[#DC2626] ml-1">
                                        *
                                      </span>
                                    )}
                                  </span>
                                  {content.departmentSelectLabelMl && (
                                    <span className="block font-malayalam text-xs text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                                      {content.departmentSelectLabelMl}
                                    </span>
                                  )}
                                </label>

                                <SearchableDepartmentSelect
                                  id="department-select"
                                  variant="public"
                                  departments={availableDepartmentsForCampus}
                                  value={selectedDepartmentId}
                                  disabled={
                                    mainCampuses.length > 0 && !selectedCampusId
                                  }
                                  onChange={(dept) => {
                                    setSelectedDepartmentId(
                                      dept ? dept.id : null
                                    );
                                    setDepartmentTouched(true);
                                  }}
                                  placeholder={content.departmentSelectPlaceholder}
                                  emptyText="No departments assigned to this campus"
                                  error={
                                    departmentTouched && departmentSelectionError
                                      ? departmentSelectionError
                                      : undefined
                                  }
                                />

                                {departmentTouched && departmentSelectionError && (
                                  <p className="text-xs text-[#DC2626]">
                                    {departmentSelectionError}
                                  </p>
                                )}
                              </div>
                            )}

                            {showClassField && (
                              <div className="space-y-2">
                                <label
                                  htmlFor="class-select"
                                  className="block space-y-0.5"
                                >
                                  <span className="block text-sm font-semibold text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                                    {content.classSelectLabel}
                                    {(availableClassesForCampus.length > 0 ||
                                      pricing.requireClassSelection) && (
                                      <span className="text-[#DC2626] ml-1">
                                        *
                                      </span>
                                    )}
                                  </span>
                                  {content.classSelectLabelMl && (
                                    <span className="block font-malayalam text-xs text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                                      {content.classSelectLabelMl}
                                    </span>
                                  )}
                                </label>

                                <SearchableClassSelect
                                  id="class-select"
                                  variant="public"
                                  classes={availableClassesForCampus}
                                  value={selectedClassId}
                                  disabled={
                                    mainCampuses.length > 0 && !selectedCampusId
                                  }
                                  onChange={(cls) => {
                                    setSelectedClassId(cls ? cls.id : null);
                                    setClassTouched(true);
                                  }}
                                  placeholder={
                                    mainCampuses.length > 0 && !selectedCampusId
                                      ? 'Select a campus first...'
                                      : content.classSelectPlaceholder
                                  }
                                  emptyText={
                                    mainCampuses.length > 0 && !selectedCampusId
                                      ? 'Select a campus first'
                                      : 'No classes assigned to this campus'
                                  }
                                  error={
                                    classTouched && classSelectionError
                                      ? classSelectionError
                                      : undefined
                                  }
                                />

                                {classSelectionError &&
                                  (classTouched ||
                                    (selectedCampusId !== null &&
                                      availableClassesForCampus.length === 0)) && (
                                    <p className="text-xs text-[#DC2626]">
                                      {classSelectionError}
                                    </p>
                                  )}
                              </div>
                            )}
                          </div>

                          {matchedStudent && (
                            <div
                              className="rounded-xl bg-white dark:bg-[#1A1538] border border-[#D97706]/35 px-4 py-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3"
                              aria-live="polite"
                            >
                              <div className="space-y-0.5">
                                <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                                  Student Name
                                </span>
                                <span className="block text-sm font-bold text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                                  {matchedStudent.name}
                                </span>
                              </div>
                              <div className="space-y-0.5">
                                <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                                  Department
                                </span>
                                <span className="block text-sm font-semibold text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                                  {matchedStudent.departmentName ||
                                    'Not assigned'}
                                </span>
                              </div>
                            </div>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}

                {/* Number of Copies Card */}
                <div className="rounded-2xl bg-[#FFFBF5] dark:bg-[#0F0B24]/70 border border-[#EADFC8] dark:border-[#2E2756] p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                        Number of Copies
                      </div>
                      <div className="text-xs text-[var(--pub-muted)] dark:text-[#B7B2D9] tabular-nums">
                        Rs {unitPrice} per copy (max {pricing.maxCopies})
                        {savingsPerCopy > 0 &&
                          ` · Save Rs ${savingsPerCopy * copies}`}
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        aria-label="Decrease copies"
                        onClick={() => setCopies((c) => Math.max(1, c - 1))}
                        disabled={copies <= 1}
                        className="w-10 h-10 rounded-full bg-white dark:bg-[#1A1538] border border-[#EADFC8] dark:border-[#2E2756] flex items-center justify-center text-[var(--pub-heading)] dark:text-[#F5F3FF] hover:border-[var(--pub-accent)] disabled:opacity-40 transition-colors"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-10 text-center text-xl font-bold text-[var(--pub-heading)] dark:text-[#F5F3FF] tabular-nums">
                        {copies}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase copies"
                        onClick={() =>
                          setCopies((c) => Math.min(pricing.maxCopies, c + 1))
                        }
                        disabled={copies >= pricing.maxCopies}
                        className="w-10 h-10 rounded-full bg-white dark:bg-[#1A1538] border border-[#EADFC8] dark:border-[#2E2756] flex items-center justify-center text-[var(--pub-heading)] dark:text-[#F5F3FF] hover:border-[var(--pub-accent)] disabled:opacity-40 transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#EADFC8] dark:border-[#2E2756] flex items-center justify-between">
                    <span className="text-sm font-medium text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                      Total Amount
                    </span>
                    <span className="text-2xl font-bold text-[var(--pub-accent)] tabular-nums">
                      Rs {copiesSubtotal}
                    </span>
                  </div>
                </div>
              </motion.form>
            )}

            {/* STEP 3: PAYMENT METHOD */}
            {step === 3 && (
              <motion.div
                key="step-3"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-6"
              >
                <div className="space-y-1">
                  <h2 className="text-xl font-bold font-serif-display text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                    Select Payment Method
                  </h2>
                  <p className="text-sm text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                    Choose how you would like to complete your pre-booking
                    payment.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {pricing.enableOnlinePayment && (
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('online')}
                      className={`text-left rounded-2xl p-5 border transition-all ${
                        paymentMethod === 'online'
                          ? 'bg-[#FFF3D6] dark:bg-[#2E2756]/80 border-[var(--pub-accent)] shadow-[0_0_24px_rgba(217,119,6,0.18)]'
                          : 'bg-[#FFFBF5] dark:bg-[#0F0B24]/60 border-[#EADFC8] dark:border-[#2E2756] hover:border-[var(--pub-accent)]/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="w-10 h-10 rounded-xl bg-[var(--pub-accent)]/15 text-[var(--pub-accent)] flex items-center justify-center">
                          <CreditCard className="w-5 h-5" />
                        </div>
                        {paymentMethod === 'online' && (
                          <span className="w-6 h-6 rounded-full bg-[var(--pub-accent)] text-white flex items-center justify-center">
                            <Check className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>
                      <div className="mt-4 flex items-center gap-2">
                        <span className="font-bold text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                          Online Payment
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                        Google Pay, PhonePe, UPI
                      </p>
                    </button>
                  )}

                  {pricing.enableOfflinePayment && (
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentMethod('offline');
                        setDeliveryMethod('pickup');
                      }}
                      className={`text-left rounded-2xl p-5 border transition-all ${
                        paymentMethod === 'offline'
                          ? 'bg-[#FFF3D6] dark:bg-[#2E2756]/80 border-[var(--pub-accent)] shadow-[0_0_24px_rgba(217,119,6,0.18)]'
                          : 'bg-[#FFFBF5] dark:bg-[#0F0B24]/60 border-[#EADFC8] dark:border-[#2E2756] hover:border-[var(--pub-accent)]/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="w-10 h-10 rounded-xl bg-[var(--pub-accent)]/15 text-[var(--pub-accent)] flex items-center justify-center">
                          <IndianRupee className="w-5 h-5" />
                        </div>
                        {paymentMethod === 'offline' && (
                          <span className="w-6 h-6 rounded-full bg-[var(--pub-accent)] text-white flex items-center justify-center">
                            <Check className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>
                      <div className="mt-4 flex items-center gap-2">
                        <span className="font-bold text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                          Offline Payment
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                        Cash, Direct Transfer
                      </p>
                    </button>
                  )}
                </div>

                {/* Delivery Method when Online is selected */}
                {paymentMethod === 'online' && (
                  <div className="space-y-3 pt-1">
                    <h3 className="text-sm font-semibold text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                      Choose Delivery Method
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {pricing.enablePostalDelivery && (
                        <button
                          type="button"
                          onClick={() => setDeliveryMethod('postal')}
                          className={`text-left rounded-2xl p-4 border transition-all ${
                            deliveryMethod === 'postal'
                              ? 'bg-[#FFF3D6] dark:bg-[#2E2756]/80 border-[var(--pub-accent)] shadow-[0_0_20px_rgba(217,119,6,0.16)]'
                              : 'bg-[#FFFBF5] dark:bg-[#0F0B24]/60 border-[#EADFC8] dark:border-[#2E2756] hover:border-[var(--pub-accent)]/60'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-[var(--pub-accent)]">
                              <Truck className="w-4 h-4" />
                              <span className="font-semibold text-sm text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                                Postal Delivery
                              </span>
                            </div>
                            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#7C1D3F] dark:bg-[#FB7185]/20 text-white dark:text-[#FB7185] tabular-nums">
                              +Rs {pricing.postalCharge}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                            {content.postalDeliveryDescription}
                          </p>
                        </button>
                      )}

                      {pricing.enableDirectPickup && (
                        <button
                          type="button"
                          onClick={() => setDeliveryMethod('pickup')}
                          className={`text-left rounded-2xl p-4 border transition-all ${
                            deliveryMethod === 'pickup'
                              ? 'bg-[#FFF3D6] dark:bg-[#2E2756]/80 border-[var(--pub-accent)] shadow-[0_0_20px_rgba(217,119,6,0.16)]'
                              : 'bg-[#FFFBF5] dark:bg-[#0F0B24]/60 border-[#EADFC8] dark:border-[#2E2756] hover:border-[var(--pub-accent)]/60'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-[var(--pub-accent)]">
                              <Building2 className="w-4 h-4" />
                              <span className="font-semibold text-sm text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                                Direct Pickup
                              </span>
                            </div>
                            {deliveryMethod === 'pickup' && (
                              <Check className="w-4 h-4 text-[var(--pub-accent)]" />
                            )}
                          </div>
                          <p className="mt-1.5 text-xs text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                            {content.directPickupDescription}
                          </p>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Summary Card */}
                {paymentMethod && (
                  <div className="rounded-2xl bg-[#FFFBF5] dark:bg-[#0F0B24]/70 border border-[#EADFC8] dark:border-[#2E2756] p-5 space-y-3">
                    {studentSummaryText && (
                      <div className="flex justify-between gap-4 text-sm text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                        <span>Darul Huda Student</span>
                        <span className="font-medium text-[var(--pub-heading)] dark:text-[#F5F3FF] text-right">
                          {studentSummaryText}
                        </span>
                      </div>
                    )}

                    <div className="flex justify-between text-sm text-[var(--pub-muted)] dark:text-[#B7B2D9] tabular-nums">
                      <span>
                        Copies ({copies} × Rs {unitPrice})
                      </span>
                      <span className="font-medium text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                        Rs {copiesSubtotal}
                      </span>
                    </div>

                    {paymentMethod === 'online' &&
                      deliveryMethod === 'postal' && (
                        <div className="flex justify-between text-sm text-[var(--pub-muted)] dark:text-[#B7B2D9] tabular-nums">
                          <span>Postal Delivery Charge</span>
                          <span className="font-medium text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                            Rs {pricing.postalCharge}
                          </span>
                        </div>
                      )}

                    <div className="pt-3 border-t border-[#EADFC8] dark:border-[#2E2756] flex items-center justify-between">
                      <span className="font-semibold text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                        Total Payable
                      </span>
                      <span className="text-2xl font-bold text-[var(--pub-accent)] tabular-nums">
                        Rs {totalPayable}
                      </span>
                    </div>

                    {paymentMethod === 'offline' && (
                      <p className="pt-1 text-xs sm:text-sm text-[#92400E] dark:text-amber-300/90 leading-relaxed">
                        {content.offlineNoticeText.replace(
                          /\{amount\}/g,
                          String(totalPayable)
                        )}
                      </p>
                    )}
                  </div>
                )}
              </motion.div>
            )}

            {/* STEP 4: PAYMENT INFORMATION / CONFIRMATION */}
            {step === 4 && (
              <motion.div
                key="step-4"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-6"
              >
                {paymentMethod === 'online' ? (
                  <>
                    <div className="rounded-2xl bg-[#FFFBF5] dark:bg-[#0F0B24]/70 border border-[#EADFC8] dark:border-[#2E2756] overflow-hidden">
                      <div className="h-1.5 bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#7C1D3F]" />
                      <div className="p-6 text-center space-y-5">
                        <div>
                          <h2 className="text-xl font-bold font-serif-display text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                            Scan to Pay
                          </h2>
                          <p className="text-xs text-[var(--pub-muted)] dark:text-[#B7B2D9] mt-1">
                            Use any UPI app (Google Pay, PhonePe, Paytm)
                          </p>
                        </div>

                        <UpiQrCode
                          qrImageUrl={payment.qrImageUrl}
                          upiId={payment.upiId}
                          amount={totalPayable}
                        />

                        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white dark:bg-[#1A1538] border border-[#EADFC8] dark:border-[#2E2756] text-sm">
                          <span className="text-[var(--pub-muted)] dark:text-[#B7B2D9] text-xs">
                            UPI ID:
                          </span>
                          <span className="font-mono-num font-semibold text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                            {payment.upiId}
                          </span>
                          <button
                            type="button"
                            onClick={handleCopyUpi}
                            aria-label="Copy UPI ID"
                            className="p-1 text-[var(--pub-accent)] hover:opacity-80"
                          >
                            {copiedUpi ? (
                              <Check className="w-4 h-4" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                          </button>
                        </div>

                        <div className="pt-2 border-t border-[#EADFC8] dark:border-[#2E2756] space-y-1">
                          <div className="text-xs uppercase tracking-wider text-[var(--pub-muted)] dark:text-[#B7B2D9] font-semibold">
                            Total Amount
                          </div>
                          <div className="text-3xl font-bold text-[var(--pub-accent)] tabular-nums">
                            Rs {totalPayable}
                          </div>
                          {activeDeliveryMethod === 'postal' && (
                            <div className="text-xs text-[var(--pub-muted)] dark:text-[#B7B2D9] tabular-nums">
                              (Includes Rs {pricing.postalCharge} Delivery
                              Charge)
                            </div>
                          )}
                        </div>

                        <div className="pt-2 border-t border-[#EADFC8] dark:border-[#2E2756] text-left space-y-1.5">
                          <label
                            htmlFor="wizard-utr"
                            className="block text-xs font-semibold text-[var(--pub-heading)] dark:text-[#F5F3FF]"
                          >
                            UTR / UPI Transaction ID{' '}
                            <span className="font-normal text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                              (optional)
                            </span>
                          </label>
                          <input
                            id="wizard-utr"
                            type="text"
                            maxLength={100}
                            value={utr}
                            onChange={(e) => setUtr(e.target.value)}
                            placeholder="Enter 12-digit UTR or UPI ref no."
                            className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-[#1A1538] border border-[#EADFC8] dark:border-[#2E2756] text-sm text-[var(--pub-heading)] dark:text-[#F5F3FF] placeholder:text-[#5B5780]/60 dark:placeholder:text-[#B7B2D9]/50 focus:outline-none focus:ring-2 focus:ring-[#D97706]/40 focus:border-[var(--pub-accent)] tabular-nums"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Soft Amber Important Notice */}
                    <div className="rounded-2xl bg-[#FEF3C7] dark:bg-amber-500/10 border border-[#D97706]/40 p-4 space-y-1.5 text-sm text-[#92400E] dark:text-amber-200">
                      <p className="font-medium leading-relaxed">
                        {content.importantNotice}
                      </p>
                      {content.importantNoticeMl && (
                        <p className="font-malayalam text-xs text-[#78350F] dark:text-amber-300/90 leading-relaxed">
                          {content.importantNoticeMl}
                        </p>
                      )}
                    </div>

                    {/* WhatsApp Green Share Button */}
                    <a
                      href={buildWhatsAppUrl(payment, {
                        bookingId: previewBookingId,
                        fullName: watchedValues.fullName || 'Customer',
                        copies,
                        amount: totalPayable,
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3.5 rounded-full bg-[#25D366] hover:bg-[#1ebe5d] text-slate-950 font-semibold text-sm transition-colors shadow-sm"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>{content.buttonLabels.shareScreenshot}</span>
                    </a>
                  </>
                ) : (
                  <>
                    <div className="rounded-2xl bg-[#FFFBF5] dark:bg-[#0F0B24]/70 border border-[#EADFC8] dark:border-[#2E2756] overflow-hidden">
                      <div className="h-1.5 bg-gradient-to-r from-[#D97706] to-[#7C1D3F]" />
                      <div className="p-6 space-y-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-[var(--pub-accent)]/15 text-[var(--pub-accent)] flex items-center justify-center">
                            <Package className="w-5 h-5" />
                          </div>
                          <div>
                            <h2 className="text-xl font-bold font-serif-display text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                              Payment Information
                            </h2>
                            <p className="text-xs text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                              Offline / Cash Payment Instructions
                            </p>
                          </div>
                        </div>

                        <div className="space-y-3 text-sm text-[var(--pub-heading)] dark:text-[#F5F3FF] leading-relaxed">
                          <p>{content.offlineInfoEn}</p>
                          <p className="font-malayalam text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                            {content.offlineInfoMl}
                          </p>
                        </div>

                        <div className="pt-3 border-t border-[#EADFC8] dark:border-[#2E2756] flex items-center justify-between">
                          <span className="text-sm font-medium text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                            Total Payable at Stall / Office
                          </span>
                          <span className="text-2xl font-bold text-[var(--pub-accent)] tabular-nums">
                            Rs {totalPayable}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Assistance Box */}
                    <div className="rounded-2xl bg-[#FFF3D6]/70 dark:bg-[#2E2756]/55 border border-[#D97706]/35 p-4 space-y-2.5">
                      <div className="text-sm font-semibold text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                        For assistance, please contact
                      </div>
                      <div className="flex flex-wrap gap-2.5">
                        {content.contactPhones.map((phone) => (
                          <a
                            key={phone}
                            href={toTelHref(phone)}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white dark:bg-[#1A1538] border border-[#EADFC8] dark:border-[#2E2756] text-sm font-semibold text-[var(--pub-secondary)] dark:text-[#FB7185] hover:border-[var(--pub-accent)] transition-colors tabular-nums"
                          >
                            <Phone className="w-4 h-4 text-[var(--pub-accent)]" />
                            <span>{phone}</span>
                          </a>
                        ))}
                      </div>
                    </div>
                  </>
                )}
                {studentSummaryText && (
                  <div className="rounded-2xl bg-[#FFFBF5] dark:bg-[#0F0B24]/70 border border-[#EADFC8] dark:border-[#2E2756] px-5 py-3.5 flex items-center justify-between gap-4 text-sm">
                    <span className="text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                      Darul Huda Student
                    </span>
                    <span className="font-semibold text-[var(--pub-heading)] dark:text-[#F5F3FF] text-right">
                      {studentSummaryText}
                    </span>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Wizard Footer Controls */}
        <div className="px-6 sm:px-8 py-4 bg-[#FFFBF5] dark:bg-[#0F0B24]/80 border-t border-[#EADFC8] dark:border-[#2E2756] flex items-center justify-between gap-4">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => {
                setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : s));
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#EADFC8] dark:border-[#2E2756] bg-white dark:bg-[#1A1538] text-[var(--pub-heading)] dark:text-[#F5F3FF] hover:border-[var(--pub-accent)] text-sm font-medium transition-colors disabled:opacity-50"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{content.buttonLabels.back}</span>
            </button>
          ) : (
            <div />
          )}

          {step === 1 && (
            <button
              type="button"
              onClick={() => {
                setStep(2);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[var(--pub-accent)] hover:bg-[var(--pub-accent-hover)] text-white text-sm font-semibold transition-all shadow-sm"
            >
              <span>{content.buttonLabels.continue}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          {step === 2 && (
            <button
              type="submit"
              form="personal-details-form"
              disabled={!canContinueStep2}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[var(--pub-accent)] hover:bg-[var(--pub-accent-hover)] disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-semibold transition-all"
            >
              <span>{content.buttonLabels.continue}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          {step === 3 && (
            <button
              type="button"
              disabled={!canContinueStep3}
              onClick={() => {
                setStep(4);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[var(--pub-accent)] hover:bg-[var(--pub-accent-hover)] disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-semibold transition-all"
            >
              <span>{content.buttonLabels.continue}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          {step === 4 && (
            <button
              type="button"
              onClick={handleConfirmBooking}
              disabled={submitting}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[var(--pub-accent)] hover:bg-[var(--pub-accent-hover)] disabled:opacity-60 text-white text-sm font-semibold transition-all shadow-sm"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Confirming...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>{content.buttonLabels.confirm}</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
