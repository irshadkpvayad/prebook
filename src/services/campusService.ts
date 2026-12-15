import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { DEFAULT_SAMPLE_CAMPUSES } from '../config/defaults';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { Campus } from '../types';

const BATCH_LIMIT = 450;

export function isDhPgCampusName(name: string): boolean {
  const norm = String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  return (
    norm === 'dh pg campus' ||
    norm === 'dh pg' ||
    norm.includes('dh pg campus') ||
    norm.includes('darul huda pg campus') ||
    norm.includes('dhiu pg campus')
  );
}

function sortCampuses(items: Campus[]): Campus[] {
  return [...items].sort((a, b) => {
    const orderDiff = (a.order ?? 0) - (b.order ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return a.name.localeCompare(b.name);
  });
}

export function subscribeActiveCampuses(
  onData: (campuses: Campus[]) => void
): Unsubscribe {
  const q = query(collection(db, 'campuses'), where('active', '==', true));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Campus[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Campus, 'id'>),
      }));
      onData(sortCampuses(items));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'campuses');
    }
  );
}

export function subscribeAllCampuses(
  onData: (campuses: Campus[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'campuses'),
    (snapshot) => {
      const items: Campus[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Campus, 'id'>),
      }));
      onData(sortCampuses(items));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'campuses');
    }
  );
}

let campusSeedChecked = false;

/**
 * Seeds sample campuses once when the collection is completely empty and has
 * never been seeded before (tracked via counters/campuses_seed so deleted
 * campuses are never re-created on reload).
 */
export async function seedSampleCampusesIfEmpty(): Promise<void> {
  if (campusSeedChecked) return;
  campusSeedChecked = true;

  try {
    const seedRef = doc(db, 'counters', 'campuses_seed');
    const seedSnap = await getDoc(seedRef);
    if (seedSnap.exists()) return;

    const existingSnap = await getDocs(
      query(collection(db, 'campuses'), limit(1))
    );

    const batch = writeBatch(db);
    if (existingSnap.empty) {
      for (const sample of DEFAULT_SAMPLE_CAMPUSES) {
        const ref = doc(collection(db, 'campuses'));
        batch.set(ref, {
          name: sample.name,
          nameMl: sample.nameMl,
          active: sample.active,
          order: sample.order,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    batch.set(seedRef, { lastNumber: 1 });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'campuses');
  }
}

export async function createCampus(input: {
  name: string;
  nameMl?: string;
  active: boolean;
  order: number;
}): Promise<string> {
  try {
    const ref = doc(collection(db, 'campuses'));
    await setDoc(ref, {
      name: input.name.trim().slice(0, 200),
      nameMl: (input.nameMl || '').trim().slice(0, 200),
      active: Boolean(input.active),
      order: Math.max(0, Math.round(Number(input.order) || 0)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'campuses');
  }
}

export async function updateCampus(
  campusId: string,
  updates: {
    name?: string;
    nameMl?: string;
    active?: boolean;
    order?: number;
  },
  options?: { syncBookingsName?: boolean }
): Promise<void> {
  const path = `campuses/${campusId}`;
  try {
    const cleanUpdates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    const trimmedName =
      updates.name !== undefined ? updates.name.trim().slice(0, 200) : undefined;
    if (trimmedName !== undefined) cleanUpdates.name = trimmedName;
    if (updates.nameMl !== undefined)
      cleanUpdates.nameMl = updates.nameMl.trim().slice(0, 200);
    if (updates.active !== undefined)
      cleanUpdates.active = Boolean(updates.active);
    if (updates.order !== undefined)
      cleanUpdates.order = Math.max(0, Math.round(Number(updates.order) || 0));

    await updateDoc(doc(db, 'campuses', campusId), cleanUpdates);

    if (options?.syncBookingsName && trimmedName !== undefined) {
      const bookingsSnap = await getDocs(
        query(collection(db, 'bookings'), where('campusId', '==', campusId))
      );
      if (!bookingsSnap.empty) {
        for (let i = 0; i < bookingsSnap.docs.length; i += BATCH_LIMIT) {
          const chunk = bookingsSnap.docs.slice(i, i + BATCH_LIMIT);
          const batch = writeBatch(db);
          for (const bookingDoc of chunk) {
            batch.update(bookingDoc.ref, {
              campusName: trimmedName,
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        }
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCampus(campusId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'campuses', campusId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `campuses/${campusId}`);
  }
}

export async function reorderCampuses(orderedIds: string[]): Promise<void> {
  if (orderedIds.length === 0) return;
  try {
    for (let i = 0; i < orderedIds.length; i += BATCH_LIMIT) {
      const chunk = orderedIds.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      chunk.forEach((id, offset) => {
        batch.update(doc(db, 'campuses', id), {
          order: i + offset,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'campuses/reorder');
  }
}

export async function bulkSetCampusesActive(
  ids: string[],
  active: boolean
): Promise<void> {
  if (ids.length === 0) return;
  try {
    for (let i = 0; i < ids.length; i += BATCH_LIMIT) {
      const chunk = ids.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.update(doc(db, 'campuses', id), {
          active,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'campuses/bulk-active');
  }
}

export async function bulkDeleteCampuses(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  try {
    for (let i = 0; i < ids.length; i += BATCH_LIMIT) {
      const chunk = ids.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.delete(doc(db, 'campuses', id));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'campuses/bulk-delete');
  }
}

export interface BulkCampusImportOp {
  mode: 'create' | 'update';
  id?: string;
  name: string;
  nameMl: string;
  active: boolean;
}

export async function bulkImportCampuses(
  ops: BulkCampusImportOp[],
  startingOrder: number
): Promise<void> {
  if (ops.length === 0) return;
  try {
    let nextOrder = startingOrder;
    for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
      const chunk = ops.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const op of chunk) {
        if (op.mode === 'update' && op.id) {
          batch.update(doc(db, 'campuses', op.id), {
            name: op.name.trim().slice(0, 200),
            nameMl: op.nameMl.trim().slice(0, 200),
            active: Boolean(op.active),
            updatedAt: serverTimestamp(),
          });
        } else {
          const ref = doc(collection(db, 'campuses'));
          batch.set(ref, {
            name: op.name.trim().slice(0, 200),
            nameMl: op.nameMl.trim().slice(0, 200),
            active: Boolean(op.active),
            order: nextOrder,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          nextOrder += 1;
        }
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'campuses/bulk-import');
  }
}
