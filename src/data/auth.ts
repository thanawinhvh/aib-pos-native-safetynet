import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { apiPostRoot, setAuthToken } from '@/api/client';

// Staff login (aib_users table, POST /auth/login) — separate from the tenant
// X-API-Key this app already uses for everything else. Only staff-management
// endpoints (/api/staff/*) require this; the rest of the app is untouched.
export type StaffRole = 'super_admin' | 'owner' | 'manager' | 'cashier' | 'rider' | 'kitchen' | 'staff';

export type CurrentStaff = {
  id: string;
  username: string;
  display_name: string;
  role: StaffRole;
  isSuperAdmin: boolean;
};

const STORED_TOKEN_KEY = 'pos-staff-token';
const STORED_USER_KEY = 'pos-staff-user';

let currentStaff: CurrentStaff | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Reactive current staff session — null when logged out. */
export function useCurrentStaff(): CurrentStaff | null {
  return useSyncExternalStore(subscribe, () => currentStaff);
}

type LoginResponse = {
  id: string;
  username: string;
  display_name: string;
  email: string;
  role: StaffRole;
  access_token: string;
  token_type: string;
  expires_in: number;
  tenant_id: string;
  is_super_admin: boolean;
};

export async function login(username: string, password: string): Promise<CurrentStaff> {
  const res = await apiPostRoot<LoginResponse>('/auth/login', { username, password });
  const staff: CurrentStaff = {
    id: res.id,
    username: res.username,
    display_name: res.display_name,
    role: res.role,
    isSuperAdmin: res.is_super_admin,
  };
  setAuthToken(res.access_token);
  currentStaff = staff;
  notify();
  try {
    await AsyncStorage.setItem(STORED_TOKEN_KEY, res.access_token);
    await AsyncStorage.setItem(STORED_USER_KEY, JSON.stringify(staff));
  } catch {
    // Ignore storage write failures; the in-memory session still applies.
  }
  return staff;
}

export async function logout(): Promise<void> {
  setAuthToken(null);
  currentStaff = null;
  notify();
  try {
    await AsyncStorage.multiRemove([STORED_TOKEN_KEY, STORED_USER_KEY]);
  } catch {
    // Ignore storage write failures; the in-memory session still cleared.
  }
}

/** Async restore of a persisted session — call after mount, never block startup. */
export async function loadStoredStaffSession(): Promise<void> {
  try {
    const [token, userJson] = await Promise.all([
      AsyncStorage.getItem(STORED_TOKEN_KEY),
      AsyncStorage.getItem(STORED_USER_KEY),
    ]);
    if (!token || !userJson) return;
    const staff = JSON.parse(userJson) as CurrentStaff;
    setAuthToken(token);
    currentStaff = staff;
    notify();
  } catch {
    // Ignore storage/parse failures and stay logged out.
  }
}
