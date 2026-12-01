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
import type { Department } from '../types';

const BATCH_LIMIT = 450;

function sortDepartments(items: Department[]): Department[] {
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

export function subscribeActiveDepartments(
  onData: (departments: Department[]) => void
): Unsubscribe {
  const q = query(collection(db, 'departments'), where('active', '==', true));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Department[] = snapshot.docs.map((d) => {
        const data = d.data() as Omit<Department, 'id'>;
        return {
          id: d.id,
          ...data,
          campusIds: Array.isArray(data.campusIds) ? data.campusIds : [],
        };
      });
      onData(sortDepartments(items));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'departments');
    }
  );
}

export function subscribeAllDepartments(
  onData: (departments: Department[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'departments'),
    (snapshot) => {
      const items: Department[] = snapshot.docs.map((d) => {
        const data = d.data() as Omit<Department, 'id'>;
        return {
          id: d.id,
          ...data,
          campusIds: Array.isArray(data.campusIds) ? data.campusIds : [],
        };
      });
      onData(sortDepartments(items));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'departments');
    }
  );
}

export async function createDepartment(input: {
  name: string;
  nameMl?: string;
  campusIds: string[];
  active: boolean;
  order: number;
}): Promise<string> {
  try {
    const ref = doc(collection(db, 'departments'));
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
    handleFirestoreError(error, OperationType.CREATE, 'departments');
  }
}

export async function updateDepartment(
  departmentId: string,
  updates: {
    name?: string;
    nameMl?: string;
    campusIds?: string[];
    active?: boolean;
    order?: number;
  },
  options?: { syncBookingsName?: boolean }
): Promise<void> {
  const path = `departments/${departmentId}`;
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

    await updateDoc(doc(db, 'departments', departmentId), cleanUpdates);

    if (options?.syncBookingsName && trimmedName !== undefined) {
      const bookingsSnap = await getDocs(
        query(collection(db, 'bookings'), where('departmentId', '==', departmentId))
      );
      if (!bookingsSnap.empty) {
        for (let i = 0; i < bookingsSnap.docs.length; i += BATCH_LIMIT) {
          const chunk = bookingsSnap.docs.slice(i, i + BATCH_LIMIT);
          const batch = writeBatch(db);
          for (const bookingDoc of chunk) {
            batch.update(bookingDoc.ref, {
              departmentName: trimmedName,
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

export async function deleteDepartment(departmentId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'departments', departmentId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `departments/${departmentId}`
    );
  }
}

export async function reorderDepartments(orderedIds: string[]): Promise<void> {
  if (orderedIds.length === 0) return;
  try {
    for (let i = 0; i < orderedIds.length; i += BATCH_LIMIT) {
      const chunk = orderedIds.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      chunk.forEach((id, offset) => {
        batch.update(doc(db, 'departments', id), {
          order: i + offset,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'departments/reorder');
  }
}

export async function bulkSetDepartmentsActive(
  ids: string[],
  active: boolean
): Promise<void> {
  if (ids.length === 0) return;
  try {
    for (let i = 0; i < ids.length; i += BATCH_LIMIT) {
      const chunk = ids.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.update(doc(db, 'departments', id), {
          active,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'departments/bulk-active');
  }
}

export async function bulkAssignCampusesToDepartments(
  departmentIds: string[],
  campusIds: string[]
): Promise<void> {
  if (departmentIds.length === 0) return;
  const cleanCampusIds = sanitizeCampusIds(campusIds);
  try {
    for (let i = 0; i < departmentIds.length; i += BATCH_LIMIT) {
      const chunk = departmentIds.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.update(doc(db, 'departments', id), {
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
      'departments/bulk-assign-campuses'
    );
  }
}

export async function bulkDeleteDepartments(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  try {
    for (let i = 0; i < ids.length; i += BATCH_LIMIT) {
      const chunk = ids.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.delete(doc(db, 'departments', id));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'departments/bulk-delete');
  }
}

export interface BulkDepartmentImportOp {
  mode: 'create' | 'update';
  id?: string;
  name: string;
  nameMl: string;
  campusIds: string[];
  active: boolean;
}

export async function bulkImportDepartments(
  ops: BulkDepartmentImportOp[],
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
          batch.update(doc(db, 'departments', op.id), {
            name: op.name.trim().slice(0, 200),
            nameMl: op.nameMl.trim().slice(0, 200),
            campusIds: cleanCampusIds,
            active: Boolean(op.active),
            updatedAt: serverTimestamp(),
          });
        } else {
          const ref = doc(collection(db, 'departments'));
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
    handleFirestoreError(error, OperationType.WRITE, 'departments/bulk-import');
  }
}
