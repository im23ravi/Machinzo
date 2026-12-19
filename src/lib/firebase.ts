import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);
export const logOut = () => signOut(auth);

let inMemoryAdminToken: string | null = null;
let inMemoryUserToken: string | null = null;

export function setInMemoryAdminToken(token: string | null) {
  inMemoryAdminToken = token;
}

export function getInMemoryAdminToken(): string | null {
  return inMemoryAdminToken;
}

export function setInMemoryUserToken(token: string | null) {
  inMemoryUserToken = token;
}

export function getInMemoryUserToken(): string | null {
  return inMemoryUserToken;
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  const headers = new Headers(init.headers);

  if (inMemoryUserToken) {
    headers.set('Authorization', `Bearer ${inMemoryUserToken}`);
  } else if (user) {
    const token = await user.getIdToken();
    headers.set('Authorization', `Bearer ${token}`);
  } else if (inMemoryAdminToken) {
    headers.set('Authorization', `Bearer ${inMemoryAdminToken}`);
  } else {
    throw new Error('Authentication required. Please sign in.');
  }

  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}

export async function optionalAuthFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  const headers = new Headers(init.headers);

  if (inMemoryUserToken) {
    headers.set('Authorization', `Bearer ${inMemoryUserToken}`);
  } else if (user) {
    const token = await user.getIdToken();
    headers.set('Authorization', `Bearer ${token}`);
  } else if (inMemoryAdminToken) {
    headers.set('Authorization', `Bearer ${inMemoryAdminToken}`);
  }

  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
