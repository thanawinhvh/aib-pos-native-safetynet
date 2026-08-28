import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { apiDelete, apiGet, apiPost } from '@/api/client';

// MuseGen (backed by Suno) is a THIRD auth mechanism, separate from the
// tenant X-API-Key and the staff JWT (data/auth.ts) — kept in its own
// token slot rather than reusing setAuthToken/getAuthToken, since it's
// unverified whether the two are meant to share a token and reusing the
// wrong slot risks staff auth and MuseGen auth silently clobbering each
// other for a user logged into both at once.
const MUSEGEN_TOKEN_KEY = 'pos-musegen-token';
const MUSEGEN_USER_KEY = 'pos-musegen-user';

// Exported so screens can link out to MuseGen's own hosted pages directly
// (top-up, sign-up) — confirmed URLs from the user 2026-07-06, not guessed.
export const MUSEGEN_HOST = 'https://app.musegenx1000.com';
export const MUSEGEN_TOPUP_URL = `${MUSEGEN_HOST}/topup`;
export const MUSEGEN_SIGNUP_URL = `${MUSEGEN_HOST}/login`; // MuseGen's login page also hosts its sign-up flow

export type MuseGenUser = {
  id: string;
  username: string;
  display_name: string;
  email: string;
  level: string;
  gg_balance: number;
};

let museGenToken: string | null = null;
let museGenUser: MuseGenUser | null = null;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((l) => l());
}

/** Reactive MuseGen session — components using this re-render on login/logout. */
export function useMuseGenSession(): MuseGenUser | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => museGenUser
  );
}

export async function loadStoredMuseGenSession(): Promise<void> {
  const [token, userJson] = await Promise.all([
    AsyncStorage.getItem(MUSEGEN_TOKEN_KEY),
    AsyncStorage.getItem(MUSEGEN_USER_KEY),
  ]);
  if (token && userJson) {
    museGenToken = token;
    museGenUser = JSON.parse(userJson) as MuseGenUser;
    notify();
  }
}

async function handleMusicResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const detail = typeof body?.detail === 'string' ? body.detail : `HTTP ${res.status}`;
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

// Mirrors client.ts's host resolution (same backend, same dev-vs-device
// rules) since BASE_URL there isn't exported and this module needs its
// own request plumbing to keep the MuseGen token fully separate from
// client.ts's staff-auth token.
//
// Same EXPO_PUBLIC_API_BASE_URL / EXPO_PUBLIC_API_KEY override as client.ts —
// duplicated here (not imported) for the same reason BASE_URL itself is
// duplicated above. Keep both files' overrides in sync.
const metroHost = Constants.expoConfig?.hostUri?.split(':')[0];
const BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ??
  Platform.select({
    web: 'http://localhost:8765',
    default: metroHost ? `http://${metroHost}:8765` : 'http://10.0.2.2:8765',
  });

// Same guard as src/api/client.ts — both modules read this var independently.
// The throw here is intentional: if client.ts loaded first it already threw;
// if music.ts loads in isolation the same rule applies.
if (!process.env.EXPO_PUBLIC_API_KEY) {
  throw new Error(
    '[aib-pos] EXPO_PUBLIC_API_KEY is not set. Copy .env.example → .env.local and fill in the tenant key.'
  );
}
const DEV_API_KEY = process.env.EXPO_PUBLIC_API_KEY;

function museGenAuthHeaders(): Record<string, string> {
  return {
    'X-API-Key': DEV_API_KEY,
    ...(museGenToken ? { Authorization: `Bearer ${museGenToken}` } : {}),
  };
}

async function persistMuseGenSession(
  data: MuseGenUser & { access_token: string; expires_in: number }
): Promise<MuseGenUser> {
  museGenToken = data.access_token;
  museGenUser = {
    id: data.id,
    username: data.username,
    display_name: data.display_name,
    email: data.email,
    level: data.level,
    gg_balance: data.gg_balance,
  };
  await Promise.all([
    AsyncStorage.setItem(MUSEGEN_TOKEN_KEY, museGenToken),
    AsyncStorage.setItem(MUSEGEN_USER_KEY, JSON.stringify(museGenUser)),
  ]);
  notify();
  return museGenUser;
}

