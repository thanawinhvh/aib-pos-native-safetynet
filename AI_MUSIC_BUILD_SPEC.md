# Build spec: AI Music tab for aib-pos-native

Hand this whole file to your VS Code AI tool as the prompt. It's self-contained — the tool won't have this conversation's context, so everything it needs is here.

## Context

`aib-pos-native` is a staff-facing tablet POS app (Expo SDK 57, React Native 0.86, React 19, expo-router, TypeScript strict). This is a NEW feature: an "AI Music" tab, generating copyright-free background/theme music via a third-party service (MuseGen, backed by Suno under the hood) — a product differentiator ("no other POS has AI music generation built in"). The user wants a real in-app music player, not just an admin/billing screen.

## Standing rules — do not violate these

- **NEVER modify any file under `/Volumes/HARVEST_HUB_CORP/aib_v2`** — it's the read-only reference backend/platform. Everything below describes what it does; you're porting the *client* side into `aib-pos-native`, not touching `aib_v2`'s code. If a feature needs a NEW backend endpoint that doesn't exist yet (see "Gaps" below), that's a blocker to flag back to the user, not something to route around by editing `aib_v2`.
- **NEVER push to remote git.**
- **No emoji anywhere in the UI** — SVG icons only, via `react-native-svg`, matching the hand-rolled inline-icon style already used throughout `src/components/pos/icons.tsx` and most `src/app/*.tsx` screens (24x24 viewBox, strokeWidth 1.8).
- **All user-facing text through `react-i18next`** — add every new string to BOTH `src/i18n/locales/en.json` and `src/i18n/locales/th.json` at the same key path, use `t('namespace.key', {interpolation})`. Don't hardcode strings.
- **`useMoney()` (from `src/data/settings.ts`) must be called as a hook at component top level** — not conditionally, not inside callbacks — React Compiler memoizes JSX by visible dependencies and this hook is specifically designed around that.
- **`PosColors`** (from `src/constants/theme.ts`) is the fixed dark palette — this app never responds to system light/dark mode. Don't use the separate `Colors` export (unused Expo-starter leftover).
- Read `AGENTS.md` and `CLAUDE.md` at the repo root first — they document the full architecture (API client, data modules, i18n, theming, shift gating, money/tax conventions) in more depth than this file repeats.

## Third-party service: MuseGen (backed by Suno)

