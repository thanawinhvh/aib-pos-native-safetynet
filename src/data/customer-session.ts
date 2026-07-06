import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

// Walk-in / session-only customer memory tier ONLY. Ties a staff-entered
// note to a single open bill and is wiped the moment that bill closes (paid,
// cancelled, merged away) — see clearCustomerSessionNote's call sites.
//
// This is deliberately NOT the persistent, "regular customer" tier the LINE
// OA-linked design also calls for — aib_v2 already has schema for that
// (customer_identity_map / customer_persona_profiles, migration
// 014_waitress_persona_and_loyalty.sql; line_sessions, migration
// 019_line_persona_sessions.sql) but no REST surface exposes it yet, so
// wiring a "remembers you across visits" tier is a separate, larger
// follow-up, not built here.
//
// No voice/biometric data is collected anywhere in this module — it's a
// plain staff-entered text note, and nothing is stored at all until the
// customer explicitly consents (`consented: true`). A `consented: false`
// entry (customer declined) is kept only so staff aren't re-asked for the
// rest of that same bill; it carries no personal data.
export type CustomerSessionNote = {
  consented: boolean;
  name?: string;
  allergies?: string;
  preferences?: string;
  updatedAt: string; // ISO
};

const STORAGE_PREFIX = 'pos-customer-note:';

const notesByBill = new Map<string, CustomerSessionNote>();
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Reactive per-bill session note. Returns undefined when nothing has been
 * captured for this bill yet (i.e. the consent prompt hasn't been shown, or
 * this bill has since been closed and wiped).
 */
export function useCustomerSessionNote(billId: string | null | undefined): CustomerSessionNote | undefined {
  return useSyncExternalStore(subscribe, () => (billId ? notesByBill.get(billId) : undefined));
}

/** Records consent + whatever the customer shared (or just the decline). */
export async function setCustomerSessionNote(
  billId: string,
  note: Omit<CustomerSessionNote, 'updatedAt'>,
): Promise<void> {
  const full: CustomerSessionNote = { ...note, updatedAt: new Date().toISOString() };
  notesByBill.set(billId, full);
  notify();
  try {
    await AsyncStorage.setItem(STORAGE_PREFIX + billId, JSON.stringify(full));
  } catch {
    // Ignore storage write failures; the in-memory note still applies for this session.
  }
}

/**
 * Wipes the note for a bill. Call this at every bill-closing path (pay,
 * cancel, merge-away) — nothing about a walk-in customer should outlive
 * their visit.
 */
export async function clearCustomerSessionNote(billId: string): Promise<void> {
  notesByBill.delete(billId);
  notify();
  try {
    await AsyncStorage.removeItem(STORAGE_PREFIX + billId);
  } catch {
    // Ignore storage write failures; the in-memory note is already cleared.
  }
}

/**
 * Async restore of notes for bills that were still open when the app last
 * closed (e.g. a tablet reboot mid-shift shouldn't lose a note for a table
 * that's still seated) — call after mount, never block startup. Bills that
 * were properly closed already had their entry removed by
 * clearCustomerSessionNote, so nothing stale comes back here.
 */
export async function loadStoredCustomerSessionNotes(): Promise<void> {
  try {
    const allKeys = await AsyncStorage.getAllKeys();
    const noteKeys = allKeys.filter((key) => key.startsWith(STORAGE_PREFIX));
    if (noteKeys.length === 0) return;
    const entries = await AsyncStorage.multiGet(noteKeys);
    for (const [key, json] of entries) {
      if (!json) continue;
      try {
        notesByBill.set(key.slice(STORAGE_PREFIX.length), JSON.parse(json));
      } catch {
        // Corrupt entry — skip it rather than crash the restore pass.
      }
    }
    notify();
  } catch {
    // Ignore storage read failures — notes just won't be pre-populated this session.
  }
}