export async function museGenLogin(username: string, password: string): Promise<MuseGenUser> {
  const res = await fetch(`${BASE_URL}/auth/musegen/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const data = await handleMusicResponse<
    MuseGenUser & { access_token: string; expires_in: number }
  >(res);
  return persistMuseGenSession(data);
}

// ── Redirect-based login: MuseGen hosts the actual sign-in, we never see
// the password. `state` is a nonce we generate, hand to MuseGen, and
// verify comes back unchanged — plain CSRF protection, no server-side
// storage needed since it round-trips through the URL both ways.
const MUSEGEN_AUTHORIZE_URL = `${MUSEGEN_HOST}/auth/aibpos/authorize`;
const MUSEGEN_CALLBACK_URL = 'aibposnative://musegen-callback';

let pendingMuseGenState: string | null = null;

function randomState(): string {
  return Array.from({ length: 24 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
}

/** Builds the URL to open via Linking.openURL() and remembers the state to verify on return. */
export function startMuseGenRedirectLogin(): string {
  pendingMuseGenState = randomState();
  const qs = new URLSearchParams({ redirect_uri: MUSEGEN_CALLBACK_URL, state: pendingMuseGenState });
  return `${MUSEGEN_AUTHORIZE_URL}?${qs.toString()}`;
}

/** Called from the musegen-callback route once MuseGen redirects back. */
export async function completeMuseGenRedirectLogin(code: string, state: string): Promise<MuseGenUser> {
  if (!pendingMuseGenState || state !== pendingMuseGenState) {
    throw new Error('Login request expired or invalid — please try again.');
  }
  pendingMuseGenState = null;
  const res = await fetch(`${BASE_URL}/auth/musegen/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  const data = await handleMusicResponse<
    MuseGenUser & { access_token: string; expires_in: number }
  >(res);
  return persistMuseGenSession(data);
}

export async function museGenLogout(): Promise<void> {
  museGenToken = null;
  museGenUser = null;
  notify();
  await Promise.all([
    AsyncStorage.removeItem(MUSEGEN_TOKEN_KEY),
    AsyncStorage.removeItem(MUSEGEN_USER_KEY),
  ]);
}

export type MusicCredits = {
  monthly: number;
  bonus: number;
  total: number;
  unlimited: boolean;
  alloc: number;
  // The account's real MuseGen GG balance — a different number from
  // monthly/bonus/total above (this AIB tenant's own subscription-plan
  // generation quota, not GG coins).
  gg_balance: number;
};

export function getMusicCredits(): Promise<MusicCredits> {
  return fetch(`${BASE_URL}/auth/music/credits`, { headers: museGenAuthHeaders() }).then(
    handleMusicResponse<MusicCredits>
  );
}

export type MusicHistoryItem = {
  job_id: string | null;
  title: string;
  style: string;
  audio_url: string;
  image_url: string | null;
  v2_audio_url: string | null;
  status: string;
  created_at: string;
};

export function getMusicHistory(params?: {
  limit?: number;
  offset?: number;
  style?: string;
  days?: number;
  q?: string;
}): Promise<MusicHistoryItem[]> {
  const query = new URLSearchParams();
  if (params?.limit != null) query.set('limit', String(params.limit));
  if (params?.offset != null) query.set('offset', String(params.offset));
  if (params?.style) query.set('style', params.style);
  if (params?.days != null) query.set('days', String(params.days));
  if (params?.q) query.set('q', params.q);
  const qs = query.toString();
  return fetch(`${BASE_URL}/auth/music/history${qs ? `?${qs}` : ''}`, {
    headers: museGenAuthHeaders(),
  }).then(handleMusicResponse<MusicHistoryItem[]>);
}

export type MusicCreateInput = {
  idea: string;
  title?: string;
  style: string;
  mood: string;
  lyrics: string;
  instrumental: boolean;
};

export type MusicCreateResult = {
  ok: boolean;
  job_id: string | null;
  title: string;
  audio_url: string;
  image_url: string | null;
  status: string;
  v2_audio_url: string | null;
  v2_status: string | null;
  detail?: string;
};

export function createMusicSong(input: MusicCreateInput): Promise<MusicCreateResult> {
  return fetch(`${BASE_URL}/auth/music/create`, {
    method: 'POST',
    headers: { ...museGenAuthHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  }).then(handleMusicResponse<MusicCreateResult>);
}

export type MusicCutInput = {
  audio_url: string;
  seconds?: number;
  fade_out?: number;
  mode: 'jingle' | 'ad';
};

export type MusicCutResult = {
  ok: boolean;
  url: string;
  start: number;
  length: number;
  source_duration: number;
  message?: string;
};

export function cutMusicClip(input: MusicCutInput): Promise<MusicCutResult> {
  return fetch(`${BASE_URL}/auth/music/cut`, {
    method: 'POST',
    headers: { ...museGenAuthHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  }).then(handleMusicResponse<MusicCutResult>);
}

export function topUpMusicCredits(
  credits: number
): Promise<{ ok: boolean; bonus_after: number; added: number }> {
  return fetch(`${BASE_URL}/auth/music/topup`, {
    method: 'POST',
    headers: { ...museGenAuthHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ credits }),
  }).then(handleMusicResponse<{ ok: boolean; bonus_after: number; added: number }>);
}

// Two distinct URL namespaces that must never be cross-resolved: MuseGen
// hosts full generated songs, the AIB backend hosts short "cut" clips
// (jingles/ads) under its own /media path. Mixing the two prefixes 404s.
export function resolveMusicUrl(url: string): string {
  if (/^https?:\/\//.test(url)) return url;
  if (url.startsWith('/media/')) return `${BASE_URL}${url}`;
  return `${MUSEGEN_HOST}${url}`;
}

// Suno's raw style string is polluted with song-structure markers
// (Intro/Verse/Chorus/etc) that aib_v2's own frontend strips before
// display — same cleanup, ported as-is.
const STYLE_NOISE = /\b(Intro|Verse|Chorus|Bridge|Breakdown|Pre-\w*|Outro|Fin)\b/gi;
export function cleanStyle(style: string): string {
  return style.replace(STYLE_NOISE, '').replace(/[,;]{2,}/g, ',').replace(/^[,;\s]+|[,;\s]+$/g, '').trim();
}

export const MUSIC_STYLES = [
  'ลูกทุ่ง', 'ลูกกรุง', 'สตริง', 'Thai Pop', 'Thai Hip Hop',
  'Bossa Nova', 'Jazz', 'Lo-fi', 'EDM', 'Rock', 'R&B', 'Classical',
] as const;

export const MUSIC_MOODS = [
  'สนุกสนาน', 'โรแมนติก', 'ผ่อนคลาย', 'เศร้า', 'มีพลัง', 'ลึกซึ้ง', 'สดใส', 'ชิลล์', 'นุ่มนวล',
] as const;

// Hard-won timing constants from aib_v2's own frontend — the create call
// itself times out server-side at 25s, well short of Suno's actual 2-5
// minute generation time, so polling for the real result is the COMMON
// path, not a fallback. A prior 60s poll timeout was too short and songs
// frequently never appeared — 6 minutes is the empirically tuned value.
export const GENERATION_PROGRESS_MS = 50_000;
export const GENERATION_POLL_INTERVAL_MS = 5_000;
export const GENERATION_POLL_TIMEOUT_MS = 6 * 60_000;

// Playlist CRUD rides on the normal tenant X-API-Key auth (music.py's
// /api/music/playlists* routes key off request.state.tenant_id, unlike the
// MuseGen bearer token above) — no MuseGen login required to manage them.
export type PlaylistInfo = {
  id: string;
  name: string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
  item_count: number;
};

export type PlaylistSong = {
  id: string;
  musegen_song_id: string;
  title: string;
  style: string | null;
  audio_url: string;
  image_url: string | null;
  mood: string;
  added_at: string;
};

export type PlaylistSongInput = {
  musegen_song_id: string;
  title: string;
  style?: string | null;
  audio_url: string;
  image_url?: string | null;
  mood?: string;
};

export function listPlaylists(): Promise<PlaylistInfo[]> {
  return apiGet<PlaylistInfo[]>('/api/music/playlists');
}

export function createPlaylist(name: string): Promise<{ id: string; name: string }> {
  return apiPost('/api/music/playlists', { name });
}

export function deletePlaylist(playlistId: string): Promise<void> {
  return apiDelete(`/api/music/playlists/${playlistId}`);
}

export function getPlaylistSongs(playlistId: string): Promise<PlaylistSong[]> {
  return apiGet<PlaylistSong[]>(`/api/music/playlists/${playlistId}/songs`);
}

export function addSongToPlaylist(
  playlistId: string,
  song: PlaylistSongInput
): Promise<{ id: string; added_at: string }> {
  return apiPost(`/api/music/playlists/${playlistId}/songs`, song);
}

export function removeSongFromPlaylist(playlistId: string, itemId: string): Promise<void> {
  return apiDelete(`/api/music/playlists/${playlistId}/songs/${itemId}`);
}

// MuseGen's job_id is sometimes null on a slow/timed-out generation that
// still eventually resolved a real title — falls back to a timestamp so it
// can still be added to a playlist (mirrors aib_v2's own frontend, which
// does the same `job_id ?? Date.now()` fallback for this exact case).
export function historyItemSongId(item: { job_id: string | null; created_at: string }): string {
  return item.job_id != null ? String(item.job_id) : String(new Date(item.created_at).getTime());
}
