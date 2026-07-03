import { Platform } from 'react-native';

// ponytail: dev-tenant credentials for local aib_v2 wiring. Real auth/tenant
// switching is a separate task — this gets the menu screen talking to a real
// backend instead of mock data.
const DEV_API_KEY = 'aib_dev_aroix1000_replace_me';

// Android emulators can't reach the host machine via localhost; iOS
// Simulator and web both can.
const BASE_URL = Platform.select({
  android: 'http://10.0.2.2:8765',
  default: 'http://localhost:8765',
});

export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { 'X-API-Key': DEV_API_KEY },
  });
  if (!res.ok) {
    throw new Error(`GET ${path} failed: ${res.status}`);
  }
  return res.json() as Promise<T>;
}
