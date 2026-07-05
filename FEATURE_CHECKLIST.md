# Feature Checklist — aib-pos-native ↔ aib_v2 parity

Given by the user 2026-07-06. Tracked here so status survives across sessions and both Claude Code and VS Code can see/update it. Legend: `[x]` done · `[~]` partial/gap noted · `[ ]` not started.

## 1. POS หลัก — ระบบหน้าร้าน
- [x] รับออเดอร์ / จัดการบิล — `index.tsx`, `bills.tsx`, `bill-detail.tsx`
- [x] จัดการเมนู / ราคา / รูป — `menu-manage.tsx`
- [~] จัดการโต๊ะ / โซน — table switching + open-tables list exists; no "zone" grouping concept exists in aib_v2 either (checked backend routes, nothing zone-related found)
- [x] เปิด-ปิดกะ — shift gate + close-shift modal in `index.tsx`
- [x] ชำระเงินสด / PromptPay QR — `payment-modal.tsx`
- [~] บัตรเครดิต / ตรวจสลิปอัตโนมัติ — `credit_card` is already a payment method option; automatic slip verification is NOT wired in. aib_v2 has a real `core/aib_core/payments/slip_verify.py` module that aib-pos-native doesn't call yet.
- [x] Buffet Mode — `buffet-manage.tsx`
- [x] การจอง (Bookings) — `bookings.tsx` (AsyncStorage-only; no backend endpoint exists for this in aib_v2 either)

## 2. จอแสดงผล — Display Screens
- [x] Kitchen Display (KDS) — `kitchen.tsx`
- [x] Bar Monitor — `bar-monitor.tsx`
- [ ] QR Menu สำหรับลูกค้า — not built. aib_v2 has `PublicMenu.tsx` / `pub_menu.py` as a separate customer-phone web surface, not a tablet screen. **Needs scope clarification**: does the tablet need to *display/print* a QR linking there, or is this asking about the public menu page itself (which already exists in aib_v2)?
- [x] Customer Display (จอโต๊ะ) — `customer-display.tsx`

## 3. INVENTORY & รายงาน
- [~] Dashboard & KPI — aib_v2's `Dashboard.tsx` is 1117 lines, far more elaborate than the summary cards in `reports.tsx`. Not at parity.
- [x] รายงานยอดขาย — `reports.tsx`
- [x] Morning Report — `reports.tsx` (`POST /api/reports/daily_close`)
- [~] Export PDF / CSV — CSV done (`reports.tsx`, via `Share.share()`); PDF export not found anywhere, including in aib_v2 itself
- [x] ดูสต็อก (Stock) — `stock.tsx`
- [x] Stock Count (นับสต็อก) — `stock.tsx` count mode

## 4. ทีมงาน — Team Management
- [x] จัดการพนักงาน / บทบาท — `staff-login.tsx` + `staff-manage.tsx`

## 5. AI & MUSIC
**Correction (2026-07-06):** AI Music/MuseGen IS meant to be a native tab in aib-pos-native itself — the user's explicit intent is a differentiator feature ("no other POS has AI music generation built in"), with a real in-app music player, not just an admin-side billing concern. Full build spec written to `AI_MUSIC_BUILD_SPEC.md` (self-contained handoff prompt for the user's VS Code AI tool) after deep-reading aib_v2's `Music.tsx`/`MusicCreate.tsx`/`JingleCreate.tsx`/`music.py`/`musegen_client.py`/`auth.py` (~3300 lines total). Key findings: real generation/credit endpoints live in `auth.py` not `music.py`; MuseGen (backed by Suno) needs a 3rd auth mechanism (JWT w/ `musegen_token` claim); polling timeout must be 6 minutes (Suno takes 2-5 min, a prior 60s timeout was empirically too short); "Exclusive Song" flag doesn't exist anywhere in aib_v2 yet (needs new backend work, a blocker); top-up has no real payment processor wired up (money-safety gap); `JingleCreate.tsx` may be dead/duplicate code.
- [ ] MuseGen เครดิต/เดือน (reset) — tablet feature, needs credit-balance display + consumption wired in
- [ ] MuseGen Bonus ตอนสมัคร (ไม่หมดอายุ) — tablet feature
- [ ] เติมเครดิตเพิ่มเอง (Top-up) — tablet feature, needs a payment flow (likely reuses existing PromptPay/card patterns)
- [ ] Exclusive Song (เพลงประจำร้าน) — tablet feature, the generation flow + in-app player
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
- [ ] Wake Word 100%: "ไอบี้" — needs a wake-word engine decision before building. Expo/RN has no built-in wake-word detection; options are a specialized on-device engine (e.g. Picovoice Porcupine — needs the user's own console AccessKey, and Thai-language wake-word support needs checking) vs. continuous STT transcript-matching (much heavier on battery, higher latency/false-negative risk, but no new vendor account needed). This is tied to the "AI Waitress" feature in category 5, which the user is routing to VS Code.
- [ ] เชื่อม KDS โดยตรง: Local Network — checked `aib_v2/core/aib_core/routes/bridge.py` hoping to extend an existing pattern; it's actually just an API-key pairing flow for a local print-bridge device that still talks to the cloud, not a peer-to-peer LAN protocol. This would be genuinely new architecture (mDNS-style device discovery + a local WebSocket/HTTP channel bypassing the cloud API `kitchen.tsx` currently polls every 10s). Needs the user's intent confirmed: full cloud bypass, or just a lower-latency fallback when the cloud is slow/down?
- [ ] จำเสียงลูกค้าประจำ: Voice ID — speaker-recognition biometrics, tied to the AI Waitress feature. Real privacy/legal considerations (biometric voice data, consent, retention) need a stance before any implementation, on top of the vendor/on-device-model decision.
