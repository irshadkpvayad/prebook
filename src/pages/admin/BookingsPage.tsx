import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckSquare,
  ChevronDown,
  Download,
  Filter,
  Loader2,
  MessageCircle,
  Phone,
  Plus,
  Printer,
  Save,
  Search,
  ShieldCheck,
  Square,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { SearchableCampusSelect } from '../../components/SearchableCampusSelect';
import { SearchableClassSelect } from '../../components/SearchableClassSelect';
import { SearchableDepartmentSelect } from '../../components/SearchableDepartmentSelect';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import { useBookings } from '../../hooks/useBookings';
import {
  bulkDeleteBookings,
  bulkUpdateBookings,
  createBooking,
  deleteBooking,
  updateBooking,
} from '../../services/bookingService';
import { subscribeAllCampuses } from '../../services/campusService';
import { subscribeAllClasses } from '../../services/classService';
import { subscribeAllDepartments } from '../../services/departmentService';
import { adminCheckRazorpayPayment } from '../../services/razorpayClientService';
import type {
  Booking,
  Campus,
  DeliveryMethod,
  DeliveryStatus,
  Department,
  PaymentGateway,
  PaymentMethod,
  PaymentStatus,
  StudentClass,
} from '../../types';
import { exportBookingsToCsv } from '../../utils/csvExport';
import {
  formatCurrency,
  formatDateTime,
  toDate,
} from '../../utils/dateUtils';
import { StatusText } from './DashboardPage';

interface EditableBookingState {
  bookingId: string;
  fullName: string;
  place: string;
  phone: string;
  phone2: string;
  email: string;
  utr: string;
  paymentGateway: PaymentGateway;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  confirmationEmailSent?: boolean;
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
  paymentStatus: PaymentStatus;
  deliveryStatus: DeliveryStatus;
  notes: string;
  isDarulHudaStudent: boolean | null;
  campusId: string | null;
  campusName: string | null;
  admissionNumber: string;
  departmentId: string | null;
  departmentName: string | null;
  classId: string | null;
  className: string | null;
}

