import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import type { UserProfile, Workspace } from '@/src/types/api';

interface AuthContextValue {
  firebaseUser: User | null;
  user: UserProfile | null;
  workspaces: Workspace[];
  activeWorkspace: Workspace | null;
  isAuthenticated: boolean;
  authReady: boolean;
  setActiveWorkspaceId: (id: string) => void;
  signInWithGoogle: () => Promise<void>;
  createWorkspace: (name: string, description?: string) => Promise<Workspace>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  getIdToken: () => Promise<string>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function makeSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'workspace';
}

function mapWorkspaceDoc(id: string, data: Record<string, unknown>): Workspace {
  const name = String(data.name || 'Workspace');
  return {
    id,
    name,
    slug: makeSlug(name),
    plan: 'Enterprise',
    region: 'Cloud Firestore',
    document_limit: 5000,
    storage_quota_bytes: 5 * 1024 * 1024 * 1024,
    member_count: 1,
  };
}

async function ensureUserAndWorkspace(fbUser: User): Promise<{
  profile: UserProfile;
  workspaces: Workspace[];
}> {
  const userRef = doc(db, 'users', fbUser.uid);
  let defaultWorkspaceId = `ws_${fbUser.uid.slice(0, 20)}`;
  const displayName = (fbUser.displayName || fbUser.email?.split('@')[0] || 'PassageIQ User').slice(0, 120);
  const email = (fbUser.email || '').slice(0, 254);
  const photoURL = fbUser.photoURL && fbUser.photoURL.startsWith('http') ? fbUser.photoURL.slice(0, 2048) : '';

  try {
    const snap = await getDoc(userRef);

    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: fbUser.uid,
        email,
        displayName,
        ...(photoURL ? { photoURL } : {}),
        defaultWorkspaceId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = snap.data();
      if (typeof existing.defaultWorkspaceId === 'string' && existing.defaultWorkspaceId.length > 0) {
        defaultWorkspaceId = existing.defaultWorkspaceId;
      }
      if (existing.displayName !== displayName || (photoURL && existing.photoURL !== photoURL)) {
        await updateDoc(userRef, {
          displayName,
          email,
          ...(photoURL ? { photoURL } : {}),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${fbUser.uid}`);
  }

  let workspaces: Workspace[] = [];
  try {
    // Load all workspaces owned by user (bounded)
    const wsQuery = query(
      collection(db, 'workspaces'),
      where('ownerId', '==', fbUser.uid),
      limit(20)
    );
    const wsDocs = await getDocs(wsQuery);
    workspaces = wsDocs.docs.map((d) => mapWorkspaceDoc(d.id, d.data()));

    // Create default workspace if user has none yet
    if (workspaces.length === 0) {
      const wsRef = doc(db, 'workspaces', defaultWorkspaceId);
      await setDoc(wsRef, {
        id: defaultWorkspaceId,
        name: 'Primary Workspace',
        description: 'Live document intelligence workspace',
        ownerId: fbUser.uid,
        chunkSize: 900,
        chunkOverlap: 150,
        citationThreshold: 0.25,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      workspaces = [mapWorkspaceDoc(defaultWorkspaceId, { name: 'Primary Workspace' })];
    } else if (!workspaces.some((w) => w.id === defaultWorkspaceId)) {
      defaultWorkspaceId = workspaces[0].id;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${defaultWorkspaceId}`);
  }

  const profile: UserProfile = {
    id: fbUser.uid,
    name: displayName,
    email,
    title: 'Workspace Owner',
    role: 'owner',
    avatar_url: photoURL,
    workspace_id: defaultWorkspaceId,
    email_verified: fbUser.emailVerified,
    mfa_enabled: false,
  };

  return { profile, workspaces };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>('');
  const [authReady, setAuthReady] = useState<boolean>(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setFirebaseUser(null);
        setUser(null);
        setWorkspaces([]);
        setActiveWorkspaceId('');
        setAuthReady(true);
        return;
      }

      setFirebaseUser(fbUser);
      try {
        const { profile, workspaces: wsList } = await ensureUserAndWorkspace(fbUser);
        setUser(profile);
        setWorkspaces(wsList);
        setActiveWorkspaceId((prev) =>
          prev && wsList.some((w) => w.id === prev) ? prev : profile.workspace_id
        );
      } catch (err) {
        console.error('Failed to initialize workspace session:', err);
        setUser(null);
        setWorkspaces([]);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const refreshUser = async () => {
    const current = auth.currentUser;
    if (!current) return;
    const { profile, workspaces: wsList } = await ensureUserAndWorkspace(current);
    setUser(profile);
    setWorkspaces(wsList);
  };

  const createWorkspace = async (name: string, description = ''): Promise<Workspace> => {
    const current = auth.currentUser;
    if (!current) throw new Error('Sign in required to create a workspace.');
    const safeName = name.trim().slice(0, 120);
    if (!safeName) throw new Error('Workspace name is required.');
    const wsId = `ws_${Date.now().toString(36)}`;
    try {
      await setDoc(doc(db, 'workspaces', wsId), {
        id: wsId,
        name: safeName,
        description: description.trim().slice(0, 500),
        ownerId: current.uid,
        chunkSize: 900,
        chunkOverlap: 150,
        citationThreshold: 0.25,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const created = mapWorkspaceDoc(wsId, { name: safeName });
      setWorkspaces((prev) => [...prev, created]);
      setActiveWorkspaceId(wsId);
      return created;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `workspaces/${wsId}`);
    }
  };

  const logout = async () => {
    await signOut(auth);
  };

  const getIdToken = async (): Promise<string> => {
    const current = auth.currentUser;
    if (!current) throw new Error('Authentication required. Please sign in.');
    return current.getIdToken();
  };

  const activeWorkspace =
    workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0] ?? null;

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        user,
        workspaces,
        activeWorkspace,
        isAuthenticated: user !== null,
        authReady,
        setActiveWorkspaceId,
        signInWithGoogle,
        createWorkspace,
        logout,
        refreshUser,
        getIdToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
