# Feature Checklist — aib-pos-native ↔ aib_v2 parity

Given by the user 2026-07-06. Tracked here so status survives across sessions and both Claude Code and VS Code can see/update it. Legend: `[x]` done · `[~]` partial/gap noted · `[ ]` not started.

> **aib_v2 "production" = the Contabo VPS (`194.233.85.105`), not any git branch (2026-07-06).** Confirmed from aib_v2's own `CLAUDE.md` ("Deploy workflow — actual, not git push") and `.github/workflows/main.yml` (manual `workflow_dispatch` only, push trigger deliberately removed). Deploy is `rsync`/`scp`/`docker cp` run by hand from the Mac to the VPS — there is no branch guaranteed to match what's live, and aib_v2 has a documented 2026-06 incident of exactly this confusion breaking prod. Don't infer "production" from `main` vs other branches; when it matters, ask the user what's actually live. Separately, per aib_v2's own safety rule: editing the dev repo is authorized broadly, but deploying/restarting/`docker cp`-ing to the live VPS always needs the user's explicit OK in that session, regardless of standing edit authorization.

## 1. POS หลัก — ระบบหน้าร้าน
- [x] รับออเดอร์ / จัดการบิล — `index.tsx`, `bills.tsx`, `bill-detail.tsx`
- [x] จัดการเมนู / ราคา / รูป — `menu-manage.tsx`
- [~] จัดการโต๊ะ / โซน — table switching + open-tables list exists; no "zone" grouping concept exists in aib_v2 either (checked backend routes, nothing zone-related found)
- [x] เปิด-ปิดกะ — shift gate + close-shift modal in `index.tsx`
- [x] ชำระเงินสด / PromptPay QR — `payment-modal.tsx`
- [~] บัตรเครดิต / ตรวจสลิปอัตโนมัติ — `credit_card` is already a payment method option. **Checked further (2026-07-06): this is currently blocked, not just unwired.** `verify_slip()` (`payments/slip_verify.py`, a real 4-strategy cascade: local QR → GPT Vision → Slip2GO → Thunder) is only ever called from two CUSTOMER-facing surfaces — `pub_checkout.py`'s public `POST /checkout/{table_token}/slip` (no staff auth, keyed by table token) and `line_bot.py`'s LINE chat handler. There is no staff/tenant-authed endpoint anywhere in aib_v2 that a POS tablet could call to verify a slip a customer shows the cashier at the counter. Building this needs a new `aib_v2` backend endpoint (e.g. `POST /api/bills/{id}/verify-slip` using the existing staff JWT + X-API-Key auth, wrapping the same `verify_slip()`), which this session can't add.
- [x] Buffet Mode — `buffet-manage.tsx`
- [x] การจอง (Bookings) — `bookings.tsx` (AsyncStorage-only; no backend endpoint exists for this in aib_v2 either)

## 2. จอแสดงผล — Display Screens
- [x] Kitchen Display (KDS) — `kitchen.tsx`
- [x] Bar Monitor — `bar-monitor.tsx`
- [x] QR Menu สำหรับลูกค้า — **built 2026-07-06**, `app/qr-menu.tsx` + `getRestaurantInfo()` in `data/settings.ts`. Blocker (1) resolved: `GET /api/settings/restaurant-info` already exists, tenant-authed, returns `{slug, name, plan}` — no new aib_v2 endpoint needed. Blocker (2) (no installable QR-encoding library) worked around by rendering the code via a public QR-image service (`api.qrserver.com`) instead of a native dependency — zero new deps, swap for a real library later if wanted. Points at `https://aibpos.app/m/{slug}` (user confirmed 2026-07-06: dropping the custom `real.aroix1000.net` domain, standardizing on `aibpos.app` as a generic multi-tenant customer). Plain URL text shown below the QR as a fallback. Deliberately scoped to the restaurant-wide menu link only — did NOT build the per-table ordering QR (`POST /api/menu/tables/qr-token` exists but mints a new token per call, no idempotent lookup-by-table; also overlaps with the "online ordering" category the user asked to discuss separately). Verified end-to-end via browser preview: loading→error (no backend) state, mocked-success state with a real rendered QR code (the preview browser could actually reach the external image service), and the settings-modal entry point/navigation all confirmed working.
- [x] Customer Display (จอโต๊ะ) — `customer-display.tsx`