export const BookingsPage: React.FC = () => {
  const { bookings, loading } = useBookings();
  const { pricing } = useSettings();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [classes, setClasses] = useState<StudentClass[]>([]);

  // Search & Filters
  const [search, setSearch] = useState('');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('all');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState('all');
  const [deliveryMethodFilter, setDeliveryMethodFilter] = useState('all');
  const [deliveryStatusFilter, setDeliveryStatusFilter] = useState('all');
  const [studentFilter, setStudentFilter] = useState<
    'all' | 'yes' | 'no' | 'unknown'
  >('all');
  const [selectedCampusIds, setSelectedCampusIds] = useState<string[]>([]);
  const [campusDropdownOpen, setCampusDropdownOpen] = useState(false);
  const [campusFilterQuery, setCampusFilterQuery] = useState('');
  const campusFilterRef = useRef<HTMLDivElement>(null);
  const [selectedDepartmentIds, setSelectedDepartmentIds] = useState<string[]>([]);
  const [departmentDropdownOpen, setDepartmentDropdownOpen] = useState(false);
  const [departmentFilterQuery, setDepartmentFilterQuery] = useState('');
  const departmentFilterRef = useRef<HTMLDivElement>(null);
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);
  const [classDropdownOpen, setClassDropdownOpen] = useState(false);
  const [classFilterQuery, setClassFilterQuery] = useState('');
  const classFilterRef = useRef<HTMLDivElement>(null);
  const [placeFilter, setPlaceFilter] = useState('');
  const [pinFilter, setPinFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  // Selection & Bulk Actions
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  // Side Drawer (Edit or Manual Create)
  const [drawerMode, setDrawerMode] = useState<'edit' | 'create' | null>(null);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [formState, setFormState] = useState<EditableBookingState | null>(null);
  const [saving, setSaving] = useState(false);
  const [checkingRazorpay, setCheckingRazorpay] = useState(false);
  const [razorpayLiveResult, setRazorpayLiveResult] = useState<{
    id: string;
    orderId: string;
    amount: number;
    currency: string;
    status: string;
    method: string;
    captured: boolean;
    utr: string;
  } | null>(null);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<Booking | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Print Postal Labels View
  const [showLabelsModal, setShowLabelsModal] = useState(false);

  useEffect(() => {
    const unsubCampuses = subscribeAllCampuses(setCampuses);
    const unsubDepartments = subscribeAllDepartments(setDepartments);
    const unsubClasses = subscribeAllClasses(setClasses);
    return () => {
      unsubCampuses();
      unsubDepartments();
      unsubClasses();
    };
  }, []);

  // Sync initial / incoming URL query params (from Dashboard / Campuses / Departments / Classes links)
  useEffect(() => {
    const pStudent = searchParams.get('student');
    const pCampus = searchParams.get('campusId');
    const pDept = searchParams.get('departmentId');
    const pClass = searchParams.get('classId');
    let hasParam = false;
    if (pStudent === 'yes' || pStudent === 'no' || pStudent === 'unknown') {
      setStudentFilter(pStudent);
      hasParam = true;
    }
    if (pCampus) {
      setSelectedCampusIds(pCampus.split(',').filter(Boolean));
      hasParam = true;
    }
    if (pDept) {
      setSelectedDepartmentIds(pDept.split(',').filter(Boolean));
      hasParam = true;
    }
    if (pClass) {
      setSelectedClassIds(pClass.split(',').filter(Boolean));
      hasParam = true;
    }
    if (hasParam) {
      setShowFilters(true);
    }
  }, [searchParams]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (
        campusFilterRef.current &&
        !campusFilterRef.current.contains(e.target as Node)
      ) {
        setCampusDropdownOpen(false);
      }
      if (
        departmentFilterRef.current &&
        !departmentFilterRef.current.contains(e.target as Node)
      ) {
        setDepartmentDropdownOpen(false);
      }
      if (
        classFilterRef.current &&
        !classFilterRef.current.contains(e.target as Node)
      ) {
        setClassDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const campusIdSet = useMemo(
    () => new Set(campuses.map((c) => c.id)),
    [campuses]
  );

  const departmentIdSet = useMemo(
    () => new Set(departments.map((d) => d.id)),
    [departments]
  );

  const classIdSet = useMemo(
    () => new Set(classes.map((c) => c.id)),
    [classes]
  );

  const filteredCampusOptions = useMemo(() => {
    const q = campusFilterQuery.trim().toLowerCase();
    if (!q) return campuses;
    return campuses.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.nameMl && c.nameMl.toLowerCase().includes(q))
    );
  }, [campuses, campusFilterQuery]);

  const filteredDepartmentOptions = useMemo(() => {
    const q = departmentFilterQuery.trim().toLowerCase();
    if (!q) return departments;
    return departments.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        (d.nameMl && d.nameMl.toLowerCase().includes(q))
    );
  }, [departments, departmentFilterQuery]);

  const filteredClassOptions = useMemo(() => {
    const q = classFilterQuery.trim().toLowerCase();
    if (!q) return classes;
    return classes.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.nameMl && c.nameMl.toLowerCase().includes(q))
    );
  }, [classes, classFilterQuery]);

  const availableDrawerDepartments = useMemo(() => {
    if (!formState?.campusId) return departments;
    return departments.filter((d) => d.campusIds.includes(formState.campusId!));
  }, [departments, formState?.campusId]);

  const availableDrawerClasses = useMemo(() => {
    if (!formState?.campusId) return classes;
    return classes.filter((c) => c.campusIds.includes(formState.campusId!));
  }, [classes, formState?.campusId]);

  const drawerCampusHasDepartments = useMemo(() => {
    if (formState?.campusId) {
      return departments.some((d) => d.campusIds.includes(formState.campusId!));
    }
    return Boolean(formState?.departmentId || formState?.departmentName);
  }, [departments, formState?.campusId, formState?.departmentId, formState?.departmentName]);

  const filteredBookings = useMemo(() => {
    const q = search.trim().toLowerCase();
    const pFilter = placeFilter.trim().toLowerCase();
    const pinF = pinFilter.trim();

    return bookings.filter((b) => {
      if (q) {
        const hay = `${b.bookingId} ${b.fullName} ${b.phone} ${b.phone2} ${b.place} ${b.pinCode} ${b.postOffice} ${b.campusName || ''} ${b.admissionNumber || ''} ${b.departmentName || ''} ${b.className || ''} ${b.utr || ''} ${b.razorpayPaymentId || ''} ${b.razorpayOrderId || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (
        paymentStatusFilter !== 'all' &&
        b.paymentStatus !== paymentStatusFilter
      ) {
        return false;
      }
      if (
        paymentMethodFilter !== 'all' &&
        b.paymentMethod !== paymentMethodFilter
      ) {
        return false;
      }
      if (
        deliveryMethodFilter !== 'all' &&
        b.deliveryMethod !== deliveryMethodFilter
      ) {
        return false;
      }
      if (
        deliveryStatusFilter !== 'all' &&
        b.deliveryStatus !== deliveryStatusFilter
      ) {
        return false;
      }
      if (studentFilter === 'yes' && b.isDarulHudaStudent !== true) {
        return false;
      }
      if (studentFilter === 'no' && b.isDarulHudaStudent !== false) {
        return false;
      }
      if (
        studentFilter === 'unknown' &&
        typeof b.isDarulHudaStudent === 'boolean'
      ) {
        return false;
      }
      if (studentFilter !== 'no' && selectedCampusIds.length > 0) {
        const matchesUnknown =
          selectedCampusIds.includes('__unknown__') &&
          b.isDarulHudaStudent === true &&
          (!b.campusId || !campusIdSet.has(b.campusId));
        const matchesSpecific =
          Boolean(b.campusId) && selectedCampusIds.includes(b.campusId!);
        if (!matchesUnknown && !matchesSpecific) {
          return false;
        }
      }
      if (studentFilter !== 'no' && selectedDepartmentIds.length > 0) {
        const matchesUnknown =
          selectedDepartmentIds.includes('__unknown__') &&
          b.isDarulHudaStudent === true &&
          (!b.departmentId || !departmentIdSet.has(b.departmentId));
        const matchesSpecific =
          Boolean(b.departmentId) &&
          selectedDepartmentIds.includes(b.departmentId!);
        if (!matchesUnknown && !matchesSpecific) {
          return false;
        }
      }
      if (studentFilter !== 'no' && selectedClassIds.length > 0) {
        const matchesUnknown =
          selectedClassIds.includes('__unknown__') &&
          b.isDarulHudaStudent === true &&
          (!b.classId || !classIdSet.has(b.classId));
        const matchesSpecific =
          Boolean(b.classId) && selectedClassIds.includes(b.classId!);
        if (!matchesUnknown && !matchesSpecific) {
          return false;
        }
      }
      if (pFilter && !b.place.toLowerCase().includes(pFilter)) {
        return false;
      }
      if (pinF && !b.pinCode.includes(pinF)) {
        return false;
      }
      if (dateFrom || dateTo) {
        const d = toDate(b.createdAt);
        if (!d) return false;
        const isoDay = d.toISOString().slice(0, 10);
        if (dateFrom && isoDay < dateFrom) return false;
        if (dateTo && isoDay > dateTo) return false;
      }
      return true;
    });
  }, [
    bookings,
    search,
    paymentStatusFilter,
    paymentMethodFilter,
    deliveryMethodFilter,
    deliveryStatusFilter,
    studentFilter,
    selectedCampusIds,
    campusIdSet,
    selectedDepartmentIds,
    departmentIdSet,
    selectedClassIds,
    classIdSet,
    placeFilter,
    pinFilter,
    dateFrom,
    dateTo,
  ]);

  const postalLabelsList = useMemo(() => {
    const source =
      selectedIds.length > 0
        ? filteredBookings.filter((b) => selectedIds.includes(b.id))
        : filteredBookings;
    return source.filter((b) => b.deliveryMethod === 'postal');
  }, [filteredBookings, selectedIds]);

  const allSelected =
    filteredBookings.length > 0 &&
    filteredBookings.every((b) => selectedIds.includes(b.id));

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredBookings.map((b) => b.id));
    }
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const openEditDrawer = (b: Booking) => {
    setActiveDocId(b.id);
    setRazorpayLiveResult(null);
    setFormState({
      bookingId: b.bookingId,
      fullName: b.fullName,
      place: b.place,
      phone: b.phone,
      phone2: b.phone2 || '',
      email: b.email || '',
      utr: b.utr || '',
      paymentGateway:
        b.paymentGateway ||
        (b.razorpayPaymentId
          ? 'razorpay'
          : b.paymentMethod === 'offline'
            ? 'offline'
            : 'upi_qr'),
      razorpayOrderId: b.razorpayOrderId || '',
      razorpayPaymentId: b.razorpayPaymentId || '',
      confirmationEmailSent: Boolean(b.confirmationEmailSent),
      address: b.address,
      postOffice: b.postOffice,
      pinCode: b.pinCode,
      copies: b.copies,
      pricePerCopy: b.pricePerCopy,
      regularPrice: b.regularPrice ?? pricing.regularPrice,
      deliveryMethod: b.deliveryMethod,
      deliveryCharge: b.deliveryCharge,
      paymentMethod: b.paymentMethod,
      totalAmount: b.totalAmount,
      paymentStatus: b.paymentStatus,
      deliveryStatus: b.deliveryStatus,
      notes: b.notes || '',
      isDarulHudaStudent:
        typeof b.isDarulHudaStudent === 'boolean'
          ? b.isDarulHudaStudent
          : null,
      campusId: b.campusId || null,
      campusName: b.campusName || null,
      admissionNumber: b.admissionNumber || '',
      departmentId: b.departmentId || null,
      departmentName: b.departmentName || null,
      classId: b.classId || null,
      className: b.className || null,
    });
    setDrawerMode('edit');
  };

  const openCreateDrawer = () => {
    setActiveDocId(null);
    setRazorpayLiveResult(null);
    setFormState({
      bookingId: '',
      fullName: '',
      place: '',
      phone: '',
      phone2: '',
      email: '',
      utr: '',
      paymentGateway: 'offline',
      razorpayOrderId: '',
      razorpayPaymentId: '',
      confirmationEmailSent: false,
      address: '',
      postOffice: '',
      pinCode: '',
      copies: 1,
      pricePerCopy: pricing.prebookPrice,
      regularPrice: pricing.regularPrice,
      deliveryMethod: 'pickup',
      deliveryCharge: 0,
      paymentMethod: 'offline',
      totalAmount: pricing.prebookPrice,
      paymentStatus: 'paid',
      deliveryStatus: 'pending',
      notes: '',
      isDarulHudaStudent: null,
      campusId: null,
      campusName: null,
      admissionNumber: '',
      departmentId: null,
      departmentName: null,
      classId: null,
      className: null,
    });
    setDrawerMode('create');
  };

  const handleVerifyRazorpayPayment = async () => {
    if (!activeDocId || !formState?.razorpayPaymentId.trim()) return;
    setCheckingRazorpay(true);
    try {
      const result = await adminCheckRazorpayPayment(
        activeDocId,
        formState.razorpayPaymentId.trim()
      );
      setRazorpayLiveResult(result);
      showToast(
        result.captured
          ? `Razorpay verified: ${result.status} (Rs ${result.amount})`
          : `Razorpay status: ${result.status}`,
        result.captured ? 'success' : 'error'
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Failed to check Razorpay payment status.',
        'error'
      );
    } finally {
      setCheckingRazorpay(false);
    }
  };

  const updateFormField = <K extends keyof EditableBookingState>(
    key: K,
    val: EditableBookingState[K],
    recalcTotal = false
  ) => {
    setFormState((prev) => {
      if (!prev) return prev;
      const next = { ...prev, [key]: val };
      if (recalcTotal) {
        const dCharge =
          next.deliveryMethod === 'postal' ? Number(next.deliveryCharge) : 0;
        if (key === 'deliveryMethod') {
          next.deliveryCharge =
            val === 'postal' ? pricing.postalCharge : 0;
        }
        next.totalAmount =
          Number(next.copies || 1) * Number(next.pricePerCopy || 0) +
          (next.deliveryMethod === 'postal'
            ? Number(next.deliveryCharge || 0)
            : 0);
        if (next.deliveryMethod === 'pickup') {
          next.deliveryCharge = 0;
        }
        void dCharge;
      }
      return next;
    });
  };

  const handleSaveDrawer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState) return;
    if (!formState.fullName.trim() || !formState.phone.trim()) {
      showToast('Full name and phone are required.', 'error');
      return;
    }
    if (!/^\d{6}$/.test(formState.pinCode.trim())) {
      showToast('PIN code must be 6 digits.', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload: EditableBookingState = {
        ...formState,
        campusId:
          formState.isDarulHudaStudent === true ? formState.campusId : null,
        campusName:
          formState.isDarulHudaStudent === true ? formState.campusName : null,
        admissionNumber:
          formState.isDarulHudaStudent === true
            ? formState.admissionNumber.trim()
            : '',
        departmentId:
          formState.isDarulHudaStudent === true ? formState.departmentId : null,
        departmentName:
          formState.isDarulHudaStudent === true
            ? formState.departmentName
            : null,
        classId:
          formState.isDarulHudaStudent === true ? formState.classId : null,
        className:
          formState.isDarulHudaStudent === true ? formState.className : null,
      };
      const { confirmationEmailSent: _sentFlag, ...restPayload } = payload;
      void _sentFlag;
      if (drawerMode === 'edit' && activeDocId) {
        await updateBooking(activeDocId, {
          ...restPayload,
          email: restPayload.email.trim() || null,
          utr: restPayload.utr.trim() || null,
          paymentGateway: restPayload.paymentGateway,
          razorpayOrderId: restPayload.razorpayOrderId.trim() || null,
          razorpayPaymentId: restPayload.razorpayPaymentId.trim() || null,
          admissionNumber: restPayload.admissionNumber || null,
        });
        showToast('Booking updated successfully.', 'success');
      } else if (drawerMode === 'create') {
        const created = await createBooking(
          {
            ...restPayload,
            email: restPayload.email.trim() || null,
            utr: restPayload.utr.trim() || null,
            paymentGateway: restPayload.paymentGateway,
            razorpayOrderId: restPayload.razorpayOrderId.trim() || null,
            razorpayPaymentId: restPayload.razorpayPaymentId.trim() || null,
            admissionNumber: restPayload.admissionNumber || null,
            bookingId: formState.bookingId.trim() || undefined,
          },
          false
        );
        showToast(`Created booking ${created.bookingId}.`, 'success');
      }
      setDrawerMode(null);
      setFormState(null);
      setRazorpayLiveResult(null);
    } catch (err) {
      console.error(err);
      showToast('Failed to save booking.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteBooking(deleteTarget.id);
      showToast(`Deleted booking ${deleteTarget.bookingId}.`, 'success');
      if (activeDocId === deleteTarget.id) {
        setDrawerMode(null);
        setFormState(null);
      }
      setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      console.error(err);
      showToast('Failed to delete booking.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleBulkUpdate = async (
    updates: Partial<Pick<Booking, 'paymentStatus' | 'deliveryStatus'>>
  ) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      await bulkUpdateBookings(selectedIds, updates);
      showToast(`Updated ${selectedIds.length} booking(s).`, 'success');
      setSelectedIds([]);
    } catch (err) {
      console.error(err);
      showToast('Bulk update failed.', 'error');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkDeleteConfirm = async () => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      await bulkDeleteBookings(selectedIds);
      showToast(`Deleted ${selectedIds.length} booking(s).`, 'success');
      if (activeDocId && selectedIds.includes(activeDocId)) {
        setDrawerMode(null);
        setFormState(null);
      }
      setSelectedIds([]);
      setBulkDeleteOpen(false);
    } catch (err) {
      console.error(err);
      showToast('Bulk delete failed.', 'error');
    } finally {
      setBulkBusy(false);
    }
  };

  const resetFilters = () => {
    setSearch('');
    setPaymentStatusFilter('all');
    setPaymentMethodFilter('all');
    setDeliveryMethodFilter('all');
    setDeliveryStatusFilter('all');
    setStudentFilter('all');
    setSelectedCampusIds([]);
    setSelectedDepartmentIds([]);
    setSelectedClassIds([]);
    setPlaceFilter('');
    setPinFilter('');
    setDateFrom('');
    setDateTo('');
    if (searchParams.toString()) {
      setSearchParams({}, { replace: true });
    }
  };

  const toggleCampusFilterId = (id: string) => {
    setSelectedCampusIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleDepartmentFilterId = (id: string) => {
    setSelectedDepartmentIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleClassFilterId = (id: string) => {
    setSelectedClassIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> = [];
    if (search.trim()) {
      chips.push({
        key: 'search',
        label: `Search: "${search.trim()}"`,
        onRemove: () => setSearch(''),
      });
    }
    if (paymentStatusFilter !== 'all') {
      chips.push({
        key: 'payStatus',
        label: `Payment Status: ${paymentStatusFilter}`,
        onRemove: () => setPaymentStatusFilter('all'),
      });
    }
    if (paymentMethodFilter !== 'all') {
      chips.push({
        key: 'payMethod',
        label: `Payment: ${paymentMethodFilter}`,
        onRemove: () => setPaymentMethodFilter('all'),
      });
    }
    if (deliveryMethodFilter !== 'all') {
      chips.push({
        key: 'delMethod',
        label: `Delivery: ${deliveryMethodFilter}`,
        onRemove: () => setDeliveryMethodFilter('all'),
      });
    }
    if (deliveryStatusFilter !== 'all') {
      chips.push({
        key: 'delStatus',
        label: `Delivery Status: ${deliveryStatusFilter}`,
        onRemove: () => setDeliveryStatusFilter('all'),
      });
    }
    if (studentFilter !== 'all') {
      const labelMap = {
        yes: 'Yes',
        no: 'No',
        unknown: 'Not specified',
      };
      chips.push({
        key: 'student',
        label: `Darul Huda Student: ${labelMap[studentFilter]}`,
        onRemove: () => {
          setStudentFilter('all');
          if (searchParams.has('student')) {
            const next = new URLSearchParams(searchParams);
            next.delete('student');
            setSearchParams(next, { replace: true });
          }
        },
      });
    }
    if (studentFilter !== 'no') {
      selectedCampusIds.forEach((cid) => {
        const campus = campuses.find((c) => c.id === cid);
        const label =
          cid === '__unknown__'
            ? 'Unknown / deleted campus'
            : campus?.name || cid;
        chips.push({
          key: `campus-${cid}`,
          label: `Campus: ${label}`,
          onRemove: () => {
            setSelectedCampusIds((prev) => prev.filter((x) => x !== cid));
            if (searchParams.has('campusId')) {
              const next = new URLSearchParams(searchParams);
              next.delete('campusId');
              setSearchParams(next, { replace: true });
            }
          },
        });
      });
      selectedDepartmentIds.forEach((did) => {
        const dept = departments.find((d) => d.id === did);
        const label =
          did === '__unknown__'
            ? 'Unknown / deleted department'
            : dept?.name || did;
        chips.push({
          key: `dept-${did}`,
          label: `Department: ${label}`,
          onRemove: () => {
            setSelectedDepartmentIds((prev) => prev.filter((x) => x !== did));
            if (searchParams.has('departmentId')) {
              const next = new URLSearchParams(searchParams);
              next.delete('departmentId');
              setSearchParams(next, { replace: true });
            }
          },
        });
      });
      selectedClassIds.forEach((clid) => {
        const cls = classes.find((c) => c.id === clid);
        const label =
          clid === '__unknown__'
            ? 'Unknown / deleted class'
            : cls?.name || clid;
        chips.push({
          key: `class-${clid}`,
          label: `Class: ${label}`,
          onRemove: () => {
            setSelectedClassIds((prev) => prev.filter((x) => x !== clid));
            if (searchParams.has('classId')) {
              const next = new URLSearchParams(searchParams);
              next.delete('classId');
              setSearchParams(next, { replace: true });
            }
          },
        });
      });
    }
    if (placeFilter.trim()) {
      chips.push({
        key: 'place',
        label: `Place: ${placeFilter.trim()}`,
        onRemove: () => setPlaceFilter(''),
      });
    }
    if (pinFilter.trim()) {
      chips.push({
        key: 'pin',
        label: `PIN: ${pinFilter.trim()}`,
        onRemove: () => setPinFilter(''),
      });
    }
    if (dateFrom) {
      chips.push({
        key: 'dateFrom',
        label: `From: ${dateFrom}`,
        onRemove: () => setDateFrom(''),
      });
    }
    if (dateTo) {
      chips.push({
        key: 'dateTo',
        label: `To: ${dateTo}`,
        onRemove: () => setDateTo(''),
      });
    }
    return chips;
  }, [
    search,
    paymentStatusFilter,
    paymentMethodFilter,
    deliveryMethodFilter,
    deliveryStatusFilter,
    studentFilter,
    selectedCampusIds,
    campuses,
    selectedDepartmentIds,
    departments,
    selectedClassIds,
    classes,
    placeFilter,
    pinFilter,
    dateFrom,
    dateTo,
    searchParams,
    setSearchParams,
  ]);

  const formatWaHref = (
    phone: string,
    bookingId: string,
    name: string,
    paymentStatus: PaymentStatus
  ) => {
    const digits = phone.replace(/\D/g, '');
    const full = digits.length === 10 ? `91${digits}` : digits;
    const isPaymentConfirmed =
      paymentStatus === 'paid' || paymentStatus === 'verified';
    const messageBody = isPaymentConfirmed
      ? [
          `Assalamu Alaikum, ${name}!`,
          '',
          'Your pre-booking for the upcoming AL-HUDA Souvenir has been successfully confirmed, and your payment has been received.',
          '',
          `Booking ID: ${bookingId}`,
          '',
          'Thank you for your support and for being part of AL-HUDA Souvenir 2026.',
          '',
          'JazakAllahu Khairan!',
        ].join('\n')
      : [
          `Assalamu Alaikum, ${name}!`,
          '',
          'Your pre-booking for the upcoming AL-HUDA Souvenir has been successfully registered. However, we have not yet received your payment.',
          '',
          `Booking ID: ${bookingId}`,
          '',
          'Kindly complete your payment to finalise your booking.',
          '',
          'Thank you for your interest and support!',
          '',
          'JazakAllahu Khairan!',
        ].join('\n');
    const msg = encodeURIComponent(messageBody);
    return `https://wa.me/${full}?text=${msg}`;
  };

  return (
    <div className="space-y-5">
      {/* Header & Top Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">
            Bookings Management
          </h1>
          <p className="text-sm text-[#64748B] mt-0.5 tabular-nums">
            Showing {filteredBookings.length} of {bookings.length} total
            bookings
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportBookingsToCsv(filteredBookings)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
          >
            <Download className="w-4 h-4 text-slate-500" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
          >
            <Printer className="w-4 h-4 text-slate-500" />
            <span>Print List</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLabelsModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
          >
            <Tag className="w-4 h-4 text-slate-500" />
            <span>Postal Labels ({postalLabelsList.length})</span>
          </button>

          <button
            type="button"
            onClick={openCreateDrawer}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold transition-colors shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Create booking manually</span>
          </button>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 space-y-4 no-print">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by Booking ID, Name, Phone, Place, Adm/Enr No, Department, Class, or PIN..."
              className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-[#0D9488]"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowFilters((s) => !s)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-medium transition-colors ${
              showFilters
                ? 'bg-teal-50 border-teal-200 text-[#0F766E]'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Filter className="w-4 h-4" />
            <span>Filters</span>
          </button>
        </div>

        {showFilters && (
          <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Payment Status
              </label>
              <select
                value={paymentStatusFilter}
                onChange={(e) => setPaymentStatusFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm"
              >
                <option value="all">All Payment Statuses</option>
                <option value="pending">Pending</option>
                <option value="verified">Verified</option>
                <option value="paid">Paid</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Payment Method
              </label>
              <select
                value={paymentMethodFilter}
                onChange={(e) => setPaymentMethodFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm"
              >
                <option value="all">All Methods</option>
                <option value="online">Online</option>
                <option value="offline">Offline</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Delivery Type
              </label>
              <select
                value={deliveryMethodFilter}
                onChange={(e) => setDeliveryMethodFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm"
              >
                <option value="all">All Delivery Types</option>
                <option value="postal">Postal Delivery</option>
                <option value="pickup">Direct Pickup</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Delivery Status
              </label>
              <select
                value={deliveryStatusFilter}
                onChange={(e) => setDeliveryStatusFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm"
              >
                <option value="all">All Delivery Statuses</option>
                <option value="pending">Pending</option>
                <option value="dispatched">Dispatched</option>
                <option value="delivered">Delivered</option>
                <option value="collected">Collected</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Darul Huda Student
              </label>
              <select
                value={studentFilter}
                onChange={(e) => {
                  const val = e.target.value as 'all' | 'yes' | 'no' | 'unknown';
                  setStudentFilter(val);
                  if (val === 'no') {
                    setSelectedCampusIds([]);
                    setSelectedDepartmentIds([]);
                    setSelectedClassIds([]);
                  }
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm"
              >
                <option value="all">All</option>
                <option value="yes">Yes (Darul Huda Student)</option>
                <option value="no">No</option>
                <option value="unknown">Not specified</option>
              </select>
            </div>

            <div ref={campusFilterRef} className="relative">
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Campus
              </label>
              <button
                type="button"
                disabled={studentFilter === 'no'}
                onClick={() => setCampusDropdownOpen((o) => !o)}
                className={`w-full px-3 py-2 rounded-lg border text-left text-sm flex items-center justify-between gap-2 ${
                  studentFilter === 'no'
                    ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                }`}
              >
                <span className="truncate">
                  {studentFilter === 'no'
                    ? 'Disabled (Student = No)'
                    : selectedCampusIds.length === 0
                      ? 'All Campuses'
                      : `${selectedCampusIds.length} campus(es) selected`}
                </span>
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              {campusDropdownOpen && studentFilter !== 'no' && (
                <div className="absolute z-40 mt-1.5 w-full min-w-[260px] rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
                  <div className="p-2 border-b border-slate-200 bg-slate-50">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={campusFilterQuery}
                        onChange={(e) => setCampusFilterQuery(e.target.value)}
                        placeholder="Search campuses..."
                        className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:border-[#0D9488]"
                      />
                    </div>
                  </div>
                  <div className="max-h-60 overflow-y-auto py-1 divide-y divide-slate-100">
                    <button
                      type="button"
                      onClick={() => toggleCampusFilterId('__unknown__')}
                      className="w-full px-3 py-2 text-left text-xs flex items-center gap-2 hover:bg-slate-50 text-slate-700"
                    >
                      {selectedCampusIds.includes('__unknown__') ? (
                        <CheckSquare className="w-4 h-4 text-[#0D9488] shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <span className="italic">Unknown / deleted campus</span>
                    </button>
                    {filteredCampusOptions.map((c) => {
                      const checked = selectedCampusIds.includes(c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => toggleCampusFilterId(c.id)}
                          className="w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-slate-50 text-slate-800"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            {checked ? (
                              <CheckSquare className="w-4 h-4 text-[#0D9488] shrink-0" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-400 shrink-0" />
                            )}
                            <span className="truncate">{c.name}</span>
                          </span>
                          {!c.active && (
                            <span className="text-[10px] text-slate-400 shrink-0">
                              Inactive
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div ref={departmentFilterRef} className="relative">
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Department
              </label>
              <button
                type="button"
                disabled={studentFilter === 'no'}
                onClick={() => setDepartmentDropdownOpen((o) => !o)}
                className={`w-full px-3 py-2 rounded-lg border text-left text-sm flex items-center justify-between gap-2 ${
                  studentFilter === 'no'
                    ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                }`}
              >
                <span className="truncate">
                  {studentFilter === 'no'
                    ? 'Disabled (Student = No)'
                    : selectedDepartmentIds.length === 0
                      ? 'All Departments'
                      : `${selectedDepartmentIds.length} department(s) selected`}
                </span>
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              {departmentDropdownOpen && studentFilter !== 'no' && (
                <div className="absolute z-40 mt-1.5 w-full min-w-[260px] rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
                  <div className="p-2 border-b border-slate-200 bg-slate-50">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={departmentFilterQuery}
                        onChange={(e) =>
                          setDepartmentFilterQuery(e.target.value)
                        }
                        placeholder="Search departments..."
                        className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:border-[#0D9488]"
                      />
                    </div>
                  </div>
                  <div className="max-h-60 overflow-y-auto py-1 divide-y divide-slate-100">
                    <button
                      type="button"
                      onClick={() => toggleDepartmentFilterId('__unknown__')}
                      className="w-full px-3 py-2 text-left text-xs flex items-center gap-2 hover:bg-slate-50 text-slate-700"
                    >
                      {selectedDepartmentIds.includes('__unknown__') ? (
                        <CheckSquare className="w-4 h-4 text-[#0D9488] shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <span className="italic">
                        Unknown / deleted department
                      </span>
                    </button>
                    {filteredDepartmentOptions.map((dept) => {
                      const checked = selectedDepartmentIds.includes(dept.id);
                      return (
                        <button
                          key={dept.id}
                          type="button"
                          onClick={() => toggleDepartmentFilterId(dept.id)}
                          className="w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-slate-50 text-slate-800"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            {checked ? (
                              <CheckSquare className="w-4 h-4 text-[#0D9488] shrink-0" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-400 shrink-0" />
                            )}
                            <span className="truncate">{dept.name}</span>
                          </span>
                          {!dept.active && (
                            <span className="text-[10px] text-slate-400 shrink-0">
                              Inactive
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div ref={classFilterRef} className="relative">
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Class
              </label>
              <button
                type="button"
                disabled={studentFilter === 'no'}
                onClick={() => setClassDropdownOpen((o) => !o)}
                className={`w-full px-3 py-2 rounded-lg border text-left text-sm flex items-center justify-between gap-2 ${
                  studentFilter === 'no'
                    ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                }`}
              >
                <span className="truncate">
                  {studentFilter === 'no'
                    ? 'Disabled (Student = No)'
                    : selectedClassIds.length === 0
                      ? 'All Classes'
                      : `${selectedClassIds.length} class(es) selected`}
                </span>
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              {classDropdownOpen && studentFilter !== 'no' && (
                <div className="absolute z-40 mt-1.5 w-full min-w-[260px] rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
                  <div className="p-2 border-b border-slate-200 bg-slate-50">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={classFilterQuery}
                        onChange={(e) => setClassFilterQuery(e.target.value)}
                        placeholder="Search classes..."
                        className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:border-[#0D9488]"
                      />
                    </div>
                  </div>
                  <div className="max-h-60 overflow-y-auto py-1 divide-y divide-slate-100">
                    <button
                      type="button"
                      onClick={() => toggleClassFilterId('__unknown__')}
                      className="w-full px-3 py-2 text-left text-xs flex items-center gap-2 hover:bg-slate-50 text-slate-700"
                    >
                      {selectedClassIds.includes('__unknown__') ? (
                        <CheckSquare className="w-4 h-4 text-[#0D9488] shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <span className="italic">Unknown / deleted class</span>
                    </button>
                    {filteredClassOptions.map((cls) => {
                      const checked = selectedClassIds.includes(cls.id);
                      return (
                        <button
                          key={cls.id}
                          type="button"
                          onClick={() => toggleClassFilterId(cls.id)}
                          className="w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-slate-50 text-slate-800"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            {checked ? (
                              <CheckSquare className="w-4 h-4 text-[#0D9488] shrink-0" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-400 shrink-0" />
                            )}
                            <span className="truncate">{cls.name}</span>
                          </span>
                          {!cls.active && (
                            <span className="text-[10px] text-slate-400 shrink-0">
                              Inactive
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Place
              </label>
              <input
                type="text"
                value={placeFilter}
                onChange={(e) => setPlaceFilter(e.target.value)}
                placeholder="Filter by city/town"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                PIN Code
              </label>
              <input
                type="text"
                value={pinFilter}
                onChange={(e) => setPinFilter(e.target.value)}
                placeholder="e.g. 679325"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Date From
              </label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Date To
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                />
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-2.5 py-2 text-xs font-semibold text-[#0D9488] hover:bg-teal-50 rounded-lg shrink-0"
                >
                  Reset
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Active Filter Chips */}
        {activeFilterChips.length > 0 && (
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
            {activeFilterChips.map((chip) => (
              <span
                key={chip.key}
                className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-md bg-teal-50 border border-teal-200 text-xs font-medium text-[#0F766E]"
              >
                <span>{chip.label}</span>
                <button
                  type="button"
                  onClick={chip.onRemove}
                  aria-label={`Remove ${chip.label} filter`}
                  className="p-0.5 rounded hover:bg-teal-100 text-[#0F766E]"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-semibold text-slate-500 hover:text-[#DC2626] px-2 py-1"
            >
              Clear all
            </button>
          </div>
        )}
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="bg-teal-50 border border-teal-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 no-print">
          <span className="text-sm font-semibold text-[#0F766E] tabular-nums">
            {selectedIds.length} booking(s) selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkUpdate({ paymentStatus: 'verified' })}
              className="px-3 py-1.5 rounded-lg bg-white border border-teal-200 text-xs font-semibold text-[#16A34A] hover:bg-green-50"
            >
              Verify Payment
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkUpdate({ paymentStatus: 'paid' })}
              className="px-3 py-1.5 rounded-lg bg-white border border-teal-200 text-xs font-semibold text-[#16A34A] hover:bg-green-50"
            >
              Mark Paid
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() =>
                handleBulkUpdate({ deliveryStatus: 'dispatched' })
              }
              className="px-3 py-1.5 rounded-lg bg-white border border-teal-200 text-xs font-semibold text-[#2563EB] hover:bg-blue-50"
            >
              Mark Dispatched
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkUpdate({ deliveryStatus: 'delivered' })}
              className="px-3 py-1.5 rounded-lg bg-white border border-teal-200 text-xs font-semibold text-[#2563EB] hover:bg-blue-50"
            >
              Mark Delivered
            </button>
            <button
              type="button"
              onClick={() =>
                exportBookingsToCsv(
                  bookings.filter((b) => selectedIds.includes(b.id)),
                  'al-huda-selected.csv'
                )
              }
              className="px-3 py-1.5 rounded-lg bg-[#0D9488] text-xs font-semibold text-white hover:bg-[#0F766E]"
            >
              Export Selected
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => setBulkDeleteOpen(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-red-200 text-xs font-semibold text-[#DC2626] hover:bg-red-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Selected</span>
            </button>
          </div>
        </div>
      )}

      {/* Bookings Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-11 bg-slate-100 rounded-lg animate-pulse"
              />
            ))}
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-800">
              No matching bookings found
            </p>
            <p className="text-xs text-[#64748B]">
              Try adjusting your search query or filters, or add a booking
              manually.
            </p>
            <button
              type="button"
              onClick={openCreateDrawer}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0D9488] text-white text-xs font-semibold hover:bg-[#0F766E]"
            >
              <Plus className="w-4 h-4" />
              <span>Create booking manually</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs font-semibold text-[#64748B] border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 w-10 no-print">
                    <button
                      type="button"
                      onClick={toggleSelectAll}
                      aria-label="Select all bookings"
                      className="text-slate-500 hover:text-[#0D9488]"
                    >
                      {allSelected ? (
                        <CheckSquare className="w-4 h-4 text-[#0D9488]" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                  </th>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Place</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Campus</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Class</th>
                  <th className="px-4 py-3">Adm. / Enr. No.</th>
                  <th className="px-4 py-3 text-right">Copies</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Delivery</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right no-print">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBookings.map((b) => {
                  const isSelected = selectedIds.includes(b.id);
                  return (
                    <tr
                      key={b.id}
                      onClick={() => openEditDrawer(b)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-teal-50/50 hover:bg-teal-50'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <td
                        className="px-4 py-3 no-print"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSelectRow(b.id);
                        }}
                      >
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4 text-[#0D9488]" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400" />
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono-num text-xs font-semibold text-[#0F766E] whitespace-nowrap">
                        {b.bookingId}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                        {b.fullName}
                      </td>
                      <td className="px-4 py-3 text-slate-600 tabular-nums whitespace-nowrap">
                        {b.phone}
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                        {b.place} ({b.pinCode})
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {b.isDarulHudaStudent === true ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md border text-xs font-semibold bg-teal-50 border-teal-200 text-[#0F766E]">
                            Yes
                          </span>
                        ) : b.isDarulHudaStudent === false ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md border text-xs font-semibold bg-slate-100 border-slate-200 text-slate-600">
                            No
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">
                            Not specified
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap max-w-[180px] truncate">
                        {b.isDarulHudaStudent === true
                          ? b.campusName || 'Unknown'
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap max-w-[160px] truncate">
                        {b.isDarulHudaStudent === true
                          ? b.departmentName || '—'
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap max-w-[150px] truncate">
                        {b.isDarulHudaStudent === true
                          ? b.className || '—'
                          : '—'}
                      </td>
                      <td className="px-4 py-3 font-mono-num text-xs text-slate-700 whitespace-nowrap">
                        {b.isDarulHudaStudent === true
                          ? b.admissionNumber || '—'
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-medium">
                        {b.copies}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold text-slate-900">
                        {formatCurrency(b.totalAmount)}
                      </td>
                      <td className="px-4 py-3 capitalize text-slate-600 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span>{b.paymentMethod}</span>
                          {(b.paymentGateway === 'razorpay' || b.razorpayPaymentId) && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-[10px] font-semibold text-indigo-700 normal-case">
                              Razorpay
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 capitalize text-slate-600 whitespace-nowrap">
                        {b.deliveryMethod}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <StatusText status={b.paymentStatus} />
                          <StatusText status={b.deliveryStatus} />
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                        {formatDateTime(b.createdAt)}
                      </td>
                      <td
                        className="px-4 py-3 text-right whitespace-nowrap no-print"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(b)}
                          aria-label={`Delete booking ${b.bookingId}`}
                          title="Delete booking"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-[#DC2626] hover:bg-red-50 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Side Drawer: Edit or Create Booking */}
      {drawerMode && formState && (
        <div className="fixed inset-0 z-50 flex justify-end no-print">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setDrawerMode(null)}
          />
          <div className="relative z-10 w-full max-w-xl bg-white h-full shadow-2xl flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {drawerMode === 'edit'
                    ? `Edit Booking ${formState.bookingId}`
                    : 'Create Booking Manually'}
                </h2>
                <p className="text-xs text-slate-500">
                  {drawerMode === 'edit'
                    ? 'Modify any booking field, status, or internal note'
                    : 'Add an offline or manual order directly to Firestore'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerMode(null)}
                aria-label="Close drawer"
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Contact Actions when editing */}
            {drawerMode === 'edit' && (
              <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-2">
                <a
                  href={`tel:${formState.phone}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:border-teal-300"
                >
                  <Phone className="w-3.5 h-3.5 text-[#0D9488]" />
                  <span>Call {formState.phone}</span>
                </a>
                <a
                  href={formatWaHref(
                    formState.phone,
                    formState.bookingId,
                    formState.fullName,
                    formState.paymentStatus
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#16A34A] hover:bg-green-700 text-xs font-semibold text-white"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp Customer</span>
                </a>
              </div>
            )}

            <form
              onSubmit={handleSaveDrawer}
              className="flex-1 overflow-y-auto p-6 space-y-5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Booking ID {drawerMode === 'create' && '(Optional auto-ID)'}
                  </label>
                  <input
                    type="text"
                    value={formState.bookingId}
                    onChange={(e) =>
                      updateFormField('bookingId', e.target.value)
                    }
                    placeholder="Auto-generated if blank"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono-num text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.fullName}
                    onChange={(e) =>
                      updateFormField('fullName', e.target.value)
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Phone *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.phone}
                    onChange={(e) => updateFormField('phone', e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Phone 2
                  </label>
                  <input
                    type="text"
                    value={formState.phone2}
                    onChange={(e) => updateFormField('phone2', e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                  />
                </div>

                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-semibold text-slate-600">
                      Email (Confirmation)
                    </label>
                    {drawerMode === 'edit' && formState.confirmationEmailSent && (
                      <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                        Confirmation email sent
                      </span>
                    )}
                  </div>
                  <input
                    type="email"
                    value={formState.email}
                    onChange={(e) => updateFormField('email', e.target.value)}
                    placeholder="subscriber@example.com"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Place *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.place}
                    onChange={(e) => updateFormField('place', e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Post Office *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.postOffice}
                    onChange={(e) =>
                      updateFormField('postOffice', e.target.value)
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    PIN Code (6 digits) *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={formState.pinCode}
                    onChange={(e) => updateFormField('pinCode', e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Copies *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={formState.copies}
                    onChange={(e) =>
                      updateFormField('copies', Number(e.target.value), true)
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Address *
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={formState.address}
                    onChange={(e) => updateFormField('address', e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>

                {/* Darul Huda Student, Campus, Admission Number & Class */}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Darul Huda Student
                  </label>
                  <select
                    value={
                      formState.isDarulHudaStudent === true
                        ? 'yes'
                        : formState.isDarulHudaStudent === false
                          ? 'no'
                          : 'unknown'
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormState((prev) => {
                        if (!prev) return prev;
                        if (val === 'yes') {
                          return { ...prev, isDarulHudaStudent: true };
                        }
                        return {
                          ...prev,
                          isDarulHudaStudent: val === 'no' ? false : null,
                          campusId: null,
                          campusName: null,
                          admissionNumber: '',
                          departmentId: null,
                          departmentName: null,
                          classId: null,
                          className: null,
                        };
                      });
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    <option value="unknown">Not specified</option>
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Campus
                  </label>
                  {formState.isDarulHudaStudent === true ? (
                    <SearchableCampusSelect
                      variant="admin"
                      campuses={campuses}
                      value={formState.campusId}
                      fallbackName={formState.campusName}
                      allowClear
                      placeholder="Select campus..."
                      onChange={(campus) =>
                        setFormState((prev) => {
                          if (!prev) return prev;
                          const nextCampusId = campus ? campus.id : null;
                          const currentDept = prev.departmentId
                            ? departments.find((d) => d.id === prev.departmentId)
                            : null;
                          const keepDept =
                            !nextCampusId ||
                            (currentDept &&
                              currentDept.campusIds.includes(nextCampusId));
                          const currentClass = prev.classId
                            ? classes.find((c) => c.id === prev.classId)
                            : null;
                          const keepClass =
                            !nextCampusId ||
                            (currentClass &&
                              currentClass.campusIds.includes(nextCampusId));
                          return {
                            ...prev,
                            campusId: nextCampusId,
                            campusName: campus ? campus.name : null,
                            departmentId: keepDept ? prev.departmentId : null,
                            departmentName: keepDept ? prev.departmentName : null,
                            classId: keepClass ? prev.classId : null,
                            className: keepClass ? prev.className : null,
                          };
                        })
                      }
                    />
                  ) : (
                    <div className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-400">
                      {formState.isDarulHudaStudent === false
                        ? 'Not a Darul Huda student'
                        : 'Select "Yes" to assign a campus'}
                    </div>
                  )}
                </div>

                {formState.isDarulHudaStudent === true && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {drawerCampusHasDepartments
                          ? 'Enrollment Number'
                          : 'Admission Number'}
                      </label>
                      <input
                        type="text"
                        maxLength={60}
                        value={formState.admissionNumber}
                        onChange={(e) =>
                          updateFormField('admissionNumber', e.target.value)
                        }
                        placeholder="e.g. 12345"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Department
                      </label>
                      <SearchableDepartmentSelect
                        variant="admin"
                        departments={availableDrawerDepartments}
                        value={formState.departmentId}
                        fallbackName={formState.departmentName}
                        allowClear
                        placeholder="Select department..."
                        emptyText={
                          formState.campusId
                            ? 'No departments assigned to this campus'
                            : 'No departments available'
                        }
                        onChange={(dept) =>
                          setFormState((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  departmentId: dept ? dept.id : null,
                                  departmentName: dept ? dept.name : null,
                                }
                              : prev
                          )
                        }
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Class
                      </label>
                      <SearchableClassSelect
                        variant="admin"
                        classes={availableDrawerClasses}
                        value={formState.classId}
                        fallbackName={formState.className}
                        allowClear
                        placeholder="Select class..."
                        emptyText={
                          formState.campusId
                            ? 'No classes assigned to this campus'
                            : 'No classes available'
                        }
                        onChange={(cls) =>
                          setFormState((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  classId: cls ? cls.id : null,
                                  className: cls ? cls.name : null,
                                }
                              : prev
                          )
                        }
                      />
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Price Per Copy (Rs)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={formState.pricePerCopy}
                    onChange={(e) =>
                      updateFormField(
                        'pricePerCopy',
                        Number(e.target.value),
                        true
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Delivery Charge (Rs)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={formState.deliveryCharge}
                    onChange={(e) =>
                      updateFormField(
                        'deliveryCharge',
                        Number(e.target.value),
                        true
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Payment Method
                  </label>
                  <select
                    value={formState.paymentMethod}
                    onChange={(e) =>
                      updateFormField(
                        'paymentMethod',
                        e.target.value as PaymentMethod
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    <option value="online">Online</option>
                    <option value="offline">Offline</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Delivery Method
                  </label>
                  <select
                    value={formState.deliveryMethod}
                    onChange={(e) =>
                      updateFormField(
                        'deliveryMethod',
                        e.target.value as DeliveryMethod,
                        true
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    <option value="postal">Postal Delivery</option>
                    <option value="pickup">Direct Pickup</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Payment Status
                  </label>
                  <select
                    value={formState.paymentStatus}
                    onChange={(e) =>
                      updateFormField(
                        'paymentStatus',
                        e.target.value as PaymentStatus
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    <option value="pending">Pending</option>
                    <option value="verified">Verified</option>
                    <option value="paid">Paid</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Delivery Status
                  </label>
                  <select
                    value={formState.deliveryStatus}
                    onChange={(e) =>
                      updateFormField(
                        'deliveryStatus',
                        e.target.value as DeliveryStatus
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    <option value="pending">Pending</option>
                    <option value="dispatched">Dispatched</option>
                    <option value="delivered">Delivered</option>
                    <option value="collected">Collected</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Total Amount (Rs)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={formState.totalAmount}
                    onChange={(e) =>
                      updateFormField('totalAmount', Number(e.target.value))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-bold text-[#0F766E] tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    UTR / Transaction ID
                  </label>
                  <input
                    type="text"
                    value={formState.utr}
                    onChange={(e) => updateFormField('utr', e.target.value)}
                    placeholder="Optional UTR / UPI ref"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Payment Gateway
                  </label>
                  <select
                    value={formState.paymentGateway}
                    onChange={(e) =>
                      updateFormField(
                        'paymentGateway',
                        e.target.value as PaymentGateway
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    <option value="upi_qr">UPI QR / Manual</option>
                    <option value="razorpay">Razorpay Checkout</option>
                    <option value="offline">Offline / Office</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Razorpay Order ID
                  </label>
                  <input
                    type="text"
                    value={formState.razorpayOrderId}
                    onChange={(e) =>
                      updateFormField('razorpayOrderId', e.target.value)
                    }
                    placeholder="order_..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                </div>

                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-semibold text-slate-600">
                      Razorpay Payment ID
                    </label>
                    {drawerMode === 'edit' &&
                      activeDocId &&
                      formState.razorpayPaymentId.trim() && (
                        <button
                          type="button"
                          onClick={() => void handleVerifyRazorpayPayment()}
                          disabled={checkingRazorpay}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-50 border border-indigo-200 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-60"
                        >
                          {checkingRazorpay ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <ShieldCheck className="w-3 h-3" />
                          )}
                          <span>Verify with Razorpay</span>
                        </button>
                      )}
                  </div>
                  <input
                    type="text"
                    value={formState.razorpayPaymentId}
                    onChange={(e) =>
                      updateFormField('razorpayPaymentId', e.target.value)
                    }
                    placeholder="pay_..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono-num"
                  />
                  {razorpayLiveResult && (
                    <div
                      className={`mt-2 rounded-lg border px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2 ${
                        razorpayLiveResult.captured
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-amber-50 border-amber-200 text-amber-800'
                      }`}
                    >
                      <span className="font-semibold">
                        Live Status: {razorpayLiveResult.status.toUpperCase()} ·{' '}
                        {razorpayLiveResult.currency}{' '}
                        {razorpayLiveResult.amount} ({razorpayLiveResult.method})
                      </span>
                      <span className="font-mono-num text-[11px]">
                        UTR: {razorpayLiveResult.utr || 'N/A'}
                      </span>
                    </div>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Internal Notes
                  </label>
                  <textarea
                    rows={3}
                    value={formState.notes}
                    onChange={(e) => updateFormField('notes', e.target.value)}
                    placeholder="Verification notes, courier tracking ID, receipt remarks..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
                {drawerMode === 'edit' && activeDocId ? (
                  <button
                    type="button"
                    onClick={() => {
                      const found = bookings.find((b) => b.id === activeDocId);
                      if (found) setDeleteTarget(found);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-[#DC2626] hover:bg-red-50 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Delete</span>
                  </button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDrawerMode(null)}
                    className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-sm font-semibold"
                  >
                    {saving ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    <span>
                      {drawerMode === 'edit' ? 'Save Changes' : 'Create Booking'}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Postal Address Labels Modal */}
      {showLabelsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between no-print">
              <div>
                <h2 className="text-lg font-bold text-[#0F172A]">
                  Postal Delivery Address Labels
                </h2>
                <p className="text-xs text-[#64748B]">
                  {postalLabelsList.length} postal label(s) ready to print
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0D9488] text-white text-xs font-semibold hover:bg-[#0F766E]"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Labels</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowLabelsModal(false)}
                  className="p-2 rounded-lg text-slate-400 hover:text-slate-700"
                  aria-label="Close labels view"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-4">
              {postalLabelsList.length === 0 ? (
                <p className="col-span-2 text-center text-sm text-slate-500 py-8">
                  No postal delivery bookings found in the current view.
                </p>
              ) : (
                postalLabelsList.map((b) => (
                  <div
                    key={b.id}
                    className="border-2 border-dashed border-slate-300 rounded-xl p-4 space-y-1.5 text-sm break-inside-avoid"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500 border-b border-slate-200 pb-1.5">
                      <span className="font-mono-num font-bold text-slate-900">
                        TO · {b.bookingId}
                      </span>
                      <span className="font-semibold">
                        Copies: {b.copies}
                      </span>
                    </div>
                    <div className="font-bold text-slate-900 pt-1">
                      {b.fullName}
                    </div>
                    <div className="text-slate-700 leading-snug">
                      {b.address}
                    </div>
                    <div className="text-slate-700">
                      {b.place}, {b.postOffice} PO
                    </div>
                    <div className="font-bold text-slate-900 tabular-nums">
                      PIN: {b.pinCode}
                    </div>
                    <div className="text-xs text-slate-600 tabular-nums pt-1">
                      Mob: {b.phone}
                      {b.phone2 ? ` / ${b.phone2}` : ''}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Booking"
        description={`Are you sure you want to permanently delete booking ${deleteTarget?.bookingId} (${deleteTarget?.fullName})? This cannot be undone.`}
        confirmLabel="Delete Booking"
        variant="danger"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* Confirm Bulk Delete */}
      <ConfirmDialog
        open={bulkDeleteOpen}
        title={`Delete ${selectedIds.length} selected booking(s)?`}
        description="This will permanently remove all selected bookings from Firestore. This action cannot be undone."
        confirmLabel="Delete Selected"
        variant="danger"
        loading={bulkBusy}
        onConfirm={handleBulkDeleteConfirm}
        onCancel={() => setBulkDeleteOpen(false)}
      />
    </div>
  );
};
