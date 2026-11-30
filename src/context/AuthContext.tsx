import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { fetchMembershipStatus } from '../lib/api';
import type { MembershipStatus } from '../types/content';

const ADMIN_EMAIL = 'osohigh273@gmail.com';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  membership: MembershipStatus;
  membershipLoading: boolean;
  isAdmin: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  refreshMembership: (sessionId?: string) => Promise<void>;
}

const DEFAULT_MEMBERSHIP: MembershipStatus = {
  isMember: false,
  isAdmin: false,
  status: 'none',
  currentPeriodEnd: null,
  hasBillingPortal: false,
  stripeConfigured: false,
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [membership, setMembership] = useState<MembershipStatus>(DEFAULT_MEMBERSHIP);
  const [membershipLoading, setMembershipLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const syncUserDocument = useCallback(async (firebaseUser: User) => {
    if (!firebaseUser.email || !firebaseUser.emailVerified) return;
    const path = `users/${firebaseUser.uid}`;
    const ref = doc(db, 'users', firebaseUser.uid);
    try {
      const snap = await getDoc(ref);
      const displayName = (firebaseUser.displayName || '').trim().slice(0, 120);
      const email = firebaseUser.email.trim().slice(0, 254);
      if (!snap.exists()) {
        await setDoc(ref, {
          uid: firebaseUser.uid,
          email,
          displayName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          email,
          displayName,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, path);
      } catch {
        // Logged via handleFirestoreError; keep auth session usable
      }
    }
  }, []);

  const refreshMembership = useCallback(async (sessionId?: string) => {
    if (!auth.currentUser) {
      setMembership(DEFAULT_MEMBERSHIP);
      return;
    }
    setMembershipLoading(true);
    try {
      const status = await fetchMembershipStatus(sessionId);
      setMembership(status);
    } catch (err) {
      console.error('Failed to refresh membership status:', err);
    } finally {
      setMembershipLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        await syncUserDocument(nextUser);
        const params = new URLSearchParams(window.location.search);
        const sessionId = params.get('session_id') || undefined;
        await refreshMembership(sessionId);
        if (sessionId) {
          params.delete('session_id');
          const nextSearch = params.toString();
          const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`;
          window.history.replaceState({}, '', cleanUrl);
        }
      } else {
        setMembership(DEFAULT_MEMBERSHIP);
      }
    });
    return () => unsubscribe();
  }, [refreshMembership, syncUserDocument]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to sign in right now.';
      if (!message.includes('popup-closed-by-user')) {
        setAuthError(message);
      }
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
    setMembership(DEFAULT_MEMBERSHIP);
  }, []);

  const isAdmin =
    Boolean(membership.isAdmin) ||
    Boolean(user && user.emailVerified && user.email?.toLowerCase() === ADMIN_EMAIL);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        membership,
        membershipLoading,
        isAdmin,
        authError,
        signInWithGoogle,
        signOutUser,
        refreshMembership,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