## 3. INVENTORY & รายงาน
- [~] Dashboard & KPI — aib_v2's `Dashboard.tsx` is 1117 lines, far more elaborate than the summary cards in `reports.tsx`. Not at parity. **Incremental improvement 2026-07-06** (commit `8a1b2f5`): added an Avg. Bill card and a "±N% vs yesterday" delta on the Total Paid card, both derived from data the existing endpoints already return (no new backend) — `GET /api/reports/charts` already accepted a `date` param that wasn't being used for a comparison day. Verified by mocking `window.fetch` for both a positive and negative delta. Still a large gap to full `Dashboard.tsx` parity, but a real, low-risk step.
- [x] รายงานยอดขาย — `reports.tsx`
- [x] Morning Report — `reports.tsx` (`POST /api/reports/daily_close`)
- [~] Export PDF / CSV — CSV done (`reports.tsx`, via `Share.share()`); PDF export not found anywhere, including in aib_v2 itself
- [x] ดูสต็อก (Stock) — `stock.tsx`
- [x] Stock Count (นับสต็อก) — `stock.tsx` count mode

## 4. ทีมงาน — Team Management
- [x] จัดการพนักงาน / บทบาท — `staff-login.tsx` + `staff-manage.tsx`

## 5. AI & MUSIC
**Correction (2026-07-06):** AI Music/MuseGen IS meant to be a native tab in aib-pos-native itself — the user's explicit intent is a differentiator feature ("no other POS has AI music generation built in"), with a real in-app music player, not just an admin-side billing concern. Full build spec written to `AI_MUSIC_BUILD_SPEC.md` (self-contained handoff prompt for the user's VS Code AI tool) after deep-reading aib_v2's `Music.tsx`/`MusicCreate.tsx`/`JingleCreate.tsx`/`music.py`/`musegen_client.py`/`auth.py` (~3300 lines total). Key findings: real generation/credit endpoints live in `auth.py` not `music.py`; MuseGen (backed by Suno) needs a 3rd auth mechanism (JWT w/ `musegen_token` claim); polling timeout must be 6 minutes (Suno takes 2-5 min, a prior 60s timeout was empirically too short); "Exclusive Song" flag doesn't exist anywhere in aib_v2 yet (needs new backend work, a blocker); top-up has no real payment processor wired up (money-safety gap); `JingleCreate.tsx` may be dead/duplicate code.

