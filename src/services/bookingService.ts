import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  Booking,
  BookingInput,
  BookingStatusRecord,
  StudentOrderRef,
} from '../types';
import { buildStudentDocId, normalizeEnrollmentNumber } from './studentService';
import { triggerPaymentConfirmationEmail } from './mailClientService';

const YEAR = new Date().getFullYear();

export function formatBookingId(num: number): string {
  return `ALH-${YEAR}-${String(num).padStart(4, '0')}`;
}

export async function getNextBookingPreviewId(): Promise<string> {
  try {
    const snap = await getDoc(doc(db, 'counters', 'bookings'));
    const last = snap.exists() ? Number(snap.data().lastNumber || 0) : 0;
    return formatBookingId(last + 1);
  } catch {
    return formatBookingId(1);
  }
}

function buildBookingPayload(
  input: BookingInput,
  bookingId: string,
  isPublicCreate: boolean
): Record<string, unknown> {
  const hasRazorpayProof =
    input.paymentGateway === 'razorpay' &&
    Boolean(input.razorpayOrderId?.trim()) &&
    Boolean(input.razorpayPaymentId?.trim());

  const allowPublicPaid =
    input.paymentStatus === 'paid' &&
    input.paymentMethod === 'online' &&
    ((input.isDarulHudaStudent === true && Boolean(input.campusId)) ||
      hasRazorpayProof);

  const resolvedPaymentStatus = isPublicCreate
    ? allowPublicPaid
      ? 'paid'
      : 'pending'
    : input.paymentStatus || 'pending';

  const resolvedGateway =
    input.paymentGateway ||
    (input.paymentMethod === 'offline' ? 'offline' : 'upi_qr');

  return {
    bookingId: bookingId.trim().toUpperCase().slice(0, 40),
    fullName: input.fullName.trim().slice(0, 120),
    place: input.place.trim().slice(0, 120),
    phone: input.phone.trim().slice(0, 20),
    phone2: (input.phone2 || '').trim().slice(0, 20),
    address: input.address.trim().slice(0, 500),
    postOffice: input.postOffice.trim().slice(0, 120),
    pinCode: input.pinCode.trim().slice(0, 6),
    copies: Math.max(1, Math.min(1000, Math.round(Number(input.copies) || 1))),
    pricePerCopy: Math.max(0, Number(input.pricePerCopy) || 0),
    regularPrice: Math.max(0, Number(input.regularPrice) || 0),
    deliveryMethod: input.deliveryMethod === 'postal' ? 'postal' : 'pickup',
    deliveryCharge: Math.max(0, Number(input.deliveryCharge) || 0),
    paymentMethod: input.paymentMethod === 'online' ? 'online' : 'offline',
    totalAmount: Math.max(0, Number(input.totalAmount) || 0),
    paymentStatus: resolvedPaymentStatus,
    deliveryStatus: isPublicCreate
      ? 'pending'
      : input.deliveryStatus || 'pending',
    notes: isPublicCreate ? '' : (input.notes || '').trim().slice(0, 1000),
    email: input.email ? input.email.trim().slice(0, 200) : null,
    utr: input.utr ? input.utr.trim().slice(0, 100) : null,
    razorpayOrderId: input.razorpayOrderId
      ? input.razorpayOrderId.trim().slice(0, 100)
      : null,
    razorpayPaymentId: input.razorpayPaymentId
      ? input.razorpayPaymentId.trim().slice(0, 100)
      : null,
    paymentGateway: resolvedGateway,
    confirmationEmailSent: false,
    confirmationEmailSentAt: null,
    isDarulHudaStudent:
      typeof input.isDarulHudaStudent === 'boolean'
        ? input.isDarulHudaStudent
        : null,
    campusId:
      input.isDarulHudaStudent && input.campusId
        ? input.campusId.trim().slice(0, 128)
        : null,
    campusName:
      input.isDarulHudaStudent && input.campusName
        ? input.campusName.trim().slice(0, 200)
        : null,
    admissionNumber:
      input.isDarulHudaStudent && input.admissionNumber
        ? input.admissionNumber.trim().slice(0, 50)
        : null,
    departmentId:
      input.isDarulHudaStudent && input.departmentId
        ? input.departmentId.trim().slice(0, 128)
        : null,
    departmentName:
      input.isDarulHudaStudent && input.departmentName
        ? input.departmentName.trim().slice(0, 200)
        : null,
    classId:
      input.isDarulHudaStudent && input.classId
        ? input.classId.trim().slice(0, 128)
        : null,
    className:
      input.isDarulHudaStudent && input.className
        ? input.className.trim().slice(0, 200)
        : null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildBookingStatusPayload(
  source: {
    bookingId: string;
    campusId?: string | null;
    campusName?: string | null;
    fullName: string;
    admissionNumber?: string | null;
    departmentName?: string | null;
    copies: number;
    deliveryMethod: 'postal' | 'pickup';
    paymentMethod: 'online' | 'offline';
    totalAmount: number;
    paymentStatus: Booking['paymentStatus'];
    deliveryStatus: Booking['deliveryStatus'];
    razorpayPaymentId?: string | null;
    paymentGateway?: Booking['paymentGateway'];
  },
  createdAtValue: unknown
): Record<string, unknown> {
  return {
    bookingId: source.bookingId.trim().toUpperCase().slice(0, 40),
    campusId: source.campusId ? source.campusId.trim().slice(0, 128) : null,
    campusName: source.campusName
      ? source.campusName.trim().slice(0, 200)
      : null,
    studentName: source.fullName.trim().slice(0, 120),
    enrollmentNumber: source.admissionNumber
      ? source.admissionNumber.trim().slice(0, 50)
      : null,
    departmentName: source.departmentName
      ? source.departmentName.trim().slice(0, 200)
      : null,
    copies: Math.max(1, Math.min(1000, Math.round(Number(source.copies) || 1))),
    deliveryMethod: source.deliveryMethod === 'postal' ? 'postal' : 'pickup',
    paymentMethod: source.paymentMethod === 'online' ? 'online' : 'offline',
    totalAmount: Math.max(0, Number(source.totalAmount) || 0),
    paymentStatus: source.paymentStatus,
    deliveryStatus: source.deliveryStatus,
    razorpayPaymentId: source.razorpayPaymentId
      ? source.razorpayPaymentId.trim().slice(0, 100)
      : null,
    paymentGateway: source.paymentGateway ?? null,
    createdAt: createdAtValue,
    updatedAt: serverTimestamp(),
  };
}

async function syncPublicStatusForBooking(booking: Booking): Promise<void> {
  const cleanId = booking.bookingId?.trim().toUpperCase();
  if (!cleanId) return;

  try {
    const statusRef = doc(db, 'bookingStatuses', cleanId);
    const statusSnap = await getDoc(statusRef);
    const createdAtVal = statusSnap.exists()
      ? statusSnap.data().createdAt
      : serverTimestamp();

    await setDoc(
      statusRef,
      buildBookingStatusPayload(
        {
          bookingId: cleanId,
          campusId: booking.isDarulHudaStudent ? booking.campusId ?? null : null,
          campusName: booking.isDarulHudaStudent
            ? booking.campusName ?? null
            : null,
          fullName: booking.fullName,
          admissionNumber: booking.isDarulHudaStudent
            ? booking.admissionNumber ?? null
            : null,
          departmentName: booking.isDarulHudaStudent
            ? booking.departmentName ?? null
            : null,
          copies: booking.copies,
          deliveryMethod: booking.deliveryMethod,
          paymentMethod: booking.paymentMethod,
          totalAmount: booking.totalAmount,
          paymentStatus: booking.paymentStatus,
          deliveryStatus: booking.deliveryStatus,
          razorpayPaymentId: booking.razorpayPaymentId ?? null,
          paymentGateway: booking.paymentGateway ?? null,
        },
        createdAtVal
      )
    );

    if (
      booking.isDarulHudaStudent &&
      booking.campusId &&
      booking.admissionNumber
    ) {
      const sDocId = buildStudentDocId(
        booking.campusId,
        booking.admissionNumber
      );
      const sOrderRef = doc(db, 'studentOrderRefs', sDocId);
      const sOrderSnap = await getDoc(sOrderRef);
      const existingIds: string[] = sOrderSnap.exists()
        ? Array.isArray(sOrderSnap.data().bookingIds)
          ? (sOrderSnap.data().bookingIds as string[])
          : []
        : [];
      if (!existingIds.includes(cleanId)) {
        const nextIds = [...existingIds, cleanId].slice(-50);
        await setDoc(sOrderRef, {
          campusId: booking.campusId.trim().slice(0, 128),
          latestBookingId: cleanId,
          bookingIds: nextIds,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    console.warn('Could not sync public booking status:', err);
  }
}

export async function createBooking(
  input: BookingInput,
  isPublicCreate = true
): Promise<{ id: string; bookingId: string }> {
  const counterRef = doc(db, 'counters', 'bookings');
  const cleanCampusId =
    input.isDarulHudaStudent && input.campusId
      ? input.campusId.trim().slice(0, 128)
      : '';
  const cleanAdmission =
    input.isDarulHudaStudent && input.admissionNumber
      ? normalizeEnrollmentNumber(input.admissionNumber).slice(0, 50)
      : '';
  const studentDocId =
    cleanCampusId && cleanAdmission
      ? buildStudentDocId(cleanCampusId, cleanAdmission)
      : '';

  try {
    const result = await runTransaction(db, async (tx) => {
      const counterSnap = await tx.get(counterRef);
      let studentExists = false;
      let studentOrderSnap: Awaited<ReturnType<typeof tx.get>> | null = null;
      const studentOrderRef = studentDocId
        ? doc(db, 'studentOrderRefs', studentDocId)
        : null;

      if (studentDocId && studentOrderRef) {
        const studentSnap = await tx.get(doc(db, 'students', studentDocId));
        studentExists = studentSnap.exists();
        if (studentExists) {
          studentOrderSnap = await tx.get(studentOrderRef);
        }
      }

      const currentNum = counterSnap.exists()
        ? Number(counterSnap.data().lastNumber || 0)
        : 0;
      const nextNum = currentNum + 1;
      const generatedId = (
        input.bookingId && !isPublicCreate
          ? input.bookingId.trim().toUpperCase()
          : formatBookingId(nextNum)
      ).slice(0, 40);

      const bookingRef = doc(collection(db, 'bookings'));
      const payload = buildBookingPayload(input, generatedId, isPublicCreate);
      const statusRef = doc(db, 'bookingStatuses', generatedId);
      const statusPayload = buildBookingStatusPayload(
        {
          bookingId: generatedId,
          campusId: (payload.campusId as string | null) ?? null,
          campusName: (payload.campusName as string | null) ?? null,
          fullName: payload.fullName as string,
          admissionNumber: (payload.admissionNumber as string | null) ?? null,
          departmentName: (payload.departmentName as string | null) ?? null,
          copies: payload.copies as number,
          deliveryMethod: payload.deliveryMethod as 'postal' | 'pickup',
          paymentMethod: payload.paymentMethod as 'online' | 'offline',
          totalAmount: payload.totalAmount as number,
          paymentStatus: payload.paymentStatus as Booking['paymentStatus'],
          deliveryStatus: payload.deliveryStatus as Booking['deliveryStatus'],
          razorpayPaymentId:
            (payload.razorpayPaymentId as string | null) ?? null,
          paymentGateway:
            (payload.paymentGateway as Booking['paymentGateway']) ?? null,
        },
        serverTimestamp()
      );

      if (counterSnap.exists()) {
        tx.update(counterRef, { lastNumber: nextNum });
      } else {
        tx.set(counterRef, { lastNumber: nextNum });
      }
      tx.set(bookingRef, payload);
      tx.set(statusRef, statusPayload);

      if (studentExists && studentOrderRef && studentOrderSnap) {
        const existingIds: string[] = studentOrderSnap.exists()
          ? Array.isArray(
              (studentOrderSnap.data() as StudentOrderRef).bookingIds
            )
            ? (studentOrderSnap.data() as StudentOrderRef).bookingIds
            : []
          : [];
        if (existingIds.length === 0) {
          tx.set(studentOrderRef, {
            campusId: cleanCampusId,
            latestBookingId: generatedId,
            bookingIds: [generatedId],
            updatedAt: serverTimestamp(),
          });
        } else if (
          existingIds.length < 50 &&
          !existingIds.includes(generatedId)
        ) {
          const existingCampus =
            (studentOrderSnap.data() as StudentOrderRef).campusId ||
            cleanCampusId;
          tx.update(studentOrderRef, {
            campusId: existingCampus,
            latestBookingId: generatedId,
            bookingIds: [...existingIds, generatedId],
            updatedAt: serverTimestamp(),
          });
        }
      }

      return { id: bookingRef.id, bookingId: generatedId };
    });

    const hasRazorpayProof =
      input.paymentGateway === 'razorpay' &&
      Boolean(input.razorpayOrderId?.trim()) &&
      Boolean(input.razorpayPaymentId?.trim());

    const shouldSendImmediately =
      Boolean(input.email?.trim()) &&
      ((isPublicCreate &&
        input.paymentStatus === 'paid' &&
        input.paymentMethod === 'online' &&
        ((input.isDarulHudaStudent === true && Boolean(input.campusId)) ||
          hasRazorpayProof)) ||
        (!isPublicCreate &&
          (input.paymentStatus === 'verified' ||
            input.paymentStatus === 'paid')));

    if (shouldSendImmediately) {
      void triggerPaymentConfirmationEmail({
        bookingDocId: result.id,
        bookingId: result.bookingId,
        email: input.email!.trim(),
        utr: input.utr?.trim() || null,
      });
    }

    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'bookings');
  }
}

export function subscribeBookingStatus(
  bookingId: string,
  onData: (status: BookingStatusRecord | null) => void
): Unsubscribe {
  const cleanId = bookingId.trim().toUpperCase();
  if (!cleanId) {
    onData(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'bookingStatuses', cleanId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(snap.data() as BookingStatusRecord);
    },
    (error) => {
      console.warn('Booking status listener error:', error);
      onData(null);
    }
  );
}

export async function getStudentOrderIds(
  campusId: string,
  enrollmentNumber: string
): Promise<string[]> {
  const cleanCampus = String(campusId || '').trim();
  const normEnr = normalizeEnrollmentNumber(enrollmentNumber);
  if (!cleanCampus || !normEnr) return [];

  const sDocId = buildStudentDocId(cleanCampus, normEnr);
  try {
    const snap = await getDoc(doc(db, 'studentOrderRefs', sDocId));
    if (!snap.exists()) return [];
    const data = snap.data() as StudentOrderRef;
    return Array.isArray(data.bookingIds) ? data.bookingIds : [];
  } catch (err) {
    console.warn('Student order ref lookup failed:', err);
    return [];
  }
}

export function subscribeBookingStatusesByIds(
  bookingIds: string[],
  onData: (statuses: BookingStatusRecord[]) => void
): Unsubscribe {
  const uniqueIds = Array.from(
    new Set(
      bookingIds
        .map((id) => String(id || '').trim().toUpperCase())
        .filter(Boolean)
    )
  ).slice(-10);

  if (uniqueIds.length === 0) {
    onData([]);
    return () => {};
  }

  const map = new Map<string, BookingStatusRecord>();
  const emit = () => {
    const ordered = [...uniqueIds]
      .reverse()
      .map((id) => map.get(id))
      .filter((item): item is BookingStatusRecord => Boolean(item));
    onData(ordered);
  };

  const unsubs = uniqueIds.map((id) =>
    onSnapshot(
      doc(db, 'bookingStatuses', id),
      (snap) => {
        if (snap.exists()) {
          map.set(id, snap.data() as BookingStatusRecord);
        } else {
          map.delete(id);
        }
        emit();
      },
      (err) => {
        console.warn(`Status listener failed for ${id}:`, err);
      }
    )
  );

  return () => {
    for (const u of unsubs) u();
  };
}

export function subscribeBookings(
  onData: (bookings: Booking[]) => void
): Unsubscribe {
  const path = 'bookings';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Booking[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Booking, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function updateBooking(
  docId: string,
  updates: Partial<Omit<Booking, 'id' | 'createdAt'>>
): Promise<void> {
  const path = `bookings/${docId}`;
  try {
    const docRef = doc(db, 'bookings', docId);
    const existingSnap = await getDoc(docRef);
    const cleanUpdates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.bookingId !== undefined)
      cleanUpdates.bookingId = updates.bookingId
        .trim()
        .toUpperCase()
        .slice(0, 40);
    if (updates.fullName !== undefined)
      cleanUpdates.fullName = updates.fullName.trim().slice(0, 120);
    if (updates.place !== undefined)
      cleanUpdates.place = updates.place.trim().slice(0, 120);
    if (updates.phone !== undefined)
      cleanUpdates.phone = updates.phone.trim().slice(0, 20);
    if (updates.phone2 !== undefined)
      cleanUpdates.phone2 = updates.phone2.trim().slice(0, 20);
    if (updates.address !== undefined)
      cleanUpdates.address = updates.address.trim().slice(0, 500);
    if (updates.postOffice !== undefined)
      cleanUpdates.postOffice = updates.postOffice.trim().slice(0, 120);
    if (updates.pinCode !== undefined)
      cleanUpdates.pinCode = updates.pinCode.trim().slice(0, 6);
    if (updates.copies !== undefined)
      cleanUpdates.copies = Math.max(
        1,
        Math.min(1000, Math.round(Number(updates.copies)))
      );
    if (updates.pricePerCopy !== undefined)
      cleanUpdates.pricePerCopy = Math.max(0, Number(updates.pricePerCopy));
    if (updates.regularPrice !== undefined)
      cleanUpdates.regularPrice = Math.max(0, Number(updates.regularPrice));
    if (updates.deliveryMethod !== undefined)
      cleanUpdates.deliveryMethod = updates.deliveryMethod;
    if (updates.deliveryCharge !== undefined)
      cleanUpdates.deliveryCharge = Math.max(0, Number(updates.deliveryCharge));
    if (updates.paymentMethod !== undefined)
      cleanUpdates.paymentMethod = updates.paymentMethod;
    if (updates.totalAmount !== undefined)
      cleanUpdates.totalAmount = Math.max(0, Number(updates.totalAmount));
    if (updates.paymentStatus !== undefined)
      cleanUpdates.paymentStatus = updates.paymentStatus;
    if (updates.deliveryStatus !== undefined)
      cleanUpdates.deliveryStatus = updates.deliveryStatus;
    if (updates.notes !== undefined)
      cleanUpdates.notes = updates.notes.trim().slice(0, 1000);
    if (updates.email !== undefined)
      cleanUpdates.email = updates.email
        ? updates.email.trim().slice(0, 200)
        : null;
    if (updates.utr !== undefined)
      cleanUpdates.utr = updates.utr ? updates.utr.trim().slice(0, 100) : null;
    if (updates.razorpayOrderId !== undefined)
      cleanUpdates.razorpayOrderId = updates.razorpayOrderId
        ? updates.razorpayOrderId.trim().slice(0, 100)
        : null;
    if (updates.razorpayPaymentId !== undefined)
      cleanUpdates.razorpayPaymentId = updates.razorpayPaymentId
        ? updates.razorpayPaymentId.trim().slice(0, 100)
        : null;
    if (updates.paymentGateway !== undefined)
      cleanUpdates.paymentGateway = updates.paymentGateway || null;
    if (updates.isDarulHudaStudent !== undefined)
      cleanUpdates.isDarulHudaStudent = updates.isDarulHudaStudent;
    if (updates.campusId !== undefined)
      cleanUpdates.campusId = updates.campusId
        ? updates.campusId.trim().slice(0, 128)
        : null;
    if (updates.campusName !== undefined)
      cleanUpdates.campusName = updates.campusName
        ? updates.campusName.trim().slice(0, 200)
        : null;
    if (updates.admissionNumber !== undefined)
      cleanUpdates.admissionNumber = updates.admissionNumber
        ? updates.admissionNumber.trim().slice(0, 50)
        : null;
    if (updates.departmentId !== undefined)
      cleanUpdates.departmentId = updates.departmentId
        ? updates.departmentId.trim().slice(0, 128)
        : null;
    if (updates.departmentName !== undefined)
      cleanUpdates.departmentName = updates.departmentName
        ? updates.departmentName.trim().slice(0, 200)
        : null;
    if (updates.classId !== undefined)
      cleanUpdates.classId = updates.classId
        ? updates.classId.trim().slice(0, 128)
        : null;
    if (updates.className !== undefined)
      cleanUpdates.className = updates.className
        ? updates.className.trim().slice(0, 200)
        : null;

    await updateDoc(docRef, cleanUpdates);

    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as Omit<Booking, 'id'>;
      const merged: Booking = {
        id: docId,
        ...existingData,
        ...updates,
        bookingId:
          (cleanUpdates.bookingId as string | undefined) ||
          existingData.bookingId,
      };
      if (
        cleanUpdates.bookingId &&
        cleanUpdates.bookingId !== existingData.bookingId
      ) {
        try {
          await deleteDoc(doc(db, 'bookingStatuses', existingData.bookingId));
        } catch {
          // Ignore missing legacy status doc
        }
      }
      await syncPublicStatusForBooking(merged);

      if (
        (merged.paymentStatus === 'verified' ||
          merged.paymentStatus === 'paid') &&
        !existingData.confirmationEmailSent &&
        merged.email &&
        merged.email.trim()
      ) {
        void triggerPaymentConfirmationEmail({
          bookingDocId: docId,
          bookingId: merged.bookingId,
          email: merged.email.trim(),
          utr: merged.utr ? merged.utr.trim() : null,
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function bulkUpdateBookings(
  docIds: string[],
  updates: Partial<Pick<Booking, 'paymentStatus' | 'deliveryStatus'>>
): Promise<void> {
  if (docIds.length === 0) return;
  const BATCH_LIMIT = 450;
  try {
    const snapshots = await Promise.all(
      docIds.map((id) => getDoc(doc(db, 'bookings', id)))
    );

    for (let i = 0; i < docIds.length; i += BATCH_LIMIT) {
      const chunk = docIds.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.update(doc(db, 'bookings', id), {
          ...updates,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    await Promise.all(
      snapshots.map(async (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Omit<Booking, 'id'>;
        const merged: Booking = {
          id: snap.id,
          ...data,
          ...updates,
        };
        await syncPublicStatusForBooking(merged);
        if (
          (merged.paymentStatus === 'verified' ||
            merged.paymentStatus === 'paid') &&
          !data.confirmationEmailSent &&
          merged.email &&
          merged.email.trim()
        ) {
          void triggerPaymentConfirmationEmail({
            bookingDocId: snap.id,
            bookingId: merged.bookingId,
            email: merged.email.trim(),
            utr: merged.utr ? merged.utr.trim() : null,
          });
        }
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'bookings/bulk');
  }
}

export async function bulkDeleteBookings(docIds: string[]): Promise<void> {
  if (docIds.length === 0) return;
  const BATCH_LIMIT = 450;
  try {
    const snapshots = await Promise.all(
      docIds.map((id) => getDoc(doc(db, 'bookings', id)))
    );

    for (let i = 0; i < docIds.length; i += BATCH_LIMIT) {
      const chunk = docIds.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.delete(doc(db, 'bookings', id));
      }
      await batch.commit();
    }

    await Promise.all(
      snapshots.map(async (snap) => {
        if (!snap.exists()) return;
        const bId = (snap.data() as Booking).bookingId;
        if (!bId) return;
        try {
          await deleteDoc(doc(db, 'bookingStatuses', bId));
        } catch {
          // Ignore missing status doc
        }
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'bookings/bulk-delete');
  }
}

export async function deleteBooking(docId: string): Promise<void> {
  const path = `bookings/${docId}`;
  try {
    const snap = await getDoc(doc(db, 'bookings', docId));
    await deleteDoc(doc(db, 'bookings', docId));
    if (snap.exists()) {
      const bId = (snap.data() as Booking).bookingId;
      if (bId) {
        try {
          await deleteDoc(doc(db, 'bookingStatuses', bId));
        } catch {
          // Ignore missing status doc
        }
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