- Base URL: `https://app.musegenx1000.com` (referred to as `MUSEGEN_URL` in the backend). The app's own backend (`aib_v2`) proxies all calls — the tablet never talks to MuseGen directly, it talks to `aib_v2`'s API, which talks to MuseGen server-side.
- **Auth is a THIRD auth mechanism in this app**, distinct from the existing tenant `X-API-Key` (used for menu/orders/etc, see `apiGet`/`apiPost` in `src/api/client.ts`) and the existing staff JWT (`apiGetAuth`/`apiPostAuth`, from `src/data/auth.ts`'s `login()`). MuseGen login (`POST /auth/musegen/login` with MuseGen username/password) returns an AIB-issued JWT that additionally carries a `musegen_token` claim and a `tenant_id` claim — confirm with the user or by testing whether this reuses the SAME token slot as staff auth (`setAuthToken`/`getAuthToken` in `client.ts`) or needs its own parallel token store. This is genuinely ambiguous from reading the backend alone; don't guess silently — either test against the real backend or ask.

### Endpoints (all live in `aib_v2/core/aib_core/routes/auth.py`, NOT `music.py` — a common mistake when skimming the codebase)

| Method | Path | Auth | Request | Response |
|---|---|---|---|---|
| POST | `/auth/musegen/login` | none | `{username, password}` | `{id, username, display_name, email, level, gg_balance, access_token, expires_in}` |
| GET | `/auth/music/history` | Bearer JWT w/ `musegen_token` claim | query: `limit, offset, style?, days?, q?` | `MusicHistoryItem[]` |
| GET | `/auth/music/credits` | Bearer JWT w/ `tenant_id` claim | — | `{monthly, bonus, total, unlimited, alloc}` |
| POST | `/auth/music/topup` | Bearer JWT | `{credits: int}` (1-10000) | `{ok, bonus_after, added}` |
| POST | `/auth/music/create` | Bearer JWT | `{idea, title?, style, mood, lyrics, instrumental}` | `{ok, job_id, title, audio_url, image_url, status, v2_audio_url, v2_status, detail}` |
| POST | `/auth/music/cut` | Bearer JWT | `{audio_url, seconds(1-90,default 8), fade_out(0-5,default 1.5), mode:"jingle"\|"ad"}` | `{ok, url, start, length, source_duration, message}` |

`style`/`mood` are freeform strings, not validated server-side against an enum — the reference frontend offers fixed pick-lists (see below) but the backend accepts anything.

### Endpoints in `music.py` (playlist bookmarking only — tenant `X-API-Key` auth, no JWT needed)

Bookmark/organize songs that already exist in MuseGen history into named playlists. Fully separate concern from generation — you can build generation without this, or ship both.

| Method | Path | Body | Response |
|---|---|---|---|
| GET/POST | `/playlist` | `{musegen_song_id, title, style?, audio_url, image_url?, mood?}` | legacy default-playlist accessor |
| GET/POST/PATCH/DELETE | `/playlists`, `/playlists/{id}` | `{name}` | multi-playlist CRUD, 409 on name collision, can't delete default or last playlist |
| GET/POST/DELETE | `/playlists/{id}/songs`, `/playlists/{id}/songs/{item_id}` | same song shape | per-playlist song membership |

## Critical timing constants — hard-won, don't invent your own

- The `/auth/music/create` call to MuseGen has a server-side 25-second HTTP timeout — **shorter than typical generation time**. Suno generation takes 2-5 minutes. This means the "immediate `audio_url` in the response" path is the RARE case; the common case is a `"queued"` status with an empty `audio_url`, and the client must poll.
- Poll `GET /auth/music/history` every **5 seconds**, for up to **6 minutes** max (a shorter 60s timeout was tried before and songs frequently hadn't appeared yet — this 6-minute value is empirically tuned, don't shorten it).
- There is no reliable job-ID/webhook to match a finished song to your specific request — MuseGen may even rename the song server-side with an AI-generated title. The reference implementation's workaround: snapshot the full set of existing history-item IDs right before submitting a generation request, then after each poll, treat any NEW id (not in that snapshot) that now has a non-empty `audio_url` as "your" result. Replicate this heuristic (or find a better one if MuseGen's actual API — not this proxy — exposes a real job-status endpoint; worth checking their docs before assuming the workaround is necessary).
- Show a progress indicator during the wait — the reference uses a fake linear progress bar easing to 90% over 50 seconds, then jumping to 100% on actual completion. Match this or design your own, but don't leave the UI static for up to 6 minutes with no feedback.

## Credits model

- Two credit pools per restaurant: `monthly` (resets on a cadence — the reset job itself wasn't found in the files read; ask or search wider if this matters for the port) and `bonus` (signup bonus + top-ups, never expires/resets).
- `-1` in either pool is the "unlimited" sentinel (Enterprise plan) — `total` is also reported as `-1` in that case, don't sum it.
- Deduction order: monthly drained first, then bonus. A credit is only deducted if the create call returns a truthy `job_id` — the common "queued" (timeout) response has `job_id: null`, so **a queued request does not immediately consume a credit at request time**. It's unconfirmed whether a queued job that later completes ever gets billed — flag this as an open question if it matters for the port's correctness.
- Pre-flight gate: if credits are exhausted and not unlimited, `/auth/music/create` 402s immediately without even calling MuseGen. Mirror this client-side too (disable the Generate button) so users get instant feedback instead of waiting for a round-trip.
- **Gap: top-up has no real payment processor wired up in `aib_v2` today** — `/auth/music/topup` just adds credits directly, with a code comment saying payment integration is deferred. Don't build a customer-facing "buy credits" flow that calls this endpoint as-is without a real payment gate in front of it — that's a live money/security gap in the reference platform, not something to copy. Flag this back to the user rather than shipping it silently.

## Audio storage & playback — two URL namespaces, don't cross them

- Full generated songs live entirely on MuseGen's infrastructure. `audio_url`/`image_url` from the API may be relative — resolve against `MUSEGEN_URL` (`https://app.musegenx1000.com`) if so, absolute URLs pass through unchanged.
- Short "cut" clips (jingles/ads, via `/auth/music/cut`) are downloaded server-side and re-hosted on `aib_v2`'s own origin at `/media/{tenant_id}/{filename}` — resolve these against the API base URL (same one `src/api/client.ts` derives for everything else), NOT `MUSEGEN_URL`. Mixing the two prefixes 404s. Write ONE resolver function that knows which namespace a given URL belongs to (the reference codebase has 2-3 near-duplicate resolver functions across files — don't repeat that mistake).
- Format is MP3 throughout.
- For playback, use **`expo-audio`** (NOT the older `expo-av` — confirmed as the current SDK 57 recommendation). Basic API:
  ```tsx
  import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
  const player = useAudioPlayer(audioUrl);
  const status = useAudioPlayerStatus(player); // status.currentTime, status.duration, status.playing
  player.play(); player.pause();
  ```
  You'll need to add `expo-audio` to `package.json` — it's not currently installed.