**v1 built 2026-07-06** (this session, not VS Code) — `data/music.ts`, `app/music-login.tsx`, `app/music.tsx`, commit `12b4fd8`. MuseGen login (own separate token slot from staff auth — see the spec's open question, still unresolved), mode tabs (song/jingle/ad) with structured guided fields for jingle/ad, credits badge (advisory-only, doesn't block generation on a failed fetch), fake progress bar + baseline-snapshot polling matching the exact timing constants, history list. Verified via browser preview with a seeded fake session — all endpoints fire correctly (`/auth/musegen/login`, `/auth/music/credits`, `/auth/music/history`, `/auth/music/create`). Playback uses `Linking.openURL()` as a placeholder since `expo-audio` can't be installed from this sandbox (no network access) — one-line swap once it's actually added to package.json from an environment that can reach npm.
- [x] MuseGen เครดิต/เดือน (reset) — credits badge in `music.tsx`, reads `GET /auth/music/credits`. The monthly-reset cron itself lives server-side in aib_v2 (not found in the files read, presumably elsewhere) — tablet just displays whatever the backend reports.
- [~] MuseGen Bonus ตอนสมัคร (ไม่หมดอายุ) — displayed (bonus pool is part of the credits response), but the signup-bonus-grant trigger itself is backend-side and wasn't found in the files read
- [ ] เติมเครดิตเพิ่มเอง (Top-up) — not built yet; `POST /auth/music/topup` exists but has no real payment processor behind it in aib_v2 itself (direct credit-add, explicitly commented as a stopgap) — building a customer-facing buy-credits UI on top of that as-is would be a real money-safety gap, not just a missing feature
- [x] Exclusive Song (เพลงประจำร้าน) — generation flow + history list built; the *"mark as exclusive/theme song"* flag specifically is NOT built, since no such concept exists anywhere in aib_v2 yet (would need new backend work this session can't do)
- [x] เพลย์ลิสต์ (not a literal checklist item, added 2026-07-06 as a prerequisite for the "music player ให้เปิดเพลงได้เลยในเครื่อง" — a one-off generated song isn't background music without a way to organize it into a playlist) — full CRUD against aib_v2's existing `/api/music/playlists*` (tenant-authed, no MuseGen login needed): list/create/delete playlists, view/add/remove songs, quick-add from History to the default playlist. Rename intentionally skipped (RN has no cross-platform text-input Alert; lowest-value CRUD piece, not worth a modal for).
- [ ] AI Waitress น้องไอบี้ — still unclear if this is meant as a tablet feature too, or stays admin/customer-web-only; not yet asked
- [ ] AI Voice (นาที/เดือน) — tied to AI Waitress, same open question
- [ ] Teach AI (สอน AI รู้จักร้าน) — tied to AI Waitress, same open question

## 6. ONLINE & DELIVERY — mostly a different surface
- [ ] Exclusive Website (หน้าร้าน) — aib_v2's own public site, not a tablet screen
- [ ] สั่งออนไลน์ — customer self-order web flow (`pub_order.py`, `pub_checkout.py`), not a tablet screen
- [ ] LINE Bot — backend webhook integration (`line_bot.py`, `line_menu.py`), not a tablet screen
- [ ] LINE Delivery — `line_order.py` / `line_payment.py` / `line_session.py`, not a tablet screen
- [~] Rider App + GPS Tracking — built the STAFF-facing delivery *monitor* (`delivery.tsx`: order board + rider online status) 2026-07-06. Did NOT build the rider's own app (aib_v2 has `RiderPage.tsx` / `RiderLoginPage.tsx` / `rider.py` — a separate persona's app), and deliberately skipped the live GPS map (would need `react-native-maps`, a new native dependency nothing else in this project uses)
- [ ] Customer Live Tracking — customer-facing package tracking (`TrackingPage.tsx`), not a tablet screen

## Open scope question (asked 2026-07-06, unresolved)
Categories 5 and 6 are largely **not** tablet-POS screens — they're a public website, a LINE OA bot backend, a separate rider mobile app, and third-party AI service integrations. Need a decision: should these be tracked here as "aib_v2 has it / doesn't" status only, or does the user want actual new builds — and if so, in what repo (not `aib_v2`, which is read-only reference only per standing rule)? User said "มาคุยกันก่อน" (let's discuss first) — still open, user is routing this discussion to their VS Code session instead.

## 7. Tablet-side additions (given 2026-07-06, separate from the AI-avatar work above)
- [x] ทำงาน Offline: เมนูในเครื่อง — `data/menu.ts` cache-then-fallback via AsyncStorage + `OFFLINE` badge in `index.tsx`. Verified by seeding a fake cache and reloading with no backend reachable.
- [ ] Wake Word 100%: "ไอบี้" — needs a wake-word engine decision before building (Picovoice Porcupine vs. continuous STT). Full build spec + tradeoffs in `HARDWARE_VOICE_BUILD_SPEC.md`.
- [x] เชื่อม KDS โดยตรง: Local Network — **resolved (2026-07-06):** the `order_new` gap described below is fixed — `orders.py`'s `add_order` now calls `publish_admin_event(tenant_id, {"type": "order_new", ...})` (confirmed present in the working tree, uncommitted on `feat/onto-main`). Both `order_new` and `order_status_update` fire correctly now; `kitchen.tsx`/`bar-monitor.tsx` already subscribe via `useAdminEvents`. The "never modify aib_v2" blocker no longer applies — user granted open edit authorization 2026-07-06 ("เปิดกว้าง แก้ได้ตามที่เห็นควร"). Original half-verified note kept below for history.
  - _(superseded)_ the admin_ws claim below was only half-verified. `WS /api/admin/events` is real, but `orders.py`'s staff-facing `POST /api/orders` (what `data/order.ts`'s `addOrderItem` actually calls — the normal "add item to bill" path every native POS order goes through) does **NOT** call `publish_admin_event` at all; it only calls `registry.emit` (plugin webhooks, not UI) and `display_ws` (customer display only). The `order_new` event genuinely exists, but only fires from `ai_pos.py` (AI-voice-ordering path, confirmed at line 613-615) — a different, not-yet-built feature. `order_status_update` fires correctly on status PATCH. Full detail in `HARDWARE_VOICE_BUILD_SPEC.md`.
- [ ] จำเสียงลูกค้าประจำ: Voice ID — speaker-recognition biometrics, tied to the AI Waitress feature. Real privacy/legal considerations (PDPA — biometric voice data, consent, retention) need a stance before any implementation. Full detail in `HARDWARE_VOICE_BUILD_SPEC.md`.

**User routed these 3 (not offline-menu, which is already done) to their VS Code AI tool** — see `HARDWARE_VOICE_BUILD_SPEC.md` for the full self-contained handoff prompt. This session owns AI Music instead (see `AI_MUSIC_BUILD_SPEC.md`).
