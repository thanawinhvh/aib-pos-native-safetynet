# Build spec: Wake Word, Local-Network KDS, Voice ID for aib-pos-native

Hand this whole file to your VS Code AI tool as the prompt. It's self-contained — the tool won't have this conversation's context, so everything it needs is here.

**Note: "Offline: menu on-device" is already built and committed** (`data/menu.ts`'s cache-then-fallback + the `useMenuOffline()`/`OFFLINE` badge in `index.tsx`, commit `d13d652`). Don't rebuild it — if it needs changes, edit what's there instead of adding a parallel implementation, or you'll get merge conflicts with the other session working on this repo.

## Context & standing rules

`aib-pos-native` is a staff-facing tablet POS app (Expo SDK 57, React Native 0.86, React 19, expo-router, TypeScript strict, `expo-dev-client` already installed so custom native modules ARE usable, unlike plain Expo Go).

- **NEVER modify any file under `/Volumes/HARVEST_HUB_CORP/aib_v2`** — read-only reference backend/platform.
- **NEVER push to remote git.**
- **No emoji anywhere in the UI** — SVG icons only via `react-native-svg`, matching the existing hand-rolled inline-icon style (24x24 viewBox, strokeWidth 1.8) in `src/components/pos/icons.tsx` and most screens.
- **All user-facing text through `react-i18next`** — add every new string to BOTH `src/i18n/locales/en.json` and `src/i18n/locales/th.json` at the same key path.
- **`useMoney()`** (from `src/data/settings.ts`) must be called as a hook at component top level if any of these features touch money.
- **`PosColors`** (from `src/constants/theme.ts`) is the fixed dark palette — no light/dark mode branching.
- Read `AGENTS.md` and `CLAUDE.md` at the repo root first for the full architecture (API client, data modules, i18n, theming conventions).

None of the 3 features below are simple "add a few lines" work — each has a real decision point that needs the user's input before (or very early in) implementation. Don't silently pick a default and build the whole thing on a guess; the wrong call here is expensive to unwind (wrong SDK, wrong architecture, or a privacy misstep).

---

## 1. Wake Word: "ไอบี้"

Voice activation trigger for the AI Waitress feature (a separate, not-yet-built feature — check with the user on its current status before assuming this needs to integrate with something that exists).

### The core problem
Expo/React Native has no built-in wake-word detection. This needs either a dedicated low-power wake-word engine or a workaround using general speech recognition. Two real options:

**Option A — Picovoice Porcupine** (dedicated wake-word engine)
- Purpose-built for this exact use case: low battery/CPU impact, runs fully on-device, designed for always-listening scenarios.
- Requires the user's own Picovoice Console account and an `AccessKey` — you cannot provision this; ask the user to sign up and provide the key.
- Requires training a CUSTOM wake word for "ไอบี้" via their console. **Verify Thai-language / custom-phrase support before committing to this path** — many wake-word engines are trained per-language on specific phoneme sets, and a custom non-English word may need their "custom wake word" training flow (check current pricing/availability for commercial use, not just their free tier limits, since this is a commercial product).
- React Native SDK exists (`@picovoice/porcupine-react-native`) — would need `expo-dev-client` (already installed) since it's a native module, not usable in plain Expo Go.

**Option B — Continuous STT + string matching**
- Run the device's speech-to-text continuously, check each transcript chunk for "ไอบี้".
- No new vendor account needed, but: much higher battery/CPU draw (full STT is far more expensive than a purpose-built wake-word model), higher latency, and higher false-negative rate (STT models aren't tuned to reliably catch one specific short phrase against background restaurant noise).

### Also needed regardless of which option
- Continuous/background microphone access has real OS permission and battery implications on both iOS and Android — plan for a clear "wake word listening" on/off toggle in settings, not an always-on-with-no-control feature.
- Check current Google Play / Apple App Store policy on always-listening apps — there are real disclosure requirements for this class of feature.

### Ask the user before starting
- Do they already have (or are willing to create) a Picovoice account, or do they prefer avoiding a new vendor dependency (Option B)?
- Confirm Thai wake-word support with Picovoice's current docs/console before assuming Option A works at all.

---

## 2. Direct KDS connection: Local Network

### Current architecture (don't assume this already supports it)
`src/app/kitchen.tsx` polls `GET /api/orders` (through the standard cloud-backed `X-API-Key` client in `src/api/client.ts`) every 10 seconds (`POLL_INTERVAL_MS = 10000`). Every kitchen ticket update round-trips through `aib_v2`'s cloud backend — there is currently no peer-to-peer or local-network-only path between two tablets.

**A prior investigation checked `aib_v2/core/aib_core/routes/bridge.py` hoping it was a reusable local-network pattern — it is NOT.** It's just an API-key pairing flow for a local print-bridge device that *still talks to the cloud* (the bridge device gets a tenant API key and calls the same cloud API, it's just physically near the printer). There is no existing peer-to-peer LAN protocol anywhere in this codebase or in `aib_v2` to extend. This is genuinely new architecture.

### Two different problems that need distinguishing first
"Direct KDS via Local Network" could mean either of these — **confirm which one with the user, they have very different designs**:
1. **Lower latency**: the 10s cloud poll feels slow, want near-instant ticket delivery when the two devices are on the same Wi-Fi.
2. **Resilience**: want kitchen tickets to keep flowing even if the internet/cloud backend is down, as long as both devices share a local network.

### If it's (1) lower latency — partially solved, but there's a real gap (correction below)
`aib_v2/core/aib_core/routes/admin_ws.py` exposes `WS /api/admin/events`, a real Redis-pub/sub-backed channel (`aib:admin:<tenant_id>`). **But re-verify before assuming it covers new orders — it doesn't, for the path that matters:**
- `order_status_update` (kitchen marks pending→cooking→ready→served) — genuinely fires via `publish_admin_event`, confirmed in `orders.py`. Real-time today.
- `order_new` — the type exists and is documented in `admin_ws.py`'s own module docstring, but grep the actual emit call sites: it's only fired from `ai_pos.py` (AI-voice-ordering path, a separate not-yet-built feature) — **never from `orders.py`'s `POST /api/orders` handler**, which is the endpoint `aib-pos-native`'s `data/order.ts`'s `addOrderItem` calls for every normal staff-added order line. That handler only does `registry.emit` (plugin webhooks — not a UI channel) and `display_ws` (customer display only).
- Net effect: subscribing `kitchen.tsx` to this WS today would make status transitions instant, but a **brand-new order line added by staff would still only appear on the next 10s poll** — the exact complaint ("feels slow") likely isn't fixed by subscribing alone.
- The real fix needs a small `aib_v2` backend addition — one more `publish_admin_event(tenant_id, {"type": "order_new", ...})` call inside `orders.py`'s `add_order` handler, alongside its existing `registry.emit`/`display_ws` calls. That is a change to `aib_v2`, which conflicts with this file's own "NEVER modify aib_v2" standing rule — needs an explicit one-time exception from the user before touching it, or the native side should subscribe to the WS for status updates only (real, partial win) while new-order latency stays poll-bound until the backend gap is fixed.

(Separately, `aib_v2/core/aib_core/routes/display_ws.py` — `WS /api/display/events` — shows `customer-display.tsx`'s current 3s poll could likely be upgraded the same way, though that wasn't asked for here.)

Only if the user confirms they specifically want a LOCAL-network-only path (not just faster-over-the-cloud) does the local-transport work below apply.

### If it's (2) resilience / local-only operation
This needs real new infrastructure:
- **Device discovery**: either mDNS/Bonjour (automatic discovery of the KDS device on the LAN — needs a native module, e.g. `react-native-zeroconf`, another new native dependency requiring `expo-dev-client`, already installed) or the much simpler "staff manually types the KDS device's local IP once in Settings" (no discovery library needed, more manual setup but far less engineering risk).
- **Local transport**: a lightweight local HTTP server or WebSocket server running on the KDS tablet that the POS tablet posts new orders to directly. This means running a SERVER on a React Native device — not something Expo does out of the box; would need a native HTTP server module or a workaround (there are RN packages for this, e.g. an embedded local server, but they add real complexity and battery/background-execution constraints on both iOS and Android).
- **Sync-back problem**: if orders can be created/updated locally while the cloud is unreachable, they eventually need to reconcile with `aib_v2`'s backend once connectivity returns — this is a real offline-sync design problem (conflict resolution, idempotency, ordering), not a small addition.

### Ask the user before starting
- Which problem (latency vs. resilience) are they actually trying to solve? This determines whether the fix is a one-line poll-interval change or a multi-week local-sync architecture.
- If resilience: how should conflicts/sync-back work when the cloud connection returns?

---

## 3. Remember regular customers' voices: Voice ID

### Read this section first — real privacy/legal stakes, not just an engineering choice
Voice ID is biometric identification — recording and matching a specific person's voiceprint to recognize them without them re-identifying themselves. In Thailand, the Personal Data Protection Act (PDPA) treats biometric data as a **special category** requiring explicit, informed consent, with real penalties for mishandling it — and equivalent rules exist in most jurisdictions (GDPR-style regimes elsewhere). This is not a "nice to have privacy note" — building and shipping this without an explicit consent flow and a clear data-retention/deletion policy is a genuine legal risk for the business, separate from whether the underlying tech works.

**Before any implementation work**, the user needs to decide (ideally with legal input, not just an engineering call):
- How is consent obtained? (An opt-in the customer explicitly agrees to, not silent background recording of anyone who talks near the tablet.)
- How long is voice data retained, and how does a customer request deletion?
- Who can access/export this data, and how is it secured at rest?

### Technical approaches (once the privacy/consent design is settled)
- **On-device speaker-embedding model**: computes a voiceprint locally, never sends raw audio to a third party — better privacy posture, but needs an on-device ML model (e.g., a TensorFlow Lite speaker-verification model) integrated via a native module.
- **Cloud speaker-recognition API**: typically higher accuracy and less on-device engineering, but sends voice biometric data to a third-party service — larger privacy/compliance surface, needs a vendor (e.g., Azure Speaker Recognition, AWS equivalent, or similar) and that vendor's own data-handling terms need checking against the consent design above.
- This is tied to the AI Waitress feature (not yet built) — check with the user whether Voice ID is meant to identify a customer speaking to the AI Waitress specifically, or a broader "recognize anyone who approaches the counter" scope, since that changes the UX and consent flow significantly.

### Ask the user before starting
- What's the consent/privacy design? Do not start building the recognition pipeline before this is answered — get it in writing if this is a real product decision, not just a chat message.
- On-device vs. cloud vendor for the speaker-recognition model.
- Exact scope: identifying customers interacting with the AI Waitress, or a broader always-on recognition scope.

---

## Summary: what each feature needs before code gets written

| Feature | Blocking decision | Who decides |
|---|---|---|
| Wake Word | Picovoice (needs user's account + Thai-language support check) vs. continuous-STT tradeoff | User |
| KDS Local Network | Latency problem vs. resilience problem — completely different designs | User |
| Voice ID | Consent/privacy/retention design — real legal exposure if skipped | User (ideally with legal input) |

Don't build ahead of these answers — a wrong guess on any of the three is expensive to unwind.
