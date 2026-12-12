'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from './config';

interface UserData {
  uid: string;
  name: string;
  email: string;
  role: string;
  createdAt: string;
  updatedAt: string;
}

interface AuthContextType {
  user: User | null;
  userData: UserData | null;
  loading: boolean;
  reloadUser: () => Promise<User | null>;
  authVersion?: number;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  userData: null,
  loading: true,
  reloadUser: async () => null,
  authVersion: 0,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [loading, setLoading] = useState(true);
  const [authVersion, setAuthVersion] = useState(0);

  const reloadUser = async (): Promise<User | null> => {
    const currentUser = auth.currentUser;

    if (!currentUser) return null;

    await currentUser.reload();

    if (auth.currentUser !== currentUser) return null;

    if (currentUser.emailVerified) {
      await currentUser.getIdToken(true);
    }

    if (auth.currentUser !== currentUser) return null;

    const updatedUser = Object.assign(
      Object.create(Object.getPrototypeOf(currentUser)),
      currentUser
    );

    setUser(updatedUser);
    setAuthVersion((v) => v + 1);

    return currentUser;
  };

  useEffect(() => {
    let unsubscribeDoc: (() => void) | undefined;
    let sessionVersion = 0;
    let active = true;

    const unsubscribeAuth = onAuthStateChanged(auth, (firebaseUser) => {
      if (!active) return;

      sessionVersion += 1;
      const currentSession = sessionVersion;

      if (unsubscribeDoc) {
        unsubscribeDoc();
        unsubscribeDoc = undefined;
      }

      setLoading(true);
      setUserData(null);
      setUser(firebaseUser);

      if (!firebaseUser) {
        setLoading(false);
        return;
      }

      const docRef = doc(db, 'users', firebaseUser.uid);

      unsubscribeDoc = onSnapshot(
        docRef,
        (docSnap) => {
          if (
            !active ||
            currentSession !== sessionVersion ||
            auth.currentUser?.uid !== firebaseUser.uid
          ) {
            return;
          }

          if (docSnap.exists()) {
            const profile = docSnap.data() as UserData;

            setUserData(
              profile.uid === firebaseUser.uid ? profile : null
            );
          } else {
            setUserData(null);
          }

          setLoading(false);
        },
        (error) => {
          if (
            !active ||
            currentSession !== sessionVersion ||
            auth.currentUser?.uid !== firebaseUser.uid
          ) {
            return;
          }

          console.error('[AuthContext] Profile listener failed:', error.code);
          setUserData(null);
          setLoading(false);
        }
      );
    });

    return () => {
      active = false;
      sessionVersion += 1;
      unsubscribeAuth();
      unsubscribeDoc?.();
    };
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, userData, loading, reloadUser, authVersion }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
