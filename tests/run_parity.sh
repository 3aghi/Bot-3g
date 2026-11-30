#!/usr/bin/env bash
# آزمون هم‌ارزی کیف پول: همان سناریو روی پایتون اصلی (v32) و پورت JS. استفاده: tests/run_parity.sh [seed ...]
set -e
cd "$(dirname "$0")/.."
T=$(mktemp -d)
for seed in ${@:-7 11 23}; do
  python3 tests/gen_scenario.py $seed 700 > $T/sc.json
  python3 -I tests/run_py.py $T/sc.json $T/py.db > $T/py.json
  node --no-warnings --import ./tests/register.mjs tests/run_js.mjs $T/sc.json $T/js.db > $T/js.json
  echo "seed $seed:"; python3 tests/compare.py $T/py.json $T/js.json $T/sc.json
done
