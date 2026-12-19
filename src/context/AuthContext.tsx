import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import {
  claimFirstAdminAccess,
  isFirstAdminClaimAvailable,
  resolveAdminUser,
} from '../services/adminService';
import { seedSampleCampusesIfEmpty } from '../services/campusService';
import { seedDefaultsIfMissing } from '../services/settingsService';
import type { AdminUser } from '../types';

interface AuthContextValue {
  user: User | null;
  adminProfile: AdminUser | null;
  isAdmin: boolean;
  canClaimAdmin: boolean;
  loading: boolean;
  authError: string | null;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  claimAdminAccess: () => Promise<void>;
  logout: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function seedInitialFirestoreData(): Promise<void> {
  await seedDefaultsIfMissing().catch((err) => {
    console.warn('Default seeding skipped or failed:', err);
  });
  await seedSampleCampusesIfEmpty().catch((err) => {
    console.warn('Sample campus seeding skipped or failed:', err);
  });
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [adminProfile, setAdminProfile] = useState<AdminUser | null>(null);
  const [canClaimAdmin, setCanClaimAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setAdminProfile(null);
        setCanClaimAdmin(false);
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const resolved = await resolveAdminUser(firebaseUser);
        if (resolved) {
          setAdminProfile(resolved);
          setCanClaimAdmin(false);
          setAuthError(null);
          void seedInitialFirestoreData();
        } else {
          setAdminProfile(null);
          const claimable = await isFirstAdminClaimAvailable();
          setCanClaimAdmin(claimable);
          setAuthError(
            claimable
              ? null
              : 'Access denied: Your account is not listed in the administrators collection.'
          );
        }
      } catch (err) {
        console.error('Failed to verify admin status:', err);
        setAdminProfile(null);
        setCanClaimAdmin(false);
        setAuthError(
          'Unable to verify administrator privileges. Please check permissions and try again.'
        );
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const signInWithEmail = async (email: string, password: string) => {
    setAuthError(null);
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const signInWithGoogle = async () => {
    setAuthError(null);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    await signInWithPopup(auth, provider);
  };

  const claimAdminAccess = useCallback(async () => {
    if (!user) return;
    setAuthError(null);
    const createdProfile = await claimFirstAdminAccess(user);
    setAdminProfile(createdProfile);
    setCanClaimAdmin(false);
    await seedInitialFirestoreData();
  }, [user]);

  const logout = async () => {
    setAuthError(null);
    setCanClaimAdmin(false);
    await signOut(auth);
  };

  const value = useMemo(
    () => ({
      user,
      adminProfile,
      isAdmin: Boolean(user && adminProfile && adminProfile.uid === user.uid),
      canClaimAdmin,
      loading,
      authError,
      signInWithEmail,
      signInWithGoogle,
      claimAdminAccess,
      logout,
      clearAuthError: () => setAuthError(null),
    }),
    [user, adminProfile, canClaimAdmin, loading, authError, claimAdminAccess]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
