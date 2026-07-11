import Constants from 'expo-constants';
import { Platform } from 'react-native';

// ponytail: dev-tenant credentials for local aib_v2 wiring. Real auth/tenant
// switching is a separate task — this gets the menu screen talking to a real
// backend instead of mock data.
//
// EXPO_PUBLIC_API_KEY / EXPO_PUBLIC_API_BASE_URL override both, e.g. to point
// a real device at production temporarily — set them in a git-ignored
// .env.local (never commit a real key), never hardcode one here.
const DEV_API_KEY = process.env.EXPO_PUBLIC_API_KEY ?? 'aib_dev_aroix1000_replace_me';

// The backend runs on the same machine as Metro, so derive its address from
// wherever this bundle was served. That one rule covers every dev target:
// web (localhost), Android emulator (10.0.2.2 → but hostUri gives the LAN IP,
// which emulators can also reach), and real phones/tablets running Expo Go on
// the same Wi-Fi. Falls back to the emulator loopback if hostUri is missing.
const metroHost = Constants.expoConfig?.hostUri?.split(':')[0];
const BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ??
  Platform.select({
    web: 'http://localhost:8765',
    default: metroHost ? `http://${metroHost}:8765` : 'http://10.0.2.2:8765',
  });

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const detail = typeof body?.detail === 'string' ? body.detail : `HTTP ${res.status}`;
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { 'X-API-Key': DEV_API_KEY },
  });
  return handleResponse<T>(res);
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'X-API-Key': DEV_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return handleResponse<T>(res);
}

// For multipart/form-data uploads (e.g. voice transcription) — no
// Content-Type header here, fetch sets the multipart boundary itself.
export async function apiPostMultipart<T>(path: string, formData: FormData): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'X-API-Key': DEV_API_KEY },
    body: formData,
  });
  return handleResponse<T>(res);
}

// For endpoints returning raw bytes (e.g. TTS audio/mpeg) rather than JSON —
// handleResponse's res.json() would fail on these.
export async function apiPostBinary(path: string, body: unknown): Promise<ArrayBuffer> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'X-API-Key': DEV_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const detail = await res.json().catch(() => null);
    throw new Error(typeof detail?.detail === 'string' ? detail.detail : `HTTP ${res.status}`);
  }
  return res.arrayBuffer();
}

export async function apiPatch<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'PATCH',
    headers: { 'X-API-Key': DEV_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return handleResponse<T>(res);
}

export async function apiPut<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'PUT',
    headers: { 'X-API-Key': DEV_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return handleResponse<T>(res);
}

export async function apiDelete<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'DELETE',
    headers: { 'X-API-Key': DEV_API_KEY },
  });
  return handleResponse<T>(res);
}

// Staff-level auth (login/staff management) rides on top of the tenant
// X-API-Key, not instead of it — aib_v2's TenancyMiddleware resolves the
// tenant from either header, and staff routes additionally check the JWT's
// role claim. Token lives in memory + AsyncStorage (see data/auth.ts).
let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

function authHeader(): Record<string, string> {
  return authToken ? { Authorization: `Bearer ${authToken}` } : {};
}

export async function apiGetAuth<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { 'X-API-Key': DEV_API_KEY, ...authHeader() },
  });
  return handleResponse<T>(res);
}

export async function apiPostAuth<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'X-API-Key': DEV_API_KEY, 'Content-Type': 'application/json', ...authHeader() },
    body: JSON.stringify(body),
  });
  return handleResponse<T>(res);
}

export async function apiPatchAuth<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'PATCH',
    headers: { 'X-API-Key': DEV_API_KEY, 'Content-Type': 'application/json', ...authHeader() },
    body: JSON.stringify(body),
  });
  return handleResponse<T>(res);
}

export async function apiDeleteAuth<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'DELETE',
    headers: { 'X-API-Key': DEV_API_KEY, ...authHeader() },
  });
  return handleResponse<T>(res);
}

// /auth/* lives at the API root, not under /api — login has no tenant
// requirement (aib_v2 resolves the staff's home tenant from their account).
export async function apiPostRoot<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return handleResponse<T>(res);
}

// GET /api/menu returns image_url as a path relative to the API host, not
// the Expo dev server — resolve it to an absolute URL before rendering.
// Some tenants may already store a full CDN URL, so leave those untouched.
// A freshly-picked photo is briefly a raw `data:` URI (before save/refetch
// replaces it with a real path) — that must pass through untouched too, or
// prepending BASE_URL would corrupt it into `https://host/data:image/...`.
export function resolveApiUrl(path: string): string {
  return /^(https?:|data:)/.test(path) ? path : `${BASE_URL}${path}`;
}

// React Native's WebSocket (and react-native-web's, which is just the
// browser's) doesn't support setting custom headers — so X-API-Key can't
// ride along the way it does on fetch. aib_v2's WS tenant resolver
// (_resolve_websocket_tenant) explicitly supports api_key as a query param
// for exactly this reason; keep that assembly here rather than exporting
// DEV_API_KEY for callers to hand-roll it themselves.
export function resolveWsUrl(path: string): string {
  const wsBase = BASE_URL.replace(/^http:/, 'ws:').replace(/^https:/, 'wss:');
  const separator = path.includes('?') ? '&' : '?';
  return `${wsBase}${path}${separator}api_key=${encodeURIComponent(DEV_API_KEY)}`;
}
