import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { Student } from '../types';

const BATCH_LIMIT = 450;

export function normalizeEnrollmentNumber(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

export function buildStudentDocId(
  campusId: string,
  enrollmentNumber: string
): string {
  const cleanCampus = String(campusId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 48);
  const normEnr = normalizeEnrollmentNumber(enrollmentNumber);
  const bytes = new TextEncoder().encode(normEnr);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${cleanCampus}__${hex}`.slice(0, 128);
}

function sortStudents(items: Student[]): Student[] {
  return [...items].sort((a, b) => {
    const deptDiff = (a.departmentName || '').localeCompare(
      b.departmentName || ''
    );
    if (deptDiff !== 0) return deptDiff;
    const enrDiff = a.enrollmentNumber.localeCompare(
      b.enrollmentNumber,
      undefined,
      { numeric: true, sensitivity: 'base' }
    );
    if (enrDiff !== 0) return enrDiff;
    return a.name.localeCompare(b.name);
  });
}

export async function lookupStudentByEnrollment(
  campusId: string,
  enrollmentNumber: string
): Promise<Student | null> {
  const cleanCampus = String(campusId || '').trim();
  const normEnr = normalizeEnrollmentNumber(enrollmentNumber);
  if (!cleanCampus || !normEnr) return null;

  const docId = buildStudentDocId(cleanCampus, normEnr);
  try {
    const snap = await getDoc(doc(db, 'students', docId));
    if (!snap.exists()) return null;
    const data = snap.data() as Omit<Student, 'id'>;
    return {
      id: snap.id,
      ...data,
    };
  } catch (err) {
    console.warn('Student enrollment lookup failed:', err);
    return null;
  }
}

export async function lookupStudentAcrossCampuses(
  campusIds: string[],
  enrollmentNumber: string
): Promise<Student[]> {
  const normEnr = normalizeEnrollmentNumber(enrollmentNumber);
  const uniqueIds = Array.from(
    new Set(campusIds.map((id) => String(id || '').trim()).filter(Boolean))
  );
  if (!normEnr || uniqueIds.length === 0) return [];

  const CHUNK_SIZE = 5;
  const matches: Student[] = [];
  for (let i = 0; i < uniqueIds.length; i += CHUNK_SIZE) {
    const chunk = uniqueIds.slice(i, i + CHUNK_SIZE);
    const results = await Promise.all(
      chunk.map((cid) => lookupStudentByEnrollment(cid, normEnr))
    );
    for (const student of results) {
      if (student) matches.push(student);
    }
    if (matches.length > 0) {
      break;
    }
  }
  return matches;
}

export function subscribeAllStudents(
  onData: (students: Student[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'students'),
    (snapshot) => {
      const items: Student[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Student, 'id'>),
      }));
      onData(sortStudents(items));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'students');
    }
  );
}

export async function createStudent(input: {
  campusId: string;
  campusName: string;
  name: string;
  enrollmentNumber: string;
  departmentId: string | null;
  departmentName: string;
}): Promise<string> {
  const cleanCampusId = input.campusId.trim().slice(0, 128);
  const cleanCampusName = input.campusName.trim().slice(0, 200);
  const cleanName = input.name.trim().slice(0, 200);
  const cleanEnrollment = input.enrollmentNumber.trim().slice(0, 50);
  const normEnrollment = normalizeEnrollmentNumber(cleanEnrollment).slice(
    0,
    50
  );
  const docId = buildStudentDocId(cleanCampusId, normEnrollment);

  try {
    const ref = doc(db, 'students', docId);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      throw new Error(
        `A student with enrollment number "${cleanEnrollment}" already exists in this college.`
      );
    }

    await setDoc(ref, {
      campusId: cleanCampusId,
      campusName: cleanCampusName,
      name: cleanName,
      enrollmentNumber: cleanEnrollment,
      enrollmentNumberNormalized: normEnrollment,
      departmentId: input.departmentId
        ? input.departmentId.trim().slice(0, 128)
        : null,
      departmentName: input.departmentName.trim().slice(0, 200),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docId;
  } catch (error) {
    if (error instanceof Error && error.message.includes('already exists')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `students/${docId}`);
  }
}

export async function updateStudent(
  existing: Student,
  updates: {
    campusId?: string;
    campusName?: string;
    name: string;
    enrollmentNumber: string;
    departmentId: string | null;
    departmentName: string;
  }
): Promise<string> {
  const nextCampusId = (updates.campusId ?? existing.campusId)
    .trim()
    .slice(0, 128);
  const nextCampusName = (updates.campusName ?? existing.campusName)
    .trim()
    .slice(0, 200);
  const cleanName = updates.name.trim().slice(0, 200);
  const cleanEnrollment = updates.enrollmentNumber.trim().slice(0, 50);
  const normEnrollment = normalizeEnrollmentNumber(cleanEnrollment).slice(
    0,
    50
  );
  const nextDocId = buildStudentDocId(nextCampusId, normEnrollment);

  try {
    if (nextDocId !== existing.id) {
      const targetRef = doc(db, 'students', nextDocId);
      const targetSnap = await getDoc(targetRef);
      if (targetSnap.exists()) {
        throw new Error(
          `Another student with enrollment number "${cleanEnrollment}" already exists in this college.`
        );
      }

      const batch = writeBatch(db);
      batch.set(targetRef, {
        campusId: nextCampusId,
        campusName: nextCampusName,
        name: cleanName,
        enrollmentNumber: cleanEnrollment,
        enrollmentNumberNormalized: normEnrollment,
        departmentId: updates.departmentId
          ? updates.departmentId.trim().slice(0, 128)
          : null,
        departmentName: updates.departmentName.trim().slice(0, 200),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.delete(doc(db, 'students', existing.id));
      await batch.commit();
      return nextDocId;
    }

    await updateDoc(doc(db, 'students', existing.id), {
      campusId: nextCampusId,
      campusName: nextCampusName,
      name: cleanName,
      enrollmentNumber: cleanEnrollment,
      enrollmentNumberNormalized: normEnrollment,
      departmentId: updates.departmentId
        ? updates.departmentId.trim().slice(0, 128)
        : null,
      departmentName: updates.departmentName.trim().slice(0, 200),
      updatedAt: serverTimestamp(),
    });
    return existing.id;
  } catch (error) {
    if (error instanceof Error && error.message.includes('already exists')) {
      throw error;
    }
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `students/${existing.id}`
    );
  }
}

export async function deleteStudent(studentId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'students', studentId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `students/${studentId}`
    );
  }
}

export async function bulkDeleteStudents(studentIds: string[]): Promise<void> {
  if (studentIds.length === 0) return;
  try {
    for (let i = 0; i < studentIds.length; i += BATCH_LIMIT) {
      const chunk = studentIds.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.delete(doc(db, 'students', id));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'students/bulk-delete');
  }
}

export async function bulkUpdateStudentsDepartment(
  studentIds: string[],
  departmentId: string | null,
  departmentName: string
): Promise<void> {
  if (studentIds.length === 0) return;
  try {
    for (let i = 0; i < studentIds.length; i += BATCH_LIMIT) {
      const chunk = studentIds.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.update(doc(db, 'students', id), {
          departmentId: departmentId ? departmentId.trim().slice(0, 128) : null,
          departmentName: departmentName.trim().slice(0, 200),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      'students/bulk-department'
    );
  }
}

export interface BulkStudentImportOp {
  mode: 'create' | 'update';
  existingId?: string;
  campusId: string;
  campusName: string;
  name: string;
  enrollmentNumber: string;
  departmentId: string | null;
  departmentName: string;
}

export async function bulkImportStudents(
  ops: BulkStudentImportOp[]
): Promise<void> {
  if (ops.length === 0) return;
  try {
    for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
      const chunk = ops.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const op of chunk) {
        const cleanCampusId = op.campusId.trim().slice(0, 128);
        const cleanCampusName = op.campusName.trim().slice(0, 200);
        const cleanName = op.name.trim().slice(0, 200);
        const cleanEnrollment = op.enrollmentNumber.trim().slice(0, 50);
        const normEnrollment = normalizeEnrollmentNumber(cleanEnrollment).slice(
          0,
          50
        );
        const docId =
          op.existingId || buildStudentDocId(cleanCampusId, normEnrollment);

        if (op.mode === 'update' && op.existingId) {
          batch.update(doc(db, 'students', docId), {
            campusId: cleanCampusId,
            campusName: cleanCampusName,
            name: cleanName,
            enrollmentNumber: cleanEnrollment,
            enrollmentNumberNormalized: normEnrollment,
            departmentId: op.departmentId
              ? op.departmentId.trim().slice(0, 128)
              : null,
            departmentName: op.departmentName.trim().slice(0, 200),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(doc(db, 'students', docId), {
            campusId: cleanCampusId,
            campusName: cleanCampusName,
            name: cleanName,
            enrollmentNumber: cleanEnrollment,
            enrollmentNumberNormalized: normEnrollment,
            departmentId: op.departmentId
              ? op.departmentId.trim().slice(0, 128)
              : null,
            departmentName: op.departmentName.trim().slice(0, 200),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'students/bulk-import');
  }
}
