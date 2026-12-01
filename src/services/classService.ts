import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { StudentClass } from '../types';

const BATCH_LIMIT = 450;

function sortClasses(items: StudentClass[]): StudentClass[] {
  return [...items].sort((a, b) => {
    const orderDiff = (a.order ?? 0) - (b.order ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return a.name.localeCompare(b.name);
  });
}

function sanitizeCampusIds(ids: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of ids) {
    const clean = String(raw || '').trim().slice(0, 128);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      result.push(clean);
    }
    if (result.length >= 500) break;
  }
  return result;
}

export function subscribeActiveClasses(
  onData: (classes: StudentClass[]) => void
): Unsubscribe {
  const q = query(collection(db, 'classes'), where('active', '==', true));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: StudentClass[] = snapshot.docs.map((d) => {
        const data = d.data() as Omit<StudentClass, 'id'>;
        return {
          id: d.id,
          ...data,
          campusIds: Array.isArray(data.campusIds) ? data.campusIds : [],
        };
      });
      onData(sortClasses(items));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'classes');
    }
  );
}

export function subscribeAllClasses(
  onData: (classes: StudentClass[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'classes'),
    (snapshot) => {
      const items: StudentClass[] = snapshot.docs.map((d) => {
        const data = d.data() as Omit<StudentClass, 'id'>;
        return {
          id: d.id,
          ...data,
          campusIds: Array.isArray(data.campusIds) ? data.campusIds : [],
        };
      });
      onData(sortClasses(items));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'classes');
    }
  );
}

export async function createStudentClass(input: {
  name: string;
  nameMl?: string;
  campusIds: string[];
  active: boolean;
  order: number;
}): Promise<string> {
  try {
    const ref = doc(collection(db, 'classes'));
    await setDoc(ref, {
      name: input.name.trim().slice(0, 200),
      nameMl: (input.nameMl || '').trim().slice(0, 200),
      campusIds: sanitizeCampusIds(input.campusIds),
      active: Boolean(input.active),
      order: Math.max(0, Math.round(Number(input.order) || 0)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'classes');
  }
}

export async function updateStudentClass(
  classId: string,
  updates: {
    name?: string;
    nameMl?: string;
    campusIds?: string[];
    active?: boolean;
    order?: number;
  },
  options?: { syncBookingsName?: boolean }
): Promise<void> {
  const path = `classes/${classId}`;
  try {
    const cleanUpdates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    const trimmedName =
      updates.name !== undefined ? updates.name.trim().slice(0, 200) : undefined;
    if (trimmedName !== undefined) cleanUpdates.name = trimmedName;
    if (updates.nameMl !== undefined)
      cleanUpdates.nameMl = updates.nameMl.trim().slice(0, 200);
    if (updates.campusIds !== undefined)
      cleanUpdates.campusIds = sanitizeCampusIds(updates.campusIds);
    if (updates.active !== undefined)
      cleanUpdates.active = Boolean(updates.active);
    if (updates.order !== undefined)
      cleanUpdates.order = Math.max(0, Math.round(Number(updates.order) || 0));

    await updateDoc(doc(db, 'classes', classId), cleanUpdates);

    if (options?.syncBookingsName && trimmedName !== undefined) {
      const bookingsSnap = await getDocs(
        query(collection(db, 'bookings'), where('classId', '==', classId))
      );
      if (!bookingsSnap.empty) {
        for (let i = 0; i < bookingsSnap.docs.length; i += BATCH_LIMIT) {
          const chunk = bookingsSnap.docs.slice(i, i + BATCH_LIMIT);
          const batch = writeBatch(db);
          for (const bookingDoc of chunk) {
            batch.update(bookingDoc.ref, {
              className: trimmedName,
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

export async function deleteStudentClass(classId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'classes', classId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `classes/${classId}`);
  }
}

export async function reorderStudentClasses(orderedIds: string[]): Promise<void> {
  if (orderedIds.length === 0) return;
  try {
    for (let i = 0; i < orderedIds.length; i += BATCH_LIMIT) {
      const chunk = orderedIds.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      chunk.forEach((id, offset) => {
        batch.update(doc(db, 'classes', id), {
          order: i + offset,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'classes/reorder');
  }
}

export async function bulkSetClassesActive(
  ids: string[],
  active: boolean
): Promise<void> {
  if (ids.length === 0) return;
  try {
    for (let i = 0; i < ids.length; i += BATCH_LIMIT) {
      const chunk = ids.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.update(doc(db, 'classes', id), {
          active,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'classes/bulk-active');
  }
}

export async function bulkAssignCampusesToClasses(
  classIds: string[],
  campusIds: string[]
): Promise<void> {
  if (classIds.length === 0) return;
  const cleanCampusIds = sanitizeCampusIds(campusIds);
  try {
    for (let i = 0; i < classIds.length; i += BATCH_LIMIT) {
      const chunk = classIds.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.update(doc(db, 'classes', id), {
          campusIds: cleanCampusIds,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      'classes/bulk-assign-campuses'
    );
  }
}

export async function bulkDeleteClasses(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  try {
    for (let i = 0; i < ids.length; i += BATCH_LIMIT) {
      const chunk = ids.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.delete(doc(db, 'classes', id));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'classes/bulk-delete');
  }
}

export interface BulkClassImportOp {
  mode: 'create' | 'update';
  id?: string;
  name: string;
  nameMl: string;
  campusIds: string[];
  active: boolean;
}

export async function bulkImportClasses(
  ops: BulkClassImportOp[],
  startingOrder: number
): Promise<void> {
  if (ops.length === 0) return;
  try {
    let nextOrder = Math.max(0, Math.round(Number(startingOrder) || 0));
    for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
      const chunk = ops.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const op of chunk) {
        const cleanCampusIds = sanitizeCampusIds(op.campusIds);
        if (op.mode === 'update' && op.id) {
          batch.update(doc(db, 'classes', op.id), {
            name: op.name.trim().slice(0, 200),
            nameMl: op.nameMl.trim().slice(0, 200),
            campusIds: cleanCampusIds,
            active: Boolean(op.active),
            updatedAt: serverTimestamp(),
          });
        } else {
          const ref = doc(collection(db, 'classes'));
          batch.set(ref, {
            name: op.name.trim().slice(0, 200),
            nameMl: op.nameMl.trim().slice(0, 200),
            campusIds: cleanCampusIds,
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
    handleFirestoreError(error, OperationType.WRITE, 'classes/bulk-import');
  }
}

