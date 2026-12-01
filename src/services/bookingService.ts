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
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { Booking, BookingInput } from '../types';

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
    paymentStatus: isPublicCreate
      ? 'pending'
      : input.paymentStatus || 'pending',
    deliveryStatus: isPublicCreate
      ? 'pending'
      : input.deliveryStatus || 'pending',
    notes: isPublicCreate ? '' : (input.notes || '').trim().slice(0, 1000),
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

export async function createBooking(
  input: BookingInput,
  isPublicCreate = true
): Promise<{ id: string; bookingId: string }> {
  const counterRef = doc(db, 'counters', 'bookings');
  try {
    const result = await runTransaction(db, async (tx) => {
      const counterSnap = await tx.get(counterRef);
      const currentNum = counterSnap.exists()
        ? Number(counterSnap.data().lastNumber || 0)
        : 0;
      const nextNum = currentNum + 1;
      const generatedId =
        input.bookingId && !isPublicCreate
          ? input.bookingId.trim().toUpperCase()
          : formatBookingId(nextNum);

      const bookingRef = doc(collection(db, 'bookings'));
      const payload = buildBookingPayload(input, generatedId, isPublicCreate);

      if (counterSnap.exists()) {
        tx.update(counterRef, { lastNumber: nextNum });
      } else {
        tx.set(counterRef, { lastNumber: nextNum });
      }
      tx.set(bookingRef, payload);

      return { id: bookingRef.id, bookingId: generatedId };
    });

    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'bookings');
  }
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
    const cleanUpdates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.bookingId !== undefined)
      cleanUpdates.bookingId = updates.bookingId.trim().toUpperCase().slice(0, 40);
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
      cleanUpdates.copies = Math.max(1, Math.min(1000, Math.round(Number(updates.copies))));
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
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function bulkUpdateBookings(
  docIds: string[],
  updates: Partial<Pick<Booking, 'paymentStatus' | 'deliveryStatus'>>
): Promise<void> {
  if (docIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const id of docIds) {
      batch.update(doc(db, 'bookings', id), {
        ...updates,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'bookings/bulk');
  }
}

export async function bulkDeleteBookings(docIds: string[]): Promise<void> {
  if (docIds.length === 0) return;
  const BATCH_LIMIT = 450;
  try {
    for (let i = 0; i < docIds.length; i += BATCH_LIMIT) {
      const chunk = docIds.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.delete(doc(db, 'bookings', id));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'bookings/bulk-delete');
  }
}

export async function deleteBooking(docId: string): Promise<void> {
  const path = `bookings/${docId}`;
  try {
    await deleteDoc(doc(db, 'bookings', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
