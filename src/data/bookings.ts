import AsyncStorage from '@react-native-async-storage/async-storage';

// aib_v2's own admin Bookings page (frontend/src/components/pages/Bookings.tsx)
// is itself localStorage-only — there's no backend reservations CRUD wired to
// it (the `reservations` table that exists is only used by the AI voice
// assistant). Matching that same shape/depth here rather than inventing a
// backend contract that doesn't exist.
export type Booking = {
  id: string;
  table: string;
  customer: string;
  phone: string;
  guests: number;
  date: string;
  time: string;
  note?: string;
};

const STORAGE_KEY = 'pos-bookings-v1';

export async function listBookings(): Promise<Booking[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function saveAll(bookings: Booking[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(bookings));
}

export async function createBooking(input: Omit<Booking, 'id'>): Promise<Booking> {
  const bookings = await listBookings();
  const booking: Booking = { ...input, id: `bk_${Date.now()}_${Math.floor(Math.random() * 1e6)}` };
  await saveAll([...bookings, booking]);
  return booking;
}

export async function updateBooking(id: string, changes: Partial<Omit<Booking, 'id'>>): Promise<void> {
  const bookings = await listBookings();
  await saveAll(bookings.map((b) => (b.id === id ? { ...b, ...changes } : b)));
}

export async function deleteBooking(id: string): Promise<void> {
  const bookings = await listBookings();
  await saveAll(bookings.filter((b) => b.id !== id));
}
