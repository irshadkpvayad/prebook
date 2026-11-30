import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../config/defaults';
import {
  createAuthUserViaSecondaryApp,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import type { AdminInvite, AdminUser } from '../types';

export function emailToInviteId(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_');
}

async function ensureAdminBootstrapMarker(): Promise<void> {
  try {
    const ref = doc(db, 'counters', 'admin_bootstrap');
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, { lastNumber: 1 });
    }
  } catch {
    // Non-fatal if already locked
  }
}

/**
 * Returns true while no first admin has claimed the workspace yet.
 */
export async function isFirstAdminClaimAvailable(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'counters', 'admin_bootstrap'));
    return !snap.exists();
  } catch {
    return false;
  }
}

/**
 * Registers the signed-in user as the very first Super Admin atomically
 * when the admins collection has not been initialized yet.
 */
export async function claimFirstAdminAccess(user: User): Promise<AdminUser> {
  const adminRef = doc(db, 'admins', user.uid);
  const markerRef = doc(db, 'counters', 'admin_bootstrap');

  const displayName = (
    user.displayName ||
    user.email?.split('@')[0] ||
    'Administrator'
  )
    .trim()
    .slice(0, 120);

  const email = (user.email || 'admin@darulhuda.org').trim().toLowerCase();

  try {
    const batch = writeBatch(db);
    batch.set(adminRef, {
      uid: user.uid,
      email,
      displayName,
      role: 'super_admin',
      addedBy: 'first_claim',
      createdAt: serverTimestamp(),
    });
    batch.set(markerRef, { lastNumber: 1 });
    await batch.commit();

    return {
      uid: user.uid,
      email,
      displayName,
      role: 'super_admin',
      addedBy: 'first_claim',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `admins/${user.uid}`);
  }
}

/**
 * Verifies whether a signed-in Firebase user is authorized as an admin.
 * Automatically promotes bootstrapped super-admin or invited verified emails into /admins/{uid}.
 */
export async function resolveAdminUser(user: User): Promise<AdminUser | null> {
  const adminRef = doc(db, 'admins', user.uid);
  try {
    const adminSnap = await getDoc(adminRef);
    if (adminSnap.exists()) {
      await ensureAdminBootstrapMarker();
      return adminSnap.data() as AdminUser;
    }

    const email = (user.email || '').toLowerCase();
    const isBootstrapped =
      user.emailVerified && email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

    let invitedRole: 'super_admin' | 'admin' | null = null;
    let invitedName: string | null = null;
    let invitedBy = 'system';
    const inviteId = email ? emailToInviteId(email) : '';

    if (!isBootstrapped && user.emailVerified && inviteId) {
      const inviteRef = doc(db, 'adminInvites', inviteId);
      try {
        const inviteSnap = await getDoc(inviteRef);
        if (inviteSnap.exists()) {
          const inviteData = inviteSnap.data() as AdminInvite;
          invitedRole = inviteData.role;
          invitedName = inviteData.displayName;
          invitedBy = inviteData.addedBy;
        }
      } catch {
        // Not invited; fall through safely
      }
    }

    if (isBootstrapped || invitedRole) {
      const newAdmin: Record<string, unknown> = {
        uid: user.uid,
        email: user.email || BOOTSTRAPPED_ADMIN_EMAIL,
        displayName:
          invitedName ||
          user.displayName ||
          user.email?.split('@')[0] ||
          'Administrator',
        role: isBootstrapped ? 'super_admin' : invitedRole || 'admin',
        addedBy: isBootstrapped ? 'bootstrap' : invitedBy,
        createdAt: serverTimestamp(),
      };
      await setDoc(adminRef, newAdmin);
      await ensureAdminBootstrapMarker();

      if (invitedRole && inviteId) {
        await deleteDoc(doc(db, 'adminInvites', inviteId)).catch(() => undefined);
      }

      return {
        uid: user.uid,
        email: String(newAdmin.email),
        displayName: String(newAdmin.displayName),
        role: newAdmin.role as 'super_admin' | 'admin',
        addedBy: String(newAdmin.addedBy),
      };
    }

    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `admins/${user.uid}`);
  }
}

export function subscribeAdmins(
  onData: (admins: AdminUser[]) => void
): Unsubscribe {
  const q = query(collection(db, 'admins'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as AdminUser));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'admins');
    }
  );
}

export function subscribeAdminInvites(
  onData: (invites: AdminInvite[]) => void
): Unsubscribe {
  const q = query(collection(db, 'adminInvites'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AdminInvite, 'id'>),
        }))
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'adminInvites');
    }
  );
}

export async function addAdminWithCredentials(params: {
  email: string;
  password: string;
  displayName: string;
  role: 'super_admin' | 'admin';
  addedByUid: string;
}): Promise<string> {
  const newUid = await createAuthUserViaSecondaryApp(
    params.email,
    params.password
  );
  const path = `admins/${newUid}`;
  try {
    await setDoc(doc(db, 'admins', newUid), {
      uid: newUid,
      email: params.email.trim().toLowerCase(),
      displayName: params.displayName.trim().slice(0, 120),
      role: params.role,
      addedBy: params.addedByUid,
      createdAt: serverTimestamp(),
    });
    return newUid;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function inviteAdminByEmail(params: {
  email: string;
  displayName: string;
  role: 'super_admin' | 'admin';
  addedByUid: string;
}): Promise<void> {
  const cleanEmail = params.email.trim().toLowerCase();
  const inviteId = emailToInviteId(cleanEmail);
  const path = `adminInvites/${inviteId}`;
  try {
    await setDoc(doc(db, 'adminInvites', inviteId), {
      email: cleanEmail,
      displayName: params.displayName.trim().slice(0, 120),
      role: params.role,
      addedBy: params.addedByUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function addAdminByUid(params: {
  uid: string;
  email: string;
  displayName: string;
  role: 'super_admin' | 'admin';
  addedByUid: string;
}): Promise<void> {
  const cleanUid = params.uid.trim();
  const path = `admins/${cleanUid}`;
  try {
    await setDoc(doc(db, 'admins', cleanUid), {
      uid: cleanUid,
      email: params.email.trim().toLowerCase(),
      displayName: params.displayName.trim().slice(0, 120),
      role: params.role,
      addedBy: params.addedByUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeAdmin(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'admins', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admins/${uid}`);
  }
}

export async function removeAdminInvite(inviteId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'adminInvites', inviteId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `adminInvites/${inviteId}`
    );
  }
}