- The reference web app has 3 different custom player implementations (a plain `<audio controls>`, a compact `MiniPlayer`, an `InlinePlayer`) plus a global `useMusicPlayer` context for the library view. For a first tablet port, one shared player component (compact play/pause + progress bar, using the hooks above) used consistently everywhere is simpler and probably sufficient — don't feel obligated to replicate 3 separate player UIs.

## UI content reference (Thai labels from the reference app, for i18n)

Style options: `ลูกทุ่ง, ลูกกรุง, สตริง, Thai Pop, Thai Hip Hop, Bossa Nova, Jazz, Lo-fi, EDM, Rock, R&B, Classical`
Mood options: `สนุกสนาน (Fun), โรแมนติก (Romantic), ผ่อนคลาย (Relaxed), เศร้า (Sad), มีพลัง (Energetic), ลึกซึ้ง (Deep), สดใส (Bright), ชิลล์ (Chill), นุ่มนวล (Soft)`
Status labels: เสร็จแล้ว (Done) / เข้าคิว (Queued) / กำลังสร้าง (Generating) / ล้มเหลว (Failed)
Key copy: "เครดิต MuseGen" (MuseGen Credits), "เดือนนี้" (This month) / "Bonus", "หมดแล้ว" (Exhausted), footer tagline "Powered by MuseGen AI · เพลงปลอดลิขสิทธิ์" (copyright-free music)
Suno's raw `style` field on history items contains song-structure noise (`Intro`, `Verse`, `Chorus`, `Bridge`, `Breakdown`, `Pre-`, `Outro`) — strip these before displaying (the reference calls this `cleanStyle()`).

## Gaps in the reference implementation — don't silently port these as-is

1. **No "Exclusive Song" (restaurant theme song) concept exists anywhere in `aib_v2`'s current code** — no `is_exclusive` flag on songs, no dedicated endpoint. This is a new design, not a port. It likely needs a new field/endpoint in `aib_v2` itself (which this tool cannot modify per the standing rule above) — flag this back to the user as a blocker before building UI for it that has nowhere to persist to.
2. **No payment processor behind credit top-up** (see Credits section above).
3. **`JingleCreate.tsx` may be dead/orphaned code** — it duplicates jingle/ad generation logic that also exists (with better guided-input UX) inside `MusicCreate.tsx`'s tab system, and isn't obviously reachable from the main `Music.tsx` screen. Recommend building the jingle/ad flow ONCE, matching `MusicCreate.tsx`'s structured-fields approach (shop name / slogan / promo fields, which the code comments explain exist because "restaurant owners don't know what to type into a blank idea box") rather than porting both implementations.
4. **History fetching re-downloads the entire catalog every call** (paginates in batches of 500 across all of MuseGen's history, then filters client-side) — don't replicate this blindly; check whether MuseGen's actual API supports server-side filtering before assuming you need the same workaround.

## Suggested v1 scope

1. A MuseGen login flow (separate from staff login) — confirm/test the JWT-reuse question above before implementing.
2. One "Music" tab (`src/app/music.tsx`) with:
   - Credit balance display (monthly/bonus/unlimited), matching the pre-flight gate logic
   - A generation form: idea/title/style/mood/instrumental+lyrics fields for song mode, guided shop-name/slogan/promo fields for jingle/ad mode (one shared flow, not two)
   - Queued/generating progress state using the exact timing constants above
   - A history/library list with playback via `expo-audio`
3. Playlist CRUD (`src/data/music.ts` wrapping the `music.py` endpoints) as a secondary addition once generation works end-to-end.
4. New data module `src/data/music.ts` (mirroring the existing `src/data/buffet.ts`/`src/data/staff.ts` pattern), new screen `src/app/music.tsx`, wire into `src/components/pos/settings-modal.tsx`'s `PAGES` array (see how `delivery`/`buffet-manage`/etc are already wired there), add all new strings to both locale files, run `npx tsc --noEmit` clean before considering it done.

## Explicitly flag back to the user, don't guess

- Whether MuseGen login reuses the existing staff-JWT token slot or needs a separate one
- The "Exclusive Song" backend gap (needs `aib_v2` changes this tool can't make)
- The top-up payment-processor gap (real money-safety question)
- Whether to build `JingleCreate`'s standalone flow at all, or skip it as likely-dead code
