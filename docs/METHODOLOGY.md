# METHODOLOGY — where every claimed number comes from

No number appears on a slide or in the video unless its formula is here and its
raw evidence is committed (screenshots, timestamps, script output).

## 1. Manual baseline: "~21.5 hours by hand"
This is a **labeled estimate, not a filmed personal experiment** — and we say so
on the slide ("estimate" is printed next to the number, same as any standard
before/after pitch comparison). We deliberately did not have the founder
film himself hand-writing tests: his own speed at manual test-authoring isn't
a valid proxy for "typical engineer pace" either way, so it would have made the
number *less* defensible, not more — and it fights the pitch's own thesis
(the founder's edge is AI-orchestration, not manual grunt coding).

Extrapolation table (all inputs visible, each line independently justifiable
if a judge asks):

| Task | Basis | Hours |
|---|---|---|
| Audit codebase for risks (read + note) | typical mid-level dev, conservative | 4.0 |
| Jest/ts-jest config on Expo (no recipe) | our own spike took ~1h WITH AI help; manual trial-and-error typically 2-3x that | 3.0 |
| ~70 characterization tests | industry-standard pace: ~9-10 min/test incl. edge-case thinking for money-path code | ~11.0 |
| Secret migration + env plumbing + verify | touch 4 files + manual retest | 1.5 |
| README + ONBOARDING from scratch | writing + fact-checking against code | 2.0 |
| **Total** | | **≈21.5** |

- SafetyNet wall-clock: sum of phase timestamps from the pipeline logs (shown on screen).

## 2. "Parallel 25 min vs sequential 70 min"
- Sequential baseline = **sum of per-agent solo run times from Day 1** (each agent
  was run alone first, same repo tag, timestamps logged). We do NOT re-run the
  whole pipeline sequentially just to make a number — same work, measured once.
- Parallel time = wall-clock of the Day 2 hero run (Phase 2 start → all merged).
- Confound note: Day 2 agents benefit from Day 1 learnings; we say so.

## 3. Coverage / test counts
- `npx jest --coverage --coverageReporters=json-summary` → `coverage-summary.json`,
  parsed by `scripts/scorecard.sh`. "Money modules" = order.ts, menu-options.ts,
  api/client.ts (list fixed before the run, not cherry-picked after).

## 4. Secrets: "1 → 0"
- Before: hardcoded tenant key in `src/api/client.ts` (grep + gitleaks evidence,
  commit hash of the baseline shown). The exposed key was rotated server-side
  (dead credential) — which is why we can show it on screen.
- After: grep for the literal returns nothing; startup fails loudly without env.
- Honest limit: the key still exists in git history; history rewrite out of scope.

## 5. Regression Drill timing
- "Caught in ___ seconds" = jest wall-clock from the drill run log, not a claim.
- The drill is **seeded** (defect injected deliberately) and labeled as such
  everywhere it appears. Pattern menu: docs in `prompts/phase3-drill.md`.

## 6. Bobcoin cost ledger
- `COSTS.md`: balance recorded after every phase → per-phase burn. Presented as
  the workflow's operational cost (what it would cost a team to run this).
