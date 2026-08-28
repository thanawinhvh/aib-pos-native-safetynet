#!/usr/bin/env bash
# SafetyNet scorecard — every number on the slide comes from this script.
# Usage: bash scripts/scorecard.sh [label]   (label: "before" | "after" | any tag)
# Appends a dated section to SCORECARD.md. Formulas: docs/METHODOLOGY.md.
set -uo pipefail

LABEL="${1:-snapshot}"
OUT="SCORECARD.md"
NOW="$(date '+%Y-%m-%d %H:%M %Z')"

section() { printf '\n%s\n' "$1" >> "$OUT"; }

echo "## Scorecard — ${LABEL} (${NOW})" >> "$OUT"

# 1) Tests + coverage (money modules) ---------------------------------------
if npx jest --coverage --coverageReporters=json-summary --silent > /dev/null 2>&1; then
  TESTS=$(npx jest --listTests 2>/dev/null | wc -l | tr -d ' ')
  PASSING=$(npx jest --silent 2>&1 | grep -Eo '[0-9]+ passed' | grep -Eo '[0-9]+' | head -1)
  section "- Test files: ${TESTS} · passing tests: ${PASSING:-0}"
  if [ -f coverage/coverage-summary.json ]; then
    node -e '
      const s = require("./coverage/coverage-summary.json");
      const money = Object.entries(s).filter(([k]) => /order|money|menu-options|client/.test(k));
      for (const [file, v] of money)
        console.log(`- coverage ${file.split("/").slice(-2).join("/")}: ${v.lines.pct}% lines`);
      console.log(`- coverage TOTAL: ${s.total.lines.pct}% lines`);
    ' >> "$OUT"
  fi
else
  section "- Tests: NO TEST RUNNER CONFIGURED (jest exits non-zero) — 0 tests, 0% coverage"
fi

# 2) Secrets ----------------------------------------------------------------
HARDCODED=$(grep -rn "sk-\|API_KEY *= *['\"]" src/ --include='*.ts' 2>/dev/null | grep -cv 'process.env' || true)
section "- Hardcoded credential lines in src/: ${HARDCODED:-0}"
if command -v gitleaks > /dev/null 2>&1; then
  LEAKS=$(gitleaks detect --no-banner --exit-code 0 2>/dev/null | grep -c 'Finding:' || true)
  section "- gitleaks findings (working tree): ${LEAKS:-0}"
else
  section "- gitleaks: not installed (grep fallback only)"
fi

# 3) Docs -------------------------------------------------------------------
if grep -qi 'expo\|create.*app\|welcome' README.md 2>/dev/null && ! grep -qi 'pos\|restaurant\|bill' README.md 2>/dev/null; then
  section "- README: starter-template residue (no domain content)"
else
  section "- README: domain-specific ($(wc -l < README.md | tr -d ' ') lines)"
fi
[ -f docs/ONBOARDING.md ] && section "- ONBOARDING.md: present" || section "- ONBOARDING.md: missing"

# 4) Size (context for effort claims) ---------------------------------------
if command -v cloc > /dev/null 2>&1; then
  cloc src --quiet --csv 2>/dev/null | tail -1 | awk -F, '{printf "- Size: %s files, %s LOC (src/)\n", $1, $5}' >> "$OUT"
else
  section "- Size: $(find src -name '*.ts' -o -name '*.tsx' | wc -l | tr -d ' ') TS files, $(cat $(find src -name '*.ts' -o -name '*.tsx') 2>/dev/null | wc -l | tr -d ' ') lines (cloc not installed — raw wc)"
fi

echo "scorecard: appended '${LABEL}' section to ${OUT}"
